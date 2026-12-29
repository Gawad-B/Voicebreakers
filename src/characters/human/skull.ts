/**
 * A skull and face with the form of a grown person's. One function places every point of it, and the face patch is cut
 * from the same grid, so the painted face lies exactly on the skin.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { clamp01, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { HeadDims } from '../head';
import { MATERIAL } from '../materials';
import { MeshBuilder, NO_SEAM, rigid } from '../meshBuilder';
import { smooth, v } from '../shapes';
import { tube } from './tube';

/** How far the parts of a face stand out, in head heights. A fighter's own face is a change of these. */
export interface FaceForm {
  brow: number;
  socket: number;
  cheek: number;
  hollow: number;
  nose: number;
  lips: number;
  chin: number;
}

export interface HumanHead extends HeadDims {
  form: FaceForm;
}

export const FACE_FORM: FaceForm = { brow: 0.018, socket: 0.032, cheek: 0.014, hollow: 0.016, nose: 0.086, lips: 0.022, chin: 0.02 };

/** [h 0 chin..1 crown, half width, front depth, back depth, lift of the edge behind the chin], in head heights. */
const PROFILE: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0.128, 0.283, -0.1, 0.17], [0.03, 0.195, 0.318, -0.05, 0.165], [0.08, 0.232, 0.338, 0.04, 0.145], [0.14, 0.28, 0.342, 0.11, 0.11],
  [0.2, 0.3, 0.345, 0.18, 0.065], [0.28, 0.315, 0.35, 0.3, 0.02], [0.36, 0.324, 0.352, 0.39, 0], [0.44, 0.326, 0.345, 0.43, 0],
  [0.52, 0.324, 0.362, 0.445, 0], [0.62, 0.338, 0.372, 0.452, 0], [0.72, 0.342, 0.362, 0.445, 0], [0.82, 0.322, 0.326, 0.41, 0],
  [0.91, 0.25, 0.248, 0.33, 0], [0.965, 0.155, 0.152, 0.21, 0], [1, 0.02, 0.02, 0.03, 0],
];
const COLUMNS = [0, 1, 2, 3, 4].map((k) => PROFILE.map((row) => row[k]!));
const HEIGHTS = COLUMNS[0]!;

/** [height, how far out] of the nose's ridge: the bridge, the tip and the short way back under it. */
const NOSE: readonly (readonly [number, number])[] = [
  [0.25, 0], [0.266, 0.16], [0.284, 0.74], [0.303, 1], [0.325, 0.86], [0.36, 0.56], [0.41, 0.3], [0.455, 0.1], [0.5, 0],
];
const NOSE_AT = NOSE.map((row) => row[0]);
const NOSE_OUT = NOSE.map((row) => row[1]);

const bell = (value: number, width: number): number => Math.exp(-((value / width) ** 2));

function along(values: readonly number[], at: readonly number[], x: number): number {
  let i = 0;
  while (i < at.length - 2 && at[i + 1]! < x) i++;
  return smooth(values, at, i, clamp01((x - at[i]!) / (at[i + 1]! - at[i]!)));
}

/** How far the face stands forward of the bare skull at `x` across and `y` up from the chin, in head heights. */
export function relief(f: FaceForm, x: number, y: number): number {
  const across = Math.abs(x);
  let out = f.brow * bell(y - 0.555, 0.036) * bell(across - 0.12, 0.11);
  out -= 0.014 * bell(y - 0.485, 0.04) * bell(x, 0.055);
  out -= f.socket * bell(across - 0.145, 0.066) * bell(y - 0.458, 0.048);
  out += f.cheek * bell(across - 0.215, 0.062) * bell(y - 0.36, 0.058);
  out -= f.hollow * bell(across - 0.21, 0.062) * bell(y - 0.215, 0.062);
  if (y > NOSE_AT[0]! && y < NOSE_AT[NOSE_AT.length - 1]!) {
    const wide = y > 0.34 ? 0.034 : 0.043;
    out += f.nose * Math.max(0, along(NOSE_OUT, NOSE_AT, y)) * Math.exp(-((across / wide) ** 2.4));
  }
  // The wings of the nose.
  out += f.nose * 0.34 * bell(across - 0.056, 0.022) * bell(y - 0.29, 0.017);
  out += f.lips * bell(y - 0.203, 0.015) * bell(x, 0.085);
  out -= 0.012 * bell(y - 0.18, 0.0075) * bell(x, 0.1);
  out += f.lips * bell(y - 0.156, 0.017) * bell(x, 0.072);
  out -= 0.011 * bell(y - 0.117, 0.02) * bell(x, 0.08);
  out += f.chin * bell(y - 0.055, 0.038) * bell(x, 0.085);
  return out;
}

/** Point on the skull. `angle` runs from the front (+Z) toward the fighter's left (+X). */
export function humanPoint(d: HumanHead, h: number, angle: number, grow = 0): Vector3 {
  let i = 0;
  while (i < PROFILE.length - 2 && PROFILE[i + 1]![0] < h) i++;
  const t = clamp01((h - HEIGHTS[i]!) / (HEIGHTS[i + 1]! - HEIGHTS[i]!));
  const get = (k: 1 | 2 | 3 | 4): number => smooth(COLUMNS[k]!, HEIGHTS, i, t);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const soft = (c: number): number => Math.sign(c) * Math.abs(c) ** 0.84;
  const jaw = 1 + ((d.jaw ?? 1) - 1) * (1 - smoothstep(clamp01((h - 0.12) / 0.35)));
  const width = get(1) * d.height * d.round * jaw + grow;
  const x = soft(sin) * width;
  let z = soft(cos) * ((cos >= 0 ? get(2) : get(3)) * d.height + grow);
  if (cos > 0) z += relief(d.form, x / d.height, h) * d.height * smoothstep(clamp01(cos * 2));
  // The jaw runs up from the chin to its corner under the ear.
  const lift = get(4) * d.height * clamp01(Math.abs(Math.atan2(sin, cos)) / 1.7) ** 1.25;
  return v(x, d.chinY + h * d.height + lift + (h > 0.9 ? grow : 0), z);
}

const HALF = [0, 0.055, 0.11, 0.17, 0.24, 0.32, 0.42, 0.53, 0.66, 0.8, 0.96, 1.12, 1.3, 1.48, 1.7, 1.96, 2.3, 2.7];
const ANGLES: readonly number[] = [...HALF, Math.PI, ...HALF.slice(1).reverse().map((a) => -a)];
const ROWS = [0, 0.02, 0.045, 0.07, 0.095, 0.117, 0.136, 0.156, 0.17, 0.18, 0.19, 0.203, 0.22, 0.242, 0.258, 0.268, 0.278,
  0.29, 0.303, 0.318, 0.34, 0.37, 0.4, 0.425, 0.445, 0.462, 0.48, 0.5, 0.525, 0.555, 0.59, 0.64, 0.7, 0.76, 0.82, 0.87, 0.915, 0.95, 0.98, 1];
/** The patch takes what lies within these. */
const FACE_SIDE = 1.31;
const FACE_TOP = 0.71;
const FACE_LOW = 0.015;

/**
 * The light sees an egg over most of the face, so its edge is one clean curve; nose, brow and lower lip keep enough of
 * their own shape to shade. Returns how much of the egg's normal to take.
 */
function shade(d: HumanHead, at: Vector3, out: Vector3): number {
  const h = d.height;
  const x = at.x / h;
  const y = (at.y - d.chinY) / h;
  out.set(at.x / (0.37 * h) ** 2, (at.y - d.chinY - 0.55 * h) / (0.6 * h) ** 2, at.z / (0.42 * h) ** 2).normalize();
  let weight = 0.82 * smoothstep(clamp01((y + 0.01) / 0.2));
  if (at.z > 0) {
    weight *= 1 - 0.6 * bell(x, 0.07) * bell(y - 0.33, 0.06);
    weight *= 1 - 0.6 * bell(x, 0.09) * bell(y - 0.125, 0.028);
    weight *= 1 - 0.3 * bell(Math.abs(x) - 0.11, 0.1) * bell(y - 0.53, 0.03);
  }
  return weight;
}

/** Adds skull and face and returns its vertices, row by row. */
export function buildSkull(b: MeshBuilder, d: HumanHead, skin: number): number[][] {
  const bone = rigid(B.head);
  const n = ANGLES.length;
  b.line = 0.55;
  b.face = true;
  const rows = b.shaped((at, out) => shade(d, at, out), () => {
    const made = ROWS.map((h) => ANGLES.map((a) => b.vertex(humanPoint(d, h, a), skin, bone)));
    for (let j = 0; j < made.length - 1; j++) {
      for (let i = 0; i < n; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % n]!, made[j + 1]![(i + 1) % n]!, made[j + 1]![i]!);
    }
    const under = b.vertex(v(0, d.chinY + 0.13 * d.height, 0.02 * d.height), skin, bone);
    for (let i = 0; i < n; i++) b.tri(under, made[0]![(i + 1) % n]!, made[0]![i]!);
    const crown = b.vertex(v(0, d.chinY + d.height, 0), skin, bone);
    for (let i = 0; i < n; i++) b.tri(crown, made[made.length - 1]![i]!, made[made.length - 1]![(i + 1) % n]!);
    return made;
  });
  b.face = false;
  b.line = 1;
  return rows;
}

/** An ear: a rim round a shallow bowl, lying close to the head. */
export function ears(b: MeshBuilder, d: HumanHead, skin: number): void {
  const bone = rigid(B.head);
  const h = d.height;
  b.line = 0.4;
  for (const s of [1, -1]) {
    const c = humanPoint(d, 0.385, s * 1.66, 0.002);
    const place = (a: number, size: number, out: number): Vector3 => v(c.x + s * out * h,
      c.y + Math.sin(a) * 0.112 * h * size, c.z + (Math.cos(a) * (0.06 + 0.012 * Math.sin(a)) - Math.sin(a) * 0.018) * h * size);
    const rim = Array.from({ length: 17 }, (_, i) => {
      const a = (Math.PI * 2 * i) / 16;
      return { p: place(a, 1, 0.016 + 0.008 * Math.max(0, -Math.cos(a))), rx: 0.0034, rz: 0.0034, color: skin, skin: bone };
    });
    tube(b, rim, { segments: 6, side: v(1, 0, 0), thin: [0.8, 0.8] });
    // The bowl: from the rim down to a hollow by the hole.
    const rings = [[1, 0.016], [0.62, 0.005], [0.25, 0.002]].map(([size, out]) =>
      Array.from({ length: 16 }, (_, i) => b.vertex(place((Math.PI * 2 * i) / 16, size!, out!), skin, bone, 0, { thin: 0.7 })));
    for (let j = 0; j + 1 < rings.length; j++) {
      for (let i = 0; i < 16; i++) {
        const [a, c2, e, f] = [rings[j]![i]!, rings[j]![(i + 1) % 16]!, rings[j + 1]![(i + 1) % 16]!, rings[j + 1]![i]!];
        if (s > 0) b.quad(a, f, e, c2);
        else b.quad(a, c2, e, f);
      }
    }
    const deep = b.vertex(place(0, 0, 0.001), skin, bone);
    for (let i = 0; i < 16; i++) {
      if (s > 0) b.tri(deep, rings[2]![(i + 1) % 16]!, rings[2]![i]!);
      else b.tri(deep, rings[2]![i]!, rings[2]![(i + 1) % 16]!);
    }
    // The flap before the hole.
    const flap = [-0.02, 0.0, 0.022].map((y, i) => ({
      p: v(c.x + s * 0.012 * h, c.y + y * h, c.z + 0.05 * h), rx: (i === 1 ? 0.0036 : 0.0022), rz: 0.0036, color: skin, skin: bone,
    }));
    tube(b, flap, { segments: 6, side: v(1, 0, 0), capStart: true, capEnd: true });
  }
  b.line = 1;
}

/**
 * Neck from the slope of the shoulders up into the head. Rows are [height, half width, half depth, forward]. It is lit
 * as the face is, with no shadow from the map: the one shadow on it is that of the jaw, drawn by its normals.
 */
export function neck(b: MeshBuilder, skin: number, rows: readonly (readonly [number, number, number, number])[], join: number): void {
  const last = rows.length - 1;
  const axis = rows[Math.floor(last / 2)]![3];
  // Under the jaw the light's normal turns down, along one line that falls from the ear to under the chin.
  const light = (at: Vector3, out: Vector3): number => {
    out.set(at.x, 0, at.z - axis).normalize();
    const edge = join - 0.045 - 0.022 * Math.max(0, out.z);
    const under = smoothstep(clamp01((at.y - edge) / 0.014 + 0.5));
    out.y = 0.12 - 2.2 * under;
    out.normalize();
    return 1;
  };
  b.face = true;
  b.shaped(light, () => tube(b, rows.map(([y, rx, rz, z], i) => ({
    p: v(0, y, z), rx, rz, color: skin,
    skin: i === 0 ? [B.spine3, B.neck, 0.3] as const : y < join - 0.03 ? rigid(B.neck) : i === last ? [B.neck, B.head, 0.8] as const : [B.neck, B.head, 0.4] as const,
  })), { segments: 24, side: v(1, 0, 0) }));
  b.face = false;
}

/** The painted face's surface: the front of the skull's own grid, a hair's breadth above it, shaded as it is. */
export function buildHumanFacePatch(d: HumanHead): BufferGeometry {
  const b = new MeshBuilder();
  const ids = buildSkull(b, d, 0xb97a56);
  const skull = b.build();
  const position = skull.getAttribute('position');
  const normal = skull.getAttribute('normal');
  const surf = skull.getAttribute('aSurf');
  const thin = skull.getAttribute('aThin');

  const half = HALF.filter((a) => a <= FACE_SIDE).length;
  const columns: number[] = [];
  for (let i = -(half - 1); i < half; i++) columns.push((i + ANGLES.length) % ANGLES.length);
  const rows = [...ROWS.keys()].filter((j) => ROWS[j]! >= FACE_LOW && ROWS[j]! <= FACE_TOP);

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const extra: number[] = [];
  const bend: number[] = [];
  const at = new Vector3();
  const across = new Vector3();
  const up = new Vector3();
  for (const j of rows) {
    for (const i of columns) {
      const id = ids[j]![i]!;
      at.fromBufferAttribute(position, id);
      // Lifted along the true surface, not along the normal the light sees.
      across.copy(humanPoint(d, ROWS[j]!, ANGLES[i]! + 0.02)).sub(humanPoint(d, ROWS[j]!, ANGLES[i]! - 0.02));
      up.copy(humanPoint(d, ROWS[j]! + 0.006, ANGLES[i]!)).sub(humanPoint(d, ROWS[j]! - 0.006, ANGLES[i]!));
      across.cross(up).normalize();
      uv.push(0.5 + at.x / (0.8 * d.height), (at.y - d.chinY) / d.height / 0.8 + 0.07 / 0.8);
      at.addScaledVector(across, 0.0012);
      pos.push(at.x, at.y, at.z);
      nor.push(normal.getX(id), normal.getY(id), normal.getZ(id));
      extra.push(MATERIAL.face, 0, surf.getZ(id), 0);
      bend.push(thin.getX(id));
    }
  }
  const row = columns.length;
  const index: number[] = [];
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i + 1 < row; i++) {
      const a = j * row + i;
      index.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
    }
  }
  skull.dispose();
  const count = pos.length / 3;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('aSurf', new Float32BufferAttribute(extra, 4));
  g.setAttribute('aThin', new Float32BufferAttribute(bend, 1));
  g.setAttribute('aSeam', new Float32BufferAttribute(Array.from({ length: count }, () => [NO_SEAM, 0]).flat(), 2));
  g.setIndex(index);
  return g;
}

/** A point on the head for what is worn on it: below the cheek it hangs straight down instead of following the jaw in. */
export function hang(d: HumanHead, h: number, angle: number, grow: number): Vector3 {
  if (h >= 0.44) return humanPoint(d, h, angle, grow);
  const p = humanPoint(d, 0.44, angle, grow);
  p.y = d.chinY + h * d.height;
  return p;
}
