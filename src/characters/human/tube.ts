/**
 * Two builders the grown bodies are made of. A tube is a limb whose radius may be pressed into folds. A panel is any
 * double sheet given point by point: a lock of hair, a coat, a lapel.
 */
import { Vector3 } from 'three';
import { clamp01, smoothstep } from '../../core/math';
import type { MeshBuilder, Skin, VertexExtra } from '../meshBuilder';
import type { Ring } from '../shapes';

export interface TubeOptions {
  segments: number;
  /** Reference for the side axis, as in a loft. */
  side: Vector3;
  /** Share of the radius at a row and an angle: folds, a flat side. Not used at the two capped ends. */
  shape?: (row: number, angle: number) => number;
  capStart?: boolean;
  capEnd?: boolean;
  stitched?: boolean;
  /** How thin it is to the light at the first row and at the last. */
  thin?: readonly [number, number];
}

const SIDE_Z = new Vector3(0, 0, 1);
const power = (c: number, e: number): number => Math.sign(c) * Math.abs(c) ** (2 / e);

/** A smooth tube through the rings. Unlike a loft it takes the true normals, so what is pressed into it is lit. */
export function tube(b: MeshBuilder, rings: readonly Ring[], o: TubeOptions): void {
  const u = new Vector3();
  const w = new Vector3();
  const t = new Vector3();
  const n = o.segments;
  const last = rings.length - 1;
  const rows = rings.map((r, j) => {
    t.copy(rings[Math.min(last, j + 1)]!.p).sub(rings[Math.max(0, j - 1)]!.p).normalize();
    u.copy(o.side).addScaledVector(t, -o.side.dot(t));
    if (u.lengthSq() < 0.02) u.copy(SIDE_Z).addScaledVector(t, -SIDE_Z.dot(t));
    u.normalize();
    w.crossVectors(t, u);
    const done = j / last;
    return Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n;
      const swell = o.shape?.(j, a) ?? 1;
      const p = r.p.clone().addScaledVector(u, power(Math.cos(a), r.power ?? 2) * r.rx * swell)
        .addScaledVector(w, power(Math.sin(a), r.power ?? 2) * r.rz * swell);
      const extra: VertexExtra = {};
      if (o.thin) extra.thin = o.thin[0] + (o.thin[1] - o.thin[0]) * done;
      if (o.stitched) {
        extra.seam = (j === 0 || j === last) ? 0 : 1;
        extra.along = a * r.rx;
      }
      return b.vertex(p, r.color, r.skin, 0, extra);
    });
  });
  for (let j = 0; j < last; j++) {
    for (let i = 0; i < n; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % n]!, rows[j + 1]![(i + 1) % n]!, rows[j + 1]![i]!);
  }
  const cap = (j: number, end: boolean): void => {
    const r = rings[j]!;
    const centre = b.vertex(r.p, r.color, r.skin);
    for (let i = 0; i < n; i++) {
      if (end) b.tri(centre, rows[j]![i]!, rows[j]![(i + 1) % n]!);
      else b.tri(centre, rows[j]![(i + 1) % n]!, rows[j]![i]!);
    }
  };
  if (o.capStart) cap(0, false);
  if (o.capEnd) cap(last, true);
}

/** `seam` is the metres to a stitched line across the sheet itself, where there is one. */
export interface PanelPoint { p: Vector3; skin: Skin; seam?: number }

export interface PanelOptions {
  /** Cells across and along. */
  nu: number;
  nv: number;
  at: (u: number, v: number) => PanelPoint;
  /** Unit direction from the outer face to the inner one. */
  inward: (p: Vector3, u: number, v: number, out: Vector3) => Vector3;
  thickness: number;
  color: number;
  lining?: number;
  hem?: number;
  stitched?: boolean;
  /** Hair: every vertex knows how far toward the tip it lies. */
  strand?: boolean;
}

/** A closed double sheet over a grid: the outer face, the inner face and the four edges. */
export function panel(b: MeshBuilder, o: PanelOptions): void {
  const { nu, nv } = o;
  const columns = nu + 1;
  const points: PanelPoint[] = [];
  const inner: Vector3[] = [];
  const way = new Vector3();
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const point = o.at(i / nu, j / nv);
      points.push(point);
      inner.push(point.p.clone().addScaledVector(o.inward(point.p, i / nu, j / nv, way), o.thickness));
    }
  }
  // Which way round the faces go: read off the middle of the sheet.
  const mid = Math.floor(nv / 2) * columns + Math.floor(nu / 2);
  const across = points[mid + 1]!.p.clone().sub(points[mid]!.p);
  const up = points[mid + columns]!.p.clone().sub(points[mid]!.p);
  const flip = across.cross(up).dot(o.inward(points[mid]!.p, 0.5, 0.5, way)) > 0;
  const quad = (a: number, c: number, d: number, e: number): void => {
    if (flip) b.quad(e, d, c, a);
    else b.quad(a, c, d, e);
  };
  // Metres from the two side edges and the two end edges, along the grid: what a stitch is measured by.
  const step = (a: number, c: number): number => points[a]!.p.distanceTo(points[c]!.p);
  const along = new Float32Array(points.length);
  const down = new Float32Array(points.length);
  for (let j = 0; j <= nv; j++) for (let i = 1; i <= nu; i++) along[j * columns + i] = along[j * columns + i - 1]! + step(j * columns + i - 1, j * columns + i);
  for (let j = 1; j <= nv; j++) for (let i = 0; i <= nu; i++) down[j * columns + i] = down[(j - 1) * columns + i]! + step((j - 1) * columns + i, j * columns + i);
  const vertex = (i: number, j: number, inside: boolean, color: number): number => {
    const at = j * columns + i;
    const v = j / nv;
    const extra: VertexExtra = {};
    if (o.strand) {
      extra.seam = v;
      extra.thin = smoothstep(clamp01((v - 0.4) / 0.6));
    } else if (o.stitched) {
      const edge = Math.min(along[at]!, along[j * columns + nu]! - along[at]!, down[at]!, down[nv * columns + i]! - down[at]!);
      extra.seam = Math.min(edge, points[at]!.seam ?? Infinity);
      extra.along = along[at]! + down[at]!;
    }
    return b.vertex(inside ? inner[at]! : points[at]!.p, color, points[at]!.skin, 0, extra);
  };
  const sheet = (inside: boolean, color: number): void => {
    const ids = points.map((_, k) => vertex(k % columns, Math.floor(k / columns), inside, color));
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = j * columns + i;
        if (inside) quad(ids[k]!, ids[k + columns]!, ids[k + columns + 1]!, ids[k + 1]!);
        else quad(ids[k]!, ids[k + 1]!, ids[k + columns + 1]!, ids[k + columns]!);
      }
    }
  };
  sheet(false, o.color);
  sheet(true, o.lining ?? o.color);
  const hem = o.hem ?? o.color;
  const edge = (i0: number, j0: number, i1: number, j1: number): void => {
    quad(vertex(i0, j0, false, hem), vertex(i0, j0, true, hem), vertex(i1, j1, true, hem), vertex(i1, j1, false, hem));
  };
  for (let i = 0; i < nu; i++) {
    edge(i, 0, i + 1, 0);
    edge(i + 1, nv, i, nv);
  }
  for (let j = 0; j < nv; j++) {
    edge(0, j + 1, 0, j);
    edge(nu, j, nu, j + 1);
  }
}
