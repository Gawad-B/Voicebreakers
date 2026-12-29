import { lerp } from '../../core/math';
import { B } from '../bones';
import { headPoint, headShape } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { clump, ellipsoid, loft, v } from '../shapes';
import type { Ring } from '../shapes';
import { leaf } from './arms';
import { HEAD as D } from './build';
import { IBO_COLOURS as C } from './colours';

const bone = rigid(B.head);

/** A soft patch of light on the bald crown, to the front and his left, fading to nothing at its ends. */
function gleam(b: MeshBuilder): void {
  b.line = 0;
  b.shaped((at, out) => headShape(D, at, out), () => {
    const rows = Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      const half = 0.022 * Math.sin(Math.PI * u) ** 0.8;
      const a = lerp(0.12, 1.05, u);
      const at = 0.905 - 0.03 * (u - 0.4) ** 2;
      return [at - half, at + half].map((top) => b.vertex(headPoint(D, top, a, 0.0012), C.gleam, bone));
    });
    for (let i = 0; i < 12; i++) b.quad(rows[i]![0]!, rows[i + 1]![0]!, rows[i + 1]![1]!, rows[i]![1]!);
  });
  b.line = 0.2;
}

/** A wide flat nose and big ears, shaded with the face. */
export function features(b: MeshBuilder): void {
  b.face = true;
  b.line = 0.2;
  b.shaped((at, out) => headShape(D, at, out) * 0.45, () => {
    const ring = (h: number, grow: number, rx: number, rz: number): Ring => ({ p: headPoint(D, h, 0, grow), rx, rz, color: C.skin, skin: bone });
    loft(b, [ring(0.4, -0.012, 0.011, 0.008), ring(0.33, -0.001, 0.015, 0.013), ring(0.285, 0.002, 0.022, 0.015), ring(0.26, -0.002, 0.019, 0.012)],
      { segments: 10, capEnd: true, spacing: 0.025 });
    ellipsoid(b, headPoint(D, 0.272, 0, 0.001), 0.024, 0.018, 0.018, C.skin, bone, 10, 7);
    for (const s of [1, -1]) ellipsoid(b, headPoint(D, 0.262, s * 0.21, -0.005), 0.019, 0.015, 0.015, C.skin, bone, 9, 6);
  });
  gleam(b);
  b.face = false;
  for (const s of [1, -1]) {
    const e = headPoint(D, 0.375, s * 1.66, 0.007);
    const ring = (dy: number, dz: number, out: number, color: number): Ring =>
      ({ p: v(e.x + s * out, e.y + dy, e.z + dz), rx: 0.011, rz: 0.011, color, skin: bone });
    ellipsoid(b, e, 0.012, 0.04, 0.025, C.skin, bone, 12, 9, 0, 0.8);
    loft(b, [ring(-0.017, 0.015, 0.003, C.skin), ring(0.01, 0.02, 0.011, C.skin), ring(0.038, 0.004, 0.013, C.skin), ring(0.025, -0.023, 0.013, C.skin),
      ring(-0.008, -0.017, 0.008, C.skin), ring(-0.035, 0, 0.005, C.skin)], { segments: 8, capStart: true, capEnd: true, spacing: 0.022, thin: [0.8, 0.8] });
    ellipsoid(b, v(e.x + s * 0.009, e.y - 0.004, e.z + 0.002), 0.008, 0.022, 0.012, C.skinDeep, bone, 8, 6, 0, 0.7);
    ellipsoid(b, v(e.x + s * 0.001, e.y - 0.041, e.z + 0.006), 0.011, 0.015, 0.013, C.skin, bone, 10, 7, 0, 0.8);
  }
  b.line = 1;
}

/** Where the beard ends on the cheek: low under the mouth, up to the sideburns by the ears. */
const edge = (a: number): number => {
  const t = Math.abs(a);
  if (t < 0.3) return 0.072;
  if (t < 0.75) return lerp(0.072, 0.19, (t - 0.3) / 0.45);
  if (t < 1.15) return lerp(0.19, 0.35, (t - 0.75) / 0.4);
  return lerp(0.35, 0.5, Math.min(1, (t - 1.15) / 0.3));
};
const REACH = 1.48;

/** Short grey-white beard along the jaw: a close base and soft rounded clumps over it. */
export function beard(b: MeshBuilder): void {
  b.line = 0.35;
  const cols = 28;
  const rows = 5;
  const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => {
    const a = lerp(-REACH, REACH, i / cols);
    const t = j / rows;
    const p = headPoint(D, lerp(0, edge(a), t), a, lerp(0.016, 0.002, t ** 3));
    if (j === 0) p.y -= 0.022 * Math.max(0, Math.cos(a * 1.2));
    return b.vertex(p, C.beardShade, bone, 0, { seam: 1 - t });
  }));
  const under = Array.from({ length: cols + 1 }, (_, i) => {
    const a = lerp(-REACH, REACH, i / cols);
    return b.vertex(headPoint(D, 0.06, a, -0.03), C.beardShade, bone, 0, { seam: 1 });
  });
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) b.quad(grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!);
    b.quad(under[i]!, under[i + 1]!, grid[0]![i + 1]!, grid[0]![i]!);
  }
  // Rows of clumps, each hanging a little over the one below, without lines of their own: beads otherwise.
  b.line = 0;
  for (const [frac, count, size, drop] of [[0.76, 21, 0.023, 0.034], [0.46, 17, 0.029, 0.046], [0.12, 13, 0.033, 0.056]] as const) {
    for (let i = 0; i < count; i++) {
      const a = lerp(-REACH + 0.06, REACH - 0.06, (i + 0.5) / count) + ((i * 7) % 3 - 1) * 0.025;
      const h = edge(a) * frac + ((i * 5) % 4) * 0.004;
      const front = Math.max(0, Math.cos(a * 1.25));
      const from = headPoint(D, h + 0.035 * (1 - front * 0.5), a, 0.006);
      const to = headPoint(D, h, a * 1.03, 0.009);
      to.y -= drop * (0.35 + 0.65 * front) + ((i * 3) % 4) * 0.003;
      if (frac > 0.5 && front > 0.8) to.y = from.y - 0.028;
      const via = from.clone().lerp(to, 0.45).addScaledVector(v(Math.sin(a), 0, Math.cos(a)), 0.009);
      const full = size * (0.8 + ((i * 11) % 5) * 0.1);
      clump(b, from, via, to, full, full * 0.7, (i + Math.round(frac * 9)) % 3 ? C.beard : C.beardShade, () => bone, v(Math.cos(a), 0, -Math.sin(a)), 6, 5);
    }
  }
  // A short soft moustache that rounds off before it reaches the cheeks.
  b.line = 0.35;
  for (const s of [1, -1]) {
    const rings: Ring[] = ([[0.02, 0.229, 0.006, 0.009], [0.11, 0.232, 0.017, 0.014], [0.23, 0.222, 0.017, 0.013], [0.34, 0.205, 0.012, 0.01],
      [0.39, 0.196, 0.008, 0.006]] as const).map(([a, at, out, r]) => ({ p: headPoint(D, at, s * a, out), rx: r, rz: r * 0.7, color: C.beard, skin: bone }));
    loft(b, rings, { segments: 10, side: v(0, 1, 0), capStart: true, capEnd: true, spacing: 0.02 });
  }
  b.line = 1;
}

/** Twigs of straw gold plaited round the brow, their ends sticking out, two leaves over the left ear. */
export function headband(b: MeshBuilder): void {
  const around = 54;
  const at = (a: number, strand: number): ReturnType<typeof headPoint> => {
    const phase = a * 13 + (strand * Math.PI * 2) / 3;
    const p = headPoint(D, 0.745 - (1 - Math.cos(a)) * 0.035, a, 0.014 + Math.cos(phase) * 0.007);
    p.y += Math.sin(phase) * 0.012;
    return p;
  };
  b.line = 0.5;
  for (let strand = 0; strand < 3; strand++) {
    const rings: Ring[] = Array.from({ length: around }, (_, i) =>
      ({ p: at((Math.PI * 2 * i) / around, strand), rx: 0.0075, rz: 0.0075, color: strand === 2 ? C.strawDeep : C.straw, skin: bone }));
    loft(b, rings, { segments: 5, side: v(0, 1, 0), loop: true });
  }
  for (const [a, up, out] of [[2.2, 0.05, 0.035], [-1.9, 0.035, 0.04], [2.9, -0.03, 0.03], [-0.55, 0.045, 0.028], [1.15, 0.055, 0.03]] as const) {
    const from = at(a, 0);
    const to = headPoint(D, 0.745 - (1 - Math.cos(a + 0.3)) * 0.035, a + 0.3, out);
    to.y += up;
    clump(b, from, from.clone().lerp(to, 0.5).add(v(0, up * 0.3, 0)), to, 0.007, 0.007, C.straw, () => bone, v(0, 1, 0), 6, 5);
  }
  const root = headPoint(D, 0.745, 1.42, 0.03);
  for (const [dx, dy, dz, length, color] of [[0.35, 1, 0.45, 0.095, C.leaf], [0.45, 0.45, -0.85, 0.08, C.leafLight]] as const) {
    leaf(b, root, v(dx, dy, dz), v(0, dz > 0 ? -0.4 : 0.9, 0.8), length, color, bone);
  }
  ellipsoid(b, root, 0.012, 0.012, 0.012, C.strawDeep, bone, 8, 6);
  b.line = 1;
}
