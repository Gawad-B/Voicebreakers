/**
 * Cloth and leather as sheets over a grid of points, and the shade painted on them. A colour changes from cell to cell,
 * so that a seam is a sharp line, and the light reads the calm shape of a sheet while its folds are painted.
 */
import { Vector3 } from 'three';
import { clamp, clamp01, wrapAngle } from '../../core/math';
import type { MeshBuilder, Skin, VertexExtra } from '../meshBuilder';
import { C } from './build';
import type { Seat } from './clockwork';

/** A point of a sheet: where it is, its bones, its shade, and where it would be without folds. */
export interface Dot { p: Vector3; skin: Skin; paint?: number; calm?: Vector3 }
type Tone = number | ((i: number, j: number) => number);

interface SheetSpec {
  /** Cells across and along. Across x along points outward, or inward with `flip`. */
  nu: number;
  nv: number;
  at: (i: number, j: number) => Dot;
  color: Tone;
  /** The last column joins the first. */
  closed?: boolean;
  flip?: boolean;
  /** It hangs free: her own limbs cast no shadow on it, and the shade on its back is all painted. */
  loose?: boolean;
  /** Cells left open. */
  skip?: (i: number, j: number) => boolean;
  /** The calm shape just past an edge, where another sheet goes on from it. */
  beyond?: (i: number, j: number) => Vector3 | undefined;
  /** A second face so far under the first, with the edges closed between them; `only` some of its cells, where the rest is never seen. */
  back?: { thickness: number; color: Tone; hem?: number; paint?: (i: number, j: number) => number; only?: (i: number, j: number) => boolean };
}

const across = new Vector3();
const along = new Vector3();

/** Gold sewn to cloth is painted a little less than open: so the light knows it from solid gold, which glints. */
export const SEWN = 0.9;

/** Lays the sheet; gives back its points and, for each, the calm normal, row by row. */
export function sheet(b: MeshBuilder, o: SheetSpec): { dots: Dot[]; normals: Vector3[] } {
  const { nu, nv } = o;
  const columns = o.closed ? nu : nu + 1;
  const dots: Dot[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < columns; i++) dots.push(o.at(i, j));
  const calm = (i: number, j: number): Vector3 | undefined => {
    if (o.closed) i = (i + nu) % nu;
    if (i < 0 || i >= columns || j < 0 || j > nv) return o.beyond?.(i, j);
    const d = dots[j * columns + i]!;
    return d.calm ?? d.p;
  };
  const normals = dots.map((_, k) => {
    const i = k % columns;
    const j = Math.floor(k / columns);
    const own = calm(i, j)!;
    across.copy(calm(i + 1, j) ?? own).sub(calm(i - 1, j) ?? own);
    along.copy(calm(i, j + 1) ?? own).sub(calm(i, j - 1) ?? own);
    return new Vector3().crossVectors(across, along).multiplyScalar(o.flip ? -1 : 1).normalize();
  });

  const face = (color: Tone, flip: boolean, place: (k: number) => Vector3, paint: (k: number) => number, sign: number, only?: (i: number, j: number) => boolean): void => {
    const made = new Map<number, number>();
    const first = new Map<number, number>();
    const vertex = (i: number, j: number, tone: number): number => {
      const k = j * columns + (o.closed ? i % nu : i);
      const key = k * 0x1000000 + tone;
      let id = made.get(key);
      if (id === undefined) {
        const extra: VertexExtra = { paint: tone === C.gold && typeof color !== 'number' ? Math.min(SEWN, paint(k)) : paint(k), plain: normals[k]!.clone().multiplyScalar(sign), twin: first.get(k), thin: o.loose ? sign : 0 };
        id = b.vertex(place(k), tone, dots[k]!.skin, 0, extra);
        made.set(key, id);
        if (!first.has(k)) first.set(k, id);
      }
      return id;
    };
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        if (o.skip?.(i, j) || only?.(i, j) === false) continue;
        const tone = typeof color === 'number' ? color : color(i, j);
        const ids = [vertex(i, j, tone), vertex(i + 1, j, tone), vertex(i + 1, j + 1, tone), vertex(i, j + 1, tone)] as const;
        // Both faces are cut along the same diagonal, or one would come through the other where the cloth twists.
        if (flip) b.quad(ids[0], ids[3], ids[2], ids[1]);
        else b.quad(ids[0], ids[1], ids[2], ids[3]);
      }
    }
  };
  face(o.color, o.flip ?? false, (k) => dots[k]!.p, (k) => dots[k]!.paint ?? 1, 1);

  const { back } = o;
  if (back) {
    const inner = dots.map((d, k) => d.p.clone().addScaledVector(normals[k]!, -back.thickness));
    face(back.color, !(o.flip ?? false), (k) => inner[k]!, (k) => back.paint?.(k % columns, Math.floor(k / columns)) ?? 1, -1, back.only);
    const hem = back.hem ?? (typeof o.color === 'number' ? o.color : o.color(0, 0));
    const edge = (i0: number, j0: number, i1: number, j1: number): void => {
      const [k, l] = [j0 * columns + i0, j1 * columns + i1];
      const corner = (m: number, inside: boolean): number =>
        b.vertex(inside ? inner[m]! : dots[m]!.p, hem, dots[m]!.skin, 0, { paint: clamp(dots[m]!.paint ?? 1, 0.6, SEWN) });
      if (o.flip) b.quad(corner(l, false), corner(l, true), corner(k, true), corner(k, false));
      else b.quad(corner(k, false), corner(k, true), corner(l, true), corner(l, false));
    };
    for (let i = 0; i < nu; i++) {
      const next = o.closed ? (i + 1) % nu : i + 1;
      if (!o.skip?.(i, 0)) edge(i, 0, next, 0);
      if (!o.skip?.(i, nv - 1)) edge(next, nv, i, nv);
    }
    if (!o.closed) {
      for (let j = 0; j < nv; j++) {
        if (!o.skip?.(0, j)) edge(0, j + 1, 0, j);
        if (!o.skip?.(nu - 1, j)) edge(nu, j, nu, j + 1);
      }
    }
  }
  return { dots, normals };
}

/** Full shade, just above where the third, deepest tone would begin. */
const FULL = 0.2;
/** Paint `d` metres from the border of a shade, negative inside it. Even slopes on both sides keep the border clean. */
export const shade = (d: number): number => clamp(0.45 + d / 0.034, FULL, 1);
/** The deepest tone, for gaps: its own border runs `d` metres away, that of the plain shade a little further out. */
export const deep = (d: number): number => clamp(0.15 + d / 0.034, 0, 1);

/**
 * A fold on cloth laid round a limb or body: from an angle and a place along to another, how wide it is at its broadest,
 * how deep it is pressed, and how far its middle bows aside. It begins blunt and ends in a long point.
 */
export type Fold = readonly [a0: number, h0: number, a1: number, h1: number, wide: number, depth?: number, bow?: number];

/** Metres from the edge of the fold nearest to a place, negative inside, and how far the cloth is pressed in there. */
export function folded(folds: readonly Fold[], angle: number, height: number, radius: number): { d: number; press: number } {
  let d = 1;
  let press = 0;
  for (const [a0, h0, a1, h1, wide, depth = 0.002, bow = 0] of folds) {
    const dx = (a1 - a0) * radius;
    const dy = h1 - h0;
    const px = wrapAngle(angle - a0) * radius;
    const py = height - h0;
    const length = Math.hypot(dx, dy);
    const t = (px * dx + py * dy) / (length * length);
    let own: number;
    if (t <= 0) own = Math.hypot(px, py);
    else if (t >= 1) own = Math.hypot(px - dx, py - dy);
    else {
      const off = (px * dy - py * dx) / length - bow * 4 * t * (1 - t);
      const half = wide * 0.5 * (t < 0.22 ? Math.sqrt(t / 0.22) : ((1 - t) / 0.78) ** 0.85);
      own = Math.abs(off) - half;
      // The cloth lies in a furrow along the shade and swells beside it.
      const fade = clamp01(Math.min(t, 1 - t) * 5);
      press += depth * fade * (Math.exp(-((off / (wide * 0.6)) ** 2)) - 0.7 * Math.exp(-(((off - wide) / (wide * 0.6)) ** 2)));
    }
    if (own < d) d = own;
  }
  return { d, press };
}

/** A surface to lay things on: a height and an angle that grows toward her left in front, and metres off it. */
export type Surface = (height: number, angle: number, off?: number) => Vector3;

/** A flat place on a surface, `u` toward her left in front and `w` up, turned by `turn` radians in its plane. */
export function seatOn(f: Surface, height: number, angle: number, off: number, skin: Skin, turn = 0): Seat {
  const u = f(height, angle + 0.03, off).sub(f(height, angle - 0.03, off)).normalize();
  const w = f(height + 0.005, angle, off).sub(f(height - 0.005, angle, off));
  w.addScaledVector(u, -u.dot(w)).normalize();
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return {
    at: f(height, angle, off), skin,
    u: u.clone().multiplyScalar(c).addScaledVector(w, s), w: w.multiplyScalar(c).addScaledVector(u, -s),
  };
}

/** A sewn or cut line drawn on a surface: a dark thread, flat, without an outline of its own. */
export function thread(b: MeshBuilder, f: Surface, path: readonly (readonly [height: number, angle: number])[], width: number,
  skin: (p: Vector3, h: number, a: number) => Skin, color: number = C.ink, off = 0.0012): void {
  const held = b.line;
  b.line = 0;
  const points = path.map(([h, a]) => f(h, a, off));
  const way = new Vector3();
  const rows = path.map(([h, a], i) => {
    const seat = seatOn(f, h, a, off, [0, 0, 0]);
    way.copy(points[Math.min(points.length - 1, i + 1)]!).sub(points[Math.max(0, i - 1)]!).normalize();
    const out = seat.u.clone().cross(seat.w);
    const side = out.clone().cross(way).normalize();
    // Pointed at both ends, as a pen draws it.
    const half = i === 0 || i === path.length - 1 ? width * 0.15 : width / 2;
    const bones = skin(points[i]!, h, a);
    return [-1, 1].map((s) => b.vertex(points[i]!.clone().addScaledVector(side, s * half), color, bones, 0, { plain: out, paint: SEWN }));
  });
  for (let i = 0; i + 1 < rows.length; i++) b.quad(rows[i]![1]!, rows[i]![0]!, rows[i + 1]![0]!, rows[i + 1]![1]!);
  b.line = held;
}

interface Mark { p: Vector3; out: Vector3; id: number }
/** A fold broader than this follows the hollow it lies in, with a line of points down its middle and more of them along it. */
const BROAD = 0.03;

/** Where along a fold its outline is drawn, and how wide it is there. */
const OUTLINE = [0, 0.07, 0.18, 0.32, 0.48, 0.64, 0.8, 0.92, 1] as const;
const LONG_OUTLINE = [0, 0.05, 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1] as const;

/**
 * The shade in the folds of a cloth, each drawn as a pointed shape that lies on it: its edge stays clean however coarse the
 * cloth under it is. `radius` turns angles into metres, as for `folded`.
 */
export function creases(b: MeshBuilder, f: Surface, folds: readonly Fold[], radius: number, skin: (h: number, a: number, p: Vector3) => Skin,
  color: number, off = 0.0016): void {
  const held = b.line;
  b.line = 0;
  for (const [a0, h0, a1, h1, wide, , bow = 0] of folds) {
    const dx = (a1 - a0) * radius;
    const dy = h1 - h0;
    const length = Math.hypot(dx, dy);
    const rows = (wide > BROAD ? LONG_OUTLINE : OUTLINE).map((t): Mark[] => {
      const half = Math.max(0.0004, wide * 0.5 * (t < 0.22 ? Math.sqrt(t / 0.22) : ((1 - t) / 0.78) ** 0.85));
      return (wide > BROAD ? [-half, 0, half] : [-half, half]).map((side) => {
        const by = side + bow * 4 * t * (1 - t);
        const h = h0 + dy * t - (dx / length) * by;
        const a = a0 + (dx * t + (dy / length) * by) / radius;
        const p = f(h, a, off);
        const out = f(h, a, off + 0.01).sub(p).normalize();
        return { p, out, id: b.vertex(p, color, skin(h, a, p), 0, { paint: FULL, plain: out }) };
      });
    });
    const last = rows[0]!.length - 1;
    const corner = rows[3]![0]!;
    across.copy(rows[3]![last]!.p).sub(corner.p);
    along.copy(rows[4]![0]!.p).sub(corner.p);
    const outward = across.cross(along).dot(corner.out) > 0;
    for (let i = 0; i + 1 < rows.length; i++) {
      for (let k = 0; k < last; k++) {
        const [p, q, r, s] = [rows[i]![k]!, rows[i]![k + 1]!, rows[i + 1]![k + 1]!, rows[i + 1]![k]!];
        if (outward) b.quad(p.id, q.id, r.id, s.id);
        else b.quad(s.id, r.id, q.id, p.id);
      }
    }
  }
  b.line = held;
}
