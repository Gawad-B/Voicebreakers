import type { Vector3 } from 'three';
import { B } from '../bones';
import { torsoSkin } from '../body';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ellipsoid, loft, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import { leaf } from './arms';
import { trunkPoint } from './build';
import { IBO_COLOURS as C } from './colours';

/** Dimpled at both ends, fuller above the middle. */
const SHAPE: readonly (readonly [number, number])[] = [[-0.8, 0.12], [-0.92, 0.42], [-0.72, 0.72], [-0.3, 0.95], [0.2, 1.03], [0.62, 0.92], [0.86, 0.66], [0.9, 0.36], [0.72, 0.08]];

function apple(b: MeshBuilder, centre: Vector3, r: number, hold: number): void {
  const skin = rigid(hold);
  const rings: Ring[] = SHAPE.map(([y, k]) => ({ p: v(centre.x, centre.y + y * r, centre.z), rx: k * r, rz: k * r, color: C.apple, skin }));
  loft(b, rings, { segments: 14, capStart: true, capEnd: true, spacing: 0.03 });
}

/** Three apples on cords at the right hip, each swinging by itself. */
export function apples(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const belt = trunkPoint(1.12, Math.PI + 0.42, 0.055);
  const hold = torsoSkin(rig, belt.y);
  torus(b, belt, v(1, 0, 0), v(0, 1, 0), 0.026, 0.008, C.cord, hold, 14);
  return ([[-0.055, -0.155, 0.075, 0.058], [-0.085, -0.27, -0.01, 0.066], [-0.025, -0.2, -0.085, 0.055]] as const).map(([x, y, z, r]) => {
    const centre = belt.clone().add(v(x, y, z));
    const top = centre.clone().add(v(0, r * 0.72, 0));
    const [link] = addChain(rig, B.hips, [belt]);
    const skin = rigid(link!);
    loft(b, [{ p: belt.clone(), rx: 0.006, rz: 0.006, color: C.cord, skin }, { p: top.clone().add(v(0, 0.012, 0)), rx: 0.006, rz: 0.006, color: C.cord, skin }],
      { segments: 6, spacing: 1 });
    b.line = 1.3;
    apple(b, centre, r, link!);
    b.line = 0.7;
    loft(b, [{ p: top.clone(), rx: 0.006, rz: 0.006, color: C.stem, skin }, { p: top.clone().add(v(0.008, 0.03, 0)), rx: 0.004, rz: 0.004, color: C.stem, skin }],
      { segments: 6, capEnd: true, spacing: 1 });
    ellipsoid(b, top.clone().add(v(0, 0.014, 0)), 0.01, 0.009, 0.01, C.cord, skin, 8, 5);
    leaf(b, top.clone().add(v(0, 0.012, 0)), v(-0.6, 0.35, z < 0 ? -0.6 : 0.6), v(0.2, 1, 0), 0.055, C.leaf, skin);
    b.line = 1;
    return { bones: [link!], end: centre, stiffness: 0.06, damping: 0.9, gravity: 7, maxAngle: 0.7 };
  });
}
