/**
 * The surface of her body at rest: trunk and legs as functions that give a point `off` metres off the skin. Every layer of
 * her clothes is a sheet over these, so nothing cuts through anything and the dancer shows through the cloth.
 * The leg is given for her left side; the right one is its mirror image.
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
  [0.79, 0.13, 0.05, 0.09, -0.012], [0.82, 0.1345, 0.057, 0.097, -0.012], [0.855, 0.1365, 0.0695, 0.1055, -0.012], [0.885, 0.1325, 0.0745, 0.103, -0.01],
  [0.91, 0.1235, 0.0755, 0.0935, -0.008], [0.94, 0.109, 0.074, 0.078, -0.004], [0.97, 0.0965, 0.0695, 0.063, 0], [1.01, 0.0865, 0.0655, 0.0525, 0.003],
  [1.04, 0.0845, 0.0655, 0.052, 0.003], [1.07, 0.0905, 0.0685, 0.06, 0.001], [1.1, 0.1035, 0.073, 0.0735, -0.004], [1.13, 0.1185, 0.0765, 0.0845, -0.007],
  [1.163, 0.1275, 0.0745, 0.091, -0.009], [1.21, 0.13, 0.063, 0.09, -0.012],
]);

/** Up to here a height is a height; above it the way goes over the shoulders to the neck, where it ends at `NECKLINE`. */
export const CHEST = 1.163;
export const NECKLINE = 1.364;

/** One soft form across both sides, fuller below than above. */
function bust(x: number, y: number): number {
  const aside = Math.abs(x);
  const across = aside > 0.046 ? bell(aside - 0.046, 0.046) : 1 - 0.17 * (1 - (aside / 0.046) ** 2);
  return 0.038 * across * bell(y - 1.122, y > 1.122 ? 0.062 : 0.036);
}

function section(y: number, angle: number, off: number, out: Vector3): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = TRUNK(y, 4);
  const x = squared(s, 2.25) * (TRUNK(y, 1) + off);
  let z = mid + squared(c, 2.25) * (c > 0 ? TRUNK(y, 2) - mid + off : TRUNK(y, 3) + mid + off);
  if (c > 0) z += bust(x, y) * smoothstep(c * 2.5);
  else {
    // The long back of a dancer: shoulder blades, the furrow of the spine between them, and a firm seat.
    const behind = smoothstep(-c * 2);
    z -= behind * (0.006 * bell(Math.abs(x) - 0.068, 0.036) * bell(y - 1.17, 0.052) + 0.009 * bell(Math.abs(x) - 0.066, 0.045) * bell(y - 0.858, 0.05));
    z += 0.007 * bell(x, 0.018) * bell(y - 1.06, 0.12) + 0.008 * bell(x, 0.016) * bell(y - 0.848, 0.045);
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
  enter.set(-0.44 * s * Math.abs(s), 0.045 * s * s + flat * (c > 0 ? 0.09 : 0.12), flat * (c > 0 ? -0.07 : 0.035));
  const t2 = t * t;
  const t3 = t2 * t;
  const end = -2 * t3 + 3 * t2;
  out.set((0.055 + off * 0.6) * s, 1.294 - 0.024 * Math.max(0, c) + 0.008 * Math.max(0, -c) + off * 0.8, -0.016 + (0.054 + off * 0.6) * c);
  return out.multiplyScalar(end).addScaledVector(from, 1 - end).addScaledVector(leave, t3 - 2 * t2 + t).addScaledVector(enter, t3 - t2);
}

/** Bones of the trunk by height: each bend close to its joint, over as much height as there is between them. */
export function trunkSkin(height: number): Skin {
  if (height < 1.0) return chainSkin(height, B.hips, [[B.spine1, 0.968]], 0.03);
  return height < 1.066 ? chainSkin(height, B.spine1, [[B.spine2, 1.032]], 0.034) : chainSkin(height, B.spine2, [[B.spine3, 1.133]], 0.066);
}

/** Height, the middle of the leg, half width, front, back, and where between them it is widest. */
const LEG = curves([
  [0.07, 0.0948, 0.0305, 0.036, 0.046, -0.01], [0.095, 0.0945, 0.0298, 0.0335, 0.0425, -0.01], [0.125, 0.0942, 0.0288, 0.0305, 0.0398, -0.009], [0.17, 0.0935, 0.0308, 0.0305, 0.0418, -0.0095],
  [0.21, 0.0928, 0.0348, 0.0315, 0.0482, -0.0115], [0.25, 0.092, 0.0408, 0.033, 0.0575, -0.0145], [0.29, 0.0912, 0.0468, 0.0348, 0.0665, -0.0175],
  [0.325, 0.0905, 0.0496, 0.0362, 0.0712, -0.0185], [0.36, 0.0899, 0.0492, 0.038, 0.0692, -0.0155], [0.39, 0.0894, 0.0472, 0.0402, 0.0618, -0.01],
  [0.42, 0.0889, 0.0448, 0.0432, 0.0535, -0.005], [0.45, 0.0885, 0.0432, 0.047, 0.0485, -0.001], [0.49, 0.088, 0.0442, 0.0508, 0.0465, 0.002],
  [0.52, 0.0875, 0.0455, 0.052, 0.0485, 0.003], [0.56, 0.0866, 0.0502, 0.0562, 0.055, 0.003], [0.6, 0.0855, 0.0572, 0.0632, 0.062, 0.004],
  [0.66, 0.084, 0.0662, 0.0722, 0.0725, 0.003], [0.72, 0.0825, 0.0715, 0.0775, 0.0815, 0.001], [0.79, 0.081, 0.0725, 0.0775, 0.0925, -0.003],
]);

/** Where the middle of her leg lies to the side at a height. */
export const legMiddle = (y: number): number => LEG(y, 1);

/** Her left leg at a height, the angle from the front (0) toward the outside (90 degrees). */
export function leg(y: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = LEG(y, 5);
  // The two heads of the calf, the inner one lower, and the edge of the shin.
  const muscle = 0.0035 * bell(angle - 2.5, 0.55) * bell(y - 0.335, 0.045) + 0.004 * bell(angle - 3.95, 0.55) * bell(y - 0.31, 0.045)
    + 0.0018 * bell(angle, 0.3) * bell(y - 0.24, 0.12);
  const wide = LEG(y, 2) + off + muscle;
  const deep = (c > 0 ? LEG(y, 3) - mid : LEG(y, 4) + mid) + off + muscle;
  return out.set(LEG(y, 1) + squared(s, 2.1) * wide, y, mid + squared(c, 2.1) * deep);
}

/** Bones of the leg by height, from the thigh down; round the joint of the hip it is `hipSkin` that counts. */
export function legSkin(side: Side, y: number): Skin {
  const [thigh, shin, foot] = side === 'L' ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return chainSkin(-y, thigh, [[shin, -PROPORTIONS.shin[1]], [foot, -0.106]], y > 0.3 ? 0.066 : 0.03);
}

/** The thigh takes over along a line that rises from the crotch to the hip bone. */
export function hipSkin(side: Side, p: Vector3): Skin {
  const aside = Math.abs(p.x);
  // On her side it does so higher up and more slowly: a leg set far out would push up a shelf there.
  const flank = smoothstep((aside - 0.095) / 0.04);
  const line = 0.8 + Math.max(lerp(0.22, 0.58, smoothstep((p.z - 0.025) / 0.06)), 0.42 * flank) * aside;
  // In the middle, where both legs meet, it all stays with the hips.
  const share = smoothstep((line - p.y) / lerp(0.11, 0.17, flank) + 0.5) * smoothstep((aside + Math.max(0, 0.8 - p.y) * 1.2) / 0.045);
  return [B.hips, side === 'L' ? B.thighL : B.thighR, share];
}

const SHOULDER = PROPORTIONS.upperArm;
/**
 * How far the arms hang where the shoulder is drawn: half way between a blow overhead and an arm at rest. Drawn stretched
 * out, the cloth would fold into itself whenever she stands.
 */
export const DROP = 0.8;
const COS = Math.cos(DROP);
const SIN = Math.sin(DROP);

/** For a point on her left drawn with the arm hanging, that follows the arm by `share`: where it must lie at rest to come out there. */
export function unhang(p: Vector3, share: number): Vector3 {
  const c = lerp(1, COS, share);
  const s = SIN * share;
  const x = (p.x - SHOULDER[0]) / (c * c + s * s);
  const y = (p.y - SHOULDER[1]) / (c * c + s * s);
  return p.set(SHOULDER[0] + c * x - s * y, SHOULDER[1] + s * x + c * y, p.z);
}
