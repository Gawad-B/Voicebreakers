/** Her boots: soft dark leather to below the calf, shaped to ankle and foot, with gold at the top, over the instep, at toe and heel. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { drop } from './clockwork';
import { sweep } from './clockworkKit';
import { creases, folded, seatOn, shade, sheet, thread } from './figureCloth';
import type { Fold, Surface } from './figureCloth';
import { curves } from './figureForm';

/**
 * Cuts through the boot from its top to the tip of the toe: number, the point in front or on top (forward, height), the
 * one behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.0425, 0.39, -0.0785, 0.39, 0.0522, 0.0876, 2.1], [1, 0.0412, 0.35, -0.0745, 0.35, 0.0518, 0.0878, 2.1], [2, 0.0372, 0.3, -0.0635, 0.3, 0.0472, 0.0882, 2.1],
  [3, 0.034, 0.245, -0.0492, 0.245, 0.0375, 0.0886, 2.1], [4, 0.0328, 0.195, -0.0398, 0.192, 0.0308, 0.089, 2.1], [5, 0.0362, 0.156, -0.0412, 0.147, 0.0328, 0.0895, 2.1],
  [6, 0.043, 0.128, -0.05, 0.112, 0.0355, 0.09, 2.1], [7, 0.0525, 0.109, -0.0585, 0.086, 0.0358, 0.09, 2.2], [8, 0.066, 0.0945, -0.0615, 0.066, 0.0355, 0.09, 2.4],
  [9, 0.082, 0.0815, -0.05, 0.053, 0.0356, 0.0905, 3], [10, 0.1, 0.0695, -0.008, 0.041, 0.0364, 0.091, 3.6], [11, 0.118, 0.0585, 0.038, 0.0205, 0.0392, 0.0915, 4],
  [12, 0.136, 0.049, 0.08, 0.008, 0.0412, 0.0925, 4], [13, 0.152, 0.0415, 0.114, 0.0062, 0.0392, 0.0935, 4], [14, 0.166, 0.033, 0.144, 0.0062, 0.031, 0.0942, 4],
  [15, 0.177, 0.0235, 0.167, 0.0066, 0.0188, 0.0948, 3], [16, 0.184, 0.0135, 0.183, 0.0075, 0.005, 0.095, 2.2],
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

const ROUND = 22;
const CUTS: readonly number[] = [0, 0.45, 0.9, 1.4, 1.9, 2.4, 2.8, 3.2, 3.6, 4, 4.4, 4.8, 5.3, 5.8, 6.4, 7, 7.7, 8.5, 9.3, 10.2, 11, 11.8, 12.8, 14, 15, 16];

/** Which cut of the shaft lies at a height. */
const CUT_AT = curves([[0.12, 6], [0.15, 5], [0.1935, 4], [0.245, 3], [0.3, 2], [0.35, 1], [0.39, 0]]);
/** By the angle and the height: pushed together over the ankle, each of its own length, the shaft above them smooth. */
const FOLDS: readonly Fold[] = [
  [-1.6, 0.232, 0.55, 0.196, 0.015, 0.003, 0.007], [1.75, 0.212, 0.35, 0.182, 0.011, 0.002, -0.004], [-1.3, 0.176, 0.15, 0.163, 0.01, 0.002, 0.004],
  [2.0, 0.244, 3.8, 0.2, 0.017, 0.003, 0.008],
  // Two long ones that the bent ankle pulls up the shaft.
  [1.5, 0.302, 0.3, 0.226, 0.013, 0.002, 0.007], [-1.7, 0.318, -0.25, 0.25, 0.011, 0.002, -0.006],
];
const INSIDE: readonly Fold[] = [[-1.75, 0.4, -1.45, 0.12, 0.03]];

function footSkin(side: Side, cut: number, p: Vector3): Skin {
  const [shin, foot, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 8) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[foot, -0.115]], 0.035);
  return chainSkin(p.z, foot, [[toe, 0.108]], 0.022);
}

/** On the boot of one side, the angle toward her left and the height counted in cuts downward, as `seatOn` wants it. */
const surface = (side: Side): Surface => (h, a, off = 0) => {
  const p = boot(-h, sideSign(side) * a, off);
  p.x *= sideSign(side);
  return p;
};

const middle = new Vector3();

function leather(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: CUTS.length - 1, closed: true, flip: s > 0, color: (_, j) => (CUTS[j]! < 14 ? C.boot : C.gold),
    at: (i, j) => {
      const cut = CUTS[j]!;
      const a = (i * Math.PI * 2) / ROUND;
      const calm = boot(cut, a);
      const press = cut < 7 ? folded(FOLDS, a, calm.y, 0.042).press : 0;
      const inner = cut < 6 ? folded(INSIDE, a, calm.y, 0.044).d : 1;
      // Under the gold at the top, where the toes bend, and in the arch.
      const top = 0.36 - calm.y - 0.018 * Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / 0.5);
      const toes = Math.abs(cut - 11.1 + 0.9 * Math.abs(Math.sin(a))) * 0.018 - 0.0055 + 0.02 * Math.max(0, -Math.cos(a));
      const arch = cut > 8.4 ? (Math.cos(a) + 0.5) * 0.03 : 1;
      const d = Math.min(inner, cut < 3 ? top : 1, cut > 9 ? toes : 1, arch);
      middle.set(CUT(cut, 6), (CUT(cut, 2) + CUT(cut, 4)) / 2, (CUT(cut, 1) + CUT(cut, 3)) / 2);
      const p = calm.clone().addScaledVector(middle.sub(calm).normalize(), press);
      const skin = footSkin(side, cut, calm);
      p.x *= s;
      calm.x *= s;
      return { p, calm, paint: shade(d), skin };
    },
  });
  const shaft: Surface = (h, a, off = 0) => {
    const p = boot(CUT_AT(h, 1), a, off);
    return p.setX(p.x * s);
  };
  creases(b, shaft, FOLDS, 0.042, (h, _a, p) => footSkin(side, CUT_AT(h, 1), p), C.boot);
  // The seam up the front, and the one from the instep to the heel.
  const on = surface(side);
  const skin = (cut: number) => (p: Vector3): Skin => footSkin(side, cut, p);
  thread(b, on, [1.1, 1.6, 2.1, 2.6, 3.1, 3.6, 4.1, 4.6, 5.1, 5.6].map((c) => [-c, s * 0.12] as const), 0.0016, skin(3), C.ink, 0.0016);
}

/** Gold at the top, higher in front, where it also points down. */
function rim(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 24;
  const peak = (a: number): number => Math.max(0, 1 - Math.abs(a) / 0.3);
  sheet(b, {
    nu: cols, nv: 2, closed: true, flip: s < 0, color: C.gold,
    at: (i, j) => {
      const turn = (i * Math.PI * 2) / cols;
      const a = turn > Math.PI ? turn - Math.PI * 2 : turn;
      const y = lerp(0.369 - 0.019 * peak(a), 0.391 + 0.008 * peak(a), j / 2);
      const p = boot(clamp01((0.39 - y) / 0.04), a, 0.004 + 0.002 * (j / 2) + 0.002 * peak(a));
      p.y = y;
      p.x *= s;
      return { p, skin: rigid(side === 'L' ? B.shinL : B.shinR) };
    },
    back: { thickness: 0.0042, color: C.goldDeep, hem: C.goldPale },
  });
  drop(b, seatOn(surface(side), -1.32, 0, 0.0065, rigid(side === 'L' ? B.shinL : B.shinR)), 0.032);
}

/** A bent gold band over the instep, pointed in the middle. */
function instep(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 14;
  sheet(b, {
    nu: cols, nv: 2, flip: s > 0, color: C.gold,
    at: (i, j) => {
      const a = lerp(-2.0, 2.0, i / cols);
      const point = Math.max(0, 1 - Math.abs(a) / 0.7);
      const cut = 6.75 + 0.5 * smoothstep(Math.abs(a) / 2) - (j === 0 ? 0.55 * point : 0) + (j / 2) * lerp(1.1, 0.75, Math.abs(a) / 2);
      const p = boot(cut, a, j === 1 ? 0.0058 : 0.0038);
      p.x *= s;
      return { p, skin: rigid(side === 'L' ? B.footL : B.footR) };
    },
    back: { thickness: 0.003, color: C.goldDeep, hem: C.goldPale, only: () => false },
  });
}

/** The pointed cap over the toes, with a ridge from its point to the tip. */
function toeCap(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 14;
  const rows = 6;
  sheet(b, {
    nu: cols, nv: rows, flip: s > 0, color: C.gold,
    at: (i, j) => {
      const a = lerp(-1.95, 1.95, i / cols);
      const away = Math.abs(a);
      const edge = 11.5 + 2.1 * smoothstep(away / 1.15);
      const cut = lerp(edge, 16, (j / rows) ** 0.9);
      // It closes at the tip.
      const p = boot(cut, j === rows ? 0 : a, 0.0026 + 0.0022 * Math.max(0, 1 - away / 0.5) * (1 - j / rows));
      if (j === rows) p.y = 0.005;
      p.x *= s;
      return { p, skin: footSkin(side, cut, p) };
    },
    back: { thickness: 0.002, color: C.goldDeep, hem: C.goldPale, only: () => false },
  });
}

/** Where the sole runs: forward, height of its under side, half the width. It carries the arch from the heel to the ball. */
const SOLE = [[-0.03, 0.0475, 0.0285], [-0.005, 0.037, 0.0275], [0.025, 0.0195, 0.031], [0.055, 0.0045, 0.0365], [0.085, 0, 0.0412], [0.112, 0, 0.0412], [0.138, 0, 0.0355],
  [0.16, 0, 0.0255], [0.178, 0.001, 0.013], [0.187, 0.003, 0.004]] as const;

function soleAndHeel(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [foot, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
  const across = (z: number): number => 0.09 + 0.005 * smoothstep((z + 0.03) / 0.19);
  const rings = SOLE.map(([z, y, w]) => ([[1, 0], [1, 1], [-1, 1], [-1, 0]] as const)
    .map(([x, up]) => new Vector3(s * across(z) + x * w, y + up * 0.0075, z)));
  sweep(b, rings, { color: () => C.gold, skin: (i) => chainSkin(SOLE[i]![0], foot, [[toe, 0.108]], 0.022) });
  // The heel: a block a little narrower at the floor, its corners cut.
  const block = ([[0.0575, 0.0298, -0.0655, -0.014], [0.028, 0.0258, -0.062, -0.0215], [0.0, 0.025, -0.0615, -0.0225]] as const).map(([y, w, z0, z1]) => {
    const [cx, cut] = [s * 0.09, 0.008];
    return [[w, z1], [w, z0 + cut], [w - cut, z0], [-w + cut, z0], [-w, z0 + cut], [-w, z1]].map(([x, z]) => new Vector3(cx + x!, y, z!));
  });
  sweep(b, block.reverse(), { color: (i) => (i === 1 || i === 3 ? C.goldPale : C.gold), skin: () => rigid(foot) });
}

export function boots(b: MeshBuilder): void {
  for (const side of SIDES) {
    leather(b, side);
    rim(b, side);
    instep(b, side);
    toeCap(b, side);
    soleAndHeel(b, side);
  }
}

