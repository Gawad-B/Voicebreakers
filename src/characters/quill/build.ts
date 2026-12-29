import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';

/** 1.62 m: long legs, a short small trunk and a long neck. */
export const PROPORTIONS: Proportions = {
  hips: [0, 0.9, 0], spine1: [0, 0.975, 0], spine2: [0, 1.055, 0], spine3: [0, 1.135, 0], neck: [0, 1.25, -0.012], head: [0, 1.385, -0.005],
  shoulder: [0.028, 1.212, 0], upperArm: [0.138, 1.215, 0], foreArm: [0.383, 1.215, 0], hand: [0.607, 1.215, 0],
  thigh: [0.08, 0.9, 0], shin: [0.088, 0.49, 0.006], foot: [0.095, 0.085, -0.012], toe: [0.097, 0.033, 0.098],
  handScale: 0.92,
};
/** A narrow face: slim cheeks over a small jaw. */
export const HEAD: HeadDims = { height: 0.25, chinY: 1.338, round: 0.93, scale: 1.13, jaw: 0.94 };

const TRUNK: readonly Section[] = [
  [0.855, 0.086, 0.068, 0], [0.9, 0.118, 0.089, -0.004], [0.945, 0.108, 0.08, -0.002], [1.0, 0.09, 0.067, 0], [1.055, 0.091, 0.068, 0.003],
  [1.11, 0.108, 0.081, 0.008], [1.16, 0.122, 0.088, 0.008], [1.205, 0.128, 0.076, 0], [1.238, 0.106, 0.062, -0.003], [1.265, 0.047, 0.046, -0.011],
];
const HEIGHTS = TRUNK.map((s) => s[0]);
const WIDTHS = TRUNK.map((s) => s[1]);
const DEPTHS = TRUNK.map((s) => s[2]);
const FORWARD = TRUNK.map((s) => s[3]);
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / 2.25);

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
