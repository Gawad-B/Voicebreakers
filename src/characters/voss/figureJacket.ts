/**
 * Her short jacket: navy front and back, teal over the shoulders and down the sleeves, cut like a real one, with a hole
 * for each arm that the sleeve is set into point by point.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep, wrapAngle } from '../../core/math';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { creases, folded, shade, sheet } from './figureCloth';
import type { Dot, Fold } from './figureCloth';
import { bell, CHEST, curves, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';

/** Where the jacket stands off the skin. */
const OFF = 0.011;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
export const ARM_ANGLE = 1.53;
const HOLE = 0.66;
export const HOLE_TOP = 1.441;
/** Rows below the arm hole, beside it and above it. */
export const BODY_ROWS = 8;
export const HOLE_ROWS = 12;
const NECK_ROWS = 5;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the front edge to the seam, over the shoulder's teal part, and from the seam to the middle of the back. */
const FRONT = 12;
const YOKE = 4;
const BACK = 11;

/** How far the front edges stand from the middle, by height. */
const EDGE = curves([[1.17, 0.053], [1.2, 0.047], [1.232, 0.046], [1.28, 0.058], [1.33, 0.053]]);
/** The angle of the front edge and of the two seams between navy and teal, above the chest. */
const EDGE_ANGLE = curves([[CHEST, 0], [1.38, 0.07], [1.44, 0.24], [NECKLINE, 0.54]]);
const FRONT_SEAM = curves([[CHEST, 1.53], [1.347, 0.99], [1.364, 0.84], [1.386, 0.76], [1.415, 0.76], [HOLE_TOP, 0.82], [NECKLINE, 1.0]]);
const BACK_SEAM = curves([[CHEST, 1.53], [1.347, 2.08], [1.364, 2.22], [1.386, 2.3], [1.415, 2.32], [HOLE_TOP, 2.28], [NECKLINE, 2.2]]);

/** The front edge as an angle from the front. */
export function edgeAngle(h: number): number {
  const y = Math.min(h, CHEST);
  const wide = trunk(y, Math.PI / 2, OFF).x;
  const plain = Math.asin(clamp01(EDGE(y, 1) / wide) ** 1.125);
  return plain + (h > CHEST ? EDGE_ANGLE(h, 1) : 0);
}

const hanging = new Vector3();

/** The jacket's calm surface. Below the bust it hangs from it instead of clinging to the waist. */
export function jacket(h: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  trunk(h, angle, OFF + off, out);
  if (h < 1.25) {
    const c = Math.cos(angle);
    const loose = c > 0 ? lerp(0.16, 0.24, c) : lerp(0.16, 0.06, -c);
    trunk(1.25, angle, OFF + off, hanging);
    const k = loose * smoothstep((1.26 - h) / 0.05);
    out.x = lerp(out.x, hanging.x * 0.965, k);
    out.z = lerp(out.z, hanging.z * 0.965, k);
  }
  return out;
}

/** The share of the upper arm in what lies near its hole: half at the seam, none six centimetres away. */
function armShare(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 0.5 * (1 - smoothstep((Math.hypot(across, up) - 1) / 0.9));
}

export function jacketSkin(h: number, angle: number): Skin {
  const share = armShare(h, angle);
  // Below the ribs it hangs from them and does not follow every bend of the waist.
  if (share < 0.01) return trunkSkin(h < 1.235 ? lerp(1.235, h, 0.75) : Math.min(h, 1.4));
  return [B.spine3, angle > 0 ? B.upperArmL : B.upperArmR, share];
}

/** Half the hole's width as an angle. */
const lens = (h: number): number => {
  const k = (2 * h - CHEST - HOLE_TOP) / (HOLE_TOP - CHEST);
  return HOLE * Math.sqrt(Math.max(0, 1 - k * k));
};

/** The hem hangs lowest at the front corners and rises behind to an arch over the small of her back. */
export const hem = (angle: number): number => 1.185 + 0.012 * smoothstep(0.5 - 0.7 * Math.cos(angle)) + 0.03 * bell(Math.PI - Math.abs(angle), 0.62);

function rowHeight(j: number, angle: number): number {
  if (j <= BODY_ROWS) return lerp(hem(angle), CHEST, j / BODY_ROWS);
  if (j <= BODY_ROWS + HOLE_ROWS) return lerp(CHEST, HOLE_TOP, (j - BODY_ROWS) / HOLE_ROWS);
  return lerp(HOLE_TOP, NECKLINE, (j - BODY_ROWS - HOLE_ROWS) / NECK_ROWS);
}

/** Turns angles on the jacket into metres. */
const RADIUS = 0.12;
/** The sides under the arms lie in shade, wider toward the hem. By the angle toward her left and the height. */
const SHADES: readonly Fold[] = [[1.66, 1.15, 1.54, 1.37, 0.07], [-1.62, 1.15, -1.54, 1.37, 0.07]];
const FOLDS: readonly Fold[] = [
  // Pulled from the arm hole across the breast, and hung from the bust.
  [1.3, 1.312, 0.66, 1.256, 0.022, 0.002, 0.008], [-1.32, 1.314, -0.66, 1.262, 0.022, 0.002, -0.008],
  [1.02, 1.19, 0.84, 1.252, 0.014, 0.002, 0.003], [-1.0, 1.19, -0.86, 1.246, 0.014, 0.002, -0.003],
  // Across the back, from the arms down toward the small of it.
  [1.98, 1.335, 2.86, 1.258, 0.027, 0.003, 0.012], [1.92, 1.29, 2.46, 1.235, 0.017, 0.002, 0.007],
  [-1.98, 1.34, -2.8, 1.252, 0.028, 0.003, -0.013], [-1.92, 1.284, -2.44, 1.23, 0.017, 0.002, -0.007],
];

const middle = new Vector3();

/** A place on the jacket as it lies at rest, `off` metres out, with its shade and bones. The angle grows toward her left. */
export function onJacket(h: number, angle: number, off = 0): Required<Dot> {
  const at = jacket(h, angle, off);
  const { d } = folded(SHADES, angle, h, RADIUS);
  const { press } = folded(FOLDS, angle, h, RADIUS);
  // Under the collar all round.
  const collar = NECKLINE - 0.045 - h;
  const skin = jacketSkin(h, angle);
  const p = at.clone().addScaledVector(middle.set(0, at.y, 0).sub(at).normalize(), press);
  const share = armShare(h, angle);
  if (share >= 0.01) {
    const s = angle > 0 ? 1 : -1;
    for (const q of [at, p]) {
      q.x *= s;
      unhang(q, share);
      q.x *= s;
    }
  }
  return { p, calm: at, paint: shade(Math.min(d, collar)), skin };
}

const row = (j: number, angle: number): Dot => onJacket(rowHeight(j, angle), angle);

/** The point of the arm hole number `k` of `2 * HOLE_ROWS`, from the armpit up the front and down behind, with the arm hanging. */
export function holePoint(k: number): Vector3 {
  const front = k <= HOLE_ROWS;
  const h = lerp(CHEST, HOLE_TOP, (front ? k : 2 * HOLE_ROWS - k) / HOLE_ROWS);
  return jacket(h, ARM_ANGLE + (front ? -1 : 1) * lens(h));
}

function frontPanel(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const angle = (i: number, j: number): number => {
    const h = rowHeight(j, 0.6);
    const edge = edgeAngle(h);
    const seam = j <= BODY_ROWS ? ARM_ANGLE : FRONT_SEAM(h, 1);
    if (i <= FRONT) return lerp(edge, seam, i / FRONT);
    return lerp(seam, ARM_ANGLE - lens(h), (i - FRONT) / YOKE);
  };
  sheet(b, {
    nu: FRONT + YOKE, nv: ROWS, flip: s < 0,
    color: (i) => (i < FRONT ? C.navy : C.teal),
    skip: (i, j) => i >= FRONT && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS ? undefined : i > FRONT + YOKE && (j <= BODY_ROWS || j >= BODY_ROWS + HOLE_ROWS)
      ? row(j, s * (ARM_ANGLE + 0.12)).calm : undefined),
    at: (i, j) => row(j, s * angle(i, j)),
    back: { thickness: 0.004, color: C.lapel, hem: C.gold, only: (i, j) => i < 2 || (j < 2 && i < FRONT) },
  });
}

function backPanel(b: MeshBuilder): void {
  const half = BACK + YOKE;
  const angle = (i: number, j: number): number => {
    const k = Math.min(i, 2 * half - i);
    const h = rowHeight(j, 2.2);
    const seam = j <= BODY_ROWS ? ARM_ANGLE : BACK_SEAM(h, 1);
    const own = k <= YOKE ? lerp(ARM_ANGLE + lens(h), seam, k / YOKE) : lerp(seam, Math.PI, (k - YOKE) / BACK);
    return i <= half ? own : 2 * Math.PI - own;
  };
  const signed = (a: number): number => (a > Math.PI ? a - 2 * Math.PI : a);
  sheet(b, {
    nu: 2 * half, nv: ROWS,
    color: (i) => (i < YOKE || i >= 2 * half - YOKE ? C.teal : C.navy),
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS) ? undefined
      : row(j, (i < 0 ? 1 : -1) * (ARM_ANGLE - 0.12)).calm),
    at: (i, j) => row(j, signed(angle(i, j))),
    back: { thickness: 0.004, color: C.lapel, hem: C.gold, only: (i, j) => j < 2 && i >= YOKE && i < 2 * half - YOKE },
  });
}

export function jacketBody(b: MeshBuilder): void {
  frontPanel(b, 'L');
  frontPanel(b, 'R');
  backPanel(b);
  creases(b, (h, a, off = 0) => onJacket(h, wrapAngle(a), off).calm, FOLDS, RADIUS, (h, a) => jacketSkin(h, wrapAngle(a)), C.navy);
}
