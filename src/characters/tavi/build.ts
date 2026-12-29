import type { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';

/** 1.68 m, wiry: long shins, and the hips set back under the shoulders, so that they always lean forward a little. */
export const PROPORTIONS: Proportions = {
  hips: [0, 0.9, -0.048], spine1: [0, 0.975, -0.038], spine2: [0, 1.06, -0.024], spine3: [0, 1.155, -0.012], neck: [0, 1.29, -0.008], head: [0, 1.378, 0.002],
  shoulder: [0.032, 1.245, -0.01], upperArm: [0.166, 1.25, -0.012], foreArm: [0.426, 1.25, -0.022], hand: [0.657, 1.25, -0.012],
  thigh: [0.086, 0.9, -0.048], shin: [0.1, 0.51, -0.012], foot: [0.11, 0.092, -0.052], toe: [0.113, 0.034, 0.066],
  handScale: 0.98,
};
/** A narrow face over a small pointed chin. */
export const HEAD: HeadDims = { height: 0.256, chinY: 1.368, round: 0.95, scale: 1.12, jaw: 0.96, chin: 1.02, ownFeatures: true };

export const TRUNK: readonly Section[] = [
  [0.845, 0.082, 0.068, -0.048], [0.9, 0.122, 0.09, -0.05], [0.95, 0.112, 0.083, -0.044], [1.01, 0.096, 0.072, -0.035], [1.07, 0.099, 0.074, -0.027],
  [1.13, 0.12, 0.086, -0.018], [1.19, 0.14, 0.09, -0.013], [1.24, 0.149, 0.079, -0.013], [1.275, 0.12, 0.066, -0.012], [1.305, 0.048, 0.046, -0.008],
];
const BOXINESS = 2.4;

const HEIGHTS = TRUNK.map((s) => s[0]);
const WIDTHS = TRUNK.map((s) => s[1]);
const DEPTHS = TRUNK.map((s) => s[2]);
const FORWARD = TRUNK.map((s) => s[3]);
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / BOXINESS);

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

/** The point on the chest (`way` 1) or back (-1) that stands `x` to the side at height `y`, `grow` metres off the body. */
export function onBody(x: number, y: number, way: 1 | -1, grow: number): Vector3 {
  const half = trunkPoint(y, 0, grow).x;
  const angle = Math.acos(Math.sign(x) * clamp01(Math.abs(x) / half) ** 1.2);
  return trunkPoint(y, -way * angle, grow);
}
