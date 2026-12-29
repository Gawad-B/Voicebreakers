/** Her body and clothes: the shirt, the open tailcoat with lapels, belt, sleeves and trousers with a few long folds. */
import { Vector2, Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { armRings, legRings, torsoRings, torsoSkin } from '../body';
import type { LimbSection } from '../body';
import { humanHand } from '../human/hand';
import { buildSkull, ears, neck } from '../human/skull';
import { panel, tube } from '../human/tube';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { circleOutline, ellipsoid, extrude, gearOutline, loft, smooth, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import { boots, shoulderGear, tail, TAMSIN_COLOURS as C } from '../tamsin';
import { HEAD, PELVIS, PROPORTIONS, SHIRT } from './build';
import { hair } from './hair';

const FRONT = -Math.PI / 2;
/** Radius of a middle finger, on the library's scale. */
const FINGER = 0.0128;
const HEIGHTS = SHIRT.map((s) => s[0]);
const [WIDTHS, DEPTHS, FORWARD] = [1, 2, 3].map((k) => SHIRT.map((s) => s[k]!)) as [number[], number[], number[]];

const bell = (value: number, width: number): number => Math.exp(-((value / width) ** 2));
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / 2.3);

/** A point `grow` metres off the trunk at height `y`; the angle runs from their left (0) through the front (-90°). */
function trunk(y: number, angle: number, grow: number, swell = 1): Vector3 {
  let i = 0;
  while (i < SHIRT.length - 2 && HEIGHTS[i + 1]! < y) i++;
  const t = clamp01((y - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const rx = (smooth(WIDTHS, HEIGHTS, i, t) + grow) * swell;
  const rz = (smooth(DEPTHS, HEIGHTS, i, t) + grow) * swell;
  return v(power(Math.cos(angle)) * rx, y, smooth(FORWARD, HEIGHTS, i, t) - power(Math.sin(angle)) * rz);
}

const toAxis = (p: Vector3, _u: number, _v: number, out: Vector3): Vector3 => out.set(-p.x, 0, -p.z).normalize();

/** The front edges of the open coat, as angles from the front: wider on her left, and opening toward the collar. */
const leftEdge = (y: number): number => FRONT + lerp(0.5, 0.78, clamp01((y - 1.07) / 0.3)) + 0.35 * clamp01((y - 1.42) / 0.06);
const rightEdge = (y: number): number => FRONT + Math.PI * 2 - lerp(0.26, 0.46, clamp01((y - 1.07) / 0.3)) - 0.5 * clamp01((y - 1.42) / 0.06);

/** The angle from the front round to the middle of the back. */
const BACK = FRONT + Math.PI;

/**
 * Long folds as lines on the coat, [angle, height] to [angle, height] with a depth, the angle from the front toward
 * her left: from each shoulder, from the buttoned side, and down the back where it narrows.
 */
const FOLDS: readonly (readonly [number, number, number, number, number])[] = [
  [1.15, 1.4, 0.62, 1.22, 0.075], [-1.2, 1.39, -0.55, 1.25, 0.075], [0.6, 1.16, 1.5, 1.25, 0.065], [-0.45, 1.14, -1.4, 1.22, 0.065],
  [Math.PI - 0.75, 1.36, Math.PI - 0.28, 1.13, 0.1], [0.75 - Math.PI, 1.36, 0.28 - Math.PI, 1.13, 0.1],
];

/** A ridge with its furrow beside it along each line, fading at both ends. */
function longFolds(y: number, turn: number): number {
  let out = 0;
  for (const [a0, y0, a1, y1, deep] of FOLDS) {
    // Metres, near enough: a radian round the trunk is about 12 cm.
    const [dx, dy] = [(a1 - a0) * 0.12, y1 - y0];
    const px = Math.atan2(Math.sin(turn - a0), Math.cos(turn - a0)) * 0.12;
    const t = (px * dx + (y - y0) * dy) / (dx * dx + dy * dy);
    if (t < -0.2 || t > 1.2) continue;
    const off = (px * dy - (y - y0) * dx) / Math.hypot(dx, dy);
    out += deep * Math.sin(Math.PI * clamp01((t + 0.2) / 1.4)) * (bell(off - 0.009, 0.011) - bell(off + 0.009, 0.011));
  }
  return out;
}

/** Pulled in at the waist, pressed under the arm, sewn down the back. */
function coatFolds(y: number, a: number): number {
  const side = bell(Math.abs(Math.cos(a)) - 1, 0.35);
  const back = Math.atan2(Math.sin(a - BACK), Math.cos(a - BACK));
  return 1 + 0.075 * bell(y - 1.14 - 0.022 * Math.sin(a * 2), 0.012) - 0.08 * bell(y - 1.17 - 0.028 * Math.sin(a * 2), 0.012)
    + 0.055 * bell(y - 1.205 - 0.03 * Math.sin(a * 2 + 0.6), 0.014)
    + side * (0.06 * bell(y - 1.325 + 0.035 * Math.sin(a), 0.013) - 0.055 * bell(y - 1.358 + 0.02 * Math.sin(a), 0.013))
    + longFolds(y, a - FRONT) - 0.05 * bell(back, 0.09);
}

/** Under the lapels the cloth lies flat: two sheets folded on different grids would cut through each other. */
function underLapels(y: number, a: number): number {
  const from = Math.min(Math.abs(a - leftEdge(y)), Math.abs(a - rightEdge(y)));
  const chest = smoothstep(clamp01((y - 1.17) / 0.05));
  return 1 + (coatFolds(y, a) - 1) * lerp(1, smoothstep(clamp01((from - 0.5) / 0.3)), chest);
}

function coat(b: MeshBuilder, rig: Rig): void {
  // A thin line: a wide hull comes through the folds as black dashes.
  b.line = 0.6;
  panel(b, {
    nu: 56, nv: 34, thickness: 0.007, color: C.teal, lining: C.lining, hem: C.copper, stitched: true, inward: toAxis,
    at: (u, t) => {
      const y = lerp(1.064, 1.482, t);
      const a = lerp(leftEdge(y), rightEdge(y), u);
      const p = trunk(y, a, 0.013, underLapels(y, a));
      // The seam down the middle of the back.
      return { p, skin: torsoSkin(rig, y), seam: Math.abs(Math.atan2(Math.sin(a - BACK), Math.cos(a - BACK))) * 0.09 };
    },
  });
  // Lapels folded back along both front edges, lying on the coat, with a notch near the collar.
  for (const [edge, s] of [[leftEdge, 1], [rightEdge, -1]] as const) {
    const wide = (t: number): number => (t < 0.72 ? lerp(0.03, 0.55, t / 0.72) : t < 0.8 ? lerp(0.55, 0.3, (t - 0.72) / 0.08)
      : lerp(0.48, 0.3, (t - 0.8) / 0.2));
    panel(b, {
      nu: 5, nv: 30, thickness: 0.004, color: C.teal, hem: C.copper, stitched: true, inward: toAxis,
      at: (u, t) => {
        const y = lerp(1.19, 1.474, t);
        const a = edge(y) + s * u * wide(t);
        return { p: trunk(y, a, 0.0185, underLapels(y, a)), skin: torsoSkin(rig, y) };
      },
    });
  }
  // The standing collar.
  panel(b, {
    nu: 32, nv: 4, thickness: 0.006, color: C.teal, lining: C.lining, hem: C.brass, stitched: true, inward: toAxis,
    at: (u, t) => {
      const a = lerp(FRONT + 1.0, FRONT + Math.PI * 2 - 1.0, u);
      const back = clamp01(power(Math.sin(a)));
      const y = 1.462 + t * (0.05 + 0.022 * back);
      const r = lerp(0.079, 0.064, clamp01(t * 1.7)) + 0.012 * clamp01(t - 0.55);
      return { p: v(Math.cos(a) * r, y, -0.012 - Math.sin(a) * r * 0.92), skin: torsoSkin(rig, y) };
    },
  });
  b.line = 1;
}

/** Closed stand collar, the neckcloth bow and the buttoned placket. */
function shirtFront(b: MeshBuilder, rig: Rig): void {
  const front = (y: number): number => trunk(y, FRONT, 0).z;
  loft(b, [[1.46, 0.067], [1.488, 0.056], [1.512, 0.0525]].map(([y, r]) => ({ p: v(0, y!, -0.01), rx: r!, rz: r!, color: C.cream, skin: torsoSkin(rig, y!) })),
    { segments: 32 });
  b.line = 0.6;
  loft(b, [1.11, 1.17, 1.23, 1.29, 1.34, 1.39, 1.43, 1.465]
    .map((y) => ({ p: v(0, y, front(y)), rx: 0.015, rz: 0.0045, color: C.placket, skin: torsoSkin(rig, y), power: 4 })),
  { segments: 10, capStart: true, capEnd: true, stitched: true });
  for (const y of [1.37, 1.3, 1.23, 1.16]) {
    extrude(b, circleOutline(0.0085, 14), v(0, y, front(y) + 0.005), v(1, 0, 0), v(0, 1, 0), 0.008, C.brass, torsoSkin(rig, y));
  }
  const chest = rigid(B.spine3);
  const up = v(0, 1, 0.3).normalize();
  const z = front(1.462) + 0.008;
  for (const s of [1, -1]) {
    extrude(b, [new Vector2(0, 0), new Vector2(0.041 * s, 0.019), new Vector2(0.037 * s, -0.018)], v(0, 1.466, z), v(1, 0, 0), up, 0.011, C.teal, chest);
    extrude(b, [new Vector2(0, 0), new Vector2(0.029 * s, -0.048), new Vector2(0.007 * s, -0.053)], v(0, 1.461, z + 0.003), v(1, 0, 0), up, 0.007, C.teal, chest);
  }
  ellipsoid(b, v(0, 1.465, z + 0.008), 0.0105, 0.0105, 0.008, C.brass, chest, 12, 8);
  b.line = 1;
}

/** [where along the limb 0..2, radius, how far forward]. */
type Key = readonly [number, number, number?];
/** A fold pressed into a tube: [where along, depth as a share of the radius, width, how it slants, where round it turns]. */
type Crease = readonly [number, number, number, number, number];

/** Rings every few centimetres through the keys, with the folds pressed in. */
function limb(rig: Rig, side: Side, arm: boolean, keys: readonly Key[], color: number): { rings: Ring[]; at: number[] } {
  const times = keys.map((k) => k[0]);
  const radii = keys.map((k) => k[1]);
  const shifts = keys.map((k) => k[2] ?? 0);
  const from = times[0]!;
  const to = times[times.length - 1]!;
  const count = Math.max(2, Math.ceil((to - from) / 0.042));
  const at = Array.from({ length: count + 1 }, (_, j) => from + ((to - from) * j) / count);
  let i = 0;
  const sections = at.map((t): LimbSection => {
    while (i < times.length - 2 && times[i + 1]! < t) i++;
    const share = clamp01((t - times[i]!) / (times[i + 1]! - times[i]!));
    return [t, smooth(radii, times, i, share), color, 0, 0, smooth(shifts, times, i, share)];
  });
  return { rings: (arm ? armRings : legRings)(rig, side, sections), at };
}

const creased = (at: readonly number[], folds: readonly Crease[]) => (row: number, a: number): number =>
  folds.reduce((r, [t, deep, width, slant, turn]) => r + deep * bell(at[row]! - t - slant * Math.sin(a + turn), width), 1);

function arm(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const axis = v(0, 0, 1);
  const sleeve = limb(rig, side, true, [[-0.2, 0.014], [-0.12, 0.034], [-0.02, 0.05], [0.1, 0.053], [0.25, 0.046], [0.5, 0.039], [0.75, 0.037],
    [0.93, 0.035], [1.05, 0.038], [1.2, 0.042], [1.4, 0.037], [1.56, 0.033], [1.66, 0.033]], C.teal);
  tube(b, sleeve.rings, {
    segments: 18, side: axis, capStart: true, thin: [0.2, 0.5],
    shape: creased(sleeve.at, [[0.18, -0.09, 0.045, 0.1, s], [0.29, 0.08, 0.045, 0.11, s], [0.87, 0.14, 0.035, 0.07, 1], [0.95, -0.18, 0.035, 0.09, 1],
      [1.045, 0.17, 0.035, -0.07, 2], [1.145, -0.11, 0.035, 0.08, 2], [1.36, 0.09, 0.04, 0.11, 0]]),
  });
  // The deltoid, which carries the sleeve over the joint.
  const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
  ellipsoid(b, v(0.166 * s, 1.42, -0.002), 0.056, 0.047, 0.057, C.teal, [shoulder, upper, 0.35], 20, 12);
  b.line = 1.35;
  tube(b, limb(rig, side, true, [[1.6, 0.041], [1.63, 0.047], [1.76, 0.043], [1.8, 0.042]], C.copper).rings,
    { segments: 20, side: axis, capStart: true, capEnd: true, stitched: true });
  tube(b, limb(rig, side, true, [[1.795, 0.031], [1.85, 0.028]], C.deep).rings, { segments: 16, side: axis, capEnd: true, stitched: true });
  b.line = 0.6;
  // The wrist is flat: wider across the palm than through it.
  const wrist = limb(rig, side, true, [[1.78, 0.024], [1.9, 0.021], [1.98, 0.022], [2.03, 0.021]], C.skin).rings;
  tube(b, wrist.map((r, j) => ({ ...r, rx: r.rx * (1 + 0.03 * j), rz: r.rz * 0.86 })), { segments: 14, side: axis });
  b.line = 1;
  humanHand(b, rig, side, C.skin, PROPORTIONS.handScale, FINGER);
}

function leg(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const trousers = limb(rig, side, false, [[-0.03, 0.072], [0.08, 0.085], [0.22, 0.084], [0.5, 0.068], [0.72, 0.056], [0.9, 0.047], [1.0, 0.05], [1.1, 0.047, -0.006],
    [1.27, 0.059, -0.017], [1.38, 0.05, -0.008], [1.46, 0.046], [1.5, 0.037]], C.trousers);
  tube(b, trousers.rings, {
    segments: 20, side: v(s, 0, 0), capStart: true,
    shape: creased(trousers.at, [[0.14, -0.05, 0.04, 0.1, 1.6 + s], [0.9, -0.09, 0.028, 0.06, 1.5], [0.98, 0.07, 0.028, 0.08, 1.5],
      [1.08, -0.06, 0.025, -0.06, 0], [1.31, 0.11, 0.024, 0.07, s], [1.365, -0.11, 0.02, 0.05, s], [1.415, 0.1, 0.02, -0.04, 0]]),
  });
}

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  buildSkull(b, HEAD, C.skin);
  b.line = 0.55;
  neck(b, C.skin, [[1.43, 0.082, 0.05, -0.014], [1.464, 0.06, 0.046, -0.013], [1.494, 0.049, 0.045, -0.011], [1.515, 0.047, 0.045, -0.01],
    [1.53, 0.0465, 0.045, -0.009], [1.545, 0.0467, 0.046, -0.008], [1.565, 0.0475, 0.047, -0.006], [1.605, 0.048, 0.049, -0.003]], PROPORTIONS.head[1]);
  b.line = 1;
  ears(b, HEAD, C.skin);
  const lock = hair(b, rig);

  loft(b, torsoRings(rig, PELVIS, C.trousers), { segments: 28, capStart: true });
  loft(b, torsoRings(rig, SHIRT, C.cream), { segments: 28, capEnd: true });
  coat(b, rig);
  shirtFront(b, rig);

  loft(b, torsoRings(rig, [[1.056, 0.11, 0.079, -0.002], [1.1, 0.102, 0.073, 0.001]], C.boot, 0.019), { segments: 32, stitched: true });
  extrude(b, gearOutline(8, 0.031, 0.024), v(0.012, 1.078, 0.101), v(1, 0, 0), v(0, 1, 0), 0.012, C.brass, rigid(B.spine1));

  for (const side of SIDES) {
    arm(b, rig, side);
    leg(b, rig, side);
  }
  boots(b, rig);
  shoulderGear(b, v(0.228, 1.458, -0.016), 0.72);
  return [tail(b, rig, 1, 0.42, 0.34), tail(b, rig, -1, 0.64, 0.58), lock];
}
