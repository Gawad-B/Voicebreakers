import { Vector3 } from 'three';
import type { MeshBuilder, Skin } from './meshBuilder';

export interface SheetSpec {
  cols: number;
  rows: number;
  /** The outer face: s runs to the right and t upward as seen from outside, both 0..1. */
  at(s: number, t: number): Vector3;
  skin(p: Vector3): Skin;
  color: number;
  /** The colour of a band along the lower edge, and how far up it reaches, 0..1. */
  band?: readonly [number, number];
  lining: number;
  thickness: number;
  stitched?: boolean;
  /** Light coming through at the lower edge: leaves and loose ends. */
  thin?: number;
}

/** A thick sheet over any surface, weighed vertex by vertex: cloth that two legs pull at, straps, leaves. */
export function sheet(b: MeshBuilder, spec: SheetSpec): void {
  const { cols, rows, color, lining, thickness } = spec;
  const points: Vector3[][] = [];
  for (let j = 0; j <= rows; j++) points.push(Array.from({ length: cols + 1 }, (_, i) => spec.at(i / cols, j / rows)));
  const across = new Vector3();
  const up = new Vector3();
  const inward = points.map((row, j) => row.map((p, i) => {
    across.copy(row[Math.min(cols, i + 1)]!).sub(row[Math.max(0, i - 1)]!);
    up.copy(points[Math.min(rows, j + 1)]![i]!).sub(points[Math.max(0, j - 1)]![i]!);
    return p.clone().addScaledVector(across.cross(up).normalize(), -thickness);
  }));
  const width = points[rows >> 1]![0]!.distanceTo(points[rows >> 1]![cols]!);
  const height = points[0]![cols >> 1]!.distanceTo(points[rows]![cols >> 1]!);
  const colourAt = (j: number): number => (spec.band && j / rows <= spec.band[1] ? spec.band[0] : color);
  const make = (from: Vector3[][], paint: (j: number) => number, stitched: boolean): number[][] => from.map((row, j) => row.map((p, i) => {
    const toSide = Math.min(i, cols - i) / cols * width;
    const toEnd = Math.min(j, rows - j) / rows * height;
    const seam = stitched ? Math.min(toSide, toEnd) : undefined;
    const along = toEnd < toSide ? (i / cols) * width : (j / rows) * height;
    return b.vertex(p, paint(j), spec.skin(points[j]![i]!), 0, { seam, along, thin: spec.thin });
  }));
  const outer = make(points, colourAt, spec.stitched ?? false);
  const inner = make(inward, () => lining, false);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      b.quad(outer[j]![i]!, outer[j]![i + 1]!, outer[j + 1]![i + 1]!, outer[j + 1]![i]!);
      b.quad(inner[j]![i]!, inner[j + 1]![i]!, inner[j + 1]![i + 1]!, inner[j]![i + 1]!);
    }
  }
  for (let i = 0; i < cols; i++) {
    b.quad(outer[0]![i]!, inner[0]![i]!, inner[0]![i + 1]!, outer[0]![i + 1]!);
    b.quad(outer[rows]![i]!, outer[rows]![i + 1]!, inner[rows]![i + 1]!, inner[rows]![i]!);
  }
  for (let j = 0; j < rows; j++) {
    b.quad(outer[j]![0]!, outer[j + 1]![0]!, inner[j + 1]![0]!, inner[j]![0]!);
    b.quad(outer[j]![cols]!, inner[j]![cols]!, inner[j + 1]![cols]!, outer[j + 1]![cols]!);
  }
}

/** A flat band along `path`, lying on a surface whose outward way is `normal`. */
export function ribbon(b: MeshBuilder, path: (t: number) => Vector3, normal: (t: number) => Vector3, halfWidth: (t: number) => number,
  rows: number, spec: Pick<SheetSpec, 'skin' | 'color' | 'lining' | 'thickness' | 'stitched' | 'thin'> & { cols?: number }): void {
  const along = new Vector3();
  sheet(b, {
    ...spec, cols: spec.cols ?? 3, rows,
    at: (s, t) => {
      along.copy(path(Math.min(1, t + 0.02))).sub(path(Math.max(0, t - 0.02)));
      const out = normal(t);
      return path(t).addScaledVector(along.cross(out).normalize(), (s - 0.5) * 2 * halfWidth(t));
    },
  });
}
