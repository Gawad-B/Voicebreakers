/**
 * The surface of his body at rest: trunk, legs and arms as functions that give a point `off` metres off it. Every layer of
 * his clothes is a sheet over these, so nothing cuts through anything and the body shows through the cloth. A man who carries
 * oil up a tower: wide straight shoulders, a flat hard belly, strong thighs. Limbs are given for his left side.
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

/** Height, half width, how far front and back stand from the middle plane, and where between them he is widest. */
const TRUNK = curves([
  [0.8, 0.186, 0.082, 0.122, -0.015], [0.84, 0.193, 0.097, 0.134, -0.015], [0.88, 0.197, 0.108, 0.138, -0.013], [0.93, 0.197, 0.115, 0.13, -0.008],
  [0.98, 0.194, 0.117, 0.119, -0.004], [1.03, 0.189, 0.117, 0.111, -0.002], [1.08, 0.187, 0.118, 0.112, -0.004], [1.13, 0.19, 0.121, 0.119, -0.006],
  [1.19, 0.199, 0.127, 0.131, -0.01], [1.25, 0.209, 0.13, 0.139, -0.013], [1.31, 0.216, 0.131, 0.146, -0.016], [1.375, 0.22, 0.124, 0.15, -0.02],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.375;
export const NECKLINE = 1.575;

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  // Square, with flat planes in front, behind and at the sides.
  const x = squared(s, 2.7) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.7) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  const aside = Math.abs(x);
  if (c > 0) {
    // Two flat plates of a chest with an edge below them.
    z += smoothstep(c * 2.5) * (0.012 * bell(aside - 0.095, 0.075) * bell(y - 1.33, y > 1.33 ? 0.07 : 0.04) - 0.004 * bell(x, 0.025) * bell(y - 1.33, 0.07));
  } else {
    // Shoulder blades, the furrow of the spine, the hollow of the loins and a firm seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.007 * bell(aside - 0.11, 0.06) * bell(y - 1.36, 0.06) + 0.014 * bell(aside - 0.092, 0.06) * bell(y - 0.885, 0.06));
    z += 0.008 * bell(x, 0.028) * bell(y - 1.2, 0.13) + 0.012 * bell(x, 0.022) * bell(y - 0.865, 0.05);
  }
  return out.set(x, y, z);
}

/** The root of the neck slopes: lowest in front, higher at the sides and highest behind. */
export const neckLift = (angle: number): number => 0.018 * Math.sin(angle) ** 2 + 0.034 * Math.max(0, -Math.cos(angle));

const from = new Vector3();
const below = new Vector3();
const leave = new Vector3();
const enter = new Vector3();

/** The trunk at a height and an angle from the front (0) toward his left (90 degrees) to the back. */
export function trunk(height: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  if (height <= CHEST) return section(height, angle, off, out);
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const t = clamp01((height - CHEST) / (NECKLINE - CHEST));
  section(CHEST, angle, off, from);
  leave.copy(from).sub(section(CHEST - 0.01, angle, off, below)).multiplyScalar(100 * (0.15 + 0.3 * s * s));
  const flat = 1 - s * s;
  // Nearly level from the neck to the point of the shoulder.
  enter.set(-0.72 * s * Math.abs(s), 0.055 * s * s + flat * (c > 0 ? 0.1 : 0.13), flat * (c > 0 ? 0 : 0.11));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.08 + off * 0.6) * s, 1.508 + neckLift(angle) + off * 0.6, -0.027 + (0.078 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/** Bones of the trunk by height: each bend spread round its joint. */
export const trunkSkin = (height: number): Skin => chainSkin(height, B.hips, [[B.spine1, 1.045], [B.spine2, 1.16], [B.spine3, 1.28]], 0.057);

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.3, 0.158, 0.063, 0.06, 0.078, -0.012], [0.35, 0.156, 0.0665, 0.063, 0.083, -0.012], [0.4, 0.154, 0.068, 0.066, 0.08, -0.01], [0.44, 0.1525, 0.068, 0.069, 0.076, -0.004],
  [0.48, 0.151, 0.069, 0.075, 0.072, 0], [0.52, 0.15, 0.073, 0.08, 0.073, 0.004], [0.56, 0.148, 0.0775, 0.083, 0.08, 0.004], [0.62, 0.1415, 0.085, 0.09, 0.092, 0.002],
  [0.68, 0.1345, 0.0905, 0.097, 0.103, 0], [0.74, 0.1255, 0.0925, 0.102, 0.112, -0.002], [0.8, 0.117, 0.0905, 0.104, 0.12, -0.006],
]);

/** His left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  // The knee stands out as an edge, not as a ball; the long muscle runs outside.
  const knee = 0.011 * bell(angle, 0.75) * clamp01(1 - Math.abs(y - 0.532) / 0.05);
  const muscle = knee + 0.005 * bell(angle + 0.75, 0.5) * bell(y - 0.61, 0.04) + 0.004 * bell(angle - 0.9, 0.6) * bell(y - 0.73, 0.09);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.5) * wide, y, mid + squared(c, 2.5) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.13]], y > 0.3 ? 0.065 : 0.045);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // On his side it does so higher up and more slowly: a leg set far out would push up a shelf there.
  const flank = smoothstep((aside - 0.13) / 0.06);
  const line = 0.79 + Math.max(lerp(0.2, 0.52, smoothstep((p.z - 0.035) / 0.08)), 0.36 * flank) * aside;
  // In the middle, where both legs meet, it all stays with the hips.
  const share = smoothstep((line - p.y) / lerp(0.13, 0.2, flank) + 0.5) * smoothstep((aside + Math.max(0, 0.8 - p.y) * 1.2) / 0.057);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint to the wrist, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.044, 0.065, 0.067, 0.067], [0, 0.046, 0.067, 0.069, 0.069], [0.05, 0.053, 0.068, 0.071, 0.07], [0.1, 0.063, 0.068, 0.07, 0.069],
  [0.15, 0.066, 0.065, 0.069, 0.066], [0.2, 0.062, 0.06, 0.065, 0.062], [0.25, 0.0555, 0.0545, 0.059, 0.058], [0.29, 0.052, 0.051, 0.055, 0.057],
  [0.33, 0.0505, 0.05, 0.055, 0.059], [0.37, 0.053, 0.052, 0.058, 0.056], [0.41, 0.0525, 0.051, 0.058, 0.0525], [0.45, 0.049, 0.047, 0.0535, 0.049],
  [0.49, 0.0435, 0.0415, 0.047, 0.0435], [0.53, 0.038, 0.0365, 0.0415, 0.0395], [0.57, 0.034, 0.033, 0.0385, 0.037], [0.64, 0.031, 0.03, 0.037, 0.036],
]);

export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
/** From the shoulder joint to the elbow. Here the skin of the upper arm ends, open: the forearm goes on from this ring. */
export const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];

/** His left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  // The point of the elbow stands out behind.
  const point = 0.006 * bell(along - ELBOW, 0.02) * Math.max(0, -c) ** 6;
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off + point));
}

export function armSkin(side: Side, along: number): Skin {
  return side === 'L' ? chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW]], 0.045) : chainSkin(along, B.upperArmR, [[B.foreArmR, ELBOW]], 0.045);
}

/**
 * How far the arms hang where the shoulder is drawn: half way between a blow overhead and an arm at rest. Drawn stretched
 * out, the cloth would fold into itself whenever he stands.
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
