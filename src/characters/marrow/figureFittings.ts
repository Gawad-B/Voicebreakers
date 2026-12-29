/** What his clothes are held together with: bone buttons and bands of canvas laid on whatever is under them. */
import { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { lathe, normalOf, spot } from '../voss/clockworkKit';
import { sheet, thread } from '../voss/figureCloth';
import type { Dot, Surface } from '../voss/figureCloth';
import { C } from './build';

/** Builds with a thinner outline: a full one would swallow a small part. */
export function fine(b: MeshBuilder, line: number, build: () => void): void {
  const held = b.line;
  b.line = held * line;
  build();
  b.line = held;
}

/** A button cut from bone: a raised rim, a hollow and two holes. */
export function boneButton(b: MeshBuilder, s: Seat, r: number): void {
  const n = normalOf(s);
  fine(b, 0.45, () => {
    lathe(b, s, [[r, -r * 0.2], [r, r * 0.2], [r * 0.86, r * 0.36], [r * 0.66, r * 0.22], [0, r * 0.2]], 12, C.button, s.skin);
    for (const side of [-1, 1]) lathe(b, { ...s, at: spot(s, n, side * r * 0.24, 0, r * 0.21) }, [[r * 0.13, 0.0002], [0, 0.0006]], 6, C.ink, s.skin);
  });
}

/**
 * A shade with clean edges, drawn a hair above the cloth and as fine as it needs: painted into the cloth, whose cells are some
 * centimetres wide, its border would be all steps. `at` gives a place by the way along it and across it, both from 0 to 1.
 */
export function shadow(b: MeshBuilder, along: number, across: number, color: number | ((i: number, j: number) => number), at: (t: number, x: number, j: number) => Dot, flip = false): void {
  const held = b.line;
  b.line = 0;
  sheet(b, { nu: across, nv: along, loose: true, flip, color, at: (i, j) => ({ ...at(j / along, i / across, j), paint: 0.2 }) });
  b.line = held;
}

const [dh, da] = [new Vector3(), new Vector3()];

/** From a place on a surface so many metres along `way`, which lies in it: as height and angle. */
function moved(f: Surface, h: number, a: number, way: Vector3): readonly [h: number, a: number] {
  const e = 0.004;
  dh.copy(f(h + e, a)).sub(f(h - e, a)).divideScalar(2 * e);
  da.copy(f(h, a + e)).sub(f(h, a - e)).divideScalar(2 * e);
  const [hh, ha, aa, hw, aw] = [dh.dot(dh), dh.dot(da), da.dot(da), dh.dot(way), da.dot(way)];
  const det = hh * aa - ha * ha;
  return [h + (hw * aa - aw * ha) / det, a + (aw * hh - hw * ha) / det];
}

interface Band {
  /** The way of its middle, by height and angle. */
  path: readonly (readonly [h: number, a: number])[];
  half: number;
  /** How far its outer face stands off the surface, along the way (0 to 1), and how thick it is. */
  off: (t: number) => number;
  thick: number;
  color: number;
  skin: (h: number, a: number) => Skin;
  paint?: (t: number, across: number) => number;
}

/** Across a band: the share of its half width and how far under its outer face. */
const ACROSS = [[-0.96, 1], [-1, 0.35], [-0.86, 0], [0, -0.12], [0.86, 0], [1, 0.35], [0.96, 1]] as const;

/** A band of folded canvas that follows a surface, its edges turned down to it. */
export function band(b: MeshBuilder, f: Surface, o: Band): void {
  const last = o.path.length - 1;
  const points = o.path.map(([h, a]) => f(h, a));
  const way = new Vector3();
  const rows = o.path.map(([h, a], k) => {
    way.copy(points[Math.min(last, k + 1)]!).sub(points[Math.max(0, k - 1)]!).normalize();
    const out = f(h, a, 0.01).sub(points[k]!).normalize();
    return ACROSS.map(([x, under]) => {
      const [hh, aa] = moved(f, h, a, way.clone().cross(out).normalize().multiplyScalar(x * o.half));
      return { p: f(hh, aa, o.off(k / last) - o.thick * under), skin: o.skin(hh, aa) };
    });
  });
  sheet(b, {
    nu: ACROSS.length - 1, nv: last, color: o.color,
    at: (i, j) => ({ ...rows[j]![i]!, paint: i === 0 || i === ACROSS.length - 1 ? 0.2 : o.paint?.(j / last, ACROSS[i]![0]) ?? 1 }),
  });
}

const [u, w] = [new Vector3(), new Vector3()];

/** A sewn line, on a limb of either side: on his right one angles run the other way round, and the line would face inward. */
export function sewn(b: MeshBuilder, f: Surface, path: readonly (readonly [height: number, angle: number])[], width: number,
  skin: (p: Vector3, h: number, a: number) => Skin, off: number, color: number = C.ink): void {
  const [h, a] = path[path.length >> 1]!;
  const at = f(h, a);
  u.copy(f(h, a + 0.01)).sub(at);
  w.copy(f(h + 0.003, a)).sub(at);
  if (u.cross(w).dot(f(h, a, 0.01).sub(at)) > 0) return thread(b, f, path, width, skin, color, off);
  thread(b, (y, x, up) => f(y, -x, up), path.map(([y, x]) => [y, -x] as const), width, (p, y, x) => skin(p, y, -x), color, off);
}
