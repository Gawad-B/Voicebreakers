import type { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';

/** 1.70 m: broad hips, wide round shoulders, short strong legs set apart. */
export const PROPORTIONS: Proportions = {
  hips: [0, 0.87, 0], spine1: [0, 0.965, -0.003], spine2: [0, 1.065, -0.006], spine3: [0, 1.18, -0.01], neck: [0, 1.345, -0.018], head: [0, 1.445, -0.004],
  shoulder: [0.056, 1.3, -0.012], upperArm: [0.242, 1.305, -0.012], foreArm: [0.512, 1.305, -0.012], hand: [0.768, 1.305, -0.012],
  thigh: [0.128, 0.87, 0], shin: [0.15, 0.485, 0.006], foot: [0.17, 0.095, -0.012], toe: [0.176, 0.038, 0.112],
  handScale: 1.08,
};
/** A round face with full cheeks and a firm chin. */
export const HEAD: HeadDims = { height: 0.272, chinY: 1.392, round: 1.11, scale: 1.12, jaw: 1.11, chin: 1.25, ownFeatures: true };

export const TRUNK: readonly Section[] = [
  [0.79, 0.11, 0.095, 0], [0.86, 0.212, 0.156, -0.008], [0.94, 0.205, 0.148, -0.006], [1.04, 0.17, 0.125, 0.002], [1.12, 0.182, 0.135, 0.008],
  [1.205, 0.208, 0.158, 0.016], [1.27, 0.228, 0.145, 0.004], [1.32, 0.222, 0.12, -0.012], [1.358, 0.168, 0.1, -0.018], [1.39, 0.086, 0.082, -0.018],
];
const BOXINESS = 2.3;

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
