/**
 * The surface of her body at rest: trunk, leg and arm as functions that give a point `off` metres off the skin. Every layer of
 * her clothes is a sheet over these, so nothing cuts through anything and she shows through the cloth. Limbs are given for her
 * left side; the right one is its mirror image.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B } from '../bones';
import type { Side } from '../bones';
import type { Skin } from '../meshBuilder';
import { squared } from '../kettle/figureForm';
import { bell, curves } from '../voss/figureForm';
import { PROPORTIONS } from './build';

/** Height, half width, how far front and back stand from the middle plane, and where between them she is widest. */
const TRUNK = curves([
  [0.71, 0.121, 0.046, 0.08, -0.011], [0.755, 0.1275, 0.055, 0.09, -0.011], [0.79, 0.1305, 0.064, 0.0965, -0.011], [0.82, 0.128, 0.069, 0.095, -0.01],
  [0.85, 0.12, 0.07, 0.087, -0.008], [0.88, 0.108, 0.0675, 0.0745, -0.005], [0.91, 0.0955, 0.063, 0.0625, -0.001], [0.94, 0.0875, 0.0595, 0.0535, 0.002],
  [0.965, 0.0875, 0.0595, 0.0525, 0.002], [0.99, 0.094, 0.062, 0.058, 0], [1.02, 0.1035, 0.0655, 0.067, -0.003], [1.045, 0.111, 0.0675, 0.0745, -0.005],
  [1.066, 0.1155, 0.0665, 0.079, -0.007], [1.1, 0.117, 0.06, 0.08, -0.01],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.066;
export const NECKLINE = 1.246;

/** One soft form across both sides, fuller below than above. */
function bust(x: number, y: number): number {
  const aside = Math.abs(x);
  const across = aside > 0.041 ? bell(aside - 0.041, 0.042) : 1 - 0.17 * (1 - (aside / 0.041) ** 2);
  return 0.03 * across * bell(y - 1.038, y > 1.038 ? 0.055 : 0.033);
}

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const x = squared(s, 2.25) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.25) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  if (c > 0) z += bust(x, y) * smoothstep(c * 2.5);
  else {
    // Shoulder blades, the furrow of the spine between them, and the seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.005 * bell(Math.abs(x) - 0.06, 0.034) * bell(y - 1.075, 0.048) + 0.008 * bell(Math.abs(x) - 0.063, 0.043) * bell(y - 0.795, 0.046));
    z += 0.006 * bell(x, 0.017) * bell(y - 0.98, 0.1) + 0.007 * bell(x, 0.016) * bell(y - 0.785, 0.04);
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
  leave.copy(from).sub(section(CHEST - 0.01, angle, off, below)).multiplyScalar(100 * (0.115 + 0.235 * s * s));
  const flat = 1 - s * s;
  enter.set(-0.39 * s * Math.abs(s), 0.045 * s * s + flat * (c > 0 ? 0.08 : 0.105), flat * (c > 0 ? -0.06 : 0.03));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.049 + off * 0.6) * s, 1.171 - 0.02 * Math.max(0, c) + 0.008 * Math.max(0, -c) + off * 0.8, -0.021 + (0.049 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/** Bones of the trunk by height: each bend close to its joint, over as much height as there is between them. */
export function trunkSkin(height: number): Skin {
  if (height < 0.925) return chainSkin(height, B.hips, [[B.spine1, 0.897]], 0.028);
  return height < 0.985 ? chainSkin(height, B.spine1, [[B.spine2, 0.955]], 0.03) : chainSkin(height, B.spine2, [[B.spine3, 1.04]], 0.054);
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.07, 0.0855, 0.0275, 0.034, 0.042, -0.01], [0.095, 0.0852, 0.0268, 0.031, 0.0385, -0.01], [0.125, 0.0849, 0.0262, 0.0282, 0.036, -0.009], [0.165, 0.0843, 0.028, 0.0282, 0.0382, -0.0095],
  [0.205, 0.0836, 0.032, 0.0292, 0.0445, -0.0115], [0.24, 0.0829, 0.0375, 0.0306, 0.0525, -0.014], [0.275, 0.0822, 0.0425, 0.0322, 0.0605, -0.0165],
  [0.305, 0.0815, 0.0446, 0.0334, 0.0645, -0.0175], [0.335, 0.0808, 0.0442, 0.035, 0.0628, -0.0148], [0.365, 0.0802, 0.0425, 0.037, 0.056, -0.0095],
  [0.39, 0.0798, 0.0408, 0.0396, 0.0492, -0.005], [0.42, 0.0793, 0.0402, 0.0432, 0.0452, -0.001], [0.455, 0.0788, 0.0412, 0.0465, 0.0432, 0.002],
  [0.48, 0.0784, 0.0428, 0.0476, 0.0452, 0.003], [0.52, 0.0776, 0.0462, 0.0512, 0.0512, 0.003], [0.56, 0.0768, 0.0512, 0.0572, 0.0575, 0.004],
  [0.61, 0.0755, 0.0572, 0.0648, 0.0665, 0.003], [0.66, 0.0742, 0.0608, 0.0692, 0.0748, 0.001], [0.72, 0.0728, 0.0632, 0.0692, 0.084, -0.003],
]);

/** Her left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  // The two heads of the calf, the inner one lower, the edge of the shin and the knee cap.
  const muscle = 0.0032 * bell(angle - 2.5, 0.55) * bell(y - 0.315, 0.042) + 0.0036 * bell(angle - 3.95, 0.55) * bell(y - 0.29, 0.042)
    + 0.0016 * bell(angle, 0.3) * bell(y - 0.23, 0.11) + 0.003 * bell(angle, 0.55) * bell(y - 0.445, 0.024);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.098]], y > 0.28 ? 0.06 : 0.028);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // On her side it does so higher up and more slowly: a leg set far out would push up a shelf there.
  const flank = smoothstep((aside - 0.09) / 0.038);
  const line = 0.722 + Math.max(lerp(0.22, 0.58, smoothstep((p.z - 0.022) / 0.055)), 0.42 * flank) * aside;
  // In the middle, where both legs meet, it all stays with the hips.
  const share = smoothstep((line - p.y) / lerp(0.105, 0.16, flank) + 0.5) * smoothstep((aside + Math.max(0, 0.722 - p.y) * 1.2) / 0.042);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

/** Metres from the shoulder joint, then the radius up, down, to the front and to the back. */
const ARM = curves([
  [-0.02, 0.033, 0.04, 0.039, 0.039], [0, 0.034, 0.041, 0.039, 0.039], [0.06, 0.035, 0.038, 0.037, 0.036], [0.12, 0.033, 0.034, 0.034, 0.033], [0.18, 0.03, 0.03, 0.031, 0.03],
  [0.223, 0.029, 0.029, 0.029, 0.032], [0.26, 0.03, 0.03, 0.031, 0.03], [0.32, 0.027, 0.027, 0.028, 0.027], [0.38, 0.0225, 0.022, 0.024, 0.0225], [0.43, 0.0195, 0.0185, 0.022, 0.02],
]);
export const SHOULDER = new Vector3(...PROPORTIONS.upperArm);
const ELBOW = PROPORTIONS.foreArm[0] - PROPORTIONS.upperArm[0];

/** Her left arm, stretched out to the side, the angle from the front (0) toward the top (90 degrees). */
export function arm(along: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return out.set(SHOULDER.x + along, SHOULDER.y + s * (ARM(along, s > 0 ? 1 : 2) + off), SHOULDER.z + c * (ARM(along, c > 0 ? 3 : 4) + off));
}

export const armSkin = (side: Side, along: number): Skin =>
  side === 'L' ? chainSkin(along, B.upperArmL, [[B.foreArmL, ELBOW]], 0.042) : chainSkin(along, B.upperArmR, [[B.foreArmR, ELBOW]], 0.042);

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
