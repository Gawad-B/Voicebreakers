/**
 * The surface of his body at rest: trunk, legs and arms as functions that give a point `off` metres off the skin. Every
 * layer of his clothes is a sheet over these, so nothing cuts through anything and the body shows through the cloth.
 * Limbs are given for his left side; the right one is their mirror image.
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
  [0.8, 0.238, 0.095, 0.16, -0.02], [0.84, 0.245, 0.118, 0.178, -0.02], [0.88, 0.248, 0.142, 0.19, -0.018], [0.94, 0.248, 0.17, 0.192, -0.014],
  [0.99, 0.249, 0.192, 0.184, -0.008], [1.03, 0.253, 0.213, 0.177, 0], [1.06, 0.261, 0.237, 0.175, 0.006], [1.09, 0.264, 0.265, 0.177, 0.012],
  [1.12, 0.269, 0.284, 0.18, 0.016], [1.155, 0.273, 0.288, 0.184, 0.016], [1.19, 0.275, 0.276, 0.188, 0.012], [1.23, 0.277, 0.253, 0.193, 0.004],
  [1.28, 0.28, 0.226, 0.2, -0.006], [1.33, 0.284, 0.206, 0.207, -0.014], [1.37, 0.286, 0.193, 0.212, -0.02], [1.41, 0.286, 0.178, 0.213, -0.026],
  [1.46, 0.285, 0.158, 0.208, -0.03],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.41;
export const NECKLINE = 1.61;

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const power = lerp(2.4, 2.12, bell(y - 1.13, 0.09));
  const x = squared(s, power) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, power) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  const aside = Math.abs(x);
  if (c > 0) {
    // An old strong man's chest: two broad low forms, and the hollow under them where the belly begins.
    z += smoothstep(c * 2.5) * (0.014 * bell(aside - 0.115, 0.08) * bell(y - 1.365, 0.05) - 0.006 * bell(x, 0.03) * bell(y - 1.37, 0.06));
  } else {
    // Shoulder blades, the long furrow of the spine, the hollow of the loins and a heavy seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.013 * bell(aside - 0.13, 0.07) * bell(y - 1.41, 0.075) + 0.024 * bell(aside - 0.115, 0.08) * bell(y - 0.895, 0.07));
    z += 0.013 * bell(x, 0.032) * bell(y - 1.27, 0.17) + 0.016 * bell(x, 0.024) * bell(y - 0.87, 0.055);
  }
  return out.set(x, y, z);
}

const from = new Vector3();
const below = new Vector3();
const leave = new Vector3();
const enter = new Vector3();

/**
 * The trunk at a height and an angle from the front (0) toward his left (90 degrees) to the back. Above `CHEST` the way
 * runs over collar bone and shoulder to the root of the neck.
 */
export function trunk(height: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  if (height <= CHEST) return section(height, angle, off, out);
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const t = clamp01((height - CHEST) / (NECKLINE - CHEST));
  section(CHEST, angle, off, from);
  leave.copy(from).sub(section(CHEST - 0.01, angle, off, below)).multiplyScalar(100 * (0.17 + 0.3 * s * s));
  const flat = 1 - s * s;
  // Behind, the round of a back that has carried much; at the sides the slope of the shoulders; in front the hollow over the
  // breastbone, where the beard has room when he bows his head.
  enter.set(-0.82 * s * Math.abs(s), 0.075 * s * s + flat * (c > 0 ? 0.13 : 0.15), flat * (c > 0 ? 0.045 : 0.13));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.092 + 0.015 * smoothstep(0.9 - c) + off * 0.6) * s, 1.603 + 0.024 * s * s - 0.032 * Math.max(0, c) + 0.046 * Math.max(0, -c) + off * 0.7, -0.043 + ((c > 0 ? 0.09 : 0.097) + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/**
 * Bones of the trunk by height. Above the waist the bend is spread over all of it, past the bone in the middle: his belly lies so
 * far before his spine that at a joint of its own the breast would fold down over the bib when he leans forward.
 */
export function trunkSkin(height: number): Skin {
  if (height < 1.105) return chainSkin(height, B.hips, [[B.spine1, 1.055]], 0.05);
  const share = clamp01((height - 1.105) / (CHEST - 1.105));
  return share < 1 ? [B.spine1, B.spine3, share] : [B.spine3, B.spine3, 0];
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.1, 0.165, 0.051, 0.045, 0.07, -0.018], [0.14, 0.1645, 0.05, 0.046, 0.066, -0.016], [0.19, 0.163, 0.054, 0.05, 0.068, -0.016], [0.24, 0.161, 0.064, 0.055, 0.08, -0.018],
  [0.3, 0.158, 0.0765, 0.061, 0.099, -0.023], [0.35, 0.156, 0.082, 0.0645, 0.109, -0.026], [0.39, 0.154, 0.082, 0.0675, 0.109, -0.024], [0.43, 0.152, 0.079, 0.0725, 0.098, -0.016],
  [0.47, 0.15, 0.0765, 0.0795, 0.084, -0.006], [0.51, 0.149, 0.077, 0.0865, 0.08, 0], [0.55, 0.1475, 0.0815, 0.0895, 0.085, 0.003], [0.6, 0.1455, 0.093, 0.0965, 0.1, 0.002],
  [0.66, 0.143, 0.108, 0.108, 0.118, 0], [0.73, 0.14, 0.12, 0.119, 0.136, -0.004], [0.8, 0.136, 0.125, 0.123, 0.152, -0.01],
]);

/** His left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  // The knee cap, the muscle above it on the inner side, and the long one outside.
  const muscle = 0.011 * bell(angle, 0.7) * bell(y - 0.525, 0.036)
    + 0.007 * bell(angle + 0.75, 0.5) * bell(y - 0.605, 0.045)
    + 0.006 * bell(angle - 0.9, 0.6) * bell(y - 0.74, 0.1);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.125]], y > 0.3 ? 0.075 : 0.04);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // On his side it does so higher up and more slowly: a leg set far out would push up a shelf there.
  const flank = smoothstep((aside - 0.16) / 0.08);
  const line = 0.79 + Math.max(lerp(0.2, 0.5, smoothstep((p.z - 0.04) / 0.1)), 0.36 * flank) * aside;
  // In the middle, where both legs meet, it all stays with the hips.
  const share = smoothstep((line - p.y) / lerp(0.15, 0.24, flank) + 0.5) * smoothstep((aside + Math.max(0, 0.8 - p.y) * 1.2) / 0.07);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.05, 0.082, 0.083, 0.083], [0.0, 0.05, 0.083, 0.086, 0.086], [0.06, 0.053, 0.085, 0.088, 0.087], [0.12, 0.0675, 0.085, 0.086, 0.084],
  [0.18, 0.0735, 0.079, 0.081, 0.077], [0.24, 0.0655, 0.068, 0.073, 0.069], [0.29, 0.059, 0.059, 0.066, 0.066], [0.325, 0.057, 0.0565, 0.062, 0.069],
  [0.35, 0.058, 0.057, 0.063, 0.067], [0.39, 0.06, 0.059, 0.066, 0.063],
]);

export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
/** From the shoulder joint to the elbow, and to where the bark has covered the skin. */
const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];
export const SKIN_END = ELBOW + 0.05;

/** His left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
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
