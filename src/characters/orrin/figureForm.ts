/**
 * The surface of their body at rest: trunk, leg and arm as functions that give a point `off` metres off the skin. Every layer of
 * the clothes is a sheet over these, so nothing cuts through anything and the body shows through the cloth. Limbs are given for
 * their left side; the right one is its mirror image.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B } from '../bones';
import type { Side } from '../bones';
import { squared } from '../kettle/figureForm';
import type { Skin } from '../meshBuilder';
import { bell, curves } from '../voss/figureForm';
import { PROPORTIONS } from './build';

/** Height, half width, how far front and back stand from the middle plane, and where between them they are widest. */
const TRUNK = curves([
  [0.89, 0.127, 0.056, 0.092, -0.01], [0.93, 0.1315, 0.067, 0.1, -0.011], [0.965, 0.131, 0.0745, 0.1, -0.01], [1.0, 0.1245, 0.0765, 0.0935, -0.008],
  [1.03, 0.1135, 0.076, 0.081, -0.005], [1.06, 0.102, 0.0735, 0.069, -0.002], [1.09, 0.0948, 0.0715, 0.0615, 0.001], [1.12, 0.0925, 0.0712, 0.059, 0.002],
  [1.15, 0.0955, 0.073, 0.0625, 0.001], [1.18, 0.103, 0.0765, 0.0705, -0.001], [1.215, 0.1135, 0.081, 0.081, -0.004], [1.25, 0.1225, 0.0825, 0.089, -0.006],
  [1.29, 0.13, 0.0785, 0.093, -0.009], [1.34, 0.133, 0.068, 0.092, -0.012],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.29;
export const NECKLINE = 1.49;

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const x = squared(s, 2.3) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.3) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  if (c > 0) z += 0.012 * bell(Math.max(0, Math.abs(x) - 0.045), 0.05) * bell(y - 1.25, 0.055) * smoothstep(c * 2.5);
  else {
    // Shoulder blades, the furrow of the spine between them, and the seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.006 * bell(Math.abs(x) - 0.075, 0.038) * bell(y - 1.305, 0.055) + 0.007 * bell(Math.abs(x) - 0.063, 0.045) * bell(y - 0.94, 0.05));
    z += 0.006 * bell(x, 0.018) * bell(y - 1.16, 0.12);
  }
  return out.set(x, y, z);
}

const from = new Vector3();
const below = new Vector3();
const leave = new Vector3();
const enter = new Vector3();

/**
 * The trunk at a height and an angle from the front (0) toward their left (90 degrees) to the back. Above `CHEST` the way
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
  enter.set(-0.46 * s * Math.abs(s), 0.055 * s * s + flat * (c > 0 ? 0.09 : 0.12), flat * (c > 0 ? -0.07 : 0.035));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.056 + off * 0.6) * s, 1.4 - 0.02 * Math.max(0, c) + 0.008 * Math.max(0, -c) + off * 0.8, -0.015 + (0.055 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/** Bones of the trunk by height: each bend close to its joint, over as much height as there is between them. */
export function trunkSkin(height: number): Skin {
  if (height < 1.09) return chainSkin(height, B.hips, [[B.spine1, 1.065]], 0.025);
  return height < 1.165 ? chainSkin(height, B.spine1, [[B.spine2, 1.13]], 0.035) : chainSkin(height, B.spine2, [[B.spine3, 1.235]], 0.068);
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.09, 0.0915, 0.03, 0.033, 0.045, -0.008], [0.2, 0.091, 0.032, 0.031, 0.04, -0.008], [0.27, 0.0903, 0.0385, 0.033, 0.049, -0.011],
  [0.33, 0.0895, 0.0445, 0.035, 0.061, -0.015], [0.38, 0.0888, 0.0485, 0.037, 0.071, -0.018], [0.42, 0.0884, 0.0488, 0.0385, 0.071, -0.016],
  [0.46, 0.0878, 0.0468, 0.041, 0.063, -0.01], [0.5, 0.087, 0.0455, 0.045, 0.0535, -0.003], [0.535, 0.086, 0.046, 0.049, 0.048, 0.001],
  [0.57, 0.0845, 0.0472, 0.051, 0.0485, 0.003], [0.62, 0.0815, 0.0525, 0.057, 0.0555, 0.003], [0.68, 0.0778, 0.0605, 0.0655, 0.0645, 0.003],
  [0.74, 0.0748, 0.0665, 0.0722, 0.0725, 0.002], [0.8, 0.0725, 0.069, 0.0765, 0.0805, 0], [0.86, 0.071, 0.069, 0.077, 0.089, -0.004], [0.9, 0.0705, 0.0685, 0.074, 0.094, -0.007],
]);

/** Their left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  const muscle = 0.005 * bell(angle, 0.6) * bell(y - 0.55, 0.026) + 0.003 * bell(angle - 0.9, 0.6) * bell(y - 0.77, 0.1);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.105]], y > 0.3 ? 0.055 : 0.035);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // In the middle, where both legs meet, it all stays with the hips.
  const line = 0.878 + lerp(0.1, 0.55, smoothstep((p.z - 0.04) / 0.05)) * aside;
  const share = smoothstep((line - p.y) / 0.11 + 0.5) * smoothstep((aside + Math.max(0, 0.885 - p.y) * 1.2) / 0.04);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.036, 0.037, 0.039, 0.039], [0, 0.0375, 0.038, 0.04, 0.04], [0.05, 0.037, 0.038, 0.0385, 0.0395], [0.1, 0.034, 0.036, 0.0365, 0.0375],
  [0.15, 0.0318, 0.034, 0.036, 0.0355], [0.2, 0.0305, 0.032, 0.034, 0.033], [0.25, 0.0292, 0.03, 0.0318, 0.0318], [0.277, 0.0296, 0.03, 0.0318, 0.034],
  [0.31, 0.031, 0.0305, 0.0345, 0.0328], [0.345, 0.031, 0.0305, 0.0358, 0.0325], [0.39, 0.0284, 0.0284, 0.0335, 0.0305], [0.44, 0.0238, 0.0238, 0.029, 0.0275],
  [0.49, 0.0196, 0.0196, 0.026, 0.0255], [0.533, 0.0182, 0.0182, 0.0248, 0.0248],
]);
export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];

/** Their left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off));
}

export const armSkin = (side: Side, along: number): Skin =>
  side === 'L' ? chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW]], 0.05) : chainSkin(along, B.upperArmR, [[B.foreArmR, ELBOW]], 0.05);

/**
 * How far the arms hang where shoulder and cape are drawn: half way between a blow overhead and an arm at rest. Drawn stretched
 * out, the cloth would fold into itself whenever they stand.
 */
const DROP = 0.8;
const COS = Math.cos(DROP);
const SIN = Math.sin(DROP);
/** The way the left arm points there. */
export const HANGING = new Vector3(COS, -SIN, 0);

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
