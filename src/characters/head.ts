import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../core/math';
import { B } from './bones';
import { MATERIAL } from './materials';
import { NO_SEAM, rigid } from './meshBuilder';
import type { MeshBuilder, Skin } from './meshBuilder';
import { clump, ellipsoid, loft, smooth, v } from './shapes';

export interface HeadDims {
  /** Chin to crown, metres. */
  height: number;
  chinY: number;
  /** Width multiplier: above 1 is a rounder face. */
  round: number;
  /** Enlarges the finished head, hair included, about the chin. */
  scale: number;
  /** Widens jaw and chin: above 1 is a broader lower face. */
  jaw?: number;
  /** Squares the point of the chin: above 1 is a broader one. */
  chin?: number;
  /** Turns the jaw from a bowl into planes, a front and two sides with a corner between: 0 round, 1 square. */
  square?: number;
  /** The fighter builds a nose and ears of their own. */
  ownFeatures?: boolean;
}

/** [h 0 chin..1 crown, half width, front depth, back depth, lift of the back edge], in head heights. */
const PROFILE: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0.085, 0.31, -0.08, 0.13], [0.02, 0.14, 0.326, -0.02, 0.135], [0.055, 0.19, 0.337, 0.04, 0.14], [0.14, 0.26, 0.345, 0.16, 0.12],
  [0.27, 0.325, 0.35, 0.3, 0.05], [0.4, 0.37, 0.345, 0.4, 0], [0.55, 0.385, 0.36, 0.45, 0],
  [0.7, 0.38, 0.365, 0.45, 0], [0.82, 0.345, 0.33, 0.41, 0], [0.92, 0.25, 0.235, 0.31, 0], [1, 0.03, 0.03, 0.04, 0],
];

const COLUMNS = [0, 1, 2, 3, 4].map((k) => PROFILE.map((row) => row[k]!));
const HEIGHTS = COLUMNS[0]!;

/** Point on the skull. `angle` runs from the front (+Z) toward the fighter's left (+X). */
export function headPoint(d: HeadDims, h: number, angle: number, grow = 0): Vector3 {
  let i = 0;
  while (i < PROFILE.length - 2 && PROFILE[i + 1]![0] < h) i++;
  const t = clamp01((h - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const get = (k: 1 | 2 | 3 | 4): number => smooth(COLUMNS[k]!, HEIGHTS, i, t);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const square = (d.square ?? 0) * (1 - smoothstep(clamp01((h - 0.07) / 0.22)));
  const soft = (c: number): number => Math.sign(c) * Math.abs(c) ** (0.88 - 0.36 * square);
  const jaw = 1 + ((d.jaw ?? 1) - 1) * (1 - smoothstep(clamp01((h - 0.12) / 0.4)));
  const chin = 1 + ((d.chin ?? 1) - 1) * (1 - smoothstep(clamp01(h / 0.24)));
  const width = get(1) * d.height * (h < 0.6 ? d.round : 1) * jaw * chin + grow;
  const depth = (cos >= 0 ? get(2) : get(3)) * d.height + grow;
  const lift = get(4) * d.height * (1 - cos) * 0.5;
  return v(soft(sin) * width, d.chinY + h * d.height + lift + (h > 0.9 ? grow : 0), soft(cos) * depth);
}

const HEAD_ROWS = [0, 0.02, 0.045, 0.075, 0.11, 0.145, 0.185, 0.225, 0.27, 0.315, 0.36, 0.41, 0.47, 0.53, 0.59, 0.65, 0.71, 0.77, 0.83, 0.88, 0.92, 0.955, 0.98, 1];

/**
 * The face is shaded as if the head were an egg, so the light's edge on it is one clean curve from any side. It goes
 * back to the true shape toward jaw and neck. Returns how much of the egg's normal to take.
 */
export function headShape(d: HeadDims, at: Vector3, out: Vector3): number {
  const h = d.height;
  out.set(at.x / (0.42 * h * d.round) ** 2, (at.y - d.chinY - 0.55 * h) / (0.58 * h) ** 2, at.z / (0.42 * h) ** 2).normalize();
  // A square jaw keeps more of its own shape, so its corners catch the light.
  return smoothstep(clamp01(((at.y - d.chinY) / h + 0.01) / (0.22 + 0.16 * (d.square ?? 0))));
}

export function buildNeck(b: MeshBuilder, d: HeadDims, skin: number, neckBaseY: number, neckRadius: number): void {
  loft(b, [
    { p: v(0, neckBaseY - 0.04, -0.01), rx: neckRadius * 1.25, rz: neckRadius * 1.15, color: skin, skin: [B.spine3, B.neck, 0.4] },
    { p: v(0, neckBaseY + 0.04, -0.008), rx: neckRadius, rz: neckRadius, color: skin, skin: rigid(B.neck) },
    { p: v(0, d.chinY + 0.2 * d.height, -0.004), rx: neckRadius * 1.02, rz: neckRadius, color: skin, skin: [B.neck, B.head, 0.8] },
  ], { segments: 18 });
}

export function buildHead(b: MeshBuilder, d: HeadDims, skin: number): void {
  const bone = rigid(B.head);
  const n = 36;
  b.line = 0.65;
  b.face = true;
  b.shaped((at, out) => headShape(d, at, out), () => {
    const rows = HEAD_ROWS.map((h) => Array.from({ length: n }, (_, i) => b.vertex(headPoint(d, h, (Math.PI * 2 * i) / n), skin, bone)));
    for (let j = 0; j < rows.length - 1; j++) {
      for (let i = 0; i < n; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % n]!, rows[j + 1]![(i + 1) % n]!, rows[j + 1]![i]!);
    }
    const under = b.vertex(v(0, d.chinY + 0.08 * d.height, 0), skin, bone);
    for (let i = 0; i < n; i++) b.tri(under, rows[0]![(i + 1) % n]!, rows[0]![i]!);
  });

  if (!d.ownFeatures) noseAndEars(b, d, skin, bone);
  b.face = false;
  b.line = 1;
}

function noseAndEars(b: MeshBuilder, d: HeadDims, skin: number, bone: Skin): void {
  // A small pointed nose, which keeps a shadow of its own, and two ears. Both are too coarse for their bend to tell
  // how thin they are, so it is said here: little at the bridge, most at the tip.
  const tip = headPoint(d, 0.245, 0, 0.011);
  const around = b.line;
  b.line = 0.42;
  b.shaped((at, out) => headShape(d, at, out) * 0.7, () => {
    const nose = ([[headPoint(d, 0.33, 0, -0.002), 0.2], [headPoint(d, 0.22, 0.13, -0.002), 0.75], [tip, 0.9],
      [headPoint(d, 0.22, -0.13, -0.002), 0.75]] as const).map(([p, thin]) => b.vertex(p, skin, bone, 0, { thin }));
    b.tri(nose[0]!, nose[2]!, nose[1]!);
    b.tri(nose[0]!, nose[3]!, nose[2]!);
    b.tri(nose[2]!, nose[3]!, nose[1]!);
  });
  b.line = around;
  for (const s of [1, -1]) {
    const e = headPoint(d, 0.37, s * 1.68, 0.002);
    ellipsoid(b, e, 0.014, 0.03 * (d.height / 0.27), 0.02, skin, bone, 10, 7, 0, 0.85);
  }
}

/** The curved patch the expression atlas is drawn on, in the same space as the body. It shades exactly as the skull does. */
export function buildFacePatch(d: HeadDims): BufferGeometry {
  const cols = 28;
  const rows = 22;
  const pos: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const out = new Vector3();
  const across = new Vector3();
  const up = new Vector3();
  const surface = new Vector3();
  for (let j = 0; j <= rows; j++) {
    const h = lerp(0.035, 0.68, j / rows);
    for (let i = 0; i <= cols; i++) {
      const a = lerp(-1.3, 1.3, i / cols);
      const p = headPoint(d, h, a, 0.0022);
      pos.push(p.x, p.y, p.z);
      across.copy(headPoint(d, h, a + 0.02)).sub(headPoint(d, h, a - 0.02));
      up.copy(headPoint(d, h + 0.01, a)).sub(headPoint(d, h - 0.01, a));
      surface.crossVectors(across, up).normalize();
      const weight = headShape(d, p, out);
      surface.lerp(out, weight).normalize();
      normal.push(surface.x, surface.y, surface.z);
      uv.push(0.5 + p.x / (0.8 * d.height), (p.y - d.chinY) / d.height / 0.8 + 0.07 / 0.8);
    }
  }
  const row = cols + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * row + i;
      index.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
    }
  }
  const count = pos.length / 3;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // What the fighters' shader asks of every vertex: skin of the face, no glow, open, no line.
  g.setAttribute('aSurf', new Float32BufferAttribute(Array.from({ length: count }, () => [MATERIAL.face, 0, 1, 0]).flat(), 4));
  g.setAttribute('aThin', new Float32BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('aSeam', new Float32BufferAttribute(Array.from({ length: count }, () => [NO_SEAM, 0]).flat(), 2));
  g.setIndex(index);
  return g;
}

/** Closed hair base: covers the skull above `hairline(angle)` so no skin shows between clumps. */
export function scalp(b: MeshBuilder, d: HeadDims, color: number, grow: number, hairline: (angle: number) => number): void {
  const n = 36;
  const steps = 9;
  const bone = rigid(B.head);
  const rows = Array.from({ length: steps + 1 }, (_, j) => Array.from({ length: n }, (_, i) => {
    const a = (Math.PI * 2 * i) / n;
    const line = hairline(Math.atan2(Math.sin(a), Math.cos(a)));
    const h = lerp(line, 1, j / steps);
    return b.vertex(headPoint(d, h, a, grow), color, bone, 0, { seam: 1 - j / steps });
  }));
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < n; i++) b.quad(rows[j][i], rows[j][(i + 1) % n], rows[j + 1][(i + 1) % n], rows[j + 1][i]);
  }
  const crown = b.vertex(v(0, d.chinY + d.height + grow, 0), color, bone, 0, { seam: 0 });
  for (let i = 0; i < n; i++) b.tri(crown, rows[steps][i], rows[steps][(i + 1) % n]);
}

/** A lock lying on the skull from (h0, a0) to (h1, a1), lifted by `puff`. */
export function lock(b: MeshBuilder, d: HeadDims, color: number, from: readonly [number, number], to: readonly [number, number],
  width: number, puff: number, skin: Skin = rigid(B.head), flat = 0.46): void {
  const start = headPoint(d, from[0], from[1], 0.004);
  const end = headPoint(d, Math.max(0, to[0]), to[1], puff * 0.7);
  if (to[0] < 0) end.y += to[0] * d.height;
  const via = headPoint(d, (from[0] + Math.max(0, to[0])) / 2 + 0.08, (from[1] + to[1]) / 2, puff * 2);
  const side = new Vector3(Math.cos((from[1] + to[1]) / 2), 0, -Math.sin((from[1] + to[1]) / 2));
  clump(b, start, via, end, width * 1.12, width * flat, color, () => skin, side, 8, 10);
}
