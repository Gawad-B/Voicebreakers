import { B } from '../bones';
import { headPoint, headShape } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ellipsoid, torus, v } from '../shapes';
import { HEAD as D } from './build';
import { TAVI_COLOURS as C } from './colours';

const head = rigid(B.head);

/** A long pointed nose, a little tipped up, two ears and a brass cuff round the left one. */
export function features(b: MeshBuilder): void {
  b.line = 0.12;
  b.face = true;
  const tip = headPoint(D, 0.268, 0, 0.0165);
  b.shaped((at, out) => headShape(D, at, out) * 0.6, () => {
    const nose = ([[headPoint(D, 0.39, 0, -0.002), 0.1], [headPoint(D, 0.245, 0.16, -0.002), 0.3], [tip, 0.3],
      [headPoint(D, 0.245, -0.16, -0.002), 0.3], [headPoint(D, 0.232, 0, 0.003), 0.3]] as const).map(([p, thin]) => b.vertex(p, C.skin, head, 0, { thin }));
    const [bridge, left, point, right, under] = nose as [number, number, number, number, number];
    b.tri(bridge, point, left);
    b.tri(bridge, right, point);
    b.tri(point, under, left);
    b.tri(point, right, under);
  });
  b.face = false;
  b.line = 0.5;
  // Ears: top level with the brow, foot with the nose. Not skin to the shader, which would light anything so thin
  // through red; a little light of their own makes up for the cooler shade of what is not skin.
  for (const s of [1, -1]) {
    const e = headPoint(D, 0.4, s * 1.63, 0.008);
    ellipsoid(b, e, 0.01, 0.03, 0.017, C.ear, head, 10, 7, -0.16);
    ellipsoid(b, v(e.x + 0.007 * s, e.y - 0.001, e.z + 0.002), 0.004, 0.016, 0.009, C.earDeep, head, 8, 6, -0.08);
  }
  // The cuff clasps the back rim of the left one and stands out past it.
  const ear = headPoint(D, 0.4, 1.63, 0.018);
  for (const up of [0.01, 0.004, -0.002]) torus(b, v(ear.x + 0.001, ear.y + up, ear.z - 0.011), v(1, 0, 0), v(0, 0, 1), 0.0095, 0.0036, C.brass, head, 12);
  b.line = 1;
}
