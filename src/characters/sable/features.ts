import { B } from '../bones';
import { headPoint, headShape } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ellipsoid, loft, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { HEAD as D } from './build';
import { SABLE_COLOURS as C } from './colours';

const bone = rigid(B.head);

/** A long straight nose with the scar across its bridge, and small ears with an iron stud. */
export function features(b: MeshBuilder): void {
  b.face = true;
  // No outline round the nose: its shade and the line under its tip draw it.
  b.line = 0;
  b.shaped((at, out) => headShape(D, at, out) * 0.45, () => {
    const ring = (h: number, grow: number, rx: number, rz: number): Ring => ({ p: headPoint(D, h, 0, grow), rx, rz, color: C.skin, skin: bone });
    loft(b, [ring(0.45, -0.007, 0.006, 0.006), ring(0.39, 0.003, 0.0072, 0.0072), ring(0.34, 0.009, 0.008, 0.0078), ring(0.285, 0.015, 0.01, 0.0095),
      ring(0.25, 0.016, 0.0125, 0.01), ring(0.232, 0.004, 0.0085, 0.007)], { segments: 12, capStart: true, capEnd: true, spacing: 0.012 });
    for (const s of [1, -1]) ellipsoid(b, headPoint(D, 0.245, s * 0.11, 0.001), 0.0088, 0.0075, 0.009, C.skin, bone, 9, 6);
  });
  // The scar where it climbs over the nose, one thin uneven line; the face paint carries it on to either side.
  const way: readonly [number, number, number][] = [[0.329, -0.085, 0.0032], [0.337, -0.05, 0.0105], [0.336, -0.025, 0.0158], [0.343, 0, 0.0174],
    [0.345, 0.028, 0.0155], [0.353, 0.055, 0.0098], [0.357, 0.088, 0.0032]];
  loft(b, way.map((at, i) => {
    const r = i === 0 || i === way.length - 1 ? 0.0006 : 0.0013;
    return { p: headPoint(D, ...at), rx: r, rz: r, color: C.scar, skin: bone };
  }), { segments: 6, side: v(0, 1, 0), capStart: true, capEnd: true, spacing: 0.006 });
  b.face = false;
  b.line = 0.3;
  for (const s of [1, -1]) {
    const e = headPoint(D, 0.37, s * 1.68, 0.003);
    ellipsoid(b, e, 0.012, 0.028, 0.018, C.skin, bone, 10, 8, 0, 0.25);
    ellipsoid(b, v(e.x + s * 0.01, e.y - 0.002, e.z + 0.002), 0.0035, 0.015, 0.008, C.skin, bone, 8, 6, 0, 0.2);
    torus(b, v(e.x + s * 0.004, e.y - 0.029, e.z), v(0, 0, 1), v(0, 1, 0), 0.0075, 0.0022, C.iron, bone, 12);
  }
  b.line = 1;
}
