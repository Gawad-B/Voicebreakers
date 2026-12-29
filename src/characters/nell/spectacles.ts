import type { Vector3 } from 'three';
import { B } from '../bones';
import { headPoint } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { loft, rod, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { HEAD as D } from './build';
import { NELL_COLOURS as C } from './colours';

const head = rigid(B.head);
const RADIUS = 0.032;
/** How far each lens turns outward with the face, radians. */
const WRAP = 0.24;

/** Big round rims of thin brass. The glass is only two short gleams at the edge, so the eyes stay clear. */
export function spectacles(b: MeshBuilder): void {
  const y = D.chinY + 0.378 * D.height;
  const x = 0.162 * D.height;
  const z = headPoint(D, 0.38, 0).z + 0.011;
  b.line = 0.25;
  for (const s of [1, -1]) {
    const centre = v(s * x, y, z);
    const u = v(Math.cos(WRAP), 0, -s * Math.sin(WRAP));
    const up = v(0, 1, 0);
    torus(b, centre, u, up, RADIUS, 0.0017, C.brass, head, 32);
    const at = (angle: number): Vector3 => centre.clone().addScaledVector(u, Math.cos(angle) * RADIUS * 0.82).addScaledVector(up, Math.sin(angle) * RADIUS * 0.82);
    for (const [from, to] of [[2.0, 2.65], [2.82, 2.98]] as const) {
      const mid = (from + to) / 2;
      const ring = (angle: number, r: number): Ring => ({ p: at(angle), rx: r, rz: r, color: C.glint, skin: head });
      loft(b, [ring(from, 0.0003), ring((from + mid) / 2, 0.0011), ring(mid, 0.0013), ring((to + mid) / 2, 0.001), ring(to, 0.0003)], { segments: 5, spacing: 1 });
    }
    // The arm runs back into the hair.
    const hinge = centre.clone().addScaledVector(u, s * RADIUS);
    const ear = headPoint(D, 0.4, s * 1.55, 0.006);
    rod(b, hinge, hinge.clone().lerp(ear, 0.3).add(v(s * 0.006, 0.002, 0)), 0.0016, 0.0016, C.brass, head, 6);
    rod(b, hinge.clone().lerp(ear, 0.3).add(v(s * 0.006, 0.002, 0)), ear, 0.0016, 0.0016, C.brass, head, 6);
  }
  const inner = x - RADIUS * Math.cos(WRAP);
  const top = y + 0.008;
  const lens = z + RADIUS * Math.sin(WRAP);
  rod(b, v(-inner - 0.001, top, lens), v(0, top + 0.006, lens + 0.002), 0.0016, 0.0016, C.brass, head, 6);
  rod(b, v(0, top + 0.006, lens + 0.002), v(inner + 0.001, top, lens), 0.0016, 0.0016, C.brass, head, 6);
  b.line = 1;
}
