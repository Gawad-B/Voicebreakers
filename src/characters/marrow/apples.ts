/** Three red apples on cords at his right hip, picked on the way: each swings on a bone of its own. */
import { Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { tube } from '../kettle/gauntletsForm';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { sheet } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { leaf } from './armsGrowth';
import { C } from './build';
import { fine } from './figureFittings';
import { trunk } from './figureForm';

/** Where round him they are tied (the front is 0, his right side -90 degrees), how far they hang down and stand out, how large, and which way the leaf points. */
const APPLES: readonly (readonly [angle: number, down: number, out: number, radius: number, leaf: number])[] = [
  [-1.68, 0.155, 0.08, 0.041, 0.5], [-1.82, 0.25, 0.086, 0.044, 2.4], [-2.0, 0.165, 0.07, 0.039, 3.6],
];
const TIED = 1.066;

/** Its outline from the flower's end below to the bottom of the dimple above: how far out and how high, in radii. */
const OUTLINE = [[0, -0.76], [0.22, -0.9], [0.52, -0.86], [0.84, -0.52], [1, -0.02], [0.98, 0.36], [0.78, 0.74], [0.5, 0.88], [0.24, 0.76], [0, 0.5]] as const;
const ROUND = 14;

function apple(b: MeshBuilder, at: Vector3, r: number, way: number, skin: Skin): void {
  const place = (a: number, out: number, up: number): Vector3 => {
    // Five soft ribs, clearest below, as an apple has them.
    const rib = 1 + 0.03 * Math.cos(a * 5) * Math.max(0, 0.4 - up);
    return new Vector3(at.x + Math.cos(a) * out * r * rib, at.y + up * r, at.z + Math.sin(a) * out * r * rib);
  };
  sheet(b, {
    nu: ROUND, nv: OUTLINE.length - 1, closed: true, flip: true, color: C.apple,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / ROUND;
      const [out, up] = OUTLINE[j]!;
      // The underside and the dimple lie in shade.
      return { p: place(a, out, up), paint: j > 7 ? 0.2 : up < -0.42 ? 0.2 : up < 0 ? 0.62 : 1, skin };
    },
  });
  // One highlight, a bent drop high on the side that is seen from in front.
  const shine = [[0.12, 0.62], [0.3, 0.7], [0.55, 0.62], [0.75, 0.42]] as const;
  fine(b, 0, () => sheet(b, {
    nu: 2, nv: shine.length - 1, color: C.petal,
    at: (i, j) => {
      const [turn, up] = shine[j]!;
      const wide = 0.09 * bell(j - 1.3, 1.5) * (i - 1);
      const out = Math.sqrt(Math.max(0, 1 - ((up + wide) * 0.96) ** 2)) + 0.03;
      return { p: place(2.35 - turn, out, up + wide), skin };
    },
  }));
  // The stalk, and a leaf at its foot.
  const foot = at.clone().setY(at.y + r * 0.5);
  fine(b, 0.7, () => {
    tube(b, [foot, foot.clone().add(new Vector3(0.001, r * 0.45, 0)), foot.clone().add(new Vector3(0.004, r * 0.85, 0.002))], [0.0026, 0.0024, 0.0034], { sides: 5, color: C.stem, skin });
    leaf(b, foot.clone().setY(at.y + r * 0.92), new Vector3(Math.cos(way) * 0.8, 0.45, Math.sin(way) * 0.8).normalize(), new Vector3(0, 1, 0), r * 1.15, C.leaf, skin);
  });
}

export function apples(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const held = b.line;
  b.line = held * 0.8;
  const chains = APPLES.map(([angle, down, out, r, way]): ChainSpec => {
    // They hang from under the band, whose lower edge hides the knot.
    const from = trunk(TIED, angle, 0.024);
    const at = new Vector3(from.x + Math.sin(angle) * out, from.y - down, from.z + Math.cos(angle) * out);
    const [bone] = addChain(rig, B.hips, [from]) as [number];
    const skin = rigid(bone);
    const top = at.clone().setY(at.y + r * 1.3);
    // The cord leaves the band over a small loop, and is knotted round the stalk.
    const path = [0, 0.3, 0.65, 1].map((t) => from.clone().lerp(top, t));
    tube(b, path, [0.0042, 0.0036, 0.0036, 0.0036], { sides: 5, color: C.cord, skin });
    tube(b, [-0.007, -0.004, 0.003, 0.006].map((y) => top.clone().setY(top.y + y)), [0, 0.0072, 0.0072, 0], { sides: 6, color: C.cord, skin });
    apple(b, at, r, way, skin);
    // Hung as he carries them, a little out from the hip: with their full weight they would lie on his thigh.
    return { bones: [bone], end: at, stiffness: 0.16, damping: 0.84, gravity: 3, maxAngle: 0.45 };
  });
  b.line = held;
  return chains;
}
