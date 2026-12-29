import { clamp01, easeInOutCubic, lerp } from '../core/math';

/** A pose is a flat array so keys interpolate without allocating. [offset, length] of each field. */
export const LAYOUT = {
  hip: [0, 3],        // offset of the hips from standing rest, metres
  hipRot: [3, 3],     // pitch (+ leans forward), yaw (+ turns left), roll
  spine: [6, 3],      // bend, twist, lean, on top of hipRot
  head: [9, 3],       // pitch, yaw, roll relative to the chest
  handL: [12, 3],     // wrist target in the fighter's space
  elbowL: [15, 3],    // direction the elbow points
  handR: [18, 3],
  elbowR: [21, 3],
  footL: [24, 3],     // ankle target
  kneeL: [27, 3],     // zero means "follow the foot"
  footR: [30, 3],
  kneeR: [33, 3],
  footLRot: [36, 2],  // yaw, pitch (+ toe down)
  footRRot: [38, 2],
  fingerL: [40, 3],   // direction of the straight fingers; zero continues the forearm
  thumbL: [43, 3],    // direction of the thumb; zero stays relaxed
  fingerR: [46, 3],
  thumbR: [49, 3],    // for Tamsin, the direction the blade points
  curlL: [52, 3],     // fingers, index, thumb: 0 open, 1 closed
  curlR: [55, 3],
  twoHand: [58, 2],   // weight, metres along the weapon from the right grip
  grip: [60, 1],      // 1: the right thumb direction wins over the finger direction
  spin: [61, 1],      // turns the whole posed body
  weapon: [62, 1],    // 0 puts the weapon away
  middle: [63, 2],    // left, right: 0 the middle finger curls with the last two, 1 with the index
  little: [65, 2],    // left, right: added to the last two's curl for the little finger alone: -1 opens it, 1 closes it
} as const;

export type PoseField = keyof typeof LAYOUT;
export type PoseSpec = Partial<Record<PoseField, readonly number[]>>;
export const PARAMS = 67;

export function makePose(base: Float32Array | null, spec: PoseSpec): Float32Array {
  const out = base ? base.slice() : new Float32Array(PARAMS);
  for (const name of Object.keys(spec) as PoseField[]) {
    const [offset] = LAYOUT[name];
    spec[name]?.forEach((value, i) => { out[offset + i] = value; });
  }
  return out;
}

/** The parameters that are directions. A straight line between two that point apart passes through no direction at all. */
const AIMED: readonly number[] = [LAYOUT.fingerL[0], LAYOUT.thumbL[0], LAYOUT.fingerR[0], LAYOUT.thumbR[0]];
/** A direction shorter than this is left to the forearm. */
const FREE = 0.2;

/** Writes the direction at `o`, turned `k` of the way from `a` to `b` evenly and by the shorter way round. */
function turnAim(a: Float32Array, b: Float32Array, o: number, k: number, out: Float32Array): void {
  const from = Math.hypot(a[o]!, a[o + 1]!, a[o + 2]!);
  const to = Math.hypot(b[o]!, b[o + 1]!, b[o + 2]!);
  let first = 1 - k;
  let second = k;
  if (from >= FREE && to >= FREE) {
    const cos = (a[o]! * b[o]! + a[o + 1]! * b[o + 1]! + a[o + 2]! * b[o + 2]!) / (from * to);
    if (Math.abs(cos) < 0.999) {
      const angle = Math.acos(cos);
      const length = lerp(from, to, k) / Math.sin(angle);
      first = (Math.sin((1 - k) * angle) * length) / from;
      second = (Math.sin(k * angle) * length) / to;
    }
  }
  for (let i = o; i < o + 3; i++) out[i] = a[i]! * first + b[i]! * second;
}

/** Writes the pose `k` of the way from `a` to `b`, or only its parameters from `from` up to `to`. `out` may be either of the two. */
export function blendParams(a: Float32Array, b: Float32Array, k: number, out: Float32Array, from = 0, to = PARAMS): void {
  for (let i = from; i < to; i++) {
    if (AIMED.includes(i)) {
      turnAim(a, b, i, k, out);
      i += 2;
    } else out[i] = lerp(a[i]!, b[i]!, k);
  }
}

/** A pose `t` of the way from `a` to `b`, past either end when `t` is outside 0..1. Allocates: for building keys. */
export function mixPose(a: Float32Array, b: Float32Array, t: number): Float32Array {
  const out = new Float32Array(PARAMS);
  blendParams(a, b, t, out);
  return out;
}

export interface Key {
  /** Ticks for fight keys, 0..1 for cinematic keys. */
  t: number;
  p: Float32Array;
  /** Easing of the segment that arrives at this key. */
  ease?: (x: number) => number;
}

export const key = (t: number, p: Float32Array, ease?: (x: number) => number): Key => ({ t, p, ease });

/** Writes the pose at `t`, or only its parameters from `from` up to `to`. */
export function sampleKeys(keys: readonly Key[], t: number, out: Float32Array, from = 0, to = PARAMS): void {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= t) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const span = b.t - a.t;
  const k = span > 0 ? (b.ease ?? easeInOutCubic)(clamp01((t - a.t) / span)) : 0;
  blendParams(a.p, b.p, k, out, from, to);
}

const [HIPS_FROM, HIPS_TO] = [LAYOUT.hip[0], LAYOUT.spine[0]];
const [CHEST_FROM, CHEST_TO] = [LAYOUT.spine[0], LAYOUT.handL[0]];
const [FEET_FROM, FEET_TO] = [LAYOUT.footL[0], LAYOUT.fingerL[0]];

/**
 * A swing on its way in: hips and feet run `lead` ticks ahead of the arms, chest and head half as far,
 * and all have arrived together at `contact`.
 */
export function sampleSwing(keys: readonly Key[], t: number, contact: number, lead: number, out: Float32Array): void {
  sampleKeys(keys, t, out);
  if (t >= contact) return;
  const hips = Math.min(contact, t + lead);
  sampleKeys(keys, hips, out, HIPS_FROM, HIPS_TO);
  sampleKeys(keys, hips, out, FEET_FROM, FEET_TO);
  sampleKeys(keys, Math.min(contact, t + lead / 2), out, CHEST_FROM, CHEST_TO);
}
