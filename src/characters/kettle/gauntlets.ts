/**
 * Her two steam gauntlets, hands included: brass boxing machines over forearm and fist. Both are built as her left one,
 * measured from the wrist, and the right one is its mirror image.
 */
import { Vector3 } from 'three';
import { B, SIDES, fingerBone } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { gauntletArm } from './gauntletsArm';
import { gauntletFist } from './gauntletsFist';

/** The bones of her left gauntlet and what answers each on the right. */
const RIGHT: ReadonlyMap<number, number> = new Map([
  [B.foreArmL, B.foreArmR], [B.handL, B.handR],
  [fingerBone('L', 0, 0), fingerBone('R', 0, 0)], [fingerBone('L', 0, 1), fingerBone('R', 0, 1)], [fingerBone('L', 0, 2), fingerBone('R', 0, 2)],
  [fingerBone('L', 2, 0), fingerBone('R', 2, 0)], [fingerBone('L', 2, 1), fingerBone('R', 2, 1)],
]);

/** What `build` adds as her left hand is put at the wrist of this side, mirrored on the right with its faces turned about. */
function placed(b: MeshBuilder, rig: Rig, side: Side, build: () => void): void {
  const { vertex, tri, quad } = b;
  const wrist = rig.restPos[B.handL];
  const s = side === 'L' ? 1 : -1;
  const bone = (i: number): number => (side === 'L' ? i : RIGHT.get(i)!);
  const at = new Vector3();
  b.vertex = (p, color, skin, glow, extra) => {
    at.copy(p).add(wrist);
    at.x *= s;
    const own: Skin = [bone(skin[0]), bone(skin[1]), skin[2]];
    return vertex.call(b, at, color, own, glow, extra);
  };
  if (side === 'R') {
    b.tri = (x, y, z) => tri.call(b, x, z, y);
    b.quad = (x, y, z, w) => quad.call(b, x, w, z, y);
  }
  build();
  Object.assign(b, { vertex, tri, quad });
}

export function gauntlets(b: MeshBuilder, rig: Rig): void {
  const held = b.line;
  b.line = held * 0.9;
  for (const side of SIDES) {
    placed(b, rig, side, () => {
      gauntletArm(b, B.foreArmL, B.handL);
      gauntletFist(b, rig);
    });
  }
  b.line = held;
}
