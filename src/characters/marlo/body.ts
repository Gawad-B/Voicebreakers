import { B } from '../bones';
import { buildHead } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { arms } from './arms';
import { HEAD } from './build';
import { MARLO_COLOURS as C } from './colours';
import { features } from './features';
import { headGear } from './gear';
import { jumper } from './jumper';
import { lamp } from './lamp';
import { braces, legs } from './legs';
import { pack } from './pack';

/** A thick upright neck, red at the back from the weather. */
function neck(b: MeshBuilder): void {
  loft(b, [
    { p: v(0, 1.47, -0.022), rx: 0.102, rz: 0.092, color: C.skin, skin: [B.spine3, B.neck, 0.35] },
    { p: v(0, 1.565, -0.02), rx: 0.08, rz: 0.077, color: C.skin, skin: rigid(B.neck) },
    { p: v(0, 1.625, -0.012), rx: 0.081, rz: 0.076, color: C.skin, skin: [B.neck, B.head, 0.8] },
  ], { segments: 20 });
}

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  neck(b);
  const worn = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    features(b);
    return headGear(b, rig);
  });
  jumper(b, rig);
  legs(b, rig);
  const tails = braces(b, rig);
  arms(b, rig);
  pack(b, rig, lamp(b, rig));
  return [...worn, ...tails];
}
