import { ShapeUtils, Vector2, Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../core/math';
import type { MeshBuilder, Skin, VertexExtra } from './meshBuilder';

export const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

/** One cross-section of a loft. `rx` runs along the loft's side axis, `rz` across it. */
export interface Ring {
  p: Vector3; rx: number; rz: number;
  color: number; skin: Skin; glow?: number;
  /** Superellipse exponent: 2 is an ellipse, higher is boxier. */
  power?: number;
  /** Cloth folds: share of the radius, and where round the ring they start. */
  fold?: number; turn?: number;
}
export interface LoftOptions {
  segments: number;
  /** Reference for the side axis. For a loft going up with side +X, angle 0 is +X and -90 degrees is the front (+Z). */
  side?: Vector3;
  capStart?: boolean;
  capEnd?: boolean;
  /** Joins the last ring to the first (torus). */
  loop?: boolean;
  /** Longest step between rows, metres; rows are added along a smooth curve until none is longer. */
  spacing?: number;
  /** Stitched along the first and last rows. */
  stitched?: boolean;
  /** Hair: each vertex knows how far toward the tip it lies. */
  strand?: boolean;
  /** How thin it is to the light at the first row and at the last, where the builder knows: ears, loose cloth. */
  thin?: readonly [number, number];
}

const SIDE_X = v(1, 0, 0);
const SIDE_Z = v(0, 0, 1);
const FOLDS = 3;
/** A corner sharper than this keeps two sets of normals. */
const HARD = Math.cos((50 * Math.PI) / 180);

export function mixSkin(a: Skin, b: Skin, t: number): Skin {
  const weights = new Map<number, number>();
  const add = (bone: number, w: number): void => { weights.set(bone, (weights.get(bone) ?? 0) + w); };
  add(a[0], (1 - a[2]) * (1 - t));
  add(a[1], a[2] * (1 - t));
  add(b[0], (1 - b[2]) * t);
  add(b[1], b[2] * t);
  const [first, second] = [...weights].sort((x, y) => y[1] - x[1]);
  if (!second || second[1] <= 0) return [first![0], first![0], 0];
  return [first![0], second[0], second[1] / (first![1] + second[1])];
}

/** Slope at a ring that never overshoots its neighbours. */
function slope(before: number, after: number): number {
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
}

/** The value at `t` of the way from point `i` to `i + 1`, along a curve through all of `values`. */
export function smooth(values: readonly number[], at: readonly number[], i: number, t: number): number {
  const h = at[i + 1]! - at[i]!;
  const d = (j: number): number => (values[j + 1]! - values[j]!) / Math.max(1e-6, at[j + 1]! - at[j]!);
  const here = d(i);
  // Past a jump in value over almost no length, the curve does not lean.
  const m0 = i > 0 ? slope(d(i - 1), here) : here;
  const m1 = i + 2 < values.length ? slope(here, d(i + 1)) : here;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * values[i]! + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * values[i + 1]! + (t3 - t2) * h * m1;
}

interface Row extends Ring {
  /** Same place as the row before, with no faces between: a change of colour or a hard corner. */
  cut?: 'soft' | 'hard';
}

/** The rings with rows added between them, colour changes and hard corners split. */
function refine(rings: readonly Ring[], spacing: number): Row[] {
  const at = [0];
  for (let i = 1; i < rings.length; i++) at.push(at[i - 1]! + Math.max(1e-5, rings[i]!.p.distanceTo(rings[i - 1]!.p)));
  const channel = (get: (r: Ring) => number): number[] => rings.map(get);
  const x = channel((r) => r.p.x);
  const y = channel((r) => r.p.y);
  const z = channel((r) => r.p.z);
  const rx = channel((r) => r.rx);
  const rz = channel((r) => r.rz);
  const hard = (i: number): boolean => {
    if (i <= 0 || i >= rings.length - 1) return false;
    const [a, b, c] = [rings[i - 1]!, rings[i]!, rings[i + 1]!];
    const u = new Vector2(at[i]! - at[i - 1]!, (b.rx + b.rz - a.rx - a.rz) / 2).normalize();
    const w = new Vector2(at[i + 1]! - at[i]!, (c.rx + c.rz - b.rx - b.rz) / 2).normalize();
    return u.dot(w) < HARD;
  };

  const rows: Row[] = [{ ...rings[0]! }];
  for (let i = 0; i + 1 < rings.length; i++) {
    const a = rings[i]!;
    const b = rings[i + 1]!;
    const change = a.color !== b.color;
    let steps = Math.max(1, Math.round((at[i + 1]! - at[i]!) / spacing));
    if (change) steps = Math.max(2, steps + (steps % 2));
    if (hard(i)) rows.push({ ...rows[rows.length - 1]!, cut: 'hard' });
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const row: Row = s === steps ? { ...b } : {
        p: v(smooth(x, at, i, t), smooth(y, at, i, t), smooth(z, at, i, t)),
        rx: smooth(rx, at, i, t), rz: smooth(rz, at, i, t),
        color: a.color, skin: mixSkin(a.skin, b.skin, t), glow: lerp(a.glow ?? 0, b.glow ?? 0, t),
        power: lerp(a.power ?? 2, b.power ?? 2, t), fold: lerp(a.fold ?? 0, b.fold ?? 0, t), turn: lerp(a.turn ?? 0, b.turn ?? 0, t),
      };
      if (change) {
        if (s * 2 > steps) row.color = b.color;
        else row.color = a.color;
        rows.push(row);
        if (s * 2 === steps) rows.push({ ...row, color: b.color, cut: 'soft' });
      } else rows.push(row);
    }
  }
  return rows;
}

function frame(rings: readonly Ring[], j: number, side: Vector3, loop: boolean, u: Vector3, w: Vector3, t: Vector3): void {
  const n = rings.length;
  const at = (i: number): Vector3 => rings[loop ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]!.p;
  // Rows that lie at one place are stepped over.
  let back = 1;
  let on = 1;
  while (back < 3 && at(j - back).distanceToSquared(at(j)) < 1e-10) back++;
  while (on < 3 && at(j + on).distanceToSquared(at(j)) < 1e-10) on++;
  t.copy(at(j + on)).sub(at(j - back));
  if (t.lengthSq() < 1e-10) t.set(0, 1, 0);
  t.normalize();
  u.copy(side).addScaledVector(t, -side.dot(t));
  if (u.lengthSq() < 0.02) u.copy(SIDE_Z).addScaledVector(t, -SIDE_Z.dot(t));
  u.normalize();
  w.crossVectors(t, u);
}

const power = (c: number, e: number): number => Math.sign(c) * Math.abs(c) ** (2 / e);

interface Grid { rows: number[][]; cut: boolean[] }

/** A lock or a ribbon lets light through toward its tip. */
const tipThin = (done: number): number => smoothstep(clamp01((done - 0.4) / 0.6));

/** How far to each side the taper of the plain limb is measured, metres: wider than any fold. */
const PLAIN_REACH = 0.08;

/** How fast the radius changes along the loft at row `j`, with folds and ridges averaged away. */
function taper(rows: readonly Row[], along: readonly number[], j: number): number {
  let back = j;
  let on = j;
  while (back > 0 && along[j]! - along[back]! < PLAIN_REACH) back--;
  while (on < rows.length - 1 && along[on]! - along[j]! < PLAIN_REACH) on++;
  const run = along[on]! - along[back]!;
  return run < 1e-5 ? 0 : (rows[on]!.rx + rows[on]!.rz - rows[back]!.rx - rows[back]!.rz) / (2 * run);
}

/** Vertex grid of a (possibly partial) loft, `inset` metres inside the ring radii. */
function grid(b: MeshBuilder, rows: readonly Row[], opts: LoftOptions, a0: number, a1: number, columns: number, inset: number, color?: number): Grid {
  const u = new Vector3();
  const w = new Vector3();
  const tangent = new Vector3();
  const closed = a1 - a0 >= Math.PI * 2 - 1e-6;
  const count = closed ? columns : columns + 1;
  const along = [0];
  for (let j = 1; j < rows.length; j++) along.push(along[j - 1]! + rows[j]!.p.distanceTo(rows[j - 1]!.p));
  const length = along[along.length - 1]!;
  const made: number[][] = [];
  rows.forEach((r, j) => {
    frame(rows, j, opts.side ?? SIDE_X, opts.loop ?? false, u, w, tangent);
    const row: number[] = [];
    const slant = taper(rows, along, j);
    // The side of a superellipse leans by this power of its place.
    const lean = 2 - 2 / (r.power ?? 2);
    for (let i = 0; i < count; i++) {
      const a = a0 + ((a1 - a0) * i) / columns;
      const swell = 1 + (r.fold ?? 0) * Math.sin(FOLDS * a + (r.turn ?? 0));
      const rx = Math.max(0, r.rx * swell - inset);
      const rz = Math.max(0, r.rz * swell - inset);
      const p = r.p.clone()
        .addScaledVector(u, power(Math.cos(a), r.power ?? 2) * rx)
        .addScaledVector(w, power(Math.sin(a), r.power ?? 2) * rz);
      const extra: VertexExtra = { twin: r.cut === 'soft' ? made[j - 1]![i]! : undefined };
      // Only cloth over a limb or body has folds to see past.
      if (r.fold !== undefined) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        extra.plain = u.clone().multiplyScalar((Math.sign(c) * Math.abs(c) ** lean) / Math.max(1e-4, r.rx))
          .addScaledVector(w, (Math.sign(s) * Math.abs(s) ** lean) / Math.max(1e-4, r.rz))
          .normalize().addScaledVector(tangent, -slant).normalize();
      }
      const done = clamp01(along[j]! / Math.max(1e-5, length));
      if (opts.thin) extra.thin = lerp(opts.thin[0], opts.thin[1], done);
      if (opts.strand) {
        extra.seam = done;
        extra.thin = tipThin(done);
      } else if (opts.stitched) {
        const round = (a - a0) * (r.rx + r.rz) / 2;
        const toEnd = Math.min(along[j]!, length - along[j]!);
        const toSide = closed ? Infinity : Math.min(a - a0, a1 - a) * (r.rx + r.rz) / 2;
        extra.seam = Math.min(toEnd, toSide);
        extra.along = toEnd < toSide ? round : along[j]!;
      }
      row.push(b.vertex(p, color ?? r.color, r.skin, r.glow ?? 0, extra));
    }
    if (closed) row.push(row[0]!);
    made.push(row);
  });
  return { rows: made, cut: rows.map((r) => r.cut !== undefined) };
}

function faces(b: MeshBuilder, g: Grid, flip: boolean, loop: boolean): void {
  const rows = loop ? g.rows.length : g.rows.length - 1;
  for (let j = 0; j < rows; j++) {
    const lo = g.rows[j]!;
    const hi = g.rows[(j + 1) % g.rows.length]!;
    if (g.cut[(j + 1) % g.rows.length]) continue;
    for (let i = 0; i < lo.length - 1; i++) {
      if (flip) b.quad(lo[i]!, hi[i]!, hi[i + 1]!, lo[i + 1]!);
      else b.quad(lo[i]!, lo[i + 1]!, hi[i + 1]!, hi[i]!);
    }
  }
}

function cap(b: MeshBuilder, rings: readonly Ring[], row: readonly number[], opts: LoftOptions, end: boolean): void {
  const u = new Vector3();
  const w = new Vector3();
  const t = new Vector3();
  const j = end ? rings.length - 1 : 0;
  const r = rings[j]!;
  frame(rings, j, opts.side ?? SIDE_X, false, u, w, t);
  const extra: VertexExtra = {
    seam: opts.strand ? (end ? 1 : 0) : undefined,
    thin: opts.strand ? (end ? 1 : 0) : opts.thin?.[end ? 1 : 0],
  };
  // Separate rim vertices keep the cap edge crisp.
  const rim = row.slice(0, -1).map((_, i) => {
    const a = (Math.PI * 2 * i) / (row.length - 1);
    const swell = 1 + (r.fold ?? 0) * Math.sin(FOLDS * a + (r.turn ?? 0));
    return b.vertex(r.p.clone().addScaledVector(u, power(Math.cos(a), r.power ?? 2) * r.rx * swell)
      .addScaledVector(w, power(Math.sin(a), r.power ?? 2) * r.rz * swell), r.color, r.skin, r.glow ?? 0, extra);
  });
  const centre = b.vertex(r.p, r.color, r.skin, r.glow ?? 0, extra);
  rim.forEach((a, i) => {
    const next = rim[(i + 1) % rim.length]!;
    if (end) b.tri(centre, a, next);
    else b.tri(centre, next, a);
  });
}

/** Rows about this far apart show no corner in the outline at fight distance. */
const SPACING = 0.04;

export function loft(b: MeshBuilder, rings: readonly Ring[], opts: LoftOptions): void {
  const loop = opts.loop ?? false;
  const rows = loop ? rings : refine(rings, opts.spacing ?? SPACING);
  const g = grid(b, rows, opts, 0, Math.PI * 2, opts.segments, 0);
  faces(b, g, false, loop);
  if (opts.capStart) cap(b, rows, g.rows[0]!, opts, false);
  if (opts.capEnd) cap(b, rows, g.rows[g.rows.length - 1]!, opts, true);
}

/** A thick open shell from angle a0 to a1: outer face, lining and all four edges. */
export function shell(b: MeshBuilder, rings: readonly Ring[], opts: LoftOptions & { a0: number; a1: number; thickness: number; lining: number; hem?: number }): void {
  const rows = refine(rings, opts.spacing ?? SPACING);
  const make = (inset: number, color?: number): Grid => grid(b, rows, opts, opts.a0, opts.a1, opts.segments, inset, color);
  faces(b, make(0), false, false);
  faces(b, make(opts.thickness, opts.lining), true, false);
  const outer = make(0, opts.hem).rows;
  const inner = make(opts.thickness, opts.hem).rows;
  const last = rows.length - 1;
  const cols = outer[0]!.length - 1;
  for (let i = 0; i < cols; i++) {
    b.quad(outer[0]![i]!, inner[0]![i]!, inner[0]![i + 1]!, outer[0]![i + 1]!);
    b.quad(outer[last]![i]!, outer[last]![i + 1]!, inner[last]![i + 1]!, inner[last]![i]!);
  }
  for (let j = 0; j < last; j++) {
    if (rows[j + 1]!.cut) continue;
    b.quad(outer[j]![0]!, outer[j + 1]![0]!, inner[j + 1]![0]!, inner[j]![0]!);
    b.quad(outer[j]![cols]!, inner[j]![cols]!, inner[j + 1]![cols]!, outer[j + 1]![cols]!);
  }
}

/** A tapered, curved clump with a ridge along it, ending in a point, along a quadratic curve: hair locks, flaps and ribbons. */
export function clump(b: MeshBuilder, from: Vector3, via: Vector3, to: Vector3, width: number, thick: number, color: number,
  skinAt: (t: number) => Skin, side: Vector3, segments = 8, steps = 9, glow = 0): void {
  const rings: Ring[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(to, t * t);
    const taper = Math.max(0.03, Math.sin(Math.PI * (0.22 + 0.78 * t)) ** 0.75 * (1 - 0.22 * t));
    rings.push({ p, rx: width * taper, rz: thick * taper, color, skin: skinAt(t), glow, power: 1.7 });
  }
  loft(b, rings, { segments, side, capStart: true, capEnd: true, spacing: 1, strand: true });
}

export function ellipsoid(b: MeshBuilder, c: Vector3, rx: number, ry: number, rz: number, color: number, skin: Skin, segments = 14, stacks = 9, glow = 0, thin = 0): void {
  const rings: Ring[] = [];
  for (let i = 0; i <= stacks; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / stacks;
    const k = Math.max(0.02, Math.cos(a));
    rings.push({ p: v(c.x, c.y + Math.sin(a) * ry, c.z), rx: rx * k, rz: rz * k, color, skin, glow });
  }
  loft(b, rings, { segments, spacing: 1, thin: [thin, thin] });
}

export function torus(b: MeshBuilder, c: Vector3, axisU: Vector3, axisV: Vector3, radius: number, tube: number, color: number, skin: Skin, around = 24, glow = 0): void {
  const normal = new Vector3().crossVectors(axisU, axisV).normalize();
  const rings: Ring[] = [];
  for (let i = 0; i < around; i++) {
    const a = (Math.PI * 2 * i) / around;
    const p = c.clone().addScaledVector(axisU, Math.cos(a) * radius).addScaledVector(axisV, Math.sin(a) * radius);
    rings.push({ p, rx: tube, rz: tube, color, skin, glow });
  }
  loft(b, rings, { segments: 8, side: normal, loop: true });
}

/** A straight tapered rod or barrel from a to b. */
export function rod(b: MeshBuilder, a: Vector3, z: Vector3, r0: number, r1: number, color: number, skin: Skin, segments = 12, glow = 0): void {
  loft(b, [{ p: a, rx: r0, rz: r0, color, skin, glow }, { p: z, rx: r1, rz: r1, color, skin, glow }], { segments, capStart: true, capEnd: true, spacing: 1 });
}

/** Extrudes a flat outline given in (u, v) around `c`. u cross v is the front. */
export function extrude(b: MeshBuilder, outline: readonly Vector2[], c: Vector3, axisU: Vector3, axisV: Vector3, depth: number, color: number, skin: Skin, glow = 0, sideColor = color): void {
  const n = new Vector3().crossVectors(axisU, axisV).normalize();
  const pts = ShapeUtils.area(outline as Vector2[]) < 0 ? [...outline].reverse() : [...outline];
  const at = (p: Vector2, d: number): Vector3 => c.clone().addScaledVector(axisU, p.x).addScaledVector(axisV, p.y).addScaledVector(n, d);
  const tris = ShapeUtils.triangulateShape(pts, []);
  const front = pts.map((p) => b.vertex(at(p, depth / 2), color, skin, glow));
  const back = pts.map((p) => b.vertex(at(p, -depth / 2), color, skin, glow));
  for (const [i, j, k] of tris) {
    b.tri(front[i!]!, front[j!]!, front[k!]!);
    b.tri(back[i!]!, back[k!]!, back[j!]!);
  }
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    b.quad(b.vertex(at(p, depth / 2), sideColor, skin, glow), b.vertex(at(p, -depth / 2), sideColor, skin, glow),
      b.vertex(at(q, -depth / 2), sideColor, skin, glow), b.vertex(at(q, depth / 2), sideColor, skin, glow));
  });
}

export function gearOutline(teeth: number, outer: number, inner: number): Vector2[] {
  const pts: Vector2[] = [];
  for (let i = 0; i < teeth; i++) {
    for (const [k, r] of [[0, inner], [0.18, outer], [0.5, outer], [0.68, inner]] as const) {
      const a = (Math.PI * 2 * (i + k)) / teeth;
      pts.push(new Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
  }
  return pts;
}

export const circleOutline = (radius: number, n: number): Vector2[] =>
  Array.from({ length: n }, (_, i) => new Vector2(Math.cos((Math.PI * 2 * i) / n) * radius, Math.sin((Math.PI * 2 * i) / n) * radius));
