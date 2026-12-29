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
  [0.76, 0.196, 0.084, 0.138, -0.024], [0.8, 0.212, 0.104, 0.152, -0.024], [0.84, 0.2195, 0.122, 0.157, -0.021], [0.88, 0.2195, 0.135, 0.154, -0.016],
  [0.92, 0.2135, 0.1425, 0.146, -0.01], [0.96, 0.201, 0.1445, 0.135, -0.004], [1.0, 0.1845, 0.141, 0.124, 0.001], [1.035, 0.171, 0.134, 0.117, 0.003],
  [1.065, 0.166, 0.129, 0.116, 0.003], [1.095, 0.1685, 0.127, 0.119, 0.002], [1.13, 0.178, 0.127, 0.126, 0], [1.165, 0.1885, 0.1265, 0.133, -0.004],
  [1.2, 0.197, 0.122, 0.138, -0.007], [1.24, 0.202, 0.113, 0.141, -0.01], [1.28, 0.203, 0.1, 0.14, -0.012],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.225;
export const NECKLINE = 1.425;

/** One soft form across both sides, fuller below than above. */
function bust(x: number, y: number): number {
  const aside = Math.abs(x);
  const across = aside > 0.078 ? bell(aside - 0.078, 0.07) : 1 - 0.18 * (1 - (aside / 0.078) ** 2);
  return 0.04 * across * bell(y - 1.187, y > 1.187 ? 0.075 : 0.055);
}

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const x = squared(s, 2.2) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.2) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  if (c > 0) z += bust(x, y) * smoothstep(c * 2.5);
  else {
    // A strong back, the furrow of the spine, and a round firm seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.006 * bell(Math.abs(x) - 0.1, 0.05) * bell(y - 1.24, 0.06) + 0.011 * bell(Math.abs(x) - 0.095, 0.065) * bell(y - 0.85, 0.06));
    z += 0.008 * bell(x, 0.022) * bell(y - 1.09, 0.12) + 0.012 * bell(x, 0.02) * bell(y - 0.835, 0.05);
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
  enter.set(-0.56 * s * Math.abs(s), 0.055 * s * s + flat * (c > 0 ? 0.09 : 0.12), flat * (c > 0 ? -0.09 : 0.045));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.066 + off * 0.6) * s, 1.338 - 0.024 * Math.max(0, c) + 0.009 * Math.max(0, -c) + off * 0.8, -0.018 + (0.064 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/** Bones of the trunk by height: each bend close to its joint, over as much height as there is between them. */
export function trunkSkin(height: number): Skin {
  if (height < 1.0) return chainSkin(height, B.hips, [[B.spine1, 0.955]], 0.04);
  return height < 1.09 ? chainSkin(height, B.spine1, [[B.spine2, 1.05]], 0.035) : chainSkin(height, B.spine2, [[B.spine3, 1.16]], 0.068);
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.05, 0.1705, 0.037, 0.038, 0.053, -0.012], [0.1, 0.17, 0.0405, 0.0405, 0.054, -0.012], [0.15, 0.1685, 0.0405, 0.0405, 0.053, -0.012], [0.2, 0.167, 0.047, 0.043, 0.061, -0.014],
  [0.25, 0.165, 0.0585, 0.0475, 0.077, -0.019], [0.3, 0.1625, 0.069, 0.052, 0.092, -0.024], [0.34, 0.1605, 0.074, 0.055, 0.0985, -0.026], [0.38, 0.158, 0.0735, 0.058, 0.0965, -0.024],
  [0.42, 0.155, 0.069, 0.062, 0.086, -0.016], [0.455, 0.1525, 0.0655, 0.0665, 0.075, -0.007], [0.49, 0.1495, 0.066, 0.071, 0.072, 0], [0.53, 0.144, 0.0725, 0.076, 0.078, 0.004],
  [0.58, 0.136, 0.0855, 0.086, 0.092, 0.004], [0.64, 0.127, 0.099, 0.099, 0.109, 0.002], [0.7, 0.1185, 0.1055, 0.109, 0.124, -0.002], [0.76, 0.1135, 0.105, 0.113, 0.138, -0.008],
]);

/** Their left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  // The knee cap, the muscle above it inside, the long one outside, and the two heads of the calf.
  const muscle = 0.008 * bell(angle, 0.7) * bell(y - 0.487, 0.032) + 0.005 * bell(angle + 0.75, 0.5) * bell(y - 0.56, 0.04)
    + 0.004 * bell(angle - 0.9, 0.6) * bell(y - 0.68, 0.1) + 0.003 * bell(Math.abs(angle) - 2.3, 0.45) * bell(y - 0.335, 0.05);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.115]], y > 0.3 ? 0.065 : 0.035);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // On their side it does so higher up and more slowly: a leg set far out would push up a shelf there.
  const flank = smoothstep((aside - 0.145) / 0.065);
  const line = 0.755 + Math.max(lerp(0.2, 0.5, smoothstep((p.z - 0.04) / 0.08)), 0.38 * flank) * aside;
  // In the middle, where both legs meet, it all stays with the hips.
  const share = smoothstep((line - p.y) / lerp(0.13, 0.2, flank) + 0.5) * smoothstep((aside + Math.max(0, 0.775 - p.y) * 1.2) / 0.055);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.047, 0.055, 0.057, 0.057], [0, 0.05, 0.058, 0.06, 0.06], [0.05, 0.054, 0.061, 0.061, 0.061], [0.1, 0.0545, 0.0605, 0.059, 0.058],
  [0.15, 0.052, 0.0575, 0.057, 0.055], [0.2, 0.0475, 0.052, 0.053, 0.0515], [0.245, 0.0445, 0.0465, 0.0485, 0.05], [0.27, 0.0445, 0.0455, 0.048, 0.052],
  [0.3, 0.0455, 0.0455, 0.05, 0.05], [0.34, 0.0455, 0.0455, 0.0515, 0.0475], [0.39, 0.0425, 0.0425, 0.049, 0.045], [0.44, 0.0365, 0.0365, 0.043, 0.04],
  [0.49, 0.0305, 0.0305, 0.037, 0.036], [0.526, 0.028, 0.028, 0.034, 0.033],
]);
export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
export const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];

/** Their left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off));
}

export const armSkin = (side: Side, along: number): Skin =>
  side === 'L' ? chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW]], 0.05) : chainSkin(along, B.upperArmR, [[B.foreArmR, ELBOW]], 0.05);

/**
 * How far the arms hang where the shoulder is drawn: half way between a blow overhead and an arm at rest. Drawn stretched
 * out, the cloth would fold into itself whenever they stand.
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
