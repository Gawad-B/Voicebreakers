import { torsoRings } from '../body';
import { B } from '../bones';
import { buildHead } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { loft, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { arms } from './arms';
import { HEAD, TRUNK } from './build';
import { coat } from './coat';
import { ODALYS_COLOURS as C } from './colours';
import { features } from './features';
import { hair } from './hair';
import { legs } from './legs';
import { organ } from './organ';
import { straps } from './straps';

/** A strong neck. */
function neck(b: MeshBuilder): void {
  loft(b, [
    { p: v(0, 1.32, -0.02), rx: 0.082, rz: 0.076, color: C.skin, skin: [B.spine3, B.neck, 0.35] },
    { p: v(0, 1.405, -0.018), rx: 0.06, rz: 0.058, color: C.skin, skin: rigid(B.neck) },
    { p: v(0, 1.46, -0.008), rx: 0.062, rz: 0.058, color: C.skin, skin: [B.neck, B.head, 0.8] },
  ], { segments: 20 });
}

export function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  // First, so that the pipes and bellows have the same bone numbers whatever else changes.
  organ(b, rig);
  neck(b);
  const sway = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    features(b);
    return hair(b, rig);
  });
  // The shirt.
  loft(b, torsoRings(rig, [[1.0, 0.182, 0.132, -0.002], ...TRUNK.slice(3)], C.cream), { segments: 26, capEnd: true });
  legs(b, rig);
  const tails = coat(b, rig);
  arms(b, rig);
  return [...sway, ...tails, ...straps(b, rig)];
}
