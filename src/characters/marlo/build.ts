import type { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { Section } from '../body';
import type { HeadDims } from '../head';
import type { Proportions } from '../rig';
import { smooth, v } from '../shapes';

/** 1.85 m: broad and straight, long arms, feet set wide. */
export const PROPORTIONS: Proportions = {
  hips: [0, 0.93, 0], spine1: [0, 1.04, -0.005], spine2: [0, 1.16, -0.01], spine3: [0, 1.29, -0.015], neck: [0, 1.49, -0.02], head: [0, 1.6, -0.005],
  shoulder: [0.062, 1.445, -0.02], upperArm: [0.262, 1.45, -0.02], foreArm: [0.592, 1.45, -0.02], hand: [0.902, 1.45, -0.02],
  thigh: [0.128, 0.93, 0], shin: [0.15, 0.52, 0.006], foot: [0.167, 0.105, -0.015], toe: [0.172, 0.045, 0.12],
  handScale: 1.18,
};
/** A long square jaw under a straight nose of his own. */
export const HEAD: HeadDims = { height: 0.275, chinY: 1.553, round: 0.99, scale: 1.11, jaw: 1.03, chin: 1.55, square: 1, ownFeatures: true };

/** As thick at the waist as at the chest, and upright. */
const TRUNK: readonly Section[] = [
  [0.86, 0.142, 0.108, 0], [0.93, 0.2, 0.146, -0.004], [1.04, 0.196, 0.142, 0], [1.16, 0.198, 0.144, 0.006],
  [1.28, 0.218, 0.157, 0.006], [1.37, 0.238, 0.158, 0], [1.43, 0.238, 0.133, -0.014], [1.475, 0.188, 0.112, -0.018], [1.515, 0.092, 0.088, -0.018],
];
const BOXINESS = 2.4;

const HEIGHTS = TRUNK.map((s) => s[0]);
const WIDTHS = TRUNK.map((s) => s[1]);
const DEPTHS = TRUNK.map((s) => s[2]);
const FORWARD = TRUNK.map((s) => s[3]);
const power = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / BOXINESS);

/** A point `grow` metres off the body at height `y`. The angle runs from his left (0) through the front (-90°) and back (90°). */
export function trunkPoint(y: number, angle: number, grow: number): Vector3 {
  let i = 0;
  while (i < TRUNK.length - 2 && HEIGHTS[i + 1]! < y) i++;
  const t = clamp01((y - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const rx = smooth(WIDTHS, HEIGHTS, i, t) + grow;
  const rz = smooth(DEPTHS, HEIGHTS, i, t) + grow;
  return v(power(Math.cos(angle)) * rx, lerp(HEIGHTS[i]!, HEIGHTS[i + 1]!, t), smooth(FORWARD, HEIGHTS, i, t) - power(Math.sin(angle)) * rz);
}

/** The jumper pouches a little over its hem. */
export const pouch = (y: number): number => 0.012 * Math.max(0, 1 - Math.abs(y - 1.18) / 0.06);

/** The true way off the surface there, which on top of the shoulder is upward: what lies flat on the body faces it. */
export function trunkNormal(y: number, angle: number): Vector3 {
  const round = trunkPoint(y, angle + 0.02, 0).sub(trunkPoint(y, angle - 0.02, 0));
  const up = trunkPoint(y + 0.01, angle, 0).sub(trunkPoint(y - 0.01, angle, 0));
  return round.cross(up).normalize();
}

/** The way out of the body there. */
export const trunkOut = (y: number, angle: number): Vector3 => trunkPoint(y, angle, 0.1).sub(trunkPoint(y, angle, 0)).normalize();

export const FRONT = -Math.PI / 2;
export const BACK = Math.PI / 2;
