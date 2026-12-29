import { armRings } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { ellipsoid, loft, v } from '../shapes';
import { NELL_COLOURS as C } from './colours';
import { thinHand } from './hands';

/** Narrow velvet sleeves that widen to a turned-back cuff, the black sleeve of the top below it, and thin hands. */
export function arms(b: MeshBuilder, rig: Rig): void {
  const z = v(0, 0, 1);
  for (const side of SIDES) {
    const s = sideSign(side);
    const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
    // The sleeve's head, gathered on the shoulder.
    b.line = 1.3;
    ellipsoid(b, v(0.118 * s, 1.128, -0.002), 0.042, 0.038, 0.043, C.red, [shoulder, upper, 0.35], 18, 11);
    loft(b, armRings(rig, side, [[-0.12, 0.022, C.red], [0.05, 0.042, C.red], [0.2, 0.037, C.red, 0.06, 1], [0.55, 0.031, C.red],
      [0.85, 0.028, C.red, 0.06, 2.2], [1.0, 0.029, C.red], [1.15, 0.03, C.red, 0.07, 0.6], [1.4, 0.035, C.red, 0.05, 1.4], [1.66, 0.042, C.red, 0.04, 1.8]]),
    { segments: 16, side: z, capStart: true, thin: [0.15, 0.4], spacing: 0.05 });
    loft(b, armRings(rig, side, [[1.6, 0.041, C.redDeep], [1.63, 0.0475, C.redDeep], [1.74, 0.048, C.redDeep], [1.76, 0.038, C.redDeep]]),
      { segments: 20, side: z, capStart: true, capEnd: true, stitched: true });
    loft(b, armRings(rig, side, [[1.735, 0.047, C.gold], [1.75, 0.0505, C.gold], [1.766, 0.046, C.gold]]), { segments: 20, side: z, capStart: true, capEnd: true, spacing: 1 });
    b.line = 1;
    loft(b, armRings(rig, side, [[1.6, 0.024, C.top], [1.85, 0.0215, C.top], [1.93, 0.022, C.top]]), { segments: 14, side: z, capEnd: true });
    b.line = 0.7;
    loft(b, armRings(rig, side, [[1.86, 0.0185, C.skin], [2.03, 0.019, C.skin]]), { segments: 14, side: z });
    thinHand(b, rig, side);
    b.line = 1;
  }
}
