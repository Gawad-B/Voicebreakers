/**
 * His arms of root from below the elbow, hands included. Both are built as his left one, and what is built for the right is
 * mirrored on its way into the mesh; only what grows on them differs.
 */
import { Vector3 } from 'three';
import { B, fingerBone, SIDES } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { forearm } from './armsFore';
import { growth } from './armsGrowth';
import { hand } from './armsHand';
import { thumb } from './armsThumb';

/** The bones of his left arm and what answers each on the right. */
const RIGHT: ReadonlyMap<number, number> = new Map([
  [B.upperArmL, B.upperArmR], [B.foreArmL, B.foreArmR], [B.handL, B.handR],
  ...Array.from({ length: 15 }, (_, k) => [fingerBone('L', Math.floor(k / 3), k % 3), fingerBone('R', Math.floor(k / 3), k % 3)] as const),
]);

/** What `build` adds for his left arm is put on this side, mirrored on the right with its faces turned about. */
function placed(b: MeshBuilder, side: Side, build: () => void): void {
  if (side === 'L') return build();
  const { vertex, tri, quad } = b;
  const at = new Vector3();
  b.vertex = (p, color, [first, second, share], glow, extra) => {
    at.copy(p).setX(-p.x);
    const plain = extra?.plain?.clone();
    if (plain) plain.x *= -1;
    return vertex.call(b, at, color, [RIGHT.get(first)!, RIGHT.get(second)!, share], glow, plain ? { ...extra, plain } : extra);
  };
  b.tri = (x, y, z) => tri.call(b, x, z, y);
  b.quad = (x, y, z, w) => quad.call(b, x, w, z, y);
  build();
  Object.assign(b, { vertex, tri, quad });
}

export function arms(b: MeshBuilder, rig: Rig): void {
  const held = b.line;
  for (const side of SIDES) {
    placed(b, side, () => {
      b.line = held * 0.8;
      forearm(b);
      b.line = held * 0.65;
      hand(b, rig);
      thumb(b, rig);
      b.line = held * 0.55;
      growth(b, side);
    });
  }
  b.line = held;
}
