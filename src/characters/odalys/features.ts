import { B } from '../bones';
import { headPoint, headShape } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ellipsoid, torus, v } from '../shapes';
import { HEAD as D } from './build';
import { ODALYS_COLOURS as C } from './colours';

const head = rigid(B.head);

/** A broad soft nose, two ears and a brass hoop in each. */
export function features(b: MeshBuilder): void {
  b.line = 0.12;
  b.face = true;
  b.shaped((at, out) => headShape(D, at, out) * 0.55, () => {
    const tip = headPoint(D, 0.284, 0);
    ellipsoid(b, v(0, tip.y, tip.z + 0.001), 0.015, 0.012, 0.014, C.skin, head, 14, 9);
    for (const s of [1, -1]) ellipsoid(b, v(0.015 * s, tip.y - 0.004, tip.z - 0.005), 0.01, 0.0085, 0.011, C.skin, head, 10, 7);
  });
  b.face = false;
  b.line = 0.55;
  for (const s of [1, -1]) {
    const at = headPoint(D, 0.38, s * 1.66, 0.003);
    ellipsoid(b, at, 0.013, 0.029, 0.019, C.skin, head, 10, 7);
    torus(b, v(at.x + 0.008 * s, at.y - 0.044, at.z + 0.002), v(0, 1, 0), v(0.35 * s, 0, 1).normalize(), 0.019, 0.0032, C.brass, head, 12);
  }
  b.line = 1;
}
