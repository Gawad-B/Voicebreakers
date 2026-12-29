/** Under the coat: the pale shirt with its collar, the grey waistcoat with four buttons, the neckcloth folded once, and the small rain gauge on its chain. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { loft } from '../shapes';
import { creases, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { C } from './build';
import { OPEN } from './figureCoat';
import { NECKLINE, trunk, trunkSkin } from './figureForm';
import { button } from './figureKit';

const waistcoatAt: Surface = (h, a, off = 0) => trunk(h, a, 0.0078 + off);

/** How high the waistcoat reaches: a V over the shirt. */
const vee = (a: number): number => 1.232 + 0.2 * Math.min(1, Math.abs(a) / 0.62) ** 0.85;

function shirt(b: MeshBuilder): void {
  const cols = 12;
  const rows = 8;
  sheet(b, {
    nu: cols, nv: rows, color: C.shirt,
    at: (i, j) => {
      const h = lerp(1.21, NECKLINE - 0.004, j / rows);
      const a = lerp(-1, 1, i / cols) * (OPEN(h, 1) + 0.16);
      return { p: trunk(h, a, 0.002), paint: shade((OPEN(h, 1) - Math.abs(a)) * 0.1 - 0.006), skin: trunkSkin(h) };
    },
  });
}

function waistcoat(b: MeshBuilder): void {
  const cols = 14;
  const rows = 11;
  const at = (i: number, j: number): { h: number; a: number } => {
    const wide = 0.68;
    const a = lerp(-wide, wide, i / cols);
    // Two rows close under the edge, for its darker border.
    const t = j === rows ? 1 : (j / (rows - 1)) * 0.95;
    return { h: lerp(1.0, vee(a), t), a };
  };
  sheet(b, {
    nu: cols, nv: rows, color: (_, j) => (j === rows - 1 ? C.waistDeep : C.waist),
    at: (i, j) => {
      const { h, a } = at(i, j);
      // The coat's edges throw their shade on it.
      return { p: waistcoatAt(h, a), paint: shade((OPEN(h, 1) - Math.abs(a)) * 0.11 - (a > 0 ? 0.004 : 0.011)), skin: trunkSkin(h) };
    },
    back: { thickness: 0.004, color: C.waistDeep, only: () => false },
  });
  const sewn = (_: Vector3, h: number): Skin => trunkSkin(h);
  thread(b, waistcoatAt, [1.228, 1.2, 1.17, 1.14, 1.11, 1.08, 1.05].map((h) => [h, -0.09] as const), 0.002, sewn, C.ink);
  const pulls: readonly Fold[] = [[0.3, 1.085, 0.02, 1.13, 0.013, 0, 0.003], [-0.32, 1.09, -0.12, 1.15, 0.012, 0, -0.003], [0.42, 1.2, 0.12, 1.175, 0.012, 0, 0.003]];
  creases(b, waistcoatAt, pulls, 0.09, (h) => trunkSkin(h), C.waist, 0.0016);
  for (const h of [1.212, 1.172, 1.132, 1.092]) button(b, seatOn(waistcoatAt, h, 0, 0.002, trunkSkin(h)), 0.0066);
}

/** Round the neck, from inside the coat's collar to under the jaw. */
const neckAt: Surface = (y, a, off = 0) => {
  const k = smoothstep((y - 1.385) / 0.045);
  const c = Math.cos(a);
  return new Vector3(Math.sin(a) * (lerp(0.058, 0.0515, k) + off), y - 0.006 * c, -0.0135 + c * (lerp(0.056, 0.0515, k) + off));
};

/** Wound once round the throat, its two ends laid over each other and tucked into the waistcoat. */
function neckcloth(b: MeshBuilder): void {
  const cols = 22;
  // In two soft turns, one over the other.
  const rolls = [[1.375, 0.002], [1.392, 0.006], [1.408, 0.0065], [1.413, 0.0025], [1.424, 0.0055], [1.434, 0.004], [1.438, -0.001]] as const;
  sheet(b, {
    nu: cols, nv: rolls.length - 1, closed: true, loose: true, color: C.scarf,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / cols;
      const [y, off] = rolls[j]!;
      const p = neckAt(y + 0.005 * Math.sin(a + 0.4) * (j === 3 ? 1 : 0.4), a, off);
      return { p, paint: j === 3 || j === 0 ? 0.2 : shade((Math.cos(a) + 0.2) * 0.05), skin: [B.spine3, B.neck, 0.6 * smoothstep((y - 1.385) / 0.04)] };
    },
  });
  const ends = [{ from: 0.012, to: -0.012, top: 1.408, low: 1.205, half: 0.026, off: 0.01 }, { from: -0.012, to: 0.012, top: 1.414, low: 1.2, half: 0.029, off: 0.0155 }] as const;
  for (const { from, to, top, low, half, off } of ends) {
    const nu = 6;
    // Closer together where they go in under the waistcoat.
    const down = [0, 0.1, 0.2, 0.31, 0.43, 0.55, 0.67, 0.76, 0.8, 0.84, 1];
    const nv = down.length - 1;
    const fall = (u: number, t: number, more = 0): Vector3 => {
      const y = lerp(top, low, t);
      const wide = half * lerp(0.6, 1, smoothstep(t * 2.4)) * lerp(1, 0.55, smoothstep((t - 0.6) / 0.4));
      const x = lerp(from, to, t) + u * wide;
      const chest = trunk(Math.min(y, 1.29), x / 0.1, lerp(0.0035, 0.001, t)).z;
      // Over the collar bones it lies on a line from the throat to the breast.
      const z = lerp(neckAt(1.405, x / 0.055, 0.004).z, chest, smoothstep(t * 1.7));
      return new Vector3(x, y, z + off * (0.75 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.2))) * (1 - smoothstep((t - 0.77) / 0.08)) - 0.006 * u * u + more);
    };
    sheet(b, {
      nu, nv, loose: true, flip: true, color: C.scarf,
      at: (i, j) => {
        const [u, t] = [(i / nu) * 2 - 1, down[j]!];
        return { p: fall(u, t), paint: shade((u + 0.72 - 0.2 * t) * 0.03), skin: t < 0.12 ? [B.spine3, B.neck, 0.3] : trunkSkin(lerp(top, low, t)) };
      },
      back: { thickness: 0.003, color: C.scarf, paint: () => 0.2 },
    });
  }
}

/** The points of the shirt's collar over the neckcloth's turns. */
function shirtCollar(b: MeshBuilder): void {
  for (const s of [1, -1]) {
    sheet(b, {
      nu: 5, nv: 3, loose: true, flip: s > 0, color: C.shirt,
      at: (i, j) => {
        const a = lerp(0.46, 1.8, i / 5);
        const drop = lerp(0.044, 0.024, i / 5) * (j / 3);
        const p = neckAt(1.437 - drop, a, 0.0075 + 0.0065 * Math.sin((j / 3) * 1.9));
        return { p: p.setX(p.x * s), skin: [B.spine3, B.neck, 0.35] };
      },
      back: { thickness: 0.003, color: C.shirt, paint: () => 0.2 },
    });
  }
}

/** A little glass between two iron caps, on a short chain from a button to the pocket. */
function rainGauge(b: MeshBuilder): void {
  const line = b.line;
  b.line = 0.35;
  const links = 9;
  const at = (t: number): Vector3 => waistcoatAt(lerp(1.172, 1.166, t) - 0.03 * 4 * t * (1 - t), 0.015 + 0.3 * t, 0.007);
  for (let k = 0; k < links; k++) {
    const [p, q] = [at(k / links), at((k + 0.85) / links)];
    const wide = k % 2 ? 0.0024 : 0.0013;
    loft(b, [p, q].map((c) => ({ p: c, rx: wide, rz: 0.0037 - wide, color: C.ironPale, skin: trunkSkin(1.16) })), { segments: 5, capStart: true, capEnd: true, spacing: 1 });
  }
  const top = at(1).add(new Vector3(0, 0.004, 0.003));
  const ring = (y: number, r: number, color: number, glow = 0) => ({ p: top.clone().add(new Vector3(0, y, 0)), rx: r, rz: r, color, skin: trunkSkin(1.15), glow });
  b.line = 0.6;
  loft(b, [ring(-0.052, 0.003, C.iron), ring(-0.05, 0.0082, C.iron), ring(-0.0435, 0.0082, C.iron), ring(-0.043, 0.0066, C.glass, 0.25), ring(-0.012, 0.0066, C.glass, 0.25), ring(-0.0115, 0.0086, C.iron), ring(-0.004, 0.0086, C.iron), ring(0, 0.003, C.iron)],
    { segments: 9, capStart: true, capEnd: true, spacing: 1 });
  b.line = line;
}

export function underclothes(b: MeshBuilder): void {
  shirt(b);
  waistcoat(b);
  neckcloth(b);
  shirtCollar(b);
  rainGauge(b);
}
