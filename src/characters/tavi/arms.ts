import { armRings, hand } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { ellipsoid, loft, v } from '../shapes';
import { PROPORTIONS } from './build';
import { TAVI_COLOURS as C } from './colours';
import { Z } from './parts';

/**
 * The common hand, with four curled fingers laid over the end of its palm, two of them taped, so that a fist seen end-on
 * is not a block.
 */
function tapedHand(b: MeshBuilder, rig: Rig, side: Side): void {
  const k = PROPORTIONS.handScale;
  const bone = side === 'L' ? B.handL : B.handR;
  b.line = 0.6;
  hand(b, rig, side, C.skin, k);
  const wrist = rig.restPos[bone]!;
  const s = sideSign(side);
  ([[0.031, 0.0108], [0.01, 0.0114], [-0.012, 0.011], [-0.032, 0.0095]] as const).forEach(([z, r], i) => {
    const way = [[0.088, 0.012], [0.117, 0.006], [0.116, -0.018], [0.09, -0.027]] as const;
    const at = (x: number, y: number) => v(wrist.x + s * x * k, wrist.y + y * k, wrist.z + 0.003 + z * k);
    const ring = (x: number, y: number, radius: number, color: number) => ({ p: at(x, y), rx: radius * k, rz: radius * k, color, skin: rigid(bone) });
    loft(b, way.map(([x, y]) => ring(x, y, r, C.skin)), { segments: 7, side: Z, capStart: true, capEnd: true, spacing: 1 });
    // Tape round the first joint of the fore and middle fingers.
    if (i < 2) loft(b, [ring(0.1175, 0.005, r + 0.0016, C.tape), ring(0.117, -0.013, r + 0.0016, C.tape)], { segments: 8, side: Z, capStart: true, capEnd: true, spacing: 1 });
  });
  // Tape wound round the palm, behind the knuckles.
  const palm = (d: number, rx: number, rz: number) => ({ p: v(wrist.x + s * d * k, wrist.y, wrist.z + 0.003), rx: rx * k, rz: rz * k, color: C.tape, skin: rigid(bone), power: 2.8 });
  loft(b, [palm(0.05, 0.047, 0.0232), palm(0.078, 0.0486, 0.0215)], { segments: 14, side: Z, capStart: true, capEnd: true, spacing: 1 });
  b.line = 1;
}

/** The jacket sleeve, pushed up to below a sharp elbow, and the bare wiry forearm with tape at the wrist. */
function arm(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
  b.line = 1.25;
  ellipsoid(b, v(0.152 * s, 1.244, -0.012), 0.046, 0.04, 0.045, C.cobalt, [shoulder, upper, 0.4], 16, 10);
  loft(b, armRings(rig, side, [[-0.1, 0.038, C.cobalt], [0.08, 0.044, C.cobalt], [0.4, 0.035, C.cobalt, 0.04, 1], [0.72, 0.031, C.cobalt],
    [0.9, 0.031, C.cobalt, 0.07, 2.2], [1.02, 0.033, C.cobalt, 0, 0, -0.004], [1.13, 0.033, C.cobalt]]), { segments: 16, side: Z, capStart: true, stitched: true });
  b.line = 1.4;
  // The pushed-up cuff, gathered in two folds.
  loft(b, armRings(rig, side, [[1.08, 0.033, C.cobaltDeep], [1.11, 0.042, C.cobaltDeep, 0.05, 1], [1.17, 0.037, C.cobaltDeep], [1.21, 0.041, C.cobaltDeep, 0.05, 4],
    [1.26, 0.032, C.cobaltDeep]]), { segments: 16, side: Z, capStart: true, capEnd: true, stitched: true });
  b.line = 0.75;
  loft(b, armRings(rig, side, [[1.2, 0.028, C.skin], [1.36, 0.031, C.skin], [1.6, 0.025, C.skin], [1.85, 0.019, C.skin], [2.02, 0.02, C.skin]]),
    { segments: 14, side: Z });
  b.line = 0.5;
  loft(b, armRings(rig, side, [[1.83, 0.0196, C.tape], [1.845, 0.023, C.tape], [1.98, 0.023, C.tape], [1.995, 0.0196, C.tape]]), { segments: 14, side: Z, stitched: true });
  b.line = 1;
}

export function arms(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) {
    arm(b, rig, side);
    tapedHand(b, rig, side);
  }
}
