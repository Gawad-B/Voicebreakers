import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { torsoRings, torsoSkin } from '../body';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { sheet } from '../sheet';
import { circleOutline, extrude, loft, rod, torus, v } from '../shapes';
import { FRONT, TRUNK, trunkPoint } from './build';
import { button } from './coat';
import { SABLE_COLOURS as C } from './colours';

/** The rain gauge: an iron case like a watch, its pale cyan dial marked off in showers, on a short chain. */
function gauge(b: MeshBuilder, rig: Rig): void {
  b.line = 0.7;
  const skin = torsoSkin(rig, 1.17);
  const at = trunkPoint(1.158, FRONT - 0.2, 0.012);
  const u = v(1, 0, 0);
  const up = v(0, 1, 0);
  const lift = (p: Vector3, d: number): Vector3 => p.clone().add(v(0, 0, d));
  extrude(b, circleOutline(0.027, 22), at, u, up, 0.016, C.ironDeep, skin);
  torus(b, lift(at, 0.009), u, up, 0.025, 0.0052, C.iron, skin, 22);
  extrude(b, circleOutline(0.0205, 20), lift(at, 0.01), u, up, 0.002, C.glass, skin, 0.75);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    const dir = v(Math.cos(a), Math.sin(a), 0);
    rod(b, lift(at, 0.012).addScaledVector(dir, 0.014), lift(at, 0.012).addScaledVector(dir, 0.0195), 0.0011, 0.0011, C.ironDeep, skin, 5);
  }
  rod(b, lift(at, 0.013), lift(at, 0.013).add(v(0.009, 0.012, 0)), 0.0022, 0.0006, C.ironDeep, skin, 6);
  rod(b, at.clone().add(v(0, 0.027, 0)), at.clone().add(v(0, 0.037, 0)), 0.006, 0.006, C.iron, skin, 8);
  torus(b, at.clone().add(v(0, 0.044, 0)), u, up, 0.008, 0.0024, C.iron, skin, 12);
  // The chain sags from the crown of the case to a button on the waistcoat.
  const from = at.clone().add(v(0, 0.05, 0));
  const to = trunkPoint(1.235, FRONT + 0.08, 0.012);
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7;
    const p = from.clone().lerp(to, t);
    p.y -= 0.016 * Math.sin(Math.PI * t);
    const dir = to.clone().sub(from).normalize();
    torus(b, p, dir, i % 2 ? v(0, 0, 1) : dir.clone().cross(v(0, 0, 1)).normalize(), 0.0065, 0.0019, C.iron, skin, 7);
  }
  b.line = 1;
}

/** Grey waistcoat over a pale collar, and dark trousers to the hips. */
export function torso(b: MeshBuilder, rig: Rig): void {
  loft(b, torsoRings(rig, TRUNK.slice(0, 4), C.trousers, -0.01), { segments: 16, capStart: true });
  loft(b, torsoRings(rig, TRUNK.slice(3), C.grey, 0.002), { segments: 22, capEnd: true });
  // The shirt shows in a narrow V above the waistcoat.
  sheet(b, {
    cols: 8, rows: 8, color: C.collar, lining: C.collar, thickness: 0.004, skin: (p) => torsoSkin(rig, p.y),
    at: (s, t) => {
      const y = lerp(1.275, 1.405, t);
      return trunkPoint(y, FRONT + (s - 0.5) * 2 * lerp(0.02, 0.52, t), 0.006);
    },
  });
  // Its edges, piped, and the buttons below them.
  for (const side of [1, -1]) {
    const edge = Array.from({ length: 6 }, (_, i) => trunkPoint(lerp(1.272, 1.404, i / 5), FRONT + side * lerp(0.03, 0.55, i / 5), 0.01));
    loft(b, edge.map((p) => ({ p, rx: 0.0055, rz: 0.004, color: C.greyDeep, skin: torsoSkin(rig, p.y) })), { segments: 8, capStart: true, capEnd: true });
  }
  for (const y of [1.255, 1.205, 1.105]) button(b, rig, y, FRONT + 0.075, 0.008, 0.008);
  // The pale stand collar round the long neck, and its two points.
  loft(b, [[1.39, 0.054, 0.05], [1.425, 0.047, 0.045], [1.443, 0.0455, 0.044]].map(([y, rx, rz], i) =>
    ({ p: v(0, y!, -0.01), rx: rx!, rz: rz!, color: C.collar, skin: i ? [B.neck, B.head, 0.12] as const : torsoSkin(rig, y!) })),
  { segments: 18, stitched: true });
  for (const s of [1, -1]) {
    sheet(b, {
      cols: 2, rows: 4, color: C.collar, lining: C.collar, thickness: 0.004, stitched: true, skin: () => rigid(B.spine3),
      at: (a, t) => {
        const top = v(s * lerp(0.004, 0.038, a), 1.437, lerp(0.038, 0.022, a));
        const low = v(s * lerp(0.022, 0.05, a), 1.382 + 0.012 * a, lerp(0.078, 0.07, a));
        return low.lerp(top, t);
      },
    });
  }
  gauge(b, rig);
}
