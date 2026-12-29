import { B } from '../bones';
import { buildHead } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { apples } from './apples';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { apron, legs, straps, trunk } from './clothes';
import { IBO_COLOURS as C } from './colours';
import { beard, features, headband } from './head';

/** Short and thick, leaning forward out of the shoulders. */
function neck(b: MeshBuilder): void {
  loft(b, [
    { p: v(0, 1.6, -0.055), rx: 0.135, rz: 0.12, color: C.skin, skin: [B.spine3, B.neck, 0.3] },
    { p: v(0, 1.7, -0.035), rx: 0.102, rz: 0.098, color: C.skin, skin: rigid(B.neck) },
    { p: v(0, 1.8, -0.018), rx: 0.098, rz: 0.092, color: C.skin, skin: [B.neck, B.head, 0.8] },
  ], { segments: 20 });
}

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  neck(b);
  b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    features(b);
    beard(b);
    headband(b);
  });
  trunk(b, rig);
  const tails = straps(b, rig);
  arms(b, rig, PROPORTIONS.handScale);
  legs(b, rig);
  const fruit = apples(b, rig);
  // Last, so the apron's bones come after the others.
  return [...tails, ...fruit, ...apron(b, rig)];
}
