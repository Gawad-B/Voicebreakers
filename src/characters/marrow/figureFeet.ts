/** His bare feet: broad, with heel, arch and ankle bones, five toes with nails, and the earth he walks on at their edges. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, shade, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { fine } from './figureFittings';
import { squared } from './figureForm';

/**
 * Cuts through the left foot from inside the trousers to the root of the toes: number, the point in front or on top
 * (forward, height), the one behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.061, 0.3, -0.099, 0.3, 0.0765, 0.158, 2.1], [1, 0.055, 0.24, -0.081, 0.238, 0.064, 0.161, 2.1], [2, 0.05, 0.19, -0.068, 0.185, 0.0535, 0.163, 2.1],
  [3, 0.0505, 0.15, -0.065, 0.136, 0.0485, 0.1645, 2.1], [4, 0.0585, 0.126, -0.073, 0.1, 0.0485, 0.165, 2.1], [5, 0.072, 0.109, -0.086, 0.066, 0.0475, 0.1655, 2.1],
  [6, 0.087, 0.0965, -0.0925, 0.034, 0.0465, 0.166, 2.3], [7, 0.102, 0.0855, -0.078, 0.008, 0.0475, 0.1672, 2.8], [8, 0.117, 0.075, -0.03, 0.001, 0.051, 0.169, 3.2],
  [9, 0.132, 0.065, 0.03, 0.002, 0.0555, 0.1712, 3.3], [10, 0.146, 0.0555, 0.082, 0.001, 0.0612, 0.1733, 3.3], [11, 0.158, 0.0465, 0.12, 0.0005, 0.0635, 0.175, 3],
  [12, 0.166, 0.0385, 0.146, 0.003, 0.061, 0.1762, 2.6], [13, 0.168, 0.031, 0.158, 0.012, 0.047, 0.1765, 2.2],
]);

/** The left foot by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
function foot(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.1;
  const k = squared(c, low) * (1 + off / half);
  // The outer ankle bone sits lower and further back than the inner one; behind them runs the tendon of the heel.
  const bones = 0.0095 * bell(angle - 1.62, 0.36) * bell(cut - 4.35, 0.75) + 0.0095 * bell(angle + 1.5, 0.36) * bell(cut - 3.75, 0.75);
  const tendon = 1 - 0.2 * smoothstep(-c * 1.5) * bell(cut - 3.1, 1.5);
  // On top it slopes from the inner side, where the instep is high, to the outer edge.
  const instep = cut > 6 ? 0.007 * smoothstep((cut - 6) / 2) * -s * Math.max(0, c) : 0;
  out.set(CUT(cut, 6) + squared(s, low) * (CUT(cut, 5) + off + bones) * tendon, (y0 + y1) / 2 + (k * (y0 - y1)) / 2 + instep, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
  // The arch lifts the inner side off the floor.
  if (cut > 6 && c < 0) out.y += 0.019 * bell(out.z - 0.032, 0.042) * smoothstep((-s + 0.35) / 0.9) * smoothstep(-c * 2.5);
  return out;
}

const ROUND = 22;
const CUTS: readonly number[] = [0, 1, 2, 2.7, 3.2, 3.6, 4, 4.4, 4.8, 5.3, 5.9, 6.5, 7.1, 7.9, 8.8, 9.7, 10.5, 11.3, 12.1, 13];

function footSkin(side: Side, cut: number, z: number): Skin {
  const [shin, sole, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 7) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[sole, -0.128]], 0.045);
  return chainSkin(z, sole, [[toe, 0.126]], 0.026);
}

/** Toes from the great one outward: across and forward at the root and at the tip, half their width and height. */
const TOES: readonly (readonly [x0: number, z0: number, x1: number, z1: number, wide: number, high: number])[] = [
  [0.1335, 0.132, 0.1395, 0.2235, 0.0175, 0.0165], [0.1625, 0.14, 0.1665, 0.2185, 0.0122, 0.0132], [0.1845, 0.136, 0.189, 0.2065, 0.0113, 0.0122],
  [0.2045, 0.126, 0.21, 0.19, 0.0108, 0.0115], [0.2225, 0.11, 0.2285, 0.17, 0.0112, 0.0112],
];
/** Along a toe: the share of its length, of its width and of its height, and how high its middle lies, in halves of its height. */
const TOE: readonly (readonly [t: number, wide: number, high: number, up: number])[] = [
  [0, 0.92, 1.12, 1.75], [0.3, 0.9, 1.02, 1.75], [0.5, 0.95, 0.98, 1.5], [0.68, 0.92, 0.86, 1.1], [0.83, 1.02, 0.9, 0.98], [0.94, 0.82, 0.7, 0.92], [1, 0.42, 0.34, 0.86],
];
const TOE_ROUND = 10;

function toes(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  TOES.forEach(([x0, z0, x1, z1, wide, high], n) => {
    const at = (t: number, a: number, off = 0): Vector3 => {
      let k = 0;
      while (k + 2 < TOE.length && TOE[k + 1]![0] < t) k++;
      const [p, q] = [TOE[k]!, TOE[k + 1]!];
      const m = (t - p[0]) / (q[0] - p[0]);
      const [w, h, up] = [lerp(p[1], q[1], m) * wide, lerp(p[2], q[2], m) * high, lerp(p[3], q[3], m) * high];
      return new Vector3(s * (lerp(x0, x1, t) + Math.sin(a) * (w + off)), Math.max(0, up + Math.cos(a) * (h + off)), lerp(z0, z1, t));
    };
    const skin = (z: number): Skin => footSkin(side, 9, z);
    const rows = TOE.length;
    fine(b, 0.75, () => sheet(b, {
      nu: TOE_ROUND, nv: rows, closed: true, flip: s > 0,
      color: (i) => (i > 2 && i < TOE_ROUND - 3 ? C.skinDeep : C.skin),
      at: (i, j) => {
        const t = j === rows ? 1 : TOE[j]![0];
        const a = (i * Math.PI * 2) / TOE_ROUND;
        const p = at(t, a);
        if (j === rows) p.set(s * (x1 + 0), high * 0.86, z1 + 0.0015);
        // Dark between one toe and the next, and where it rests.
        const gap = 0.02 - 0.034 * Math.abs(Math.sin(a)) * (n === 0 && Math.sin(a) < 0 ? 0.2 : 1) + 0.028 * clamp01(t * 1.2 - 0.35);
        return { p, paint: shade(gap), skin: skin(p.z) };
      },
    }));
    // The nail lies in the end of the toe, a little pressed in at its root.
    const [from, to] = [0.7, 0.955];
    fine(b, 0.25, () => sheet(b, {
      nu: 4, nv: 3, flip: s > 0, color: C.nail,
      at: (i, j) => {
        const across = (i / 4) * 2 - 1;
        const p = at(lerp(from + 0.03 * across ** 2, to - 0.05 * across ** 2, j / 3), across * 0.72, 0.0012 + 0.0006 * (1 - across ** 2) + 0.0006 * (j / 3));
        return { p, skin: skin(p.z) };
      },
      back: { thickness: 0.0022, color: C.nail, only: () => false },
    }));
  });
}

function skinOf(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = CUTS.length;
  sheet(b, {
    nu: ROUND, nv: rows, closed: true, flip: s > 0,
    // Earth on the soles and a finger's breadth up from them.
    color: (i, j) => (CUTS[Math.min(j, rows - 1)]! > 5.4 && Math.abs(i + 0.5 - ROUND / 2) < (j > 13 ? 5 : 4) ? C.skinDeep : C.skin),
    at: (i, j) => {
      const cut = CUTS[Math.min(j, rows - 1)]!;
      const a = (i * Math.PI * 2) / ROUND;
      const p = foot(cut, a);
      // Closed inside the roots of the toes.
      if (j === rows) p.set(CUT(13, 6), 0.021, 0.164);
      const cuff = 0.247 + 0.008 * Math.cos(a) - p.y;
      const inner = (Math.abs(Math.atan2(Math.sin(a + 1.7), Math.cos(a + 1.7))) - (cut < 5 ? 0.75 : 0.5)) * 0.05;
      const heel = 0.05 * (2.3 - Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))) + (cut > 6 ? 0.012 : 0.05);
      const skin = footSkin(side, cut, p.z);
      p.x *= s;
      return { p, paint: shade(Math.min(cuff, inner, heel)), skin };
    },
  });
  // The hollows behind the ankle bones, the tendons that run to the toes, and the crease at the root of the great one.
  const on: Surface = (h, a, off = 0) => {
    const p = foot(-h, a, off);
    return p.setX(p.x * s);
  };
  const skin = (h: number, _a: number, p: Vector3): Skin => footSkin(side, -h, p.z);
  creases(b, on, [[2.15, -4.9, 2.3, -3.3, 0.5, 0, 0.2], [1.2, -5.1, 0.95, -4.3, 0.35, 0, -0.1]], 2.5, skin, C.skin, 0.0012);
  for (const [a0, a1] of [[-0.42, -0.62], [-0.02, -0.08], [0.32, 0.42], [0.62, 0.86]] as const) {
    creases(b, on, [[a1, -11.6, a0, -8.6, 0.17, 0, 0.04]], 2.5, skin, C.skin, 0.0012);
  }
}

export function feet(b: MeshBuilder): void {
  for (const side of SIDES) {
    skinOf(b, side);
    toes(b, side);
  }
}
