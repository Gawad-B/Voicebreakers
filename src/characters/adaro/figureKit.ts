/** What several of her clothes are sewn with: a surface read off a finished sheet, flat bands, cloth ends and knots. */
import { Vector3 } from 'three';
import { clamp, lerp } from '../../core/math';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { normalOf, spot } from '../voss/clockworkKit';
import { shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Surface } from '../voss/figureCloth';
import { C } from './build';

/**
 * A closed sheet as a surface by height and angle, exactly as its cells are cut, for what is drawn on deep folds. `heights`
 * fall from row to row, `column` tells where between the columns an angle lies, `off` leads straight away from `middle`.
 */
export function onGrid(dots: readonly Dot[], columns: number, heights: readonly number[], column: (a: number) => number, middle: Vector3): Surface {
  return (h, a, off = 0) => {
    let j = 0;
    while (j < heights.length - 2 && heights[j + 1]! > h) j++;
    const v = clamp((heights[j]! - h) / (heights[j]! - heights[j + 1]!), 0, 1);
    const at = column(a);
    const i = Math.floor(at);
    const u = at - i;
    const p = (di: number, dj: number): Vector3 => dots[(j + dj) * columns + ((i + di + columns) % columns)]!.p;
    // The two triangles a cell is cut into.
    const out = p(0, 0).clone().multiplyScalar(1 - Math.max(u, v)).addScaledVector(p(1, 1), Math.min(u, v));
    out.addScaledVector(u > v ? p(1, 0) : p(0, 1), Math.abs(u - v));
    if (off === 0) return out;
    const away = Math.hypot(out.x - middle.x, out.z - middle.z);
    return out.set(out.x + ((out.x - middle.x) / away) * off, out.y, out.z + ((out.z - middle.z) / away) * off);
  };
}

type Way = readonly (readonly [height: number, angle: number])[];

interface Band {
  /** Across it: metres to the side of the line, metres off the surface, and the colour of the cells up to the next of these. */
  across: readonly (readonly [side: number, off: number, color: number])[];
  skin: (h: number, a: number, p: Vector3) => Skin;
  paint?: (k: number) => number;
  /** Closes its edges with a wall this thick. */
  thick?: number;
}

/** A flat band laid along a line on a surface. The side is counted to the right of its way, seen from outside. */
export function band(b: MeshBuilder, f: Surface, way: Way, o: Band): void {
  const points = way.map(([h, a]) => f(h, a));
  const along = new Vector3();
  const rows = way.map(([h, a], k) => {
    const p = points[k]!;
    const out = f(h, a, 0.01).sub(p).normalize();
    along.copy(points[Math.min(points.length - 1, k + 1)]!).sub(points[Math.max(0, k - 1)]!).normalize();
    return { p, out, side: along.clone().cross(out).normalize(), skin: o.skin(h, a, p) };
  });
  sheet(b, {
    nu: o.across.length - 1, nv: way.length - 1, color: (i) => o.across[i]![2],
    at: (i, j) => {
      const { p, out, side, skin } = rows[j]!;
      const [aside, off] = o.across[i]!;
      return { p: p.clone().addScaledVector(side, aside).addScaledVector(out, off), skin, paint: o.paint?.(i) ?? 1 };
    },
    back: o.thick === undefined ? undefined : { thickness: o.thick, color: o.across[0]![2], only: () => false },
  });
}

interface End {
  from: Vector3;
  /** Away from the body, and to the side. */
  out: Vector3;
  side: Vector3;
  length: number;
  /** Half its width at the knot and at the end. */
  wide: readonly [number, number];
  /** How far the end drifts to the side and away from the body. */
  drift: number;
  away: number;
  color: number;
  lining: number;
  skin: (t: number) => Skin;
}

/** Where the middle of a hanging cloth end lies, `t` from the knot (0) to its tip (1). */
export const endAt = (o: Pick<End, 'from' | 'out' | 'side' | 'length' | 'drift' | 'away'>, t: number): Vector3 =>
  o.from.clone().addScaledVector(o.side, o.drift * t).addScaledVector(o.out, o.away * Math.sin(t * 2.1)).add(new Vector3(0, -o.length * t, 0));

/** The end of a band of cloth: narrow at the knot, one fold down it, cut off aslant. */
export function clothEnd(b: MeshBuilder, o: End): void {
  const [cols, rows] = [4, 8];
  const s = Math.sign(o.drift) || 1;
  sheet(b, {
    nu: cols, nv: rows, loose: true, flip: true, color: o.color,
    at: (i, j) => {
      const u = (i / cols) * 2 - 1;
      const t = j / rows;
      const p = endAt(o, t * (1 + 0.16 * u * s));
      p.addScaledVector(o.side, u * lerp(o.wide[0], o.wide[1], t ** 0.7)).addScaledVector(o.out, 0.35 * o.wide[1] * Math.cos(u * 2.6 + 0.5) * t);
      return { p, skin: o.skin(t), paint: shade(Math.min(t * o.length - 0.012, Math.abs(u + 0.25) * o.wide[1] - 0.004 * (1 - t))) };
    },
    back: { thickness: 0.0024, color: o.lining, paint: () => 0.3 },
  });
}

/** A flat knot: a cushion of cloth with the turn that holds it laid across, `u` wide and `w` high. */
export function knot(b: MeshBuilder, seat: Seat, wide: number, high: number, deep: number, color: number): void {
  const n = normalOf(seat);
  const cushion = (w: number, h: number, d: number, power: number): void => {
    const [cols, rows] = [8, 6];
    sheet(b, {
      nu: cols, nv: rows, color,
      at: (i, j) => {
        const [x, y] = [(i / cols) * 2 - 1, (j / rows) * 2 - 1];
        const round = Math.max(0, (1 - Math.abs(x) ** power) * (1 - Math.abs(y) ** power));
        const p = spot(seat, n, x * w * Math.sqrt(1 - 0.35 * y * y), y * h * Math.sqrt(1 - 0.35 * x * x), d * Math.sqrt(round));
        return { p, skin: seat.skin, paint: y < -0.6 ? 0.3 : 1 };
      },
    });
  };
  cushion(wide, high, deep, 3);
  cushion(wide * 0.42, high * 1.12, deep * 1.35, 2.6);
  const on: Surface = (y, x, off = 0) => spot(seat, n, x, y, off);
  for (const s of [1, -1]) thread(b, on, [[-high * 0.35, s * wide * 0.46], [0, s * wide * 0.62], [high * 0.2, s * wide * 0.8]], 0.0016, () => seat.skin, C.ink, deep * 0.99);
}
