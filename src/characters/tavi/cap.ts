import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { headPoint } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ribbon, sheet } from '../sheet';
import { ellipsoid, v } from '../shapes';
import { HEAD as D } from './build';
import { TAVI_COLOURS as C } from './colours';

const head = rigid(B.head);

/** How high up the skull the cap's edge sits: high on the forehead, low at the back, as one worn backwards does. */
export function capEdge(a: number): number {
  const t = Math.abs(a);
  if (t < 0.5) return 0.78;
  return lerp(0.78, 0.54, smoothstep(clamp01((t - 0.5) / 2.3)));
}

const TOP = v(-0.012, D.chinY + D.height + 0.006, -0.036);

/** A point of the soft crown: `u` 0 at the edge, 1 at the middle of the top. */
function crown(a: number, u: number): Vector3 {
  const t = Math.abs(a) / Math.PI;
  const edge = headPoint(D, capEdge(a), a, 0.012);
  // The fullness was the front of the cap, so it now hangs out behind.
  // Soft leather: it does not stand the same all round.
  const puff = 0.032 + 0.042 * smoothstep(clamp01((t - 0.15) / 0.7)) + 0.004 * Math.sin(a * 5 + 1);
  const rim = headPoint(D, 0.86, a, puff);
  // Flat: the crown goes out nearly as far as it goes up, and overhangs its band.
  // Soft leather slumps: fuller and lower on their right.
  const slump = Math.max(0, -Math.sin(a));
  rim.x -= 0.016 * slump;
  rim.y = lerp(TOP.y + 0.008, D.chinY + D.height * 0.89, t * t) - 0.017 * slump;
  const w = 1 - u;
  return edge.multiplyScalar(w * w).addScaledVector(rim, 2 * u * w).addScaledVector(TOP, u * u);
}

/** A flat soft cap of brown leather, worn backwards: six panels, a button, a band and a short stiff peak at the nape. */
export function cap(b: MeshBuilder): void {
  const around = 40;
  const up = 9;
  b.line = 0.75;
  const rows = Array.from({ length: up }, (_, j) => Array.from({ length: around }, (_, i) => {
    const a = (Math.PI * 2 * i) / around - Math.PI;
    const u = j / up;
    const panel = Math.abs(((a / (Math.PI / 3)) % 1 + 1) % 1 - 0.5);
    return b.vertex(crown(a, u), C.cap, head, 0, { seam: (0.5 - panel) * 0.11 * (1 - u) + Math.max(0, 0.1 - u) * 0.05, along: u * 0.16 });
  }));
  const top = b.vertex(TOP, C.cap, head);
  for (let i = 0; i < around; i++) {
    const n = (i + 1) % around;
    for (let j = 0; j + 1 < up; j++) b.quad(rows[j]![i]!, rows[j]![n]!, rows[j + 1]![n]!, rows[j + 1]![i]!);
    b.tri(rows[up - 1]![i]!, rows[up - 1]![n]!, top);
  }
  ellipsoid(b, v(TOP.x, TOP.y, TOP.z), 0.012, 0.007, 0.012, C.capDeep, head, 10, 6);
  b.line = 0.5;
  const band = (t: number): number => Math.PI * (2 * t - 1);
  ribbon(b, (t) => headPoint(D, capEdge(band(t)) + 0.018, band(t), 0.016), (t) => v(Math.sin(band(t)), 0.15, Math.cos(band(t))).normalize(),
    () => 0.009, 44, { cols: 2, skin: () => head, color: C.capDeep, lining: C.capDeep, thickness: 0.007, stitched: true });
  // The peak, behind: it follows the edge and runs out and a little down.
  b.line = 0.75;
  sheet(b, {
    cols: 12, rows: 4, color: C.cap, lining: C.capDeep, thickness: 0.011, stitched: true, skin: () => head,
    at: (s, t) => {
      const a = Math.PI + (s - 0.5) * 1.8;
      const root = headPoint(D, capEdge(a) + 0.02, a, 0.013);
      const reach = (1 - t) * 0.082 * Math.sqrt(Math.max(0.06, 1 - (2 * s - 1) ** 2));
      const out = v(Math.sin(a) * 0.5, 0, -1).normalize();
      return root.addScaledVector(out, reach).add(v(0, -reach * 0.2, 0));
    },
  });
  b.line = 1;
}
