/** The solids her metal and straps are cut from: smooth grids and tubes that carry their own painted shade. */
import { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';

export interface GridOptions {
  /** The last column joins the first. */
  closed?: boolean;
  /** 1 open, below 0.45 the shade tone; a flat face stays under 0.95 so that it never glints. */
  paint?: (i: number, j: number) => number;
  glow?: number;
}

const ab = new Vector3();
const ac = new Vector3();

/**
 * A smooth skin over rows of points of equal count. With the rows going along an axis and the points counter-clockwise
 * about it, the faces look outward. A row that falls together in one point closes the end.
 */
export function grid(b: MeshBuilder, rows: readonly (readonly Vector3[])[], color: number, skin: Skin | ((j: number) => Skin), o: GridOptions = {}): void {
  const n = rows[0]!.length;
  const ids = rows.map((row, j) => {
    const point = row.every((p) => p.distanceToSquared(row[0]!) < 1e-12);
    const bones = typeof skin === 'function' ? skin(j) : skin;
    let first: number | undefined;
    return row.map((p, i) => {
      const id = b.vertex(p, color, bones, o.glow ?? 0, { paint: o.paint?.(i, j) ?? 1, twin: point ? first : undefined });
      first ??= id;
      return id;
    });
  });
  const tri = (i: number, j: number, k: number, l: number, m: number, q: number): void => {
    const p = rows[j]![i]!;
    if (ab.subVectors(rows[l]![k]!, p).cross(ac.subVectors(rows[q]![m]!, p)).lengthSq() < 1e-16) return;
    b.tri(ids[j]![i]!, ids[l]![k]!, ids[q]![m]!);
  };
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i < (o.closed ? n : n - 1); i++) {
      const next = (i + 1) % n;
      tri(i, j, next, j, next, j + 1);
      tri(i, j, next, j + 1, i, j + 1);
    }
  }
}

const TURN = Math.PI * 2;

/** A ring about the x axis: an ellipse, squarer as `power` grows past 2. */
export function ringX(count: number, x: number, y: number, z: number, ry: number, rz: number, power = 2): Vector3[] {
  const squared = (c: number): number => Math.sign(c) * Math.abs(c) ** (2 / power);
  return Array.from({ length: count }, (_, i) => {
    const a = (i * TURN) / count;
    return new Vector3(x, y + squared(Math.cos(a)) * ry, z + squared(Math.sin(a)) * rz);
  });
}

export interface TubeOptions extends GridOptions {
  sides: number;
  /** By the number of the point along the path. */
  skin: Skin | ((j: number) => Skin);
  color: number;
}

/** A round bar along a path, its radius given at each point; a radius of nothing closes it. */
export function tube(b: MeshBuilder, path: readonly Vector3[], radius: readonly number[], o: TubeOptions): void {
  const way = new Vector3();
  const u = new Vector3();
  const w = new Vector3();
  const rows = path.map((p, j) => {
    way.copy(path[Math.min(path.length - 1, j + 1)]!).sub(path[Math.max(0, j - 1)]!).normalize();
    if (j === 0) u.set(0, Math.abs(way.y) < 0.9 ? 1 : 0, Math.abs(way.y) < 0.9 ? 0 : 1);
    u.addScaledVector(way, -u.dot(way)).normalize();
    w.crossVectors(way, u);
    return Array.from({ length: o.sides }, (_, i) => {
      const a = (i * TURN) / o.sides;
      return p.clone().addScaledVector(u, Math.cos(a) * radius[j]!).addScaledVector(w, Math.sin(a) * radius[j]!);
    });
  });
  grid(b, rows, o.color, o.skin, { closed: true, paint: o.paint, glow: o.glow });
}

/** Builds with a thinner outline: a full one would swallow a small part. */
export function fine(b: MeshBuilder, line: number, build: () => void): void {
  const held = b.line;
  b.line = held * line;
  build();
  b.line = held;
}
