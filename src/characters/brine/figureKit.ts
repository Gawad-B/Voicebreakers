/** The small brass things on their clothes, and what is hung from links. */
import { Vector3 } from 'three';
import { fine } from '../kettle/figureFittings';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { loft, rod } from '../shapes';
import type { Seat } from '../voss/clockwork';
import { lathe } from '../voss/clockworkKit';
import { C } from './build';

/** A domed brass button with a bright rim. */
export function button(b: MeshBuilder, s: Seat, r: number): void {
  fine(b, 0.5, () => lathe(b, s, [[r, -r * 0.3], [r, r * 0.16, C.brassDeep], [r * 0.82, r * 0.36, C.brassPale], [0, r * 0.44]], 9, C.brass, s.skin));
}

/** A square brass buckle with its tongue. */
export function buckle(b: MeshBuilder, { at, u, w, skin }: Seat, half: number, high: number, bar: number): void {
  const corner = (x: number, y: number): Vector3 => at.clone().addScaledVector(u, x * half).addScaledVector(w, y * high);
  const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  fine(b, 0.6, () => {
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4]!;
      const over = q.clone().sub(p).setLength(bar * 0.8);
      rod(b, p.clone().sub(over), q.clone().add(over), bar, bar, C.brass, skin, 6);
    });
    rod(b, corner(-1, 0), corner(0.95, 0).addScaledVector(u.clone().cross(w), bar), bar * 0.7, bar * 0.6, C.brassPale, skin, 6);
  });
}

/** Links along `at`, each standing across the one before it. */
export function chain(b: MeshBuilder, at: (t: number) => Vector3, links: number, skin: Skin): void {
  fine(b, 0.35, () => {
    for (let k = 0; k < links; k++) {
      const wide = k % 2 ? 0.0028 : 0.0015;
      loft(b, [at(k / links), at((k + 0.88) / links)].map((p) => ({ p, rx: wide, rz: 0.0043 - wide, color: C.brass, skin })), { segments: 5, capStart: true, capEnd: true, spacing: 1 });
    }
  });
}
