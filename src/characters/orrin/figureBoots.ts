/** Tall boots of black rubber and leather: a wide shaft with a strap at its top, a thick bent sole and a real heel. */
import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { sweep } from '../voss/clockworkKit';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { buckle, strap } from './figureKit';

/**
 * Cuts through the boot from its top to the tip of the toe: number, the point in front or on top (forward, height), the one
 * behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.0535, 0.472, -0.0795, 0.466, 0.0575, 0.088, 2.1], [1, 0.0505, 0.42, -0.0835, 0.416, 0.0575, 0.0884, 2.1], [2, 0.047, 0.35, -0.079, 0.348, 0.0545, 0.0892, 2.1],
  [3, 0.0435, 0.27, -0.065, 0.268, 0.0475, 0.0902, 2.1], [4, 0.0415, 0.205, -0.053, 0.2, 0.042, 0.091, 2.1], [5, 0.0445, 0.16, -0.0515, 0.15, 0.0402, 0.0915, 2.1],
  [6, 0.052, 0.132, -0.0585, 0.115, 0.0402, 0.092, 2.1], [7, 0.063, 0.1135, -0.0675, 0.088, 0.0408, 0.092, 2.2], [8, 0.0775, 0.0995, -0.0725, 0.064, 0.0415, 0.092, 2.4],
  [9, 0.0945, 0.0875, -0.06, 0.046, 0.0415, 0.0925, 3], [10, 0.1135, 0.076, -0.015, 0.036, 0.0425, 0.093, 3.6], [11, 0.1325, 0.0655, 0.035, 0.0215, 0.0448, 0.0935, 4],
  [12, 0.151, 0.0575, 0.082, 0.012, 0.0462, 0.0945, 4], [13, 0.169, 0.0505, 0.122, 0.0105, 0.0435, 0.0955, 4], [14, 0.1845, 0.0425, 0.156, 0.0105, 0.035, 0.0962, 4],
  [15, 0.197, 0.032, 0.182, 0.011, 0.0222, 0.0968, 3], [16, 0.204, 0.019, 0.2, 0.0125, 0.006, 0.097, 2.2],
]);

const bent = (c: number, power: number): number => Math.sign(c) * Math.abs(c) ** (2 / power);

/** The left boot by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
function boot(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.1;
  const k = bent(c, low) * (1 + off / half);
  return out.set(CUT(cut, 6) + bent(s, low) * (CUT(cut, 5) + off), (y0 + y1) / 2 + (k * (y0 - y1)) / 2, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
}

const ROUND = 20;
const CUTS: readonly number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.4, 3.8, 4.2, 4.6, 5, 5.5, 6, 6.6, 7.3, 8, 8.8, 9.6, 10.4, 11.1, 11.8, 12.8, 14, 15, 16];

/** Which cut of the shaft lies at a height. */
const CUT_AT = curves([[0.123, 6], [0.155, 5], [0.2025, 4], [0.269, 3], [0.349, 2], [0.418, 1], [0.469, 0]]);
/** By the angle and the height: pushed together over the ankle, the shaft above smooth but for one long pull. */
const FOLDS: readonly Fold[] = [
  [-1.6, 0.24, 0.6, 0.2, 0.017, 0.003, 0.008], [1.75, 0.214, 0.2, 0.18, 0.013, 0.002, -0.005], [2.0, 0.25, 3.8, 0.205, 0.018, 0.003, 0.008], [1.6, 0.33, 0.75, 0.24, 0.014, 0.002, 0.007],
];
const INSIDE: readonly Fold[] = [[-1.75, 0.48, -1.45, 0.12, 0.035]];

function footSkin(side: Side, cut: number, p: Vector3): Skin {
  const [shin, foot, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 8) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[foot, -0.115]], 0.04);
  return chainSkin(p.z, foot, [[toe, 0.112]], 0.024);
}

const middle = new Vector3();

function leather(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: CUTS.length - 1, closed: true, flip: s > 0, color: C.boot,
    at: (i, j) => {
      const cut = CUTS[j]!;
      const a = (i * Math.PI * 2) / ROUND;
      const calm = boot(cut, a);
      const press = cut < 7 ? folded(FOLDS, a, calm.y, 0.045).press : 0;
      const inner = cut < 6 ? folded(INSIDE, a, calm.y, 0.05).d : 1;
      const toes = cut > 9 ? Math.abs(cut - 11.1 + 0.9 * Math.abs(Math.sin(a))) * 0.018 - 0.0055 + 0.02 * Math.max(0, -Math.cos(a)) : 1;
      const arch = cut > 8.4 ? (Math.cos(a) + 0.5) * 0.03 : 1;
      middle.set(CUT(cut, 6), (CUT(cut, 2) + CUT(cut, 4)) / 2, (CUT(cut, 1) + CUT(cut, 3)) / 2);
      const p = calm.clone().addScaledVector(middle.sub(calm).normalize(), press);
      const skin = footSkin(side, cut, calm);
      p.x *= s;
      calm.x *= s;
      return { p, calm, paint: shade(Math.min(inner, toes, arch)), skin };
    },
  });
  const shaft: Surface = (h, a, off = 0) => {
    const p = boot(CUT_AT(h, 1), a, off);
    return p.setX(p.x * s);
  };
  const skinAt = (h: number, p: Vector3): Skin => footSkin(side, CUT_AT(h, 1), p);
  creases(b, shaft, FOLDS, 0.045, (h, _a, p) => skinAt(h, p), C.boot);
  const outer: Surface = (h, a, off = 0) => shaft(h, s * a, off);
  // One soft light down the shin, broadest below the knee.
  const light = [0.405, 0.39, 0.365, 0.335, 0.305, 0.275, 0.25];
  for (const [shift, wide] of [[0, 0.0085]] as const) thread(b, outer, light.map((h) => [h, s * (0.42 + shift)] as const), wide, (p, h) => skinAt(h, p), C.trousers, 0.0016);
  // The rolled edge at the top closes the shaft.
  const shin = rigid(side === 'L' ? B.shinL : B.shinR);
  const lip = [[0, 0], [-0.01, 0.0035], [0.004, 0.0045], [0.007, 0.001], [0.004, -0.005], [-0.02, -0.008]] as const;
  sheet(b, {
    nu: ROUND, nv: lip.length - 1, closed: true, flip: s < 0, color: C.boot,
    at: (i, j) => {
      const [up, off] = lip[j]!;
      const p = shaft(0.464, (i * Math.PI * 2) / ROUND, off);
      return { p: p.setY(p.y + up), paint: j > 3 ? 0.1 : 1, skin: shin };
    },
  });
  strap(b, shaft, { line: () => 0.432, half: 0.01, off: 0.0048, thick: 0.004, cols: ROUND, color: C.belt, skin: () => shin }, s < 0);
  buckle(b, seatOn(outer, 0.432, s * 1.05, 0.0075, shin), 0.011, 0.0115, 0.0021);
}

/** Where the sole runs: forward, height of its under side, half the width. It carries the arch from the heel to the ball. */
const SOLE = [[-0.045, 0.034, 0.0345], [-0.015, 0.0295, 0.034], [0.018, 0.0175, 0.036], [0.05, 0.0045, 0.042], [0.08, 0, 0.0472], [0.112, 0, 0.0485], [0.14, 0, 0.0455], [0.165, 0, 0.037],
  [0.185, 0, 0.0262], [0.199, 0.001, 0.014], [0.2085, 0.003, 0.004]] as const;

function soleAndHeel(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [foot, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
  const across = (z: number): number => 0.092 + 0.005 * smoothstep((z + 0.03) / 0.2);
  const rings = SOLE.map(([z, y, w]) => ([[1, 0], [1, 1], [-1, 1], [-1, 0]] as const).map(([x, up]) => new Vector3(s * across(z) + x * w, y + up * 0.0135, z)));
  sweep(b, rings, { color: () => C.sole, skin: (i) => chainSkin(SOLE[i]![0], foot, [[toe, 0.112]], 0.024) });
  const block = ([[0.058, 0.036, -0.0765, -0.008], [0.03, 0.0345, -0.075, -0.0125], [0, 0.0355, -0.077, -0.0115]] as const).map(([y, w, z0, z1]) => {
    const [cx, cut] = [s * 0.092, 0.012];
    return [[w, z1], [w, z0 + cut], [w - cut, z0], [-w + cut, z0], [-w, z0 + cut], [-w, z1]].map(([x, z]) => new Vector3(cx + x!, y, z!));
  });
  sweep(b, block.reverse(), { color: () => C.sole, skin: () => rigid(foot) });
}

export function boots(b: MeshBuilder): void {
  for (const side of SIDES) {
    leather(b, side);
    soleAndHeel(b, side);
  }
}
