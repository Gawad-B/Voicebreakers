import { B } from '../bones';
import { buildHead, buildNeck } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { Vector2 } from 'three';
import { extrude, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { arms } from './arms';
import { HEAD, onBody, PROPORTIONS } from './build';
import { cap } from './cap';
import { TAVI_COLOURS as C } from './colours';
import { features } from './features';
import { hair } from './hair';
import { jacket } from './jacket';
import { legs } from './legs';
import { satchel, strap } from './satchel';

/** One more letter, pushed under the belt at their right hip. */
function tucked(b: MeshBuilder): void {
  const at = onBody(-0.058, 1.0, 1, 0.024);
  const right = v(0.92, 0.2, 0.3).normalize();
  const up = v(-0.2, 0.98, 0).normalize();
  b.line = 0.35;
  extrude(b, [new Vector2(-0.03, -0.04), new Vector2(0.03, -0.04), new Vector2(0.03, 0.04), new Vector2(-0.03, 0.04)], at, right, up, 0.004, C.paper, rigid(B.spine1));
  extrude(b, [new Vector2(-0.027, 0.037), new Vector2(0, 0.012), new Vector2(0.027, 0.037)], at.clone().add(v(-0.001, 0, 0.0034)), right, up, 0.0012,
    C.paperShade, rigid(B.spine1));
  b.line = 1;
}

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  // First, so that the satchel's bones have the same numbers whatever else changes.
  const letters = satchel(b, rig);
  buildNeck(b, HEAD, C.skin, PROPORTIONS.neck[1], 0.042);
  const curls = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    features(b);
    cap(b);
    return hair(b, rig);
  });
  jacket(b, rig);
  legs(b, rig);
  arms(b, rig);
  const tail = strap(b, rig);
  tucked(b);
  return [letters, tail, ...curls];
}
