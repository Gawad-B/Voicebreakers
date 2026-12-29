import { armRings, hand } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { sheet } from '../sheet';
import { loft, rod, v } from '../shapes';
import { PROPORTIONS } from './build';
import { MARLO_COLOURS as C } from './colours';
import { sleeve } from './jumper';

/** A leather work glove: thick fingers, a flared stitched cuff, a sewn palm and three lines of stitching on the back. */
function glove(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const k = PROPORTIONS.handScale;
  const bone = side === 'L' ? B.handL : B.handR;
  const wrist = rig.restPos[bone]!;
  const skin = rigid(bone);
  b.line = 0.75;
  hand(b, rig, side, C.glove, k * 1.06);
  b.line = 1.35;
  loft(b, armRings(rig, side, [[1.7, 0.047, C.gloveDeep], [1.73, 0.064, C.glove], [1.9, 0.046, C.glove], [1.94, 0.05, C.gloveDeep], [1.98, 0.043, C.glove], [2.05, 0.036, C.glove]]),
    { segments: 14, side: v(0, 0, 1), capStart: true, stitched: true });
  // The second skin sewn over the palm.
  b.line = 0.75;
  sheet(b, {
    cols: 4, rows: 4, color: C.palm, lining: C.gloveDeep, thickness: 0.006, stitched: true, skin: () => skin,
    at: (a, t) => {
      const d = 0.008 + 0.098 * t;
      const w = 0.04 * (1 - 0.3 * Math.abs(t - 0.5));
      return v(wrist.x + s * d * k, wrist.y - 0.0265 * k - 0.002 * Math.sin(Math.PI * a), wrist.z + 0.003 + s * (a - 0.5) * 2 * w * k);
    },
  });
  for (const off of [-0.022, 0, 0.022]) {
    rod(b, v(wrist.x + s * 0.02 * k, wrist.y + 0.0245 * k, wrist.z + off * 0.8), v(wrist.x + s * 0.095 * k, wrist.y + 0.022 * k, wrist.z + off * 1.3),
      0.0042, 0.0032, C.gloveDeep, skin, 6);
  }
  b.line = 1;
}

export function arms(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) {
    sleeve(b, rig, side);
    loft(b, armRings(rig, side, [[1.04, 0.062, C.skin], [1.2, 0.068, C.skin], [1.36, 0.066, C.skin], [1.6, 0.05, C.skin], [1.85, 0.037, C.skin]]),
      { segments: 14, side: v(0, 0, 1) });
    glove(b, rig, side);
  }
}
