import { buildHead, buildNeck } from '../head';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { v } from '../shapes';
import type { ChainSpec } from '../springs';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { QUILL_COLOURS as C } from './colours';
import { headGear } from './gear';
import { clothes } from './jacket';
import { legs } from './legs';

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  buildNeck(b, HEAD, C.skin, PROPORTIONS.neck[1], 0.037);
  const worn = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    return headGear(b, rig);
  });
  const sash = clothes(b, rig);
  arms(b, rig);
  const ties = legs(b, rig);
  return [...worn, ...sash, ...ties];
}
