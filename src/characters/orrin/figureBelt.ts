/** The broad belt over the coat, with its iron buckle, a small lamp glass on their right and one ring of keys on their left. */
import { Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { loft, rod, torus } from '../shapes';
import { seatOn, sheet, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { trunk, trunkSkin } from './figureForm';
import { buckle, strap } from './figureKit';

/** Over the coat's cloth, and flat from edge to edge across the gap between the fronts. */
const body: Surface = (h, a, off = 0) => trunk(h, a, 0.0135 + off);
const LEVEL = 1.052;
const line = (a: number): number => LEVEL - 0.004 * Math.cos(a);
const HIPS = rigid(B.hips);

export function belt(b: MeshBuilder): void {
  strap(b, body, { line, half: 0.0235, off: 0.0105, thick: 0.007, cols: 40, color: C.belt, skin: (h) => trunkSkin(h) });
  for (const s of [1, -1]) {
    const edge = Array.from({ length: 31 }, (_, k) => 0.3 + (k * (Math.PI * 2 - 0.6)) / 30).map((a) => [line(a) + s * 0.0162, a] as const);
    thread(b, body, edge, 0.0013, (p) => trunkSkin(p.y), C.ink, 0.0118);
  }
  buckle(b, seatOn(body, line(0), 0, 0.015, trunkSkin(LEVEL)), 0.027, 0.0235, 0.0042);
  // The loop that holds its end.
  sheet(b, {
    nu: 2, nv: 1, color: C.belt,
    at: (i, j) => ({ p: body(line(0.5) + (j - 0.5) * 0.053, 0.44 + i * 0.06, 0.0145), skin: trunkSkin(LEVEL) }),
    back: { thickness: 0.005, color: C.belt, only: () => false },
  });
  lamp(b);
  keys(b);
}

/** A stub of pale glass in an iron cage, held by a short strap. */
function lamp(b: MeshBuilder): void {
  const a = -1.22;
  const at = body(0.994, a, 0.034);
  const ring = (y: number, r: number, color: number, glow = 0) => ({ p: new Vector3(at.x, at.y + y, at.z), rx: r, rz: r, color, skin: HIPS, glow });
  b.line = 0.7;
  loft(b, [ring(-0.047, 0.007, C.iron), ring(-0.045, 0.0165, C.iron), ring(-0.036, 0.0165, C.iron), ring(-0.0355, 0.0135, C.glass, 0.55), ring(0.0, 0.0135, C.glass, 0.55), ring(0.0005, 0.017, C.iron),
    ring(0.008, 0.017, C.iron), ring(0.018, 0.006, C.ironDeep)], { segments: 12, capStart: true, capEnd: true, spacing: 1 });
  b.line = 0.3;
  for (let k = 0; k < 4; k++) {
    const turn = a + Math.PI / 4 + (k * Math.PI) / 2;
    const p = new Vector3(at.x + Math.sin(turn) * 0.0155, at.y - 0.038, at.z + Math.cos(turn) * 0.0155);
    rod(b, p, p.clone().setY(at.y + 0.003), 0.0013, 0.0013, C.ironDeep, HIPS, 4);
  }
  b.line = 0.7;
  loft(b, [new Vector3(at.x, at.y + 0.012, at.z), body(1.036, a, 0.0175)].map((p) => ({ p, rx: 0.0065, rz: 0.003, color: C.belt, skin: HIPS })), { segments: 6, capStart: true, capEnd: true, spacing: 1 });
  b.line = 1;
}

function keys(b: MeshBuilder): void {
  const a = 1.2;
  const seat = seatOn(body, 1.008, a, 0.022, HIPS);
  const out = seat.u.clone().cross(seat.w);
  b.line = 0.45;
  torus(b, seat.at, seat.u, seat.w, 0.0175, 0.0022, C.ironPale, HIPS, 16);
  for (const [lean, length] of [[-0.3, 0.05], [0.05, 0.058], [0.36, 0.044]] as const) {
    const way = seat.w.clone().multiplyScalar(-Math.cos(lean)).addScaledVector(seat.u, Math.sin(lean));
    const from = seat.at.clone().addScaledVector(way, 0.0165).addScaledVector(out, 0.003 + lean * 0.004);
    const to = from.clone().addScaledVector(way, length);
    rod(b, from, to, 0.0022, 0.0018, C.iron, HIPS, 5);
    const bit = way.clone().cross(out);
    rod(b, to.clone().addScaledVector(way, -0.007), to.clone().addScaledVector(way, -0.007).addScaledVector(bit, 0.0095), 0.0028, 0.0028, C.iron, HIPS, 4);
  }
  b.line = 1;
}
