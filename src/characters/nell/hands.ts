import { hand } from '../body';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import { PROPORTIONS } from './build';
import { NELL_COLOURS as C } from './colours';
import { grip } from './puppets';

/**
 * The common hand, with four curled fingers laid over the end of its palm and the thumb wrapped round the rod, so that a fist seen
 * end-on is not a block.
 */
export function thinHand(b: MeshBuilder, rig: Rig, side: Side): void {
  const k = PROPORTIONS.handScale;
  const bone = side === 'L' ? B.handL : B.handR;
  b.line = 0.6;
  hand(b, rig, side, C.skin, k);
  // Four curled fingers over the end of the palm, each a round bar from the knuckle to under the fist.
  const wrist = rig.restPos[bone]!;
  const s = sideSign(side);
  for (const [z, r] of [[0.032, 0.0108], [0.01, 0.0114], [-0.012, 0.011], [-0.032, 0.0095]] as const) {
    const bar = [[0.088, 0.012], [0.117, 0.006], [0.116, -0.018], [0.09, -0.027]] as const;
    loft(b, bar.map(([x, y]) => ({ p: v(wrist.x + s * x * k, wrist.y + y * k, wrist.z + 0.003 + z * k), rx: r * k, rz: r * k, color: C.skin, skin: rigid(bone) })),
      { segments: 7, side: v(0, 0, 1), capStart: true, capEnd: true, spacing: 1 });
  }
  // Across the top of the fist, round the rod where it leaves it.
  const hold = grip(rig, side);
  const way = [v(wrist.x + s * 0.03 * k, wrist.y - 0.002, wrist.z + 0.03 * k), v(hold.x - s * 0.008, hold.y + 0.016, wrist.z + 0.047 * k),
    v(hold.x + s * 0.02, hold.y + 0.004, wrist.z + 0.045 * k)];
  loft(b, way.map((p, i) => ({ p, rx: (0.0155 - i * 0.0028) * k, rz: (0.0155 - i * 0.0028) * k, color: C.skin, skin: rigid(bone) })),
    { segments: 8, side: v(0, 0, 1), capStart: true, capEnd: true, spacing: 0.02 });
  b.line = 1;
}
