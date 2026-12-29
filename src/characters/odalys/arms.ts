import type { Vector3 } from 'three';
import { armRings, hand } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { circleOutline, clump, ellipsoid, extrude, loft, v } from '../shapes';
import { PROPORTIONS } from './build';
import { ODALYS_COLOURS as C } from './colours';

const Z = v(0, 0, 1);

/** The common hand, with four curled fingers laid over the end of its palm, so that a fist seen end-on is not a block. */
function strongHand(b: MeshBuilder, rig: Rig, side: Side): void {
  const k = PROPORTIONS.handScale;
  const bone = side === 'L' ? B.handL : B.handR;
  b.line = 0.6;
  hand(b, rig, side, C.skin, k);
  const wrist = rig.restPos[bone]!;
  const s = sideSign(side);
  for (const [z, r] of [[0.033, 0.0116], [0.011, 0.0122], [-0.012, 0.0118], [-0.033, 0.0102]] as const) {
    const bar = [[0.088, 0.012], [0.119, 0.006], [0.118, -0.019], [0.09, -0.028]] as const;
    loft(b, bar.map(([x, y]) => ({ p: v(wrist.x + s * x * k, wrist.y + y * k, wrist.z + 0.003 + z * k), rx: r * k, rz: r * k, color: C.skin, skin: rigid(bone) })),
      { segments: 7, side: Z, capStart: true, capEnd: true, spacing: 1 });
  }
  b.line = 1;
}

/** A brass button on the outer side of a sleeve. */
function cuffButton(b: MeshBuilder, at: Vector3, skin: Skin): void {
  extrude(b, circleOutline(0.012, 10), at, v(1, 0, 0), v(0, 0, -1), 0.008, C.brass, skin);
}

/** Their left arm keeps its velvet sleeve, with a deep turned-back cuff over a cream wristband. */
function velvetArm(b: MeshBuilder, rig: Rig): void {
  b.line = 1.25;
  ellipsoid(b, v(0.222, 1.292, -0.012), 0.078, 0.072, 0.08, C.velvet, [B.shoulderL, B.upperArmL, 0.4], 16, 10);
  loft(b, armRings(rig, 'L', [[-0.1, 0.06, C.velvet], [0.08, 0.079, C.velvet], [0.3, 0.075, C.velvet], [0.6, 0.066, C.velvet],
    [0.86, 0.058, C.velvet, 0.06, 1.8], [1.0, 0.059, C.velvet], [1.14, 0.063, C.velvet, 0.06, 0.4], [1.45, 0.059, C.velvet, 0.04, 2],
    [1.7, 0.05, C.velvet], [1.8, 0.047, C.velvet]]), { segments: 16, side: Z, capStart: true, spacing: 0.055, stitched: true });
  b.line = 1.4;
  loft(b, armRings(rig, 'L', [[1.7, 0.05, C.velvetDeep], [1.73, 0.064, C.velvetDeep], [1.9, 0.061, C.velvetDeep], [1.92, 0.05, C.velvetDeep]]),
    { segments: 16, side: Z, capStart: true, capEnd: true, stitched: true });
  loft(b, armRings(rig, 'L', [[1.88, 0.044, C.cream], [1.91, 0.047, C.cream], [1.99, 0.044, C.cream]]), { segments: 16, side: Z, capStart: true, capEnd: true });
  const wrist = rig.restPos[B.handL]!;
  const elbow = rig.restPos[B.foreArmL]!;
  for (const t of [0.77, 0.86]) {
    const at = elbow.clone().lerp(wrist, t);
    at.y += 0.063;
    b.line = 0.7;
    cuffButton(b, at, rigid(B.foreArmL));
  }
  b.line = 1;
}

/** Their right sleeve is torn off at the shoulder: a frayed edge, a cream shirt sleeve rolled above the elbow and a thick bare forearm. */
function shirtArm(b: MeshBuilder, rig: Rig): void {
  ellipsoid(b, v(-0.214, 1.292, -0.012), 0.066, 0.065, 0.07, C.cream, [B.shoulderR, B.upperArmR, 0.4], 14, 9);
  loft(b, armRings(rig, 'R', [[-0.08, 0.055, C.cream], [0.1, 0.072, C.cream], [0.35, 0.071, C.cream, 0.04, 1], [0.6, 0.07, C.cream, 0.06, 3], [0.74, 0.066, C.cream]]),
    { segments: 16, side: Z, capStart: true, spacing: 0.05 });
  // The roll: two fat turns.
  for (const [t, r] of [[0.74, 0.073], [0.83, 0.07]] as const) {
    loft(b, armRings(rig, 'R', [[t - 0.045, r - 0.017, C.cream], [t - 0.02, r, C.cream, 0.04, t * 30], [t + 0.025, r, C.cream, 0.04, t * 30], [t + 0.055, r - 0.02, C.creamDeep]]),
      { segments: 16, side: Z, capStart: true, capEnd: true, stitched: true });
  }
  b.line = 0.75;
  loft(b, armRings(rig, 'R', [[0.83, 0.052, C.skin], [1.0, 0.052, C.skin], [1.16, 0.062, C.skin], [1.4, 0.057, C.skin], [1.7, 0.042, C.skin], [1.92, 0.036, C.skin], [2.02, 0.036, C.skin]]),
    { segments: 16, side: Z, spacing: 0.045 });
  b.line = 0.5;
  // Torn velvet round the shoulder, in ragged points of unequal length.
  const top = v(-0.246, 1.303, -0.012);
  const skin: Skin = [B.upperArmR, B.shoulderR, 0.3];
  const lengths = [0.055, 0.028, 0.044, 0.07, 0.03, 0.05, 0.026, 0.06, 0.036, 0.048, 0.024, 0.062, 0.034];
  lengths.forEach((length, i) => {
    const a = (Math.PI * 2 * i) / lengths.length;
    const at = (x: number, r: number): Vector3 => v(top.x - x, top.y + Math.sin(a) * r, top.z + Math.cos(a) * r);
    clump(b, at(-0.025, 0.074), at(length * 0.4, 0.081), at(length, 0.076 + (i % 3) * 0.004), 0.021, 0.0045, i % 3 ? C.velvet : C.velvetDeep,
      () => skin, v(0, Math.cos(a), -Math.sin(a)), 5, 3);
  });
  loft(b, [-0.02, 0.006, 0.02].map((x, i) => ({ p: v(top.x + 0.02 - x, top.y - 0.004, top.z), rx: 0.078 - i * 0.002, rz: 0.08 - i * 0.002, color: C.velvetDeep, skin })),
    { segments: 16, side: Z });
  b.line = 1;
}

export function arms(b: MeshBuilder, rig: Rig): void {
  velvetArm(b, rig);
  shirtArm(b, rig);
  for (const side of SIDES) strongHand(b, rig, side);
}
