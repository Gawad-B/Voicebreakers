import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';
import type { Vector3 } from 'three';

export const PROPORTIONS: Proportions = {
  hips: [0, 0.9, -0.02], spine1: [0, 1.04, -0.02], spine2: [0, 1.19, -0.03], spine3: [0, 1.37, -0.04], neck: [0, 1.64, -0.035], head: [0, 1.75, -0.005],
  shoulder: [0.08, 1.55, -0.04], upperArm: [0.34, 1.52, -0.04], foreArm: [0.68, 1.52, -0.04], hand: [0.99, 1.52, -0.04],
  thigh: [0.15, 0.87, -0.01], shin: [0.175, 0.49, 0.005], foot: [0.19, 0.1, -0.02], toe: [0.2, 0.045, 0.13],
  handScale: 1.45,
};
/** Top of the bald head 2.05 m up. */
export const HEAD: HeadDims = { height: 0.3, chinY: 1.72, round: 1.04, scale: 1.1, jaw: 1.1, ownFeatures: true };

/** The long soft body: belly low and forward, round shoulders behind and above it. */
const TRUNK: readonly Section[] = [
  [0.86, 0.19, 0.14, -0.02], [0.93, 0.262, 0.205, 0], [1.05, 0.305, 0.262, 0.032], [1.16, 0.3, 0.258, 0.036], [1.28, 0.275, 0.205, 0.006],
  [1.4, 0.3, 0.19, -0.028], [1.5, 0.33, 0.188, -0.058], [1.58, 0.31, 0.175, -0.068], [1.66, 0.25, 0.155, -0.056], [1.73, 0.125, 0.118, -0.028],
];
const BOXINESS = 2.3;

const column = (k: 0 | 1 | 2 | 3): number[] => TRUNK.map((s) => s[k]);
const HEIGHTS = column(0);
const WIDTHS = column(1);
const DEPTHS = column(2);
const FORWARD = column(3);
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / BOXINESS);

/** A point `grow` metres off the body at height `y`. The angle runs from his left (0) through the front (-90°) and back (90°). */
export function trunkPoint(y: number, angle: number, grow: number): Vector3 {
  let i = 0;
  while (i < TRUNK.length - 2 && HEIGHTS[i + 1]! < y) i++;
  const t = clamp01((y - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const rx = smooth(WIDTHS, HEIGHTS, i, t) + grow;
  const rz = smooth(DEPTHS, HEIGHTS, i, t) + grow;
  return v(power(Math.cos(angle)) * rx, lerp(HEIGHTS[0]!, HEIGHTS[HEIGHTS.length - 1]!, (y - HEIGHTS[0]!) / (HEIGHTS[HEIGHTS.length - 1]! - HEIGHTS[0]!)),
    smooth(FORWARD, HEIGHTS, i, t) - power(Math.sin(angle)) * rz);
}

/** The way out of the body there. */
export const trunkOut = (y: number, angle: number): Vector3 => trunkPoint(y, angle, 0.1).sub(trunkPoint(y, angle, 0)).normalize();
