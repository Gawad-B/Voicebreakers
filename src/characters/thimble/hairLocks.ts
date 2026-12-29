/**
 * Every lock of her hair as a line through the air, in shares of the head like `headShape.ts`: x toward her left, h up
 * from the chin, z forward. A bob she cut herself: each lock stays broad to its end and is cut off there, aslant.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { px, py } from '../faceTexture';
import type { Point } from '../faceTexture';
import { CENTRE, framesOf } from '../voss/hairLocks';
import type { Lock } from '../voss/hairLocks';

export type Swing = 'left' | 'right' | 'tuft';

export interface Strand extends Omit<Lock, 'swing' | 'loose' | 'clear'> {
  swing?: Swing;
  /** Width at the cut end as a share of the greatest; 0 is a point. */
  end?: number;
  /** How far the cut runs aslant: its left edge that much further down than its right one, as a share of the width. */
  slant?: number;
  /** Whitened with chalk. */
  chalk?: boolean;
  /** Hardly seen by itself: built of fewer corners. */
  plain?: boolean;
}

const p = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);

/** The round of the hair: half its width, height above its middle and depth. */
const ROUND = new Vector3(0.345, 0.422, 0.4);

/** How far that round has drawn in at a height; below its middle it hangs straight. */
function drawnIn(h: number, lift: number): number {
  const up = h - CENTRE.y;
  return up > 0 ? Math.sqrt(Math.max(0, 1 - (up / (ROUND.y + lift)) ** 2)) : 1 - 0.1 * (up / 0.6) ** 2;
}

/** A point on that round, `lift` further out, `deg` from her front toward her left. */
export function s(deg: number, h: number, lift = 0): Vector3 {
  const a = (deg * Math.PI) / 180;
  const k = drawnIn(h, lift);
  return p((ROUND.x + lift) * k * Math.sin(a), h, CENTRE.z + (ROUND.z + lift) * k * Math.cos(a));
}

/** The same for a point seen from the front at `x`. */
function f(x: number, h: number, lift = 0): Vector3 {
  const k = drawnIn(h, lift);
  const sin = Math.max(-1, Math.min(1, x / ((ROUND.x + lift) * k)));
  return p(x, h, CENTRE.z + (ROUND.z + lift) * k * Math.sqrt(1 - sin * sin));
}

/** The whorl at the back of the crown that everything falls from. */
const whorl = (deg: number): Vector3 => {
  const a = (deg * Math.PI) / 180;
  return p(-0.02 + 0.05 * Math.sin(a), 0.985, -0.13 + 0.05 * Math.cos(a));
};

/** Over the crown: a point seen from above at `x` and `z`. */
function t(x: number, z: number, lift = 0): Vector3 {
  const flat = (x / (ROUND.x + lift)) ** 2 + ((z - CENTRE.z) / (ROUND.z + lift)) ** 2;
  return p(x, CENTRE.y + (ROUND.y + lift) * Math.sqrt(Math.max(0, 1 - flat)), z);
}

/** Where the two side locks hang: the long one to the corner of her jaw, the short one to the lobe of her ear. */
export const LEFT = [whorl(80), s(74, 0.93, 0.07), s(90, 0.76, 0.11), s(101, 0.54, 0.115), s(103, 0.31, 0.1), s(98, 0.085, 0.075)] as const;
export const RIGHT = [whorl(-80), s(-74, 0.94, 0.085), s(-90, 0.78, 0.12), s(-101, 0.62, 0.125), s(-103, 0.46, 0.115), s(-98, 0.315, 0.095)] as const;

/** The mass of the bob, round from side to side over the back. */
const BOB: readonly Strand[] = ([
  { path: LEFT, half: 0.115, side: [1, 0.6], shine: 0.4, slant: 0.4, swing: 'left' },
  { path: RIGHT, half: 0.115, side: [0.95, 0.4], shine: 0.42, slant: 0.35, swing: 'right' },
  { path: [whorl(110), s(104, 0.92, 0.09), s(114, 0.72, 0.13), s(124, 0.48, 0.135), s(124, 0.24, 0.105), s(118, 0.055, 0.055)], half: 0.15, side: [0.95, 0.5], shine: 0.36, slant: -0.3 },
  { path: [whorl(140), s(130, 0.92, 0.09), s(138, 0.72, 0.13), s(148, 0.48, 0.13), s(150, 0.26, 0.09), s(144, 0.085, 0.03)], half: 0.15, side: [0.75, 0.2], shine: 0.4, slant: 0.3 },
  { path: [whorl(180), s(158, 0.92, 0.09), s(163, 0.72, 0.13), s(174, 0.48, 0.13), s(178, 0.29, 0.085), s(170, 0.12, 0.02)], half: 0.175, side: [1, 0.55], shine: 0.35, slant: -0.3 },
  { path: [whorl(-145), s(-165, 0.92, 0.09), s(-160, 0.72, 0.13), s(-150, 0.5, 0.13), s(-147, 0.34, 0.095), s(-155, 0.18, 0.04)], half: 0.16, side: [0.95, 0.45], shine: 0.41, slant: 0.35 },
  { path: [whorl(-110), s(-125, 0.92, 0.09), s(-124, 0.73, 0.13), s(-123, 0.55, 0.135), s(-124, 0.4, 0.115), s(-131, 0.255, 0.075)], half: 0.145, side: [0.85, 0.3], shine: 0.37, slant: -0.25 },
] as readonly Strand[]).map((lock) => ({ peak: 0.5, root: 0.35, end: 0.6, ...lock }));

/** Under and between those: ends that stick out below, each its own way. */
const BETWEEN: readonly Strand[] = ([
  { path: [s(108, 0.62, 0.05), s(112, 0.4, 0.085), s(112, 0.18, 0.07), s(107, 0.02, 0.065)], half: 0.085, slant: 0.4 },
  { path: [s(131, 0.6, 0.05), s(135, 0.4, 0.075), s(135, 0.19, 0.05), s(130, 0.03, 0.05)], half: 0.085, slant: -0.4 },
  { path: [s(-172, 0.6, 0.05), s(-171, 0.42, 0.065), s(-169, 0.25, 0.035), s(-162, 0.09, 0.02)], half: 0.085, slant: 0.4 },
  { path: [s(-136, 0.6, 0.05), s(-135, 0.46, 0.08), s(-136, 0.32, 0.06), s(-142, 0.17, 0.05)], half: 0.085, slant: -0.4 },
  { path: [s(-112, 0.68, 0.05), s(-115, 0.53, 0.085), s(-116, 0.4, 0.09), s(-113, 0.265, 0.1)], half: 0.075, slant: 0.3 },
] as readonly Strand[]).map((lock) => ({ peak: 0.45, root: 0.6, end: 0.5, shaded: 0.45, side: [0.5, 0.1] as const, plain: true, ...lock }));

/** Shorter ones laid over the crown, that lift off the mass below at their ends. */
const TOP: readonly Strand[] = ([
  { path: [t(-0.03, -0.12, 0.0), t(0.1, -0.03, 0.045), s(62, 0.88, 0.115), s(82, 0.71, 0.145), s(94, 0.52, 0.145)], half: 0.15, slant: 0.5, shine: 0.45 },
  { path: [t(0.0, -0.15, 0.0), t(0.09, -0.19, 0.045), s(118, 0.87, 0.125), s(133, 0.68, 0.17), s(136, 0.46, 0.165)], half: 0.155, slant: -0.4, shine: 0.4 },
  { path: [t(-0.02, -0.17, 0.0), t(-0.03, -0.27, 0.05), s(-172, 0.85, 0.125), s(-161, 0.68, 0.165), s(-158, 0.5, 0.155)], half: 0.155, slant: 0.4, shine: 0.42 },
  { path: [t(-0.05, -0.13, 0.0), t(-0.16, -0.1, 0.05), s(-92, 0.87, 0.125), s(-104, 0.71, 0.17), s(-112, 0.55, 0.17)], half: 0.15, slant: -0.4, shine: 0.38 },
] as readonly Strand[]).map((lock) => ({ peak: 0.48, root: 0.45, end: 0.42, side: [0.95, 0.45] as const, ...lock }));

/** The crooked fringe, combed forward from the crown: cut lower toward her left, with a gap on either side of the chalked lock. */
const FRINGE: readonly Strand[] = ([
  { path: [t(-0.17, 0.05, 0.03), f(-0.31, 0.84, 0.055), f(-0.365, 0.73, 0.07), p(-0.396, 0.63, 0.05), p(-0.39, 0.53, 0.03)], half: 0.07, slant: -0.4 },
  { path: [t(-0.09, -0.03, 0.03), t(-0.14, 0.1, 0.06), f(-0.22, 0.83, 0.06), f(-0.268, 0.68, 0.055), f(-0.262, 0.535, 0.03)], half: 0.092, slant: -0.35, shine: 0.5 },
  { path: [t(-0.05, -0.04, 0.03), t(-0.06, 0.13, 0.065), f(-0.095, 0.82, 0.07), f(-0.125, 0.69, 0.05), f(-0.108, 0.575, 0.025)], half: 0.078, slant: 0.45, shine: 0.45 },
  { path: [t(0.0, -0.1, 0.0), t(0.015, 0.1, 0.075), f(0.05, 0.84, 0.085), f(0.08, 0.7, 0.065), f(0.052, 0.555, 0.04)], half: 0.072, slant: 0.4, shine: 0.45, chalk: true },
  { path: [t(0.05, -0.05, 0.03), t(0.11, 0.1, 0.06), f(0.195, 0.84, 0.065), f(0.262, 0.68, 0.055), f(0.262, 0.553, 0.035)], half: 0.1, slant: 0.4, shine: 0.5 },
  { path: [t(0.14, 0.03, 0.03), f(0.3, 0.84, 0.055), f(0.36, 0.72, 0.07), p(0.398, 0.61, 0.05), p(0.392, 0.485, 0.03)], half: 0.072, slant: 0.4 },
] as readonly Strand[]).map((lock) => ({ peak: 0.55, root: 0.45, end: 0.58, side: [0.95, 0.5] as const, front: true, ...lock }));

const UP = p(-0.1, 0.35, 0.93);
/** What will not lie down at the crown: a long lock that rises and tips over, a short one that stands up, and one behind that goes the other way. */
export const TUFT = [p(0.03, 0.93, -0.06), p(0.005, 0.985, -0.07), p(-0.04, 1.035, -0.08), p(-0.1, 1.062, -0.09), p(-0.185, 1.087, -0.1)] as const;
const LOOSE: readonly Strand[] = ([
  { path: TUFT, half: 0.042, facing: UP, end: 0.12, slant: 0.4, swing: 'tuft' },
  { path: [p(0.04, 0.93, -0.08), p(0.045, 0.99, -0.09), p(0.03, 1.04, -0.1), p(0.04, 1.075, -0.11)], half: 0.034, facing: UP, end: 0.2, slant: -0.4, swing: 'tuft' },
  { path: [p(0.04, 0.94, -0.13), p(0.075, 0.99, -0.16), p(0.115, 1.015, -0.2), p(0.165, 1.035, -0.25)], half: 0.036, facing: UP, end: 0.15, swing: 'tuft' },
  // Chalk that has come off on what lies beside the whitened lock.
  { path: [f(0.125, 0.86, 0.1), f(0.17, 0.76, 0.1), f(0.187, 0.665, 0.09)], half: 0.011, chalk: true },
  { path: [f(0.165, 0.85, 0.1), f(0.21, 0.77, 0.1), f(0.228, 0.71, 0.095)], half: 0.008, chalk: true },
] as readonly Strand[]).map((lock) => ({ peak: 0.4, root: 0.7, thin: true, ...lock }));

/** All in shade under them, from temple to temple round the back: it closes every gap. Short on her right as the rest. */
const UNDER: readonly Strand[] = [106, 117, 130, 146, 163, 181, 200, 217, 232, 245, 256].map((deg, i) => ({
  path: [s(deg, 0.84, 0.0), s(deg, 0.6, 0.04), s(deg, 0.38, 0.035), s(deg + (i % 2 ? 4 : -4), deg < 190 ? 0.15 : deg < 235 ? 0.26 : 0.4, 0)],
  half: 0.1, peak: 0.45, root: 0.9, end: 0.6, layer: 'under' as const, plain: true,
}));

export const LOCKS: readonly Strand[] = [...UNDER, ...BETWEEN, ...BOB, ...TOP, ...FRINGE, ...LOOSE];

/** Half the width at `t` of the way to the end. */
export function widthAt(lock: Strand, t: number): number {
  const peak = lock.peak ?? 0.45;
  if (t < peak) return lock.half * lerp(lock.root ?? 0.45, 1, smoothstep(t / peak));
  const on = (t - peak) / (1 - peak);
  return lock.half * (1 - (1 - (lock.end ?? 0)) * on ** 1.8);
}

/** How far down along the lock its cut moves a place `c` across it, -1 to 1 toward her left when she is seen from the front. */
export const cutAt = (lock: Strand, t: number, c: number): number => (lock.slant ?? 0) * c * lock.half * smoothstep(clamp01((t - 0.6) / 0.4));

/** The shade of the fringe on her forehead, as it really hangs: a little lower than it is. */
export function browShade(g: CanvasRenderingContext2D, colour: string): void {
  g.save();
  g.fillStyle = colour;
  for (const lock of LOCKS) {
    if (!lock.front) continue;
    const frames = framesOf(lock, 14).filter(({ at }) => at.z > 0.13);
    if (frames.length < 2) continue;
    const edge = (side: 1 | -1): Point[] => frames.map(({ t, at, along, across }): Point => {
      const wide = (widthAt(lock, t) + 0.006) * side;
      const down = cutAt(lock, t, side);
      return [px(at.x + across.x * wide + along.x * down + 0.005), py(at.y + across.y * wide + along.y * down - 0.016)];
    });
    g.beginPath();
    [...edge(1), ...edge(-1).reverse()].forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
    g.fill();
  }
  // Above the hairline nothing but hair is seen, and right below it lies its own shade.
  g.fillRect(0, 0, 2 * px(0), py(0.672));
  g.restore();
}
