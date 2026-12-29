/**
 * Every lock of her hair as a line through the air, in shares of the head like `headShape.ts`: x toward her left, h up
 * from the chin, z forward. The form of a lock and the rings along it are those of Tamsin's hair.
 */
import { Quaternion, Vector3 } from 'three';
import { lerp } from '../../core/math';
import { px, py } from '../faceTexture';
import type { Point } from '../faceTexture';
import { CENTRE, framesOf, widthAt } from '../voss/hairLocks';
import type { Frame, Lock } from '../voss/hairLocks';
import { bandAt } from './hairBand';

export interface Strand extends Omit<Lock, 'swing' | 'loose'> {
  /** The side lock's spring chain it hangs from. */
  hangs?: 'right' | 'left';
  /** Wound into the bun: its line is written about the bun's own middle, with the pole up. */
  bun?: boolean;
  /** Hardly seen by itself: built of fewer corners. */
  plain?: boolean;
  /** Thickness in the middle, as a share of half its width. */
  thick?: number;
}

const p = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);

/** The round of the combed hair: half its width, height above its middle and depth. */
const ROUND = new Vector3(0.352, 0.4, 0.402);

/** A point on that round, `lift` further out, `deg` from her front toward her left; below its middle it hangs straight. */
export function s(deg: number, h: number, lift = 0): Vector3 {
  const a = (deg * Math.PI) / 180;
  const up = h - CENTRE.y;
  const k = up > 0 ? Math.sqrt(Math.max(0, 1 - (up / (ROUND.y + lift)) ** 2)) : 1 - 0.1 * (up / 0.6) ** 2;
  return p((ROUND.x + lift) * k * Math.sin(a), h, CENTRE.z + (ROUND.z + lift) * k * Math.cos(a));
}

/** The same for a point seen from the front at `x`. */
function f(x: number, h: number, lift = 0): Vector3 {
  const up = h - CENTRE.y;
  const k = up > 0 ? Math.sqrt(Math.max(0, 1 - (up / (ROUND.y + lift)) ** 2)) : 1 - 0.1 * (up / 0.6) ** 2;
  const sin = Math.max(-1, Math.min(1, x / ((ROUND.x + lift) * k)));
  return p(x, h, CENTRE.z + (ROUND.z + lift) * k * Math.sqrt(1 - sin * sin));
}

/** The shortest way over the round from one point to another, bowed aside by `bend`, `lifts` above it from start to end. */
function combed(from: Vector3, to: Vector3, bend: number, lifts: readonly number[]): Vector3[] {
  const [a, z] = [from, to].map((at) => at.clone().sub(CENTRE).divide(ROUND).normalize()) as [Vector3, Vector3];
  const across = new Vector3().crossVectors(a, z).normalize();
  const angle = a.angleTo(z);
  return lifts.map((lift, i) => {
    const t = i / (lifts.length - 1);
    const at = a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(z, Math.sin(t * angle)).divideScalar(Math.sin(angle));
    at.addScaledVector(across, bend * Math.sin(Math.PI * t)).normalize();
    return at.multiply(ROUND.clone().addScalar(lift)).add(CENTRE);
  });
}

/** The bun: its middle, its half width, and how it leans back and to her right, over which it looks. */
export const BUN = { at: p(-0.24, 0.825, -0.49), radius: 0.2, root: p(-0.14, 0.73, -0.35) } as const;
export const BUN_TILT = new Quaternion().setFromUnitVectors(p(0, 1, 0), p(-0.3, 0.42, -0.86).normalize());

/** A place on the bun: degrees round it and up from its waist, `r` its distance from the middle as a share of the radius. */
function w(lon: number, lat: number, r = 1): Vector3 {
  const [a, up] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
  const far = BUN.radius * r;
  return p(Math.cos(up) * Math.sin(a) * far, Math.sin(up) * far * 0.92, Math.cos(up) * Math.cos(a) * far).add(CENTRE);
}

/** Where the combed locks end, out of sight in the bun: on the far side of its foot, so that they come to it still broad. */
function foot(deg: number): Vector3 {
  const a = (deg * Math.PI) / 180;
  return p(Math.sin(a) * -0.05, 0, Math.cos(a) * -0.05).applyQuaternion(BUN_TILT).add(BUN.root);
}

/** Swept back from under the band to the bun. */
const TOP: readonly Strand[] = ([
  // from where, round the bun, bow, half width, how full
  [178, 178, 0.0, 0.12, 0.05], [148, 165, 0.02, 0.13, 0.07], [-142, -160, -0.03, 0.13, 0.07], [116, 135, 0.05, 0.14, 0.095], [-108, -120, -0.05, 0.14, 0.1],
  [84, 98, 0.1, 0.15, 0.1], [-76, -84, -0.1, 0.155, 0.105], [52, 60, 0.11, 0.15, 0.07], [-42, -46, -0.09, 0.15, 0.075], [22, 26, 0.08, 0.145, 0.03], [-12, -8, -0.02, 0.14, 0.022],
] as const).map(([deg, to, bend, half, full], i) => ({
  // It leaves the band at once in a bulge, and lies flat only on the crown and at the bun.
  path: combed(s(deg, bandAt((deg * Math.PI) / 180, 0.6).y, 0.03), foot(to), bend, [0, full, full + 0.012, full * 0.8, 0.02]),
  half, peak: 0.36, root: 0.8, thick: 0.3, plain: i < 3,
  // The two at the parting lie open, or their shade would part her hair with a black wedge.
  side: (i > 8 ? [1.1, 0.8] : [i % 2 ? 0.8 : 0.92, i % 2 ? 0.25 : 0.4]) as [number, number],
  shine: i > 3 ? 0.3 + (i % 3) * 0.05 : undefined,
}));

/** Below the band: full over the upper half of the ears, gathered behind to the knot, and up from the nape. */
const LOW: readonly Strand[] = [
  ...([1, -1] as const).flatMap((side): Strand[] => [
    // Under those that lie on it, from the ear down to the nape: the deepest layer, in shade.
    { path: [s(side * 112, 0.42, -0.02), s(side * 122, 0.38, 0.02), s(side * 138, 0.38, 0.03), s(side * 158, 0.42, 0.03)], half: 0.1, peak: 0.5, root: 0.4, side: [0.3, 0] },
    { path: [p(side * 0.187, 0.2, -0.16), p(side * 0.235, 0.27, -0.235), s(side * 140, 0.34, 0.015), s(side * 158, 0.42, 0.03)], half: 0.085, peak: 0.5, root: 0.2, side: [0.5, 0.1] },
    { path: [s(side * 108, 0.45, 0.0), s(side * 120, 0.4, 0.05), s(side * 134, 0.38, 0.065), s(side * 150, 0.39, 0.055), s(side * 168, 0.43, 0.03)],
      half: 0.1, peak: 0.45, root: 0.4, side: [0.75, 0.25] },
    { path: [p(side * 0.335, 0.55, 0.07), p(side * 0.402, 0.5, -0.02), p(side * 0.43, 0.46, -0.12), s(side * 118, 0.44, 0.095), s(side * 138, 0.43, 0.07), s(side * 156, 0.45, 0.035)],
      half: 0.1, peak: 0.36, root: 0.12, side: [0.95, 0.35], shine: 0.3 },
  ]),
  { path: [p(0.105, 0.08, -0.265), p(0.125, 0.2, -0.345), s(163, 0.32, 0.02), s(171, 0.42, 0.03)], half: 0.095, peak: 0.5, root: 0.3, side: [0.8, 0.3] },
  { path: [p(-0.09, 0.07, -0.27), p(-0.105, 0.2, -0.355), s(-168, 0.32, 0.022), s(-176, 0.42, 0.032)], half: 0.1, peak: 0.5, root: 0.3, side: [0.8, 0.3] },
];

/** Ends too short for the knot, that flick outward behind the ears: no two alike. */
const FLICKS: readonly Strand[] = ([
  { path: [s(108, 0.5, 0.06), p(0.42, 0.38, -0.2), p(0.435, 0.27, -0.23), p(0.475, 0.19, -0.23), p(0.55, 0.16, -0.21)], half: 0.055, side: [0.75, 0.25] },
  { path: [s(122, 0.42, 0.04), p(0.36, 0.24, -0.27), p(0.37, 0.12, -0.28), p(0.42, 0.03, -0.27)], half: 0.045, side: [0.6, 0.1] },
  { path: [s(-110, 0.5, 0.06), p(-0.42, 0.36, -0.21), p(-0.425, 0.23, -0.24), p(-0.46, 0.13, -0.24), p(-0.54, 0.09, -0.22)], half: 0.06, side: [0.75, 0.25] },
  { path: [s(-126, 0.4, 0.03), p(-0.33, 0.2, -0.29), p(-0.335, 0.08, -0.3), p(-0.39, -0.01, -0.29)], half: 0.045, side: [0.6, 0.1] },
] as readonly Strand[]).map((lock) => ({ peak: 0.4, root: 0.45, ...lock }));

/** Where a lock of the fringe comes up out of the combed hair, about the parting a little to her right: sunk in it, each at its own place. */
const from = (x: number, h: number): Vector3 => f(x, h, -0.02);
const FRONT: readonly Strand[] = ([
  // To her left, behind the great one: down to the end of the brow.
  { path: [from(0.03, 0.9), f(0.11, 0.86, 0.045), f(0.24, 0.765, 0.105), f(0.32, 0.67, 0.115), p(0.385, 0.57, 0.15)], half: 0.07, side: [0.7, 0.2] },
  // The great sweep to her left, over the band.
  { path: [from(-0.06, 0.93), f(0.0, 0.885, 0.045), f(0.115, 0.79, 0.11), f(0.205, 0.67, 0.12), f(0.225, 0.525, 0.09)], half: 0.112, side: [0.95, 0.45], shine: 0.42 },
  // To her right only one, thrown back over the temple: her forehead is free there.
  { path: [from(-0.09, 0.93), f(-0.145, 0.885, 0.045), f(-0.25, 0.79, 0.105), f(-0.335, 0.685, 0.13), p(-0.43, 0.59, 0.13), p(-0.52, 0.575, 0.06)], half: 0.1, side: [0.95, 0.5], shine: 0.4 },
  // One that has fallen the other way across the forehead.
  { path: [from(-0.01, 0.92), f(-0.02, 0.87, 0.06), f(-0.055, 0.775, 0.125), f(-0.08, 0.67, 0.125), f(-0.055, 0.56, 0.1)], half: 0.04, side: [0.75, 0.2] },
] as readonly Strand[]).map((lock) => ({ peak: 0.48, root: 0.12, front: true, thick: 0.3, ...lock }));

/** The two before the ears: they start behind the temple, leave the cheek free and curve outward, her left one short. They end where the last bone does. */
export const SIDES = {
  right: [p(-0.335, 0.6, 0.07), p(-0.375, 0.48, 0.03), p(-0.385, 0.33, 0.005), p(-0.4, 0.19, 0.01), p(-0.445, 0.07, 0.03), p(-0.53, 0.02, 0.04)],
  left: [p(0.335, 0.59, 0.07), p(0.378, 0.5, 0.03), p(0.39, 0.4, 0.005), p(0.402, 0.31, 0.005), p(0.44, 0.225, 0.02), p(0.52, 0.19, 0.03)],
} as const;
const SIDE: readonly Strand[] = [
  { path: SIDES.right, half: 0.05, peak: 0.4, root: 0.25, facing: p(-0.9, 0.05, 0.43), round: 0.6, side: [0.85, 0.2], shine: 0.4, hangs: 'right' },
  { path: SIDES.left, half: 0.046, peak: 0.4, root: 0.25, facing: p(0.9, 0.05, 0.43), round: 0.6, side: [0.85, 0.2], shine: 0.4, hangs: 'left' },
];

/** Short loose ends under the bun, below the band. */
const NAPE: readonly Strand[] = [
  { path: [s(178, 0.32, 0.012), p(0.02, 0.18, -0.365), p(0.03, 0.05, -0.345), p(0.05, -0.05, -0.355)], half: 0.07, peak: 0.45, root: 0.6, side: [0.5, 0] },
  { path: [s(168, 0.3, 0.02), s(170, 0.17, 0.04), p(0.085, 0.05, -0.405), p(0.12, -0.03, -0.43)], half: 0.045, peak: 0.4, root: 0.4, side: [0.6, 0.1] },
  { path: [s(-172, 0.28, 0.02), s(-171, 0.15, 0.035), p(-0.03, 0.035, -0.39), p(-0.01, -0.065, -0.4)], half: 0.05, peak: 0.4, root: 0.4, side: [0.6, 0.1] },
  { path: [s(-150, 0.27, 0.01), s(-149, 0.15, 0.025), p(-0.2, 0.05, -0.345), p(-0.265, 0.0, -0.36)], half: 0.045, peak: 0.4, root: 0.4, side: [0.6, 0.1] },
];

/** The bun: thick strands that climb round it from foot to crown, each at its own slope, over and under each other. */
const wound = (from: number, by: number, lats: readonly number[], half: number, more: Partial<Strand> = {}): Strand => ({
  path: lats.map((lat, i) => w(from + (by * i) / (lats.length - 1), lat, i === 0 ? 0.86 : i < lats.length - 1 ? 1 : lat > 56 ? 0.85 : 1.03)),
  half, peak: 0.45, root: 0.3, thick: 0.6, side: [0.75, 0.35], bun: true, ...more,
});
const COILS: readonly Strand[] = [
  // Four that climb round it, two higher up, and the last two over its crown.
  wound(-20, 235, [-34, -24, -8, 10, 26, 36], 0.087, { shine: 0.45 }),
  wound(75, 225, [-32, -20, -4, 14, 34, 46], 0.090),
  wound(160, 240, [-34, -24, -10, 6, 28, 40], 0.087, { shine: 0.5 }),
  wound(250, 220, [-32, -18, 0, 20, 40, 52], 0.090),
  wound(30, 220, [6, 24, 42, 56, 68], 0.077, { shine: 0.35 }),
  wound(215, 210, [10, 30, 50, 64, 76], 0.077),
  { path: [w(-98, 30, 0.96), w(-88, 54, 1.03), w(-20, 84, 1.08), w(105, 66, 1.05), w(128, 42, 1), w(150, 22, 0.94)],
    half: 0.094, peak: 0.4, root: 0.9, thick: 0.62, side: [0.72, 0.2], shine: 0.4, bun: true },
  { path: [w(35, 34, 0.96), w(48, 56, 1.03), w(100, 78, 1.06), w(196, 64, 1.05), w(214, 42, 1.01), w(228, 24, 0.95)],
    half: 0.088, peak: 0.45, root: 0.5, thick: 0.62, side: [0.7, 0.25], bun: true },
];
/** Ends that have come out of it. */
const LOOSENED: readonly Strand[] = [
  { path: [w(150, 12), w(190, 26, 1.03), w(224, 33, 1.17), w(248, 36, 1.4)], half: 0.048, peak: 0.4, root: 0.5, thick: 0.5, side: [0.6, 0.1], bun: true },
  { path: [w(20, 18), w(60, 24, 1.05), w(92, 26, 1.15), w(116, 30, 1.32)], half: 0.05, peak: 0.4, root: 0.5, thick: 0.5, side: [0.6, 0.1], bun: true },
  { path: [w(200, -8), w(238, 0, 1.06), w(268, 4, 1.2), w(290, 16, 1.42)], half: 0.044, peak: 0.4, root: 0.5, thick: 0.5, side: [0.6, 0.1], bun: true },
  { path: [w(-62, 26), w(-32, 34, 1.04), w(-4, 34, 1.1), w(22, 28, 1.2)], half: 0.05, peak: 0.4, root: 0.5, thick: 0.5, side: [0.6, 0.1], bun: true },
  { path: [w(118, -4), w(150, 4, 1.06), w(174, 6, 1.2), w(194, 0, 1.38)], half: 0.05, peak: 0.4, root: 0.5, thick: 0.5, side: [0.6, 0.1], bun: true },
];

const LOOSE: readonly Strand[] = ([
  { path: [s(-48, 0.86, 0.0), p(-0.3, 0.97, 0.12), p(-0.4, 0.95, 0.12), p(-0.46, 0.86, 0.11)] },
  { path: [s(96, 0.8, 0.03), p(0.43, 0.8, -0.12), p(0.53, 0.7, -0.15), p(0.545, 0.6, -0.16)] },
  { path: [s(124, 0.42, 0.04), p(0.31, 0.25, -0.25), p(0.3, 0.12, -0.25), p(0.35, 0.0, -0.23)] },
  { path: [s(152, 0.26, 0.02), p(0.2, 0.1, -0.35), p(0.255, -0.01, -0.37)] },
  { path: [w(60, 60), w(80, 74, 1.2), w(150, 78, 1.4)], bun: true },
  { path: [w(-110, 20), w(-85, 26, 1.2), w(-66, 38, 1.44)], bun: true },
] as const).map((one) => ({ ...one, half: 0.016, peak: 0.35, root: 0.5, thin: true }));

const plain = (locks: readonly Strand[]): Strand[] => locks.map((lock) => ({ ...lock, plain: true }));

export const LOCKS: readonly Strand[] = [...plain(LOW), ...TOP, ...plain(FLICKS), ...COILS, ...plain(LOOSENED), ...plain(NAPE), ...SIDE, ...FRONT, ...LOOSE];

/** The rings along a lock, where it hangs on her. */
export function ringsOf(lock: Strand, count: number): Frame[] {
  const frames = framesOf(lock, count);
  if (!lock.bun) return frames;
  return frames.map(({ t, at, along, out, across }) => ({
    t, at: at.sub(CENTRE).applyQuaternion(BUN_TILT).add(BUN.at),
    along: along.applyQuaternion(BUN_TILT), out: out.applyQuaternion(BUN_TILT), across: across.applyQuaternion(BUN_TILT),
  }));
}

/** The shade of the band and of the locks before it, as they really hang: a little lower than they are. */
export function browShade(g: CanvasRenderingContext2D, colour: string): void {
  g.save();
  g.fillStyle = colour;
  for (const lock of LOCKS) {
    if (!lock.front) continue;
    const frames = framesOf(lock, 14);
    const edge = (side: 1 | -1): Point[] => frames.map(({ t, at, across }): Point => {
      // The shade runs out with the lock, or it would end in a blot under its tip.
      const rest = Math.min(1, (1 - t) * 2.5);
      const wide = (widthAt(lock, t) + 0.008 * rest) * side;
      return [px(at.x + across.x * wide + 0.005), py(at.y + across.y * wide - 0.014 * rest)];
    });
    g.beginPath();
    [...edge(1), ...edge(-1).reverse()].forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
    g.fill();
  }
  g.beginPath();
  g.moveTo(px(-0.4), 0);
  for (let i = 0; i <= 24; i++) {
    const at = bandAt(lerp(-1.5, 1.5, i / 24), -1.18);
    g.lineTo(px(at.x), py(at.y - 0.014));
  }
  g.lineTo(px(0.4), 0);
  g.closePath();
  g.fill();
  g.restore();
}
