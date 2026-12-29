/**
 * Her arms, bare from the arm hole to the wrist: tape on the left hand, the glove with the line reel on the right. Both are
 * built as her left one, and what is built for the right is mirrored on its way into the mesh.
 */
import { Vector3 } from 'three';
import { B, fingerBone } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { upper } from './armsForm';
import { bareHand, gloveHand } from './armsHand';
import { reel } from './armsReel';
import { cuff, tape } from './armsWraps';

/** The bones her left arm hangs on and what answers each on the right. */
const RIGHT: ReadonlyMap<number, number> = new Map([
  [B.spine3, B.spine3], [B.upperArmL, B.upperArmR], [B.foreArmL, B.foreArmR], [B.handL, B.handR],
  ...Array.from({ length: 15 }, (_, k) => [fingerBone('L', Math.floor(k / 3), k % 3), fingerBone('R', Math.floor(k / 3), k % 3)] as const),
]);

/** What `build` adds for her left arm comes out on the right, its faces turned about. */
function mirrored(b: MeshBuilder, build: () => void): void {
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
  const drawn = (line: number, build: () => void): void => {
    b.line = held * line;
    build();
  };
  drawn(0.75, () => upper(b));
  drawn(0.5, () => bareHand(b, rig));
  drawn(0.5, () => tape(b, rig));
  mirrored(b, () => {
    drawn(0.75, () => upper(b));
    drawn(0.55, () => gloveHand(b, rig));
    drawn(0.65, () => cuff(b));
    drawn(0.7, () => reel(b, rig));
  });
  b.line = held;
}
