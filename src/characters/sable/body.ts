import { B } from '../bones';
import { buildHead, buildNeck } from '../head';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { cape } from './cape';
import { coat } from './coat';
import { SABLE_COLOURS as C } from './colours';
import { features } from './features';
import { hangingBraids, headHair } from './hair';
import { legs } from './legs';
import { torso } from './torso';

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  buildNeck(b, HEAD, C.skin, PROPORTIONS.neck[1], 0.036);
  // A long neck: the throat shows between the collar and the jaw.
  loft(b, [[1.43, 0.0385], [1.49, 0.0365]].map(([y, r]) => ({ p: v(0, y!, -0.007), rx: r!, rz: r!, color: C.skin, skin: [B.neck, B.head, y! > 1.45 ? 0.5 : 0.1] as const })),
    { segments: 18 });
  const ring = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    features(b);
    return headHair(b);
  });
  torso(b, rig);
  legs(b, rig);
  coat(b, rig);
  cape(b, rig);
  arms(b, rig);
  return hangingBraids(b, rig, ring);
}
