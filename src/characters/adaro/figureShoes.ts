/** Her soft dancing shoes: ink-blue, low and slim, cut open over the bandaged instep, with two straps that cross there and a thin tan sole. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { squared } from '../kettle/figureForm';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { piping } from '../voss/clockwork';
import { shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { band } from './figureKit';

/**
 * Cuts through the foot from the ankle to the tip of the toes: number, the point in front or on top (forward, height), the
 * one behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.0338, 0.128, -0.0422, 0.128, 0.0318, 0.0942, 2.1], [1, 0.0365, 0.107, -0.0445, 0.1, 0.0333, 0.0944, 2.1], [2, 0.0435, 0.0905, -0.0545, 0.07, 0.035, 0.0946, 2.2],
  [3, 0.0535, 0.0785, -0.062, 0.042, 0.0352, 0.0949, 2.4], [4, 0.066, 0.069, -0.06, 0.0125, 0.0352, 0.0953, 2.8], [5, 0.081, 0.0605, -0.02, 0.0095, 0.0358, 0.0959, 3.2],
  [6, 0.0965, 0.0535, 0.03, 0.0125, 0.0375, 0.0968, 3.6], [7, 0.112, 0.0472, 0.069, 0.0105, 0.0396, 0.0977, 3.8], [8, 0.127, 0.0418, 0.1, 0.0105, 0.0402, 0.0985, 3.8],
  [9, 0.141, 0.0368, 0.124, 0.0105, 0.0372, 0.0992, 3.4], [10, 0.153, 0.0312, 0.144, 0.011, 0.0292, 0.0997, 2.9], [11, 0.1615, 0.0235, 0.159, 0.0125, 0.013, 0.1, 2.3],
]);

/** The left foot by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
function foot(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.1;
  const k = squared(c, low) * (1 + off / half);
  // The arch: on the inside the foot is hollow before the heel.
  const arch = s < 0 ? 0.006 * s * s * Math.exp(-(((cut - 5.2) / 1.1) ** 2)) : 0;
  return out.set(CUT(cut, 6) + squared(s, low) * (CUT(cut, 5) + off) + arch, (y0 + y1) / 2 + (k * (y0 - y1)) / 2, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
}

function footSkin(side: Side, cut: number, p: Vector3): Skin {
  const [shin, ankle, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 4) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[ankle, -0.106]], 0.03);
  return chainSkin(p.z, ankle, [[toe, 0.098]], 0.02);
}

/** On the foot of one side, the angle from the front to the outside and the height counted in cuts downward. */
const surface = (side: Side): Surface => (h, a, off = 0) => {
  const p = foot(-h, a, off);
  return p.setX(p.x * sideSign(side));
};

const LEATHER = 0.003;
const FROM = 1.35;
/** Half the opening over the instep, as an angle, by the cut: from the heel's edge forward to where it closes over the toes. */
const THROAT = curves([[FROM, 1.5], [2, 1.22], [3, 1.02], [4, 0.9], [5, 0.8], [6, 0.66], [6.6, 0.45], [7, 0]]);
const CUTS: readonly number[] = [FROM, 1.6, 2.1, 2.7, 3.3, 4, 4.7, 5.4, 6, 6.4, 6.7, 7];
/** And from there round the toes, closed in a point under the last. */
const TOES: readonly number[] = [7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.01];
const ROUND = 16;

/** The bandage goes on over the instep into the shoe. */
function instep(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: 16, nv: 9, closed: true, flip: s > 0, color: C.wrap,
    at: (i, j) => {
      const cut = lerp(0, 7.4, j / 9);
      const a = (i * Math.PI * 2) / 16;
      const p = foot(cut, a);
      return { p: p.setX(p.x * s), paint: shade(0.055 * (0.45 - Math.abs(Math.sin(a))) + (Math.cos(a) < 0 ? -0.03 : 0.012)), skin: footSkin(side, cut, p) };
    },
  });
  const on = surface(side);
  const skin = (cut: number, _a: number, p: Vector3): Skin => footSkin(side, -cut, p);
  for (const [c0, a0, c1, a1] of [[0.4, -1.1, 2.0, 1.0], [0.9, 1.3, 2.7, -0.85], [2.3, -1.1, 3.9, 0.9], [3.5, 0.95, 5.1, -0.7]] as const) {
    thread(b, on, Array.from({ length: 8 }, (_, k) => [-lerp(c0, c1, k / 7), lerp(a0, a1, k / 7)] as const), 0.0016, (p, h, a) => skin(h, a, p), C.ink, 0.0014);
  }
}

function leather(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const angle = (i: number, j: number): number => {
    const open = THROAT(CUTS[j]!, 1);
    return lerp(open, Math.PI * 2 - open, i / ROUND);
  };
  const place = (cut: number, a: number): Vector3 => {
    const p = foot(cut, a, LEATHER);
    // Soft, it is drawn in a little along its upper edge.
    if (cut === FROM) p.y += 0.003 * Math.max(0, -Math.cos(a));
    if (cut > 11) p.set(CUT(11, 6), 0.0185, 0.1655);
    return p.setX(p.x * s);
  };
  const dot = (cut: number, a: number): Dot => {
    const p = place(cut, a);
    // On the inside, low over the sole, and where the toes bend.
    const inner = 0.012 - 0.03 * Math.max(0, -Math.sin(a));
    const bend = cut > 7 ? Math.abs(cut - 7.75 + 0.5 * Math.abs(Math.sin(a))) * 0.016 - 0.003 + 0.02 * Math.max(0, -Math.cos(a)) : 1;
    return { p, paint: shade(Math.min(inner, bend, p.y - 0.018)), skin: footSkin(side, cut, p) };
  };
  const last = CUTS.length - 1;
  const round = (i: number): number => (i * Math.PI * 2) / ROUND;
  sheet(b, {
    nu: ROUND, nv: last, flip: s > 0, color: C.shoe,
    beyond: (i, j) => (j > last && i >= 0 && i <= ROUND ? place(TOES[1]!, round(i)) : undefined),
    at: (i, j) => dot(CUTS[j]!, angle(i, j)),
    back: { thickness: 0.0024, color: C.shoe, paint: () => 0.2, only: (i, j) => i < 2 || i >= ROUND - 2 || j < 2 },
  });
  sheet(b, {
    nu: ROUND, nv: TOES.length - 1, closed: true, flip: s > 0, color: C.shoe,
    beyond: (i, j) => (j < 0 ? place(6.5, round(i)) : undefined),
    at: (i, j) => dot(TOES[j]!, round(i)),
  });
  const on = surface(side);
  const rim = CUTS.map((c) => [c, THROAT(c, 1)] as const);
  const heel = Array.from({ length: 8 }, (_, k) => [FROM, lerp(Math.PI * 2 - THROAT(FROM, 1), THROAT(FROM, 1), (k + 0.5) / 8)] as const);
  const line = [...heel, ...rim, ...rim.slice(0, -1).reverse().map(([c, a]) => [c, -a] as const), heel[0]!];
  piping(b, line.map(([c, a]) => {
    const p = on(-c, a, LEATHER);
    if (c === FROM) p.y += 0.003 * Math.max(0, -Math.cos(a));
    return { p, skin: footSkin(side, c, p) };
  }), 0.0024, C.tie);
  // The seam up the heel.
  thread(b, on, [1.5, 2, 2.6, 3.2, 3.8].map((c) => [-c, Math.PI] as const), 0.0015, (p, h) => footSkin(side, -h, p), C.ink, LEATHER + 0.0012);
}

/** Two straps, each from the side of the shoe over the instep to the other side; the one from the outside lies on top. */
function straps(b: MeshBuilder, side: Side): void {
  const on = surface(side);
  const flip = sideSign(side);
  for (const [s, lift] of [[-1, 0.0034], [1, 0.005]] as const) {
    const way = Array.from({ length: 10 }, (_, k) => {
      const t = k / 9;
      return [-lerp(5.3, 2.35, t), s * lerp(0.92, -1.2, t)] as const;
    });
    const rim = 0.0062;
    band(b, on, flip * s > 0 ? way : [...way].reverse(), {
      across: [[-rim, lift, C.shoe], [0, lift + 0.0008, C.shoe], [rim, lift, C.shoe]], skin: (h, _a, p) => footSkin(side, -h, p), thick: 0.0026,
    });
  }
}

/** The outline of the sole from the heel round the outer side to the toe and back: forward and across from its middle line. */
const HALF: readonly (readonly [z: number, across: number])[] = [
  [-0.0665, 0], [-0.0645, 0.015], [-0.057, 0.0275], [-0.041, 0.0352], [-0.017, 0.036], [0.01, 0.034], [0.038, 0.0345], [0.068, 0.0392], [0.096, 0.0428], [0.121, 0.0418], [0.142, 0.0352], [0.157, 0.0235], [0.1655, 0.0115], [0.1685, 0],
];
const MIDDLE = 0.051;

/** Thin and bendable, cut in at the arch. */
function sole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [ankle, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
  const inside = (z: number): number => 0.94 - 0.2 * Math.exp(-(((z - 0.022) / 0.034) ** 2));
  const line = [...HALF, ...HALF.slice(1, -1).reverse().map(([z, x]) => [z, -x * inside(z)] as const)];
  const cx = (z: number): number => 0.0952 + 0.0045 * smoothstep((z + 0.02) / 0.17);
  const hollow = (z: number): number => 0.003 * clamp01(1.5 - Math.abs(z - 0.02) / 0.022);
  const steps = [[0, 0.95], [0.0025, 1], [0.0085, 1], [0.0105, 0.95], [0.0125, 0.86]] as const;
  const skin = (z: number): Skin => chainSkin(z, ankle, [[toe, 0.098]], 0.02);
  sheet(b, {
    nu: line.length, nv: steps.length - 1, closed: true, flip: s > 0, color: C.sole,
    at: (i, j) => {
      const [z, x] = line[i]!;
      const [y, share] = steps[j]!;
      return { p: new Vector3(s * (cx(z) + x * share), y + (j < 2 ? hollow(z) : 0), lerp(MIDDLE, z, share)), skin: skin(z), paint: j < 1 ? 0.3 : 1 };
    },
  });
  // Its under side, as strips from edge to edge.
  sheet(b, {
    nu: 1, nv: HALF.length - 1, flip: s < 0, color: C.sole,
    at: (i, j) => {
      const [z, x] = HALF[j]!;
      const wide = (i === 0 ? -inside(z) : 1) * x * 0.95;
      return { p: new Vector3(s * (cx(z) + wide), hollow(z), lerp(MIDDLE, z, 0.95)), skin: skin(z), paint: 0.3 };
    },
  });
}

export function shoes(b: MeshBuilder): void {
  for (const side of SIDES) {
    instep(b, side);
    leather(b, side);
    straps(b, side);
    sole(b, side);
  }
}
