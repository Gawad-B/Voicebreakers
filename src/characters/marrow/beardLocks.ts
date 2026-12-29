/**
 * Every lock of his beard, his moustache and his brows as a line through the air, in shares of the head like
 * `headShape.ts`: x toward his left, h up from the chin, z forward. The rings along a lock are those of Tamsin's hair.
 */
import { Vector3 } from 'three';
import type { Lock } from '../voss/hairLocks';
import { faceAt, skull } from './headShape';

export interface Strand extends Omit<Lock, 'swing' | 'loose' | 'layer' | 'front' | 'clear'> {
  /** Lies under the others: the darker white, all in shade but for its tip. */
  low?: boolean;
  /** Runs into its neighbours: no edge and no strands are drawn on it. */
  plain?: boolean;
  /** Thickness in the middle, as a share of half its width. */
  thick?: number;
  /** Rings along it, where it needs fewer. */
  steps?: number;
}

/** Below this the beard lies before his breast: there it is this much shorter than it is drawn here, and slopes forward with the breast. */
const LIES = -0.12;
const SHORTER = 0.62;
const SLOPE = 0.48;
const p = (x: number, h: number, z: number): Vector3 => {
  const below = Math.min(0, h - LIES) * SHORTER;
  return new Vector3(x, h - Math.min(0, h - LIES) + below, z - below * SLOPE);
};
const mirrored = (path: readonly Vector3[]): Vector3[] => path.map((q) => p(-q.x, q.y, q.z));

/** Under the jaw and behind the others, down before the throat: what is seen between them. */
const LOW: readonly Strand[] = ([
  { path: [p(0.32, 0.14, 0.06), p(0.325, -0.02, 0.08), p(0.305, -0.1, 0.12), p(0.325, -0.17, 0.14)], half: 0.1 },
  { path: [p(-0.32, 0.14, 0.06), p(-0.325, -0.04, 0.08), p(-0.305, -0.11, 0.12), p(-0.325, -0.18, 0.14)], half: 0.1 },
  { path: [p(0.19, 0.0, 0.24), p(0.205, -0.13, 0.31), p(0.185, -0.2, 0.38), p(0.215, -0.28, 0.42)], half: 0.095 },
  { path: [p(-0.19, 0.0, 0.24), p(-0.2, -0.13, 0.31), p(-0.17, -0.2, 0.38), p(-0.2, -0.28, 0.42)], half: 0.095 },
  { path: [p(0.0, -0.02, 0.29), p(-0.01, -0.16, 0.37), p(-0.03, -0.29, 0.44), p(-0.08, -0.38, 0.5)], half: 0.1 },
] as const).map((lock) => ({ ...lock, peak: 0.4, root: 0.2, low: true, shaded: 0.55, side: [0.4, 0.1] as const, steps: 9 }));

/** Where a lock begins: under the hair that lies on the jaw, so that no root shows. */
const root = (deg: number, h: number): Vector3 => skull(h, (deg * Math.PI) / 180, -0.004);

/**
 * The great ones, from the sideburns round the jaw to the longest under the chin. Each comes out of the hair on the cheek,
 * swells over its neighbour and turns its tip outward.
 */
const GREAT: readonly Strand[] = ([
  // His left.
  { path: [root(97, 0.47), p(0.374, 0.33, -0.03), p(0.398, 0.17, 0.005), p(0.388, 0.01, 0.04), p(0.43, -0.12, 0.03)], half: 0.074, side: [0.8, 0.2] },
  { path: [root(85, 0.475), p(0.374, 0.33, 0.055), p(0.394, 0.2, 0.075), p(0.396, 0.07, 0.1), p(0.412, -0.05, 0.115), p(0.476, -0.12, 0.1)], half: 0.078, side: [0.9, 0.3], shine: 0.42 },
  { path: [root(70, 0.255), p(0.366, 0.15, 0.165), p(0.386, 0.0, 0.19), p(0.366, -0.12, 0.225), p(0.42, -0.21, 0.235)], half: 0.1, side: [0.85, 0.25] },
  { path: [root(57, 0.16), p(0.32, 0.055, 0.275), p(0.335, -0.09, 0.31), p(0.3, -0.17, 0.43), p(0.345, -0.22, 0.51)], half: 0.108, side: [0.85, 0.3], shine: 0.38 },
  { path: [root(43, 0.085), p(0.232, -0.02, 0.37), p(0.24, -0.17, 0.44), p(0.188, -0.33, 0.46), p(0.24, -0.46, 0.525)], half: 0.12, side: [0.85, 0.25], shine: 0.34 },
  // His right: not the mirror of it.
  { path: [root(-97, 0.47), p(-0.374, 0.32, -0.03), p(-0.398, 0.15, 0.005), p(-0.388, -0.02, 0.045), p(-0.435, -0.16, 0.035)], half: 0.074, side: [0.8, 0.2] },
  { path: [root(-85, 0.465), p(-0.374, 0.31, 0.055), p(-0.394, 0.17, 0.075), p(-0.394, 0.04, 0.1), p(-0.408, -0.09, 0.12), p(-0.47, -0.17, 0.11)], half: 0.08, side: [0.9, 0.35], shine: 0.4 },
  { path: [root(-70, 0.245), p(-0.366, 0.13, 0.165), p(-0.384, -0.03, 0.195), p(-0.355, -0.14, 0.235), p(-0.41, -0.24, 0.245)], half: 0.103, side: [0.9, 0.35] },
  { path: [root(-56, 0.15), p(-0.314, 0.035, 0.28), p(-0.325, -0.12, 0.32), p(-0.285, -0.175, 0.45), p(-0.32, -0.235, 0.525)], half: 0.11, side: [0.9, 0.35], shine: 0.36 },
  { path: [root(-41, 0.08), p(-0.222, -0.035, 0.375), p(-0.225, -0.2, 0.45), p(-0.153, -0.38, 0.475), p(-0.178, -0.52, 0.54)], half: 0.124, side: [0.9, 0.3] },
  // The longest, under the chin.
  { path: [p(0.075, -0.0, 0.345), p(0.11, -0.07, 0.43), p(0.108, -0.25, 0.485), p(0.037, -0.42, 0.52), p(0.074, -0.57, 0.59)], half: 0.124, side: [0.85, 0.25], shine: 0.32 },
] as readonly Strand[]).map((lock) => ({ peak: 0.44, root: 0.4, ...lock }));

/** Before those: from beside the mouth inward, and the small one under the lower lip. */
const FRONT: readonly Strand[] = ([
  { path: [p(-0.065, -0.005, 0.35), p(-0.1, -0.06, 0.44), p(-0.093, -0.2, 0.495), p(-0.03, -0.37, 0.525), p(-0.078, -0.52, 0.575)], half: 0.096, side: [0.85, 0.3], shine: 0.36 },
  { path: [p(0.152, 0.045, 0.29), p(0.178, -0.035, 0.398), p(0.168, -0.16, 0.455), p(0.107, -0.27, 0.485), p(0.133, -0.36, 0.52)], half: 0.07, side: [0.8, 0.2] },
  { path: [p(0.004, -0.0, 0.36), p(0.015, -0.055, 0.44), p(0.01, -0.14, 0.485), p(-0.03, -0.26, 0.51)], half: 0.062, side: [0.8, 0.2], steps: 10 },
] as readonly Strand[]).map((lock) => ({ peak: 0.4, root: 0.4, ...lock }));

/** Two swept locks from under the nose, that turn up a little at the ends. */
const LIP: readonly Vector3[] = [faceAt(0.0, 0.203, 0.004), faceAt(0.045, 0.203, 0.04), faceAt(0.11, 0.187, 0.05), faceAt(0.175, 0.146, 0.05), p(0.232, 0.095, 0.305), p(0.292, 0.085, 0.285)];
const MOUSTACHE: readonly Strand[] = [
  { path: LIP, half: 0.043, peak: 0.42, root: 0.4, facing: p(0.25, 0.25, 0.94), side: [0.5, 0.25], thick: 0.6, round: 0.4, steps: 13 },
  { path: mirrored(LIP), half: 0.043, peak: 0.42, root: 0.4, facing: p(-0.25, 0.25, 0.94), side: [0.6, 0.35], thick: 0.6, round: 0.4, steps: 13 },
];

interface Tuft { path: readonly (readonly [x: number, h: number, off: number])[]; half: number }
/** One brow: four tufts out of one root along the ridge, that stand off it and part toward their tips. The lowest arches and hangs over the eye's corner. */
const BROW: readonly Tuft[] = [
  { path: [[0.05, 0.484, -0.006], [0.082, 0.52, 0.022], [0.15, 0.566, 0.05]], half: 0.026 },
  { path: [[0.078, 0.488, -0.004], [0.15, 0.526, 0.036], [0.262, 0.553, 0.06]], half: 0.029 },
  { path: [[0.12, 0.486, -0.004], [0.225, 0.51, 0.038], [0.336, 0.502, 0.054]], half: 0.027 },
  { path: [[0.042, 0.47, 0], [0.12, 0.5, 0.034], [0.22, 0.488, 0.042], [0.318, 0.415, 0.03]], half: 0.031 },
];
const BROWS: readonly Strand[] = ([1, -1] as const).flatMap((side) => BROW.map(({ path, half }): Strand => ({
  path: path.map(([x, h, off]) => faceAt(side * x, h, off)),
  half, plain: true, peak: 0.32, root: 0.4, facing: p(side * 0.35, 0.3, 0.9), thick: 0.6, round: 0.35, side: side > 0 ? [0.75, 0.5] : [0.8, 0.5], steps: path.length > 3 ? 10 : 7,
})));

/** A few single hairs that have come loose. */
const LOOSE: readonly Strand[] = ([
  [p(0.36, 0.24, 0.05), p(0.41, 0.1, 0.07), p(0.44, 0.03, 0.06)],
  [p(-0.35, 0.12, 0.1), p(-0.395, -0.03, 0.12), p(-0.43, -0.08, 0.11)],
  [p(0.27, -0.11, 0.33), p(0.28, -0.19, 0.43), p(0.31, -0.24, 0.49)],
  [p(-0.2, -0.28, 0.36), p(-0.19, -0.42, 0.45), p(-0.215, -0.52, 0.51)],
] as const).map((path) => ({ path, half: 0.012, peak: 0.35, root: 0.5, thin: true, steps: 7 }));

export const BEARD: readonly Strand[] = [...LOW, ...GREAT, ...FRONT, ...LOOSE];
export const FACE_HAIR: readonly Strand[] = [...MOUSTACHE, ...BROWS];
