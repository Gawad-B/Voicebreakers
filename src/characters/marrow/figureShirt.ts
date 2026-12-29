/**
 * His linen shirt: wide, without a collar, open at the throat over three bone buttons, and full where it is drawn into the
 * apron's band. It is cut with a hole for each arm that the sleeve is set into point by point.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { jawShade, neckSkin } from './head';
import { boneButton, sewn, shadow } from './figureFittings';
import { CHEST, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';

/** Where the linen stands off the skin. */
const OFF = 0.012;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.56;
const HOLE_TOP = 1.518;
export const HOLE_ROWS = 12;
const NECK_ROWS = 5;
/** Heights of the rows below the arm hole; the first ones are inside the apron's band. */
const LOWER = [1.05, 1.09, 1.108, 1.125, 1.147, 1.18, 1.22, 1.265, 1.31, 1.352, 1.383, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the middle in front or behind to the line that leads round the arm hole, and from there over the shoulder. */
const HALF = 10;
const YOKE = 4;

const FRONT_LINE = curves([[CHEST, 1.53], [1.427, 1.08], [1.444, 0.94], [1.465, 0.86], [1.492, 0.86], [HOLE_TOP, 0.9], [NECKLINE, 1.0]]);
const BACK_LINE = curves([[CHEST, 1.53], [1.427, 2.0], [1.444, 2.12], [1.465, 2.2], [1.492, 2.22], [HOLE_TOP, 2.18], [NECKLINE, 2.1]]);

/** The linen's calm surface: it falls from shoulders and belly and swells over the band that draws it in. */
export function shirt(h: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  // In front the apron holds it flat.
  const free = smoothstep((Math.abs(wrapAngle(angle)) - 0.75) / 0.5);
  const behind = smoothstep(-Math.cos(angle) * 1.6);
  const full = free * (0.015 * bell(h - 1.13, 0.024) + 0.007 * bell(h - 1.17, 0.05)) + behind * 0.012 * bell(h - 1.23, 0.09);
  return trunk(h, angle, OFF - 0.005 * smoothstep((1.105 - h) / 0.02) + full + off, out);
}

/** The share of the upper arm in what lies near its hole: half at the seam, none a hand's breadth away. */
function armShare(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 0.5 * (1 - smoothstep((Math.hypot(across, up) - 1) / 0.9));
}

export function shirtSkin(h: number, angle: number): Skin {
  const share = armShare(h, angle);
  if (share >= 0.01) return [B.spine3, angle > 0 ? B.upperArmL : B.upperArmR, share];
  // Round the throat it gives a little with the neck.
  const neck = 0.3 * smoothstep((h - 1.55) / 0.06);
  return neck > 0.01 ? [B.spine3, B.neck, neck] : trunkSkin(h);
}

/** Half the hole's width as an angle. */
const lens = (h: number): number => {
  const k = (2 * h - CHEST - HOLE_TOP) / (HOLE_TOP - CHEST);
  return HOLE * Math.sqrt(Math.max(0, 1 - k * k));
};

/** The upper edge: round the root of the neck, and down to a point in front where the shirt is open. */
const edgeAt = (angle: number): number => NECKLINE - 0.062 * clamp01(1 - Math.abs(angle) / 0.52) ** 1.25;

function rowHeight(j: number, angle: number): number {
  if (j <= BODY_ROWS) return LOWER[j]!;
  if (j <= BODY_ROWS + HOLE_ROWS) return lerp(CHEST, HOLE_TOP, (j - BODY_ROWS) / HOLE_ROWS);
  const t = (j - BODY_ROWS - HOLE_ROWS) / NECK_ROWS;
  return lerp(HOLE_TOP, edgeAt(angle), t < 0.7 ? t * 1.18 : lerp(0.826, 1, (t - 0.7) / 0.3));
}

/** Turns angles on the shirt into metres. */
export const RADIUS = 0.24;
/** Few and long: from the arm holes down over the breast to the belly, up out of the band, and from the shoulder blades to the loins. */
const FOLDS: readonly Fold[] = [
  [1.17, 1.415, 0.66, 1.345, 0.034, 0.005, 0.01], [-1.15, 1.42, -0.66, 1.355, 0.03, 0.005, -0.009],
  [1.3, 1.365, 0.98, 1.215, 0.03, 0.005, 0.012], [-1.28, 1.37, -1.02, 1.23, 0.028, 0.005, -0.012],
  [1.2, 1.108, 1.06, 1.205, 0.026, 0.005, 0.006], [-1.24, 1.108, -1.06, 1.19, 0.026, 0.005, -0.006],
  [2.0, 1.4, 2.62, 1.29, 0.036, 0.006, 0.014], [-1.98, 1.405, -2.6, 1.31, 0.034, 0.006, -0.014],
  [2.02, 1.106, 2.3, 1.25, 0.032, 0.006, -0.01], [-2.0, 1.106, -2.24, 1.235, 0.03, 0.006, 0.01],
  [2.62, 1.106, 2.74, 1.2, 0.026, 0.005, -0.006], [-2.66, 1.106, -2.8, 1.19, 0.024, 0.005, 0.005],
];

const middle = new Vector3();

/** How far down head and beard shade him, and within which angle in front the line falls: there the shade is drawn. */
const beardLine = (angle: number): number => 1.48 + 0.055 * smoothstep(Math.abs(angle) / 0.9);
const UNDER_BEARD = 0.95;

/** A place on the shirt as it lies at rest, `off` metres out, with its shade and bones. The angle grows toward his left. */
export function onShirt(h: number, angle: number, off = 0): Required<Dot> {
  const at = shirt(h, angle, off);
  const { press } = folded(FOLDS, angle, h, RADIUS);
  const skin = shirtSkin(h, angle);
  // The head's shade all round, and the hollow over the band. Before his breast it is drawn on.
  const beard = Math.abs(angle) < UNDER_BEARD ? 1 : beardLine(angle) - h;
  const band = Math.abs(angle) > 0.9 ? h - 1.112 - 0.004 * Math.sin(angle * 9) : 1;
  const share = armShare(h, angle);
  // At the hole it is not pressed in: there it must meet the sleeve to the last digit.
  const p = at.clone().addScaledVector(middle.set(0, at.y, 0).sub(at).normalize(), press * (1 - 2 * share));
  if (share >= 0.01) {
    const s = angle > 0 ? 1 : -1;
    for (const q of [at, p]) {
      q.x *= s;
      unhang(q, share);
      q.x *= s;
    }
  }
  return { p, calm: at, paint: shade(Math.min(beard, band)), skin };
}

/** The point of the arm hole number `k` of `2 * HOLE_ROWS`, from the armpit up the front and down behind, with the arm hanging. */
export function holePoint(k: number): Vector3 {
  const front = k <= HOLE_ROWS;
  const h = lerp(CHEST, HOLE_TOP, (front ? k : 2 * HOLE_ROWS - k) / HOLE_ROWS);
  return shirt(h, ARM_ANGLE + (front ? -1 : 1) * lens(h));
}

/** Front or back, from one side seam to the other. */
function panel(b: MeshBuilder, front: boolean): void {
  const half = HALF + YOKE;
  const angle = (i: number, j: number): number => {
    const k = Math.min(i, 2 * half - i);
    const h = Math.min(rowHeight(j, 1.5), NECKLINE);
    const line = j <= BODY_ROWS ? ARM_ANGLE : (front ? FRONT_LINE : BACK_LINE)(h, 1);
    const own = k <= YOKE ? lerp(ARM_ANGLE + (front ? -1 : 1) * lens(h), line, k / YOKE) : lerp(line, front ? 0 : Math.PI, (k - YOKE) / HALF);
    return (i <= half) === front ? -own : own;
  };
  const row = (i: number, j: number): Dot => {
    const a = angle(i, j);
    return onShirt(rowHeight(j, a), a);
  };
  sheet(b, {
    nu: 2 * half, nv: ROWS, loose: true, color: C.linen,
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => {
      if (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS)) return undefined;
      const a = (i < 0) === front ? -1 : 1;
      return onShirt(rowHeight(j, 1.5), a * (ARM_ANGLE + (front ? 0.12 : -0.12))).calm;
    },
    at: row,
    back: { thickness: 0.005, color: C.linen, paint: () => 0.2, only: (_, j) => j >= ROWS - 2 },
  });
}

/** Lit as round as the neck, or its shade would break off where the skin round its foot begins. */
function roundNeck(at: Vector3, out: Vector3): number {
  out.set(at.x, 0, at.z + 0.03).normalize();
  return 1;
}

/** The breast that shows in the opening, and round the neck the skin that closes the way from the shirt's edge up to it. */
function throat(b: MeshBuilder): void {
  b.face = true;
  b.shaped(roundNeck, () => sheet(b, {
    nu: 18, nv: 4, closed: true, color: C.skin,
    at: (i, j) => {
      const a = lerp(-Math.PI, Math.PI, i / 18);
      // At the sides the linen lies on him: there it begins only at the edge.
      const side = smoothstep((Math.abs(a) - 0.4) / 0.3);
      const h = lerp(lerp(1.51, 1.6, side), 1.606, Math.min(1, j / 3));
      const p = trunk(h, a, 0.003);
      if (j === 4) p.set(Math.sin(a) * 0.074, p.y + 0.03 * side + 0.004, -0.033 + Math.cos(a) * 0.069);
      const skin: Skin = j === 4 ? rigid(B.neck) : h > 1.55 ? [B.spine3, B.neck, 0.3 * smoothstep((h - 1.55) / 0.06)] : rigid(B.spine3);
      return { p, paint: jawShade(p.y, a), skin };
    },
  }));
  b.face = false;
}

/** The muscle that runs from the shoulders up the back of his neck: it ends in the neck, and the shirt lies round its foot. */
function nape(b: MeshBuilder): void {
  const held = b.line;
  b.line = 0;
  b.face = true;
  b.shaped(roundNeck, () => sheet(b, {
    nu: 16, nv: 5, color: C.skin,
    at: (i, j) => {
      const a = lerp(0.75, 2 * Math.PI - 0.75, i / 16);
      const y = lerp(1.56, 1.672, j / 5);
      const swell = 0.026 * (1 - smoothstep((y - 1.57) / 0.1)) * smoothstep((1 - Math.cos(a)) / 1.1) - 0.009 * smoothstep((y - 1.62) / 0.052);
      const p = new Vector3(Math.sin(a) * (0.089 + swell), y, -0.03 + Math.cos(a) * (0.0825 + swell));
      return { p, paint: shade(1.68 - y), skin: neckSkin(y) };
    },
  }));
  b.face = false;
  b.line = held;
}

/** The strip down the middle with its two drawn edges and three buttons, and the seams. */
function trim(b: MeshBuilder): void {
  const linen = (h: number, a: number, off = 0): Vector3 => onShirt(h, wrapAngle(a), off).p;
  const skin = (_: Vector3, h: number, a: number): Skin => shirtSkin(h, wrapAngle(a));
  const heights = Array.from({ length: 9 }, (_, k) => lerp(1.33, 1.546, k / 8));
  for (const s of [1, -1]) sewn(b, linen, heights.map((h) => [h, s * lerp(0.075, 0.12, (h - 1.33) / 0.21)] as const), 0.002, skin, 0.0036);
  for (const h of [1.522, 1.458, 1.392]) boneButton(b, seatOn(linen, h, 0, 0.0025, shirtSkin(h, 0)), 0.0098);
  // Along the edge at the neck, and down each side.
  const round = Array.from({ length: 41 }, (_, k) => {
    const a = lerp(-Math.PI, Math.PI, k / 40);
    return [edgeAt(a) - 0.013, a] as const;
  });
  sewn(b, linen, round, 0.0018, skin, 0.0036);
  // Across the back from one arm hole to the other, where the shirt is gathered.
  const yoke = Array.from({ length: 15 }, (_, k) => [1.455 - 0.006 * Math.sin((k / 14) * Math.PI), lerp(2.12, 2 * Math.PI - 2.12, k / 14)] as const);
  sewn(b, linen, yoke, 0.002, skin, 0.003);
}

export function shirtBody(b: MeshBuilder): void {
  throat(b);
  nape(b);
  panel(b, true);
  panel(b, false);
  shadow(b, 4, 16, C.linen, (t, x) => {
    const a = lerp(-UNDER_BEARD, UNDER_BEARD, x);
    const h = lerp(beardLine(a), edgeAt(a) - 0.001, t);
    return { p: onShirt(h, a, 0.0022).calm, skin: shirtSkin(h, a) };
  });
  // Under the arms it lies in shade, a long leaf from the arm hole to the band.
  for (const s of [1, -1]) {
    shadow(b, 11, 5, C.linen, (t, x) => {
      const h = lerp(1.1, 1.402, t);
      const wide = 0.27 * Math.sin(Math.PI * (0.12 + 0.8 * t)) ** 0.8;
      const a = s * (1.6 - 0.12 * t + 0.05 * Math.sin(t * 5 + s)) + (x * 2 - 1) * wide;
      return { p: onShirt(h, a, 0.0026).calm, skin: shirtSkin(h, a) };
    });
  }
  creases(b, (h, a, off = 0) => onShirt(h, wrapAngle(a), off).calm, FOLDS, RADIUS, (h, a) => shirtSkin(h, wrapAngle(a)), C.linen, 0.0022);
  trim(b);
}
