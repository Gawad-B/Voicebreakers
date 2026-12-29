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
import { bell, curves } from '../voss/figureForm';
import { PROPORTIONS } from './build';

/** A little squarer than an ellipse, as a body is. */
export const squared = (c: number, power: number): number => Math.sign(c) * Math.abs(c) ** (2 / power);

/** Height, half width, how far front and back stand from the middle plane, and where between them she is widest. */
const TRUNK = curves([
  [0.82, 0.159, 0.064, 0.109, -0.012], [0.855, 0.1625, 0.079, 0.116, -0.012], [0.885, 0.159, 0.085, 0.1135, -0.01], [0.91, 0.149, 0.0865, 0.104, -0.008],
  [0.94, 0.1335, 0.0845, 0.088, -0.004], [0.97, 0.117, 0.081, 0.073, 0], [1.01, 0.1045, 0.079, 0.064, 0.002], [1.04, 0.1065, 0.081, 0.067, 0.001],
  [1.07, 0.1145, 0.085, 0.075, -0.001], [1.1, 0.124, 0.089, 0.086, -0.004], [1.13, 0.1315, 0.091, 0.094, -0.007], [1.16, 0.139, 0.089, 0.099, -0.009],
  [1.187, 0.1455, 0.082, 0.1, -0.01], [1.235, 0.149, 0.07, 0.098, -0.012],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.187;
export const NECKLINE = 1.388;

/** One soft form across both sides, fuller below than above. */
function bust(x: number, y: number): number {
  const aside = Math.abs(x);
  const across = aside > 0.052 ? bell(aside - 0.052, 0.052) : 1 - 0.16 * (1 - (aside / 0.052) ** 2);
  return 0.043 * across * bell(y - 1.131, y > 1.131 ? 0.066 : 0.04);
}

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const x = squared(s, 2.3) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.3) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  if (c > 0) z += bust(x, y) * smoothstep(c * 2.5);
  else {
    // A boxer's back, the furrow of the spine, and a firm seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.007 * bell(Math.abs(x) - 0.08, 0.042) * bell(y - 1.19, 0.06) + 0.007 * bell(Math.abs(x) - 0.074, 0.05) * bell(y - 0.86, 0.055));
    z += 0.007 * bell(x, 0.02) * bell(y - 1.06, 0.12) + 0.009 * bell(x, 0.017) * bell(y - 0.848, 0.045);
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
  enter.set(-0.5 * s * Math.abs(s), 0.05 * s * s + flat * (c > 0 ? 0.09 : 0.12), flat * (c > 0 ? -0.07 : 0.035));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.062 + off * 0.6) * s, 1.322 - 0.026 * Math.max(0, c) + 0.009 * Math.max(0, -c) + off * 0.8, -0.016 + (0.06 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/** Bones of the trunk by height: each bend close to its joint, over as much height as there is between them. */
export function trunkSkin(height: number): Skin {
  if (height < 0.98) return chainSkin(height, B.hips, [[B.spine1, 0.95]], 0.03);
  return height < 1.05 ? chainSkin(height, B.spine1, [[B.spine2, 1.015]], 0.035) : chainSkin(height, B.spine2, [[B.spine3, 1.125]], 0.068);
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.09, 0.1075, 0.036, 0.036, 0.048, -0.008], [0.2, 0.1065, 0.038, 0.036, 0.046, -0.009], [0.25, 0.106, 0.042, 0.038, 0.053, -0.011],
  [0.3, 0.1055, 0.0495, 0.04, 0.0645, -0.015], [0.34, 0.105, 0.0555, 0.0415, 0.0755, -0.019], [0.38, 0.1045, 0.0578, 0.043, 0.083, -0.02],
  [0.41, 0.104, 0.0582, 0.0445, 0.082, -0.018], [0.44, 0.103, 0.0545, 0.047, 0.073, -0.012], [0.47, 0.102, 0.0512, 0.0515, 0.061, -0.005],
  [0.49, 0.1012, 0.0508, 0.0545, 0.0565, -0.001], [0.52, 0.1, 0.0532, 0.057, 0.058, 0.002], [0.56, 0.0985, 0.0615, 0.0635, 0.0675, 0.003],
  [0.6, 0.097, 0.0705, 0.0725, 0.0775, 0.004], [0.65, 0.0955, 0.0798, 0.0825, 0.0885, 0.003], [0.7, 0.0945, 0.0843, 0.0885, 0.0955, 0.002],
  [0.75, 0.0935, 0.0845, 0.0905, 0.1, 0], [0.8, 0.093, 0.0825, 0.088, 0.105, -0.002],
]);

/** Her left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  const muscle = 0.007 * bell(angle, 0.75) * bell(y - 0.497, 0.028)
    + 0.004 * bell(angle + 0.75, 0.5) * bell(y - 0.565, 0.035)
    + 0.004 * bell(angle - 0.9, 0.6) * bell(y - 0.7, 0.1);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.115]], y > 0.3 ? 0.06 : 0.035);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // On her side it does so higher up and more slowly: a leg set far out would push up a shelf there.
  const flank = smoothstep((aside - 0.105) / 0.045);
  const line = 0.8 + Math.max(lerp(0.22, 0.55, smoothstep((p.z - 0.03) / 0.06)), 0.36 * flank) * aside;
  // In the middle, where both legs meet, it all stays with the hips.
  const share = smoothstep((line - p.y) / lerp(0.11, 0.17, flank) + 0.5) * smoothstep((aside + Math.max(0, 0.81 - p.y) * 1.2) / 0.045);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.0365, 0.041, 0.043, 0.043], [0.0, 0.0385, 0.0415, 0.045, 0.045], [0.05, 0.0405, 0.0455, 0.0465, 0.047], [0.09, 0.0418, 0.0478, 0.0465, 0.0455],
  [0.13, 0.0412, 0.0462, 0.0455, 0.0435], [0.18, 0.0378, 0.0395, 0.0415, 0.0405], [0.22, 0.0345, 0.035, 0.0375, 0.0375], [0.25, 0.034, 0.034, 0.0365, 0.039],
  [0.275, 0.0355, 0.0345, 0.0395, 0.038], [0.305, 0.0365, 0.0355, 0.0425, 0.0375], [0.34, 0.0352, 0.0352, 0.0415, 0.0355], [0.39, 0.0292, 0.0292, 0.0355, 0.032],
  [0.44, 0.0235, 0.0235, 0.03, 0.029], [0.48, 0.0222, 0.0222, 0.029, 0.029],
]);

export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
/** From the shoulder joint to the elbow and to the wrist. */
export const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];
export const WRIST = PROPORTIONS.hand[0] - PROPORTIONS.upperArm[0];

/** Her left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off));
}

export function armSkin(side: Side, along: number): Skin {
  return side === 'L' ? chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW - 0.006]], 0.045) : chainSkin(along, B.upperArmR, [[B.foreArmR, ELBOW - 0.006]], 0.045);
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
