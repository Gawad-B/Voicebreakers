/**
 * Every lock of her hair as a line through the air, in shares of the head like `headShape.ts`: x toward her left, h up
 * from the chin, z forward. Big shapes first, then those between them, then the loose thin ones.
 */
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { px, py } from '../faceTexture';
import type { Point } from '../faceTexture';

/** A chain of spring bones a lock may hang from. */
export type Swing = 'right' | 'left' | 'tuft';

export interface Lock {
  path: readonly Vector3[];
  /** Half its greatest width, where along it that is, and the share of it at the root. */
  half: number;
  peak?: number;
  root?: number;
  /** Which way its flat side looks, where that is not away from the head. */
  facing?: Vector3;
  /** The way it turns to look from the temple down, where the head's round would lay its edge before the eye. */
  turned?: Vector3;
  /** How much of the light's normal is that of the whole head; the rest is its own. */
  round?: number;
  /** Lies below the others: darker, or all in shade. */
  layer?: 'low' | 'under';
  /** How far down from the root the lock above shades it, and from where across, -1..1, its far side lies in shade at root and tip. */
  shaded?: number;
  side?: readonly [number, number];
  /** How far along it the shine lies. */
  shine?: number;
  swing?: Swing;
  /** From where along the lock it swings. */
  loose?: number;
  /** Hangs before the forehead and throws its shade on it. */
  front?: boolean;
  /** Stands so far off the forehead that from the side its shade would lie apart from it, as a stripe: it throws none. */
  clear?: boolean;
  thin?: boolean;
}

const MIDDLE = -0.04;
/** The middle the round of the hair is seen from. */
export const CENTRE = new Vector3(0, 0.56, MIDDLE);

/** A point on the round of the hair, `lift` further out, `deg` from her front toward her left. */
function s(deg: number, h: number, lift = 0): Vector3 {
  const a = (deg * Math.PI) / 180;
  const k = h > 0.56 ? Math.sqrt(Math.max(0, 1 - ((h - 0.56) / (0.52 + lift)) ** 2)) : 1 - 0.1 * ((0.56 - h) / 0.6) ** 2;
  return new Vector3((0.345 + lift) * k * Math.sin(a), h, MIDDLE + (0.4 + lift) * k * Math.cos(a));
}

/** The same for a point seen from the front at `x`. */
function f(x: number, h: number, lift = 0): Vector3 {
  const k = h > 0.56 ? Math.sqrt(Math.max(0, 1 - ((h - 0.56) / (0.52 + lift)) ** 2)) : 1 - 0.1 * ((0.56 - h) / 0.6) ** 2;
  const sin = Math.max(-1, Math.min(1, x / ((0.345 + lift) * k)));
  return new Vector3(x, h, MIDDLE + (0.4 + lift) * k * Math.sqrt(1 - sin * sin));
}

const p = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);

/** The fringe springs from under the crown's front edge here, a little to her left. */
const PEAK = f(0.078, 0.965, 0.045);
/** The way the locks before her ears look: half forward, so that their front edges lie on the temple and leave the eye free from the side. */
const TEMPLE = { right: p(-0.85, 0.05, 0.52), left: p(0.85, 0.05, 0.52) } as const;

const FRONT: readonly Lock[] = [
  // The pointed lock over the middle of the forehead.
  { path: [PEAK, f(0.058, 0.885, 0.075), f(-0.01, 0.775, 0.085), f(-0.063, 0.655, 0.08), f(-0.078, 0.53, 0.07), f(-0.044, 0.4, 0.05)],
    half: 0.054, peak: 0.36, root: 0.3, side: [0.95, 0.3], shine: 0.42, front: true, clear: true },
  // Her right: the broad sheet that sweeps over the temple and out into a point, well behind the eye.
  { path: [PEAK, f(-0.05, 0.9, 0.07), f(-0.16, 0.765, 0.085), f(-0.275, 0.612, 0.095), p(-0.41, 0.458, 0.17), p(-0.57, 0.375, 0.09)],
    half: 0.135, peak: 0.43, root: 0.2, side: [0.97, 0.78], shine: 0.5, front: true },
  // And the long one before the ear, to below the jaw.
  { path: [p(-0.315, 0.68, 0.12), p(-0.35, 0.53, 0.0), p(-0.348, 0.36, -0.07), p(-0.32, 0.17, -0.085), p(-0.272, 0.0, -0.05), p(-0.225, -0.145, 0.01)],
    half: 0.072, peak: 0.4, root: 0.7, facing: TEMPLE.right, round: 0.6, shaded: 0.42, side: [0.8, 0.3], swing: 'right', loose: 0.35, front: true },
  // Her left: the long curtain from the parting along the forehead, back over the temple and down behind the eye.
  { path: [PEAK, f(0.13, 0.885, 0.075), f(0.185, 0.76, 0.085), f(0.242, 0.63, 0.08), p(0.362, 0.52, 0.07), p(0.42, 0.4, -0.18), p(0.415, 0.2, -0.27), p(0.44, 0.03, -0.19), p(0.57, -0.085, -0.08)],
    half: 0.108, peak: 0.42, root: 0.22, turned: p(0.72, 0.05, 0.69), side: [1, 0.62], shine: 0.34, front: true, swing: 'left', loose: 0.55 },
  // Its inner strand, that ends before the jaw. It hangs right before the ear with its edge to the side: from the front it covers
  // the ear, from the side it leaves it free.
  { path: [f(0.245, 0.7, 0.05), p(0.315, 0.56, 0.05), p(0.318, 0.44, 0.012), p(0.312, 0.32, 0.008), p(0.308, 0.2, 0.0), p(0.305, 0.09, -0.01)],
    half: 0.062, peak: 0.68, root: 0.3, facing: p(0.2, 0.05, 0.98), round: 0.6, side: [0.6, 0.1], front: true },
  // Small points of the lowest layer in the gap over her forehead.
  { path: [f(0.07, 0.79, -0.02), f(0.045, 0.74, 0.025), f(0.008, 0.638, 0.02)], half: 0.045, root: 0.8, layer: 'under', front: true },
  { path: [f(0.12, 0.79, -0.02), f(0.1, 0.745, 0.025), f(0.062, 0.65, 0.02)], half: 0.045, root: 0.8, layer: 'under', front: true },
  { path: [f(0.155, 0.79, -0.02), f(0.148, 0.745, 0.025), f(0.116, 0.668, 0.02)], half: 0.04, root: 0.8, layer: 'under', front: true },
];

const CROWN: readonly Lock[] = [
  // One broad mass to each side: where their roots meet is the parting.
  { path: [p(0.085, 1.045, 0.06), s(60, 1.0, 0.09), s(70, 0.84, 0.125), s(84, 0.64, 0.14), s(106, 0.45, 0.145), p(0.54, 0.26, -0.22)],
    half: 0.17, peak: 0.4, root: 0.68, side: [0.85, 0.2], shine: 0.36 },
  { path: [p(0.06, 1.05, 0.06), s(-48, 1.0, 0.1), s(-61, 0.86, 0.13), s(-77, 0.66, 0.15), s(-98, 0.47, 0.14), p(-0.55, 0.28, -0.16)],
    half: 0.16, peak: 0.42, root: 0.68, side: [0.97, 0.45], shine: 0.3 },
  // Between those and the back.
  { path: [s(96, 1.03, 0.04), s(107, 0.83, 0.11), s(115, 0.58, 0.12), s(121, 0.36, 0.1), p(0.47, 0.17, -0.24)],
    half: 0.13, peak: 0.45, root: 0.5, shaded: 0.45, side: [0.3, -0.2] },
  { path: [s(-98, 1.03, 0.04), s(-106, 0.83, 0.12), s(-111, 0.58, 0.13), s(-114, 0.36, 0.11), p(-0.52, 0.13, -0.22)],
    half: 0.14, peak: 0.45, root: 0.5, shaded: 0.4, side: [0.4, -0.1] },
  // The back: one mass that turns in to the nape, and a great smooth one beside it.
  { path: [p(0.05, 1.05, -0.06), s(128, 1.0, 0.09), s(136, 0.82, 0.145), s(143, 0.64, 0.155), s(150, 0.48, 0.14), s(156, 0.36, 0.115)],
    half: 0.215, peak: 0.45, root: 0.6, side: [0.95, 0.6], shine: 0.32 },
  { path: [p(-0.03, 1.06, -0.1), s(-170, 1.0, 0.1), s(-163, 0.81, 0.145), s(-157, 0.6, 0.14), s(-156, 0.42, 0.105), s(-168, 0.26, 0.075)],
    half: 0.245, peak: 0.45, root: 0.55, side: [0.97, 0.5], shine: 0.36 },
  // Under that a second layer down to the nape, in its shade at the root.
  { path: [s(126, 0.62, 0.06), s(131, 0.44, 0.09), s(140, 0.27, 0.075), p(0.17, 0.12, -0.41)], half: 0.13, peak: 0.4, root: 0.7, shaded: 0.55, side: [0.7, 0.3] },
  { path: [s(154, 0.62, 0.06), s(159, 0.42, 0.09), s(168, 0.25, 0.07), p(0.02, 0.09, -0.44)], half: 0.13, peak: 0.4, root: 0.7, shaded: 0.6, side: [0.7, 0.3] },
];

const BETWEEN: readonly Lock[] = [
  // Bold spikes on her left, at the temple, the ear and the jaw.
  { path: [f(0.24, 0.9, 0.09), s(56, 0.765, 0.16), p(0.455, 0.65, 0.15), p(0.56, 0.545, 0.11)], half: 0.07, peak: 0.45, root: 0.1, side: [0.8, 0.35] },
  { path: [s(66, 0.68, 0.13), p(0.43, 0.56, 0.0), p(0.485, 0.44, -0.09), p(0.57, 0.34, -0.12)], half: 0.08, peak: 0.42, root: 0.1, side: [0.75, 0.3] },
  { path: [s(86, 0.56, 0.08), p(0.445, 0.36, -0.16), p(0.48, 0.24, -0.18), p(0.575, 0.16, -0.17)], half: 0.08, peak: 0.45, root: 0.1, shaded: 0.2, side: [0.7, 0.2] },
  { path: [p(0.3, 0.4, -0.17), p(0.345, 0.27, -0.19), p(0.345, 0.17, -0.19), p(0.325, 0.08, -0.17)], half: 0.065, peak: 0.4, root: 0.1, shaded: 0.4, side: [0.4, 0], layer: 'low' },
  // On her right: a flick by the clock, two long ones that bend out and back, and the ends behind the side lock.
  { path: [s(-50, 0.9, 0.09), p(-0.42, 0.79, 0.13), p(-0.5, 0.765, 0.1), p(-0.6, 0.81, 0.07)], half: 0.05, peak: 0.4, root: 0.1, side: [0.5, 0] },
  { path: [s(-64, 0.8, 0.15), p(-0.485, 0.67, 0.02), p(-0.575, 0.51, -0.09), p(-0.55, 0.32, -0.12)], half: 0.085, peak: 0.42, root: 0.1, side: [0.8, 0.3] },
  { path: [s(-70, 0.68, 0.07), p(-0.41, 0.44, -0.12), p(-0.425, 0.25, -0.15), p(-0.355, 0.1, -0.13)], half: 0.095, peak: 0.45, root: 0.1, side: [0.8, 0.3] },
  { path: [s(-90, 0.5, 0.12), p(-0.475, 0.33, -0.04), p(-0.505, 0.21, -0.04), p(-0.59, 0.11, -0.02)], half: 0.085, peak: 0.4, root: 0.1, shaded: 0.25, side: [0.6, 0.1] },
  // The ends at the back, of all lengths, from under the masses: some turn out, and one tail hangs over the collar.
  { path: [s(172, 0.62, 0.06), s(175, 0.32, 0.085), s(178, 0.15, 0.1), p(0.015, -0.07, -0.54)], half: 0.062, peak: 0.4, root: 0.1, side: [0.7, 0.2] },
  { path: [s(-174, 0.6, 0.06), s(-168, 0.3, 0.085), p(-0.13, 0.15, -0.46), p(-0.21, 0.055, -0.5)], half: 0.075, peak: 0.4, root: 0.1, shaded: 0.35, side: [0.6, 0.2] },
  { path: [s(-146, 0.64, 0.07), s(-139, 0.33, 0.1), p(-0.36, 0.2, -0.39), p(-0.49, 0.13, -0.41)], half: 0.085, peak: 0.4, root: 0.1, shaded: 0.35, side: [0.7, 0.2] },
  { path: [s(-127, 0.68, 0.07), s(-122, 0.36, 0.115), p(-0.45, 0.17, -0.29), p(-0.5, 0.0, -0.31)], half: 0.075, peak: 0.4, root: 0.1, side: [0.7, 0.2] },
  { path: [s(149, 0.58, 0.06), s(152, 0.29, 0.09), p(0.22, 0.16, -0.43), p(0.27, 0.03, -0.47)], half: 0.07, peak: 0.4, root: 0.1, shaded: 0.35, side: [0.6, 0.2] },
  { path: [s(136, 0.66, 0.07), s(130, 0.34, 0.115), p(0.42, 0.21, -0.31), p(0.55, 0.15, -0.33)], half: 0.08, peak: 0.4, root: 0.1, side: [0.7, 0.2] },
];

const UP = p(-0.1, 0.3, 0.95);
const TUFT: readonly Lock[] = [
  // Full hair behind them, or they would stand in the air like handles.
  { path: [p(0.12, 1.02, -0.12), p(0.0, 1.13, -0.17), p(-0.14, 1.14, -0.18), p(-0.27, 1.05, -0.17), p(-0.38, 0.88, -0.14)],
    half: 0.11, peak: 0.5, root: 0.7, facing: p(-0.2, 0.55, 0.8), round: 0.5, layer: 'low', side: [0.2, 0] },
  // The flame: leans to her right, then turns its point back over the head.
  { path: [p(-0.1, 0.98, -0.12), p(-0.2, 1.08, -0.14), p(-0.235, 1.18, -0.14), p(-0.19, 1.26, -0.13), p(-0.1, 1.31, -0.12)],
    half: 0.095, peak: 0.36, root: 0.7, facing: UP, round: 0.3, side: [0.7, 0.35], swing: 'tuft', loose: 0.2 },
  { path: [p(-0.08, 1.0, -0.1), p(-0.12, 1.1, -0.115), p(-0.09, 1.17, -0.11), p(-0.02, 1.2, -0.1)],
    half: 0.06, peak: 0.36, root: 0.8, facing: UP, round: 0.3, side: [0.6, 0.1] },
  // A loop to the parting.
  { path: [p(-0.12, 0.99, -0.07), p(-0.08, 1.1, -0.06), p(0.0, 1.155, -0.05), p(0.075, 1.12, -0.03), p(0.1, 1.02, 0.02)],
    half: 0.062, peak: 0.5, root: 0.6, facing: UP, round: 0.3, side: [0.65, 0.3] },
  // The great one that bends over to her right, above the clock, and the one behind it.
  { path: [p(0.02, 1.05, -0.03), p(-0.12, 1.12, -0.02), p(-0.28, 1.09, -0.01), p(-0.42, 0.97, 0.0), p(-0.5, 0.81, 0.02), p(-0.48, 0.64, 0.05)],
    half: 0.115, peak: 0.5, root: 0.35, facing: p(-0.35, 0.6, 0.72), round: 0.45, side: [0.8, 0.4], shine: 0.45 },
  { path: [p(-0.06, 1.03, -0.17), p(-0.24, 1.06, -0.21), p(-0.4, 0.97, -0.24), p(-0.5, 0.8, -0.24), p(-0.54, 0.6, -0.21)],
    half: 0.13, peak: 0.45, root: 0.5, round: 0.5, side: [0.85, 0.35] },
];

const LOOSE: readonly Lock[] = ([
  [s(-84, 0.45, 0.13), p(-0.52, 0.28, 0.0), p(-0.575, 0.15, 0.02)],
  [s(80, 0.62, 0.15), p(0.54, 0.52, -0.13), p(0.54, 0.4, -0.15), p(0.53, 0.28, -0.15)],
  [s(104, 0.72, 0.15), p(0.52, 0.62, -0.15), p(0.6, 0.54, -0.16)],
  [s(-105, 0.75, 0.16), p(-0.57, 0.62, -0.14), p(-0.62, 0.5, -0.13)],
  [p(0.05, 1.05, -0.14), p(0.17, 1.12, -0.17), p(0.31, 1.07, -0.2), p(0.42, 0.94, -0.21)],
  [s(-152, 0.24, 0.07), p(-0.27, 0.1, -0.42), p(-0.33, 0.02, -0.44)],
] as const).map((path) => ({ path, half: 0.018, peak: 0.35, root: 0.5, thin: true }));

/** A layer all in shade under them, from ear to ear, that closes every gap. */
const UNDER: readonly Lock[] = [104, 112, 121, 142, 163, 184, 205, 227, 249, 258, 267].map((deg, i) => ({
  path: [s(deg, 0.86, 0.01), s(deg, 0.6, 0.035), s(deg, 0.3, 0.02), s(deg + (i % 2 ? 5 : -5), i % 3 ? 0.17 : 0.14, 0.0)],
  half: 0.115, peak: 0.45, root: 0.9, layer: 'under' as const,
}));

export const LOCKS: readonly Lock[] = [...UNDER, ...CROWN, ...BETWEEN, ...FRONT, ...TUFT, ...LOOSE];

/** Half the width at `t` of the way to the tip. */
export function widthAt(lock: Lock, t: number): number {
  const peak = lock.peak ?? 0.35;
  if (t < peak) return lock.half * lerp(lock.root ?? 0.45, 1, smoothstep(t / peak));
  const on = (t - peak) / (1 - peak);
  return lock.half * (1 - on ** 1.7);
}

/** Where a lock is `t` of the way along, which way it runs there, looks and spreads. */
export interface Frame { t: number; at: Vector3; along: Vector3; out: Vector3; across: Vector3 }

/** The path as a hand would draw it: through its points at first, then eased until no bend is sharper than those beside it. */
function eased(path: readonly Vector3[]): Vector3[] {
  let line = new CatmullRomCurve3([...path], false, 'centripetal').getSpacedPoints(48);
  for (let round = 0; round < 14; round++) {
    line = line.map((at, i) => (i === 0 || i === line.length - 1 ? at
      : at.clone().multiplyScalar(2).add(line[i - 1]!).add(line[i + 1]!).multiplyScalar(0.25)));
  }
  return line;
}

/** Rings along a lock, closest together where it bends most, so that its outline stays a curve. */
export function framesOf(lock: Lock, count: number): Frame[] {
  const line = eased(lock.path);
  const last = line.length - 1;
  const run = line.map((_, i) => line[Math.min(last, i + 1)]!.clone().sub(line[Math.max(0, i - 1)]!).normalize());
  const far = [0];
  const share = [0];
  for (let i = 1; i <= last; i++) {
    const step = line[i]!.distanceTo(line[i - 1]!);
    far.push(far[i - 1]! + step);
    share.push(share[i - 1]! + step + 0.16 * run[i]!.angleTo(run[i - 1]!));
  }
  let k = 0;
  return Array.from({ length: count + 1 }, (_, i) => {
    const want = (share[last]! * i) / count;
    while (k < last - 1 && share[k + 1]! < want) k++;
    const on = clamp01((want - share[k]!) / (share[k + 1]! - share[k]!));
    const at = line[k]!.clone().lerp(line[k + 1]!, on);
    const along = run[k]!.clone().lerp(run[k + 1]!, on).normalize();
    const out = lock.facing ? lock.facing.clone() : at.clone().sub(CENTRE);
    // Below the middle hair hangs: it looks outward and hardly down.
    if (!lock.facing && out.y < 0) out.y *= 0.25;
    const t = lerp(far[k]!, far[k + 1]!, on) / far[last]!;
    if (lock.turned) out.normalize().lerp(lock.turned, smoothstep(clamp01((t - 0.2) / 0.5)));
    out.addScaledVector(along, -out.dot(along)).normalize();
    return { t, at, along, out, across: new Vector3().crossVectors(out, along) };
  });
}

/** The shade of the locks before the forehead, as they really hang: a little lower than they are, and a little wider. */
export function fringeShade(g: CanvasRenderingContext2D, colour: string): void {
  g.save();
  g.fillStyle = colour;
  for (const lock of LOCKS) {
    if (!lock.front || lock.clear) continue;
    // What hangs beside or behind the cheek throws none on the face.
    const frames = framesOf(lock, 14).filter(({ at }) => at.z > 0.13);
    if (frames.length < 2) continue;
    const edge = (side: 1 | -1): Point[] => frames.map(({ t, at, across }): Point => {
      // The shade runs out with the lock, or it would end in a blot under its tip.
      const rest = Math.min(1, (1 - t) * 2.5);
      const w = (widthAt(lock, t) + 0.015 * rest) * side;
      return [px(at.x + across.x * w + 0.003), py(at.y + across.y * w - 0.013 * rest)];
    });
    g.beginPath();
    [...edge(1), ...edge(-1).reverse()].forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
    g.fill();
  }
  // Above the hairline nothing but hair is seen, and right below it lies its own shade.
  g.fillRect(0, 0, 2 * px(0), py(0.7));
  g.restore();
}
