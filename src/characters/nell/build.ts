import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';

/** 1.55 m: narrow shoulders, a long neck and adult legs on a small frame. */
export const PROPORTIONS: Proportions = {
  hips: [0, 0.83, 0], spine1: [0, 0.905, 0], spine2: [0, 0.98, 0], spine3: [0, 1.055, 0], neck: [0, 1.165, -0.012], head: [0, 1.312, -0.005],
  shoulder: [0.026, 1.128, 0], upperArm: [0.122, 1.132, 0], foreArm: [0.345, 1.132, 0], hand: [0.548, 1.132, 0],
  thigh: [0.072, 0.83, 0], shin: [0.079, 0.45, 0.006], foot: [0.085, 0.08, -0.012], toe: [0.087, 0.03, 0.082],
  handScale: 0.87,
};
/** A small pointed chin under full cheeks. */
export const HEAD: HeadDims = { height: 0.25, chinY: 1.268, round: 0.97, scale: 1.13, jaw: 0.94, chin: 0.8 };

export const TRUNK: readonly Section[] = [
  [0.79, 0.078, 0.062, 0], [0.83, 0.108, 0.081, -0.004], [0.875, 0.1, 0.074, -0.002], [0.93, 0.08, 0.06, 0], [0.985, 0.081, 0.061, 0.003],
  [1.035, 0.096, 0.073, 0.008], [1.08, 0.106, 0.079, 0.008], [1.12, 0.112, 0.069, 0], [1.15, 0.094, 0.056, -0.003], [1.18, 0.042, 0.042, -0.012],
];
const HEIGHTS = TRUNK.map((s) => s[0]);
const WIDTHS = TRUNK.map((s) => s[1]);
const DEPTHS = TRUNK.map((s) => s[2]);
const FORWARD = TRUNK.map((s) => s[3]);
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / 2.25);

export const FRONT = -Math.PI / 2;
export const BACK = Math.PI / 2;

/** A point `grow` metres off the body at height `y`. The angle runs from her left (0) through the front (-90°) and back (90°). */
export function trunkPoint(y: number, angle: number, grow: number): Vector3 {
  let i = 0;
  while (i < TRUNK.length - 2 && HEIGHTS[i + 1]! < y) i++;
  const t = clamp01((y - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const rx = smooth(WIDTHS, HEIGHTS, i, t) + grow;
  const rz = smooth(DEPTHS, HEIGHTS, i, t) + grow;
  return v(power(Math.cos(angle)) * rx, lerp(HEIGHTS[i]!, HEIGHTS[i + 1]!, t), smooth(FORWARD, HEIGHTS, i, t) - power(Math.sin(angle)) * rz);
}
