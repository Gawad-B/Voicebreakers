import { armRings, hand } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { ellipsoid, loft, v } from '../shapes';
import { PROPORTIONS } from './build';
import { SABLE_COLOURS as C } from './colours';

/** Raincoat sleeves with deep turned-back cuffs, and dark gloves. */
export function arms(b: MeshBuilder, rig: Rig): void {
  const z = v(0, 0, 1);
  for (const side of SIDES) {
    const s = sideSign(side);
    const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
    b.line = 1.3;
    ellipsoid(b, v(0.158 * s, 1.362, -0.002), 0.05, 0.046, 0.052, C.slate, [shoulder, upper, 0.35], 14, 8);
    b.line = 1;
    loft(b, armRings(rig, side, [[-0.14, 0.03, C.slate], [0.05, 0.052, C.slate], [0.2, 0.047, C.slate], [0.55, 0.042, C.slate], [0.86, 0.039, C.slate, 0.05, 2.4],
      [1.0, 0.04, C.slate], [1.13, 0.043, C.slate, 0.06, 0.6], [1.3, 0.04, C.slate, 0.03, 2], [1.55, 0.042, C.slate], [1.72, 0.04, C.slate]]),
    { segments: 14, side: z, capStart: true });
    b.line = 1.4;
    loft(b, armRings(rig, side, [[1.6, 0.043, C.slateDeep], [1.62, 0.052, C.slateDeep], [1.81, 0.049, C.slateDeep], [1.83, 0.037, C.slateDark]]),
      { segments: 16, side: z, capStart: true, capEnd: true, stitched: true });
    const fore = side === 'L' ? B.foreArmL : B.foreArmR;
    const wrist = rig.restPos[side === 'L' ? B.handL : B.handR]!;
    const elbow = rig.restPos[fore]!;
    b.line = 0.7;
    // Two buttons on the outside of each cuff.
    for (const t of [0.66, 0.75]) {
      const p = elbow.clone().lerp(wrist, t);
      ellipsoid(b, p.add(v(0, 0.05, 0)), 0.0085, 0.006, 0.0085, C.iron, [fore, fore, 0], 9, 6);
    }
    b.line = 1.1;
    loft(b, armRings(rig, side, [[1.8, 0.031, C.glove], [1.83, 0.035, C.glove], [1.94, 0.028, C.glove], [2.03, 0.027, C.glove]]),
      { segments: 12, side: z, capStart: true, stitched: true });
    b.line = 0.65;
    hand(b, rig, side, C.glove, PROPORTIONS.handScale);
    b.line = 1;
  }
}
