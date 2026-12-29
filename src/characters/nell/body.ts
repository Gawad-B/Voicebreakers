import { torsoRings } from '../body';
import { B } from '../bones';
import { buildHead, buildNeck } from '../head';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { arms } from './arms';
import { HEAD, PROPORTIONS, TRUNK } from './build';
import { puppetCase } from './case';
import { coat } from './coat';
import { NELL_COLOURS as C } from './colours';
import { hair } from './hair';
import { legs } from './legs';
import { puppets } from './puppets';
import { spectacles } from './spectacles';

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  buildNeck(b, HEAD, C.skin, PROPORTIONS.neck[1], 0.033);
  b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    hair(b);
    spectacles(b);
  });
  // The black top with its high neck.
  loft(b, torsoRings(rig, TRUNK.slice(2), C.top, 0.003), { segments: 28, capEnd: true });
  // Wider than the neck by enough that the skin never shows through when the head tips.
  loft(b, [[1.162, 0.046], [1.2, 0.0405], [1.235, 0.04], [1.243, 0.042]].map(([y, r], i) =>
    ({ p: v(0, y!, -0.0075), rx: r!, rz: r!, color: C.top, skin: i < 2 ? [B.spine3, B.neck, 0.5] as const : [B.neck, B.head, 0.3] as const })),
  { segments: 20, stitched: true });
  legs(b, rig);
  const swings = coat(b, rig);
  puppetCase(b, rig);
  arms(b, rig);
  return [...swings, ...puppets(b, rig)];
}
