import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';

/** 1.78 m: lean and upright, a long neck and long legs. */
export const PROPORTIONS: Proportions = {
  hips: [0, 0.98, 0], spine1: [0, 1.065, 0], spine2: [0, 1.155, 0], spine3: [0, 1.255, 0], neck: [0, 1.405, -0.012], head: [0, 1.548, -0.006],
  shoulder: [0.028, 1.36, 0], upperArm: [0.165, 1.37, 0], foreArm: [0.442, 1.37, 0], hand: [0.698, 1.37, 0],
  thigh: [0.082, 0.98, 0], shin: [0.088, 0.535, 0.005], foot: [0.092, 0.085, -0.01], toe: [0.094, 0.032, 0.11],
  handScale: 0.98,
};
/** A long narrow face, with a long nose of their own. */
export const HEAD: HeadDims = { height: 0.262, chinY: 1.497, round: 0.88, scale: 1.08, jaw: 0.95, chin: 1.02, square: 0.25, ownFeatures: true };

export const TRUNK: readonly Section[] = [
  [0.92, 0.08, 0.062, 0], [0.975, 0.122, 0.09, -0.003], [1.03, 0.11, 0.082, 0], [1.09, 0.096, 0.073, 0.002], [1.15, 0.102, 0.077, 0.006],
  [1.23, 0.124, 0.09, 0.01], [1.31, 0.142, 0.09, 0.006], [1.365, 0.15, 0.077, 0], [1.392, 0.124, 0.064, -0.004], [1.418, 0.062, 0.052, -0.01],
];
const HEIGHTS = TRUNK.map((s) => s[0]);
const WIDTHS = TRUNK.map((s) => s[1]);
const DEPTHS = TRUNK.map((s) => s[2]);
const FORWARD = TRUNK.map((s) => s[3]);
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / 2.3);

export const FRONT = -Math.PI / 2;
export const BACK = Math.PI / 2;

/** A point `grow` metres off the body at height `y`. The angle runs from their left (0) through the front (-90°) and back (90°). */
export function trunkPoint(y: number, angle: number, grow: number): Vector3 {
  let i = 0;
  while (i < TRUNK.length - 2 && HEIGHTS[i + 1]! < y) i++;
  const t = clamp01((y - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const rx = smooth(WIDTHS, HEIGHTS, i, t) + grow;
  const rz = smooth(DEPTHS, HEIGHTS, i, t) + grow;
  return v(power(Math.cos(angle)) * rx, lerp(HEIGHTS[i]!, HEIGHTS[i + 1]!, t), smooth(FORWARD, HEIGHTS, i, t) - power(Math.sin(angle)) * rz);
}

/** The way out of the body there. */
export const trunkOut = (y: number, angle: number): Vector3 => trunkPoint(y, angle, 0.1).sub(trunkPoint(y, angle, 0)).normalize();
