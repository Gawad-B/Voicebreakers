/** His rubber boots: high, with the cream lining turned down over the edge, a cream welt, a heel and an instep, and wet light drawn on them. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { legSkin, squared } from './figureForm';

/**
 * Cuts through the boot from its top to the tip of the toe: number, the point in front or on top (forward, height), the
 * one behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.0715, 0.398, -0.0935, 0.398, 0.0815, 0.1545, 2.2], [1, 0.0665, 0.35, -0.0945, 0.346, 0.0805, 0.156, 2.2], [2, 0.0605, 0.3, -0.093, 0.293, 0.0775, 0.158, 2.2],
  [3, 0.055, 0.25, -0.087, 0.24, 0.0725, 0.16, 2.2], [4, 0.0525, 0.205, -0.08, 0.185, 0.0665, 0.1625, 2.2], [5, 0.056, 0.168, -0.078, 0.135, 0.0625, 0.165, 2.3],
  [6, 0.0675, 0.139, -0.086, 0.09, 0.0605, 0.167, 2.5], [7, 0.085, 0.12, -0.088, 0.058, 0.06, 0.1675, 3], [8, 0.105, 0.107, -0.065, 0.034, 0.0605, 0.168, 3.6],
  [9, 0.125, 0.0975, -0.005, 0.03, 0.0615, 0.169, 4], [10, 0.145, 0.0915, 0.055, 0.03, 0.0625, 0.1705, 4], [11, 0.165, 0.0865, 0.105, 0.03, 0.0625, 0.1715, 4],
  [12, 0.184, 0.078, 0.145, 0.03, 0.058, 0.1725, 3.6], [13, 0.199, 0.063, 0.175, 0.0305, 0.044, 0.173, 3], [14, 0.2065, 0.043, 0.197, 0.031, 0.016, 0.173, 2.2],
]);

/** The left boot by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
function boot(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.2;
  const k = squared(c, low) * (1 + off / half);
  return out.set(CUT(cut, 6) + squared(s, low) * (CUT(cut, 5) + off), (y0 + y1) / 2 + (k * (y0 - y1)) / 2, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
}

const ROUND = 22;
const CUTS = [0, 0.6, 1.2, 1.8, 2.4, 3, 3.5, 4, 4.4, 4.8, 5.2, 5.7, 6.3, 7, 7.8, 8.6, 9.5, 10.4, 11.2, 12, 12.7, 13.4, 14] as const;

/** Which cut of the shaft lies at a height. */
const CUT_AT = curves([[0.09, 7], [0.1145, 6], [0.1515, 5], [0.195, 4], [0.245, 3], [0.2965, 2], [0.348, 1], [0.398, 0]]);
/** By the angle and the height: thick rubber gives way over the ankle in two or three rolls. */
const FOLDS: readonly Fold[] = [
  [2.0, 0.205, 0.55, 0.17, 0.018, 0.004, 0.006], [-1.95, 0.2, -0.5, 0.176, 0.017, 0.004, -0.006], [2.2, 0.232, 4.1, 0.226, 0.018, 0.004, -0.006], [1.5, 0.262, 0.75, 0.225, 0.014, 0.003, 0.004],
];
const INSIDE: readonly Fold[] = [[-1.75, 0.4, -1.45, 0.08, 0.06]];

function footSkin(side: Side, cut: number, p: Vector3): Skin {
  const [shin, foot, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 8) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[foot, -0.135]], 0.045);
  return chainSkin(p.z, foot, [[toe, 0.115]], 0.024);
}

const middle = new Vector3();

function rubber(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: CUTS.length - 1, closed: true, flip: s > 0, color: C.rubber,
    at: (i, j) => {
      const cut = CUTS[j]!;
      const a = (i * Math.PI * 2) / ROUND;
      const calm = boot(cut, a);
      const press = cut < 6.5 ? folded(FOLDS, a, calm.y, 0.07).press : 0;
      const inner = cut < 6.5 ? folded(INSIDE, a, calm.y, 0.07).d : 1;
      // Under the turned edge, and low over the welt.
      const d = Math.min(inner, cut < 2 ? 0.345 - calm.y : 1, cut > 7 ? 0.024 - 0.03 * Math.max(0, -Math.cos(a)) + (calm.y - 0.045) : 1);
      middle.set(CUT(cut, 6), (CUT(cut, 2) + CUT(cut, 4)) / 2, (CUT(cut, 1) + CUT(cut, 3)) / 2);
      const p = calm.clone().addScaledVector(middle.sub(calm).normalize(), press);
      const skin = footSkin(side, cut, calm);
      p.x *= s;
      calm.x *= s;
      return { p, calm, paint: shade(d), skin };
    },
  });
  creases(b, shaft(side), FOLDS, 0.07, (h, _a, p) => footSkin(side, CUT_AT(h, 1), p), C.rubber, 0.0024);
}

const shaft = (side: Side): Surface => (h, a, off = 0) => {
  const p = boot(CUT_AT(h, 1), a, off);
  return p.setX(p.x * sideSign(side));
};

/** The lining turned down over the edge: from under its lower border up the outside, over the top and in. */
const CUFF = [[0.351, 0.0015], [0.3495, 0.0075], [0.356, 0.0095], [0.384, 0.0095], [0.392, 0.0075], [0.3945, 0.002], [0.386, -0.004]] as const;

function edge(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 26;
  sheet(b, {
    nu: cols, nv: CUFF.length - 1, closed: true, flip: s < 0, color: C.welt,
    at: (i, j): Dot => {
      const [y, off] = CUFF[j]!;
      const a = (i * Math.PI * 2) / cols;
      const p = boot(CUT_AT(y, 1), a, off);
      // Its lower border dips in front, and the bag of the trousers shades it from above.
      const dip = j < 3 ? -0.006 * Math.cos(a) + 0.002 * Math.sin(a * 3 + s) : 0;
      return { p: p.set(p.x * s, y + dip, p.z), paint: j === 0 || j > 3 ? 0.2 : j === 3 ? 0.36 : 1, skin: legSkin(side, 0.37) };
    },
  });
}

/** The outline of the sole from the heel round the outer side to the toe and back: forward and across from its middle line. */
const HALF: readonly (readonly [z: number, across: number])[] = [
  [-0.106, 0], [-0.103, 0.026], [-0.09, 0.0465], [-0.062, 0.0565], [-0.028, 0.0565], [0.008, 0.055], [0.045, 0.0575], [0.082, 0.0615], [0.114, 0.0635], [0.144, 0.0625], [0.172, 0.0565], [0.195, 0.0445], [0.21, 0.026], [0.2165, 0],
];

/** Where the heel ends and the hollow of the instep begins, and how high it is cut out. */
const hollow = (z: number): number => 0.017 * clamp01((z + 0.026) / 0.004) * clamp01(1 - (z - 0.012) / 0.05);

function sole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [foot, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
  const skin = (z: number): Skin => chainSkin(z, foot, [[toe, 0.115]], 0.024);
  // The step of the heel is cut straight: two points of the outline stand close together there.
  const half = [...HALF.slice(0, 5), [-0.0225, 0.0562] as const, ...HALF.slice(5)];
  const line = [...half, ...half.slice(1, -1).reverse().map(([z, x]) => [z, -x * 0.95] as const)];
  const cx = (z: number): number => 0.167 + 0.006 * smoothstep((z + 0.02) / 0.2);
  const steps = [[0, 0.95, C.rubber], [0.003, 1, C.rubber], [0.0235, 0.985, C.rubber], [0.024, 1.01, C.welt], [0.0315, 1.005, C.welt], [0.034, 0.9, C.welt]] as const;
  const place = (z: number, x: number, y: number, share: number): Vector3 => new Vector3(s * (cx(z) + x * share), y, lerp(0.055, z, share));
  const held = b.line;
  b.line = 0.7;
  sheet(b, {
    nu: line.length, nv: steps.length - 1, closed: true, flip: s > 0, color: (_, j) => steps[Math.min(j + 1, steps.length - 1)]![2],
    at: (i, j) => {
      const [z, x] = line[i]!;
      const [y, share] = steps[j]!;
      return { p: place(z, x, y + (j < 2 ? hollow(z) : 0), share), skin: skin(z), paint: j < 1 || j > 4 ? 0.3 : 1 };
    },
  });
  b.line = held;
  // Its under side, as strips from edge to edge.
  sheet(b, {
    nu: 1, nv: half.length - 1, flip: s < 0, color: C.rubber,
    at: (i, j) => {
      const [z, x] = half[j]!;
      return { p: place(z, (i === 0 ? -0.95 : 1) * x, hollow(z), 0.95), skin: skin(z), paint: 0.3 };
    },
  });
}

/** Wet light: a long bar down the shaft with a short one beside it, a bent one over the instep and a drop on the toe. */
function wet(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const held = b.line;
  b.line = 0;
  const own = side === 'L' ? 0 : 0.08;
  /** Rows by the cut and the angles of both edges. */
  const shapes: readonly (readonly (readonly [cut: number, a0: number, a1: number])[])[] = [
    [[0.98, 0.62 + own, 0.66 + own], [1.12, 0.52 + own, 0.76 + own], [1.8, 0.54 + own, 0.75 + own], [2.5, 0.56 + own, 0.72 + own], [3.05, 0.6 + own, 0.68 + own], [3.4, 0.64 + own, 0.65 + own]],
    [[1.05, 0.9 + own, 0.92 + own], [1.2, 0.87 + own, 0.96 + own], [1.7, 0.86 + own, 0.94 + own], [2.1, 0.88 + own, 0.89 + own]],
    [[6.6, 0.5, 0.55], [7.2, 0.4, 0.74], [8, 0.38, 0.72], [8.8, 0.42, 0.66], [9.6, 0.5, 0.54]],
    [[11.0, 0.25, 0.32], [11.5, 0.1, 0.62], [12.1, 0.12, 0.66], [12.6, 0.3, 0.5]],
  ];
  for (const rows of shapes) {
    const ids = rows.map(([cut, a0, a1]) => [a0, a1].map((a) => {
      const p = boot(cut, a, 0.0026);
      const out = boot(cut, a, 0.012).sub(p).normalize();
      const skin = footSkin(side, cut, p);
      p.x *= s;
      out.x *= s;
      return b.vertex(p, C.iron, skin, -0.35, { plain: out, paint: 0.9 });
    }));
    for (let k = 0; k + 1 < ids.length; k++) {
      const [p, q, r, t] = [ids[k]![0]!, ids[k]![1]!, ids[k + 1]![1]!, ids[k + 1]![0]!];
      if (s > 0) b.quad(t, r, q, p);
      else b.quad(p, q, r, t);
    }
  }
  b.line = held;
}

export function boots(b: MeshBuilder): void {
  for (const side of SIDES) {
    rubber(b, side);
    edge(b, side);
    sole(b, side);
    wet(b, side);
  }
}
