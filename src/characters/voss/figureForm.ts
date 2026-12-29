/**
 * The surface of her body at rest: trunk, legs and arms as functions that give a point `off` metres off the skin. Every
 * layer of her clothes is a sheet over these, so nothing cuts through anything and the body shows through the cloth.
 * Limbs are given for her left side; the right one is their mirror image.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B } from '../bones';
import type { Side } from '../bones';
import type { Skin } from '../meshBuilder';
import { smooth } from '../shapes';
import { PROPORTIONS } from './build';

/** Reads smooth curves through the rows of a table; the first column, rising, says where a row lies. */
export function curves(rows: readonly (readonly number[])[]): (at: number, column: number) => number {
  const columns = rows[0]!.map((_, k) => rows.map((r) => r[k]!));
  const where = columns[0]!;
  const last = where.length - 1;
  return (at, column) => {
    const values = columns[column]!;
    if (at <= where[0]!) return values[0]!;
    if (at >= where[last]!) return values[last]!;
    let i = 0;
    while (where[i + 1]! < at) i++;
    return smooth(values, where, i, (at - where[i]!) / (where[i + 1]! - where[i]!));
  };
}

export const bell = (value: number, width: number): number => Math.exp(-((value / width) ** 2));
/** A little squarer than an ellipse, as a body is. */
const squared = (c: number, power: number): number => Math.sign(c) * Math.abs(c) ** (2 / power);

/** Height, half width, how far front and back stand from the middle plane, and where between them she is widest. */
const TRUNK = curves([
  [0.965, 0.1445, 0.058, 0.098, -0.012], [1.0, 0.1465, 0.071, 0.109, -0.012], [1.03, 0.1395, 0.0765, 0.106, -0.01], [1.055, 0.127, 0.078, 0.095, -0.008],
  [1.085, 0.1085, 0.0755, 0.077, -0.004], [1.115, 0.0925, 0.072, 0.063, 0.001], [1.15, 0.0845, 0.069, 0.0545, 0.003], [1.175, 0.086, 0.07, 0.0555, 0.002],
  [1.2, 0.0925, 0.073, 0.062, 0], [1.23, 0.103, 0.077, 0.074, -0.003], [1.265, 0.1145, 0.081, 0.086, -0.006], [1.3, 0.1215, 0.081, 0.0935, -0.008],
  [1.34, 0.125, 0.074, 0.096, -0.01], [1.38, 0.127, 0.064, 0.094, -0.012],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.33;
export const NECKLINE = 1.53;

/** One soft form across both sides, fuller below than above. */
function bust(x: number, y: number): number {
  const aside = Math.abs(x);
  const across = aside > 0.048 ? bell(aside - 0.048, 0.047) : 1 - 0.18 * (1 - (aside / 0.048) ** 2);
  return 0.049 * across * bell(y - 1.276, y > 1.276 ? 0.066 : 0.037);
}

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const x = squared(s, 2.25) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.25) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  if (c > 0) z += bust(x, y) * smoothstep(c * 2.5);
  else {
    // Shoulder blades, the furrow of the spine between them, and a firm seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.005 * bell(Math.abs(x) - 0.07, 0.035) * bell(y - 1.345, 0.05) + 0.01 * bell(Math.abs(x) - 0.066, 0.045) * bell(y - 0.998, 0.05));
    z += 0.007 * bell(x, 0.018) * bell(y - 1.2, 0.12) + 0.008 * bell(x, 0.016) * bell(y - 0.993, 0.045);
  }
  return out.set(x, y, z);
}

const from = new Vector3();
const below = new Vector3();
const leave = new Vector3();
const enter = new Vector3();

/**
 * The trunk at a height and an angle from the front (0) toward her left (90 degrees) to the back. Above `CHEST` the way
 * runs over collar bone and shoulder to the root of the neck.
 */
export function trunk(height: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  if (height <= CHEST) return section(height, angle, off, out);
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const t = clamp01((height - CHEST) / (NECKLINE - CHEST));
  section(CHEST, angle, off, from);
  leave.copy(from).sub(section(CHEST - 0.01, angle, off, below)).multiplyScalar(100 * (0.13 + 0.27 * s * s));
  const flat = 1 - s * s;
  enter.set(-0.42 * s * Math.abs(s), 0.045 * s * s + flat * (c > 0 ? 0.09 : 0.12), flat * (c > 0 ? -0.07 : 0.035));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.057 + off * 0.6) * s, 1.464 - 0.026 * Math.max(0, c) + 0.009 * Math.max(0, -c) + off * 0.8, -0.016 + (0.056 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/**
 * Bones of the trunk by height. Each bend lies close to its joint and takes as much height as there is, most of all under
 * the bust: her front is that far before the spine, and over a shorter way, or further below the joint, the cloth would
 * double over when she leans into a run.
 */
export function trunkSkin(height: number): Skin {
  if (height < 1.145) return chainSkin(height, B.hips, [[B.spine1, 1.115]], 0.03);
  return height < 1.215 ? chainSkin(height, B.spine1, [[B.spine2, 1.18]], 0.035) : chainSkin(height, B.spine2, [[B.spine3, 1.283]], 0.068);
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.09, 0.0895, 0.03, 0.033, 0.045, -0.008], [0.2, 0.0888, 0.031, 0.03, 0.039, -0.008], [0.27, 0.088, 0.0355, 0.0315, 0.046, -0.01],
  [0.33, 0.0878, 0.0425, 0.033, 0.057, -0.014], [0.38, 0.0876, 0.049, 0.0345, 0.069, -0.018], [0.42, 0.0873, 0.053, 0.0355, 0.0795, -0.021],
  [0.455, 0.0868, 0.0542, 0.0365, 0.0835, -0.021], [0.49, 0.0862, 0.0518, 0.038, 0.077, -0.016], [0.52, 0.0856, 0.0468, 0.0405, 0.0625, -0.008],
  [0.55, 0.085, 0.0418, 0.0445, 0.0475, 0], [0.58, 0.0845, 0.0422, 0.0485, 0.0435, 0.002], [0.61, 0.0838, 0.0432, 0.0502, 0.0455, 0.003],
  [0.655, 0.0825, 0.0495, 0.0565, 0.0535, 0.003], [0.71, 0.081, 0.0585, 0.0655, 0.062, 0.004], [0.77, 0.08, 0.067, 0.0735, 0.0705, 0.004],
  [0.83, 0.0785, 0.071, 0.079, 0.079, 0.003], [0.89, 0.0775, 0.0715, 0.082, 0.088, 0], [0.95, 0.077, 0.0705, 0.08, 0.097, -0.004],
]);

/** Her left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  const muscle = 0.0072 * bell(angle, 0.7) * bell(y - 0.59, 0.026)
    + 0.004 * bell(angle + 0.75, 0.5) * bell(y - 0.658, 0.035)
    + 0.004 * bell(angle - 0.9, 0.6) * bell(y - 0.83, 0.11);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.105]], y > 0.3 ? 0.05 : 0.035);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // In the middle, where both legs meet, it all stays with the hips.
  // Under the coat the line lies lower: there a leg raised aside would push the hip out through the cloth.
  const line = 0.95 + lerp(0.1, 0.55, smoothstep((p.z - 0.05) / 0.05)) * aside;
  const share = smoothstep((line - p.y) / 0.1 + 0.5) * smoothstep((aside + Math.max(0, 0.96 - p.y) * 1.2) / 0.04);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.0355, 0.034, 0.037, 0.037], [0.0, 0.037, 0.0345, 0.038, 0.038], [0.05, 0.0355, 0.035, 0.0365, 0.0375], [0.1, 0.032, 0.0335, 0.0345, 0.0355],
  [0.15, 0.0298, 0.0322, 0.034, 0.0335], [0.2, 0.0285, 0.03, 0.032, 0.0312], [0.25, 0.0275, 0.0285, 0.03, 0.03], [0.276, 0.028, 0.0285, 0.03, 0.0325],
  [0.305, 0.0295, 0.029, 0.033, 0.0312], [0.335, 0.0297, 0.0292, 0.0345, 0.031], [0.375, 0.0272, 0.0272, 0.032, 0.0292], [0.425, 0.0226, 0.0226, 0.0278, 0.0262],
  [0.475, 0.0186, 0.0186, 0.0248, 0.0242], [0.52, 0.0172, 0.0172, 0.0236, 0.0236],
]);

export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
/** From the shoulder joint to the elbow and to the wrist. */
const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];
export const WRIST = PROPORTIONS.hand[0] - PROPORTIONS.upperArm[0];

/** Her left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off));
}

export function armSkin(side: Side, along: number): Skin {
  return side === 'L' ? chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW]], 0.05) : chainSkin(along, B.upperArmR, [[B.foreArmR, ELBOW]], 0.05);
}

/**
 * How far the arms hang where the shoulder is drawn: half way between a blow overhead and an arm at rest. Drawn stretched
 * out, the cloth would fold into itself whenever she stands.
 */
const DROP = 0.8;
const COS = Math.cos(DROP);
const SIN = Math.sin(DROP);

/** Takes a point of the arm stretched out to where it is with the arm hanging. */
export function hang(p: Vector3): Vector3 {
  const x = p.x - SHOULDER.x;
  const y = p.y - SHOULDER.y;
  return p.set(SHOULDER.x + COS * x + SIN * y, SHOULDER.y - SIN * x + COS * y, p.z);
}

/** The other way, for a point that follows the arm by `share`: where it must lie at rest to come out here. */
export function unhang(p: Vector3, share: number): Vector3 {
  const c = lerp(1, COS, share);
  const s = SIN * share;
  const x = (p.x - SHOULDER.x) / (c * c + s * s);
  const y = (p.y - SHOULDER.y) / (c * c + s * s);
  return p.set(SHOULDER.x + c * x - s * y, SHOULDER.y + s * x + c * y, p.z);
}
