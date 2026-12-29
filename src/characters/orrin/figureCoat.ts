/** Their raincoat above the belt: heavy waxed cotton, fitted at the waist, open in a long V over the waistcoat, with a hole for each sleeve. */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { CHEST, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';
import { button } from './figureKit';

const OFF = 0.0135;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.64;
const HOLE_TOP = 1.401;
export const HOLE_ROWS = 10;
const NECK_ROWS = 4;
/** Below the arm hole; the first ones go on inside the skirt of the coat, under the belt. */
const LOWER = [1.02, 1.05, 1.075, 1.098, 1.12, 1.145, 1.172, 1.2, 1.23, 1.26, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the front edge, or the middle of the back, to under the arm, and over the shoulder. */
const FRONT_COLS = 8;
const BACK_COLS = 9;
const YOKE = 4;

const FRONT_LINE = curves([[CHEST, 1.53], [1.307, 1.0], [1.324, 0.86], [1.346, 0.79], [1.375, 0.79], [HOLE_TOP, 0.84], [NECKLINE, 1.0]]);
const BACK_LINE = curves([[CHEST, 1.53], [1.307, 2.08], [1.324, 2.22], [1.346, 2.3], [1.375, 2.32], [HOLE_TOP, 2.28], [NECKLINE, 2.2]]);
/** Where it stands open: the angle of either front edge by the height. */
export const OPEN = curves([[1.02, 0.3], [1.075, 0.3], [1.145, 0.36], [1.22, 0.46], [CHEST, 0.55], [1.36, 0.6], [1.44, 0.6], [NECKLINE, 0.64]]);

/** 1 at the edge of the arm hole, 0 from some centimetres away. */
function nearHole(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 1 - smoothstep((Math.hypot(across, up) - 1) / 0.9);
}

/** The coat's calm surface, drawn with the arms hanging. */
export const coat = (h: number, angle: number, off = 0, out = new Vector3()): Vector3 => trunk(h, angle, OFF + off, out);

export function coatSkin(h: number, angle: number): Skin {
  const share = 0.5 * nearHole(h, angle);
  return share < 0.01 ? trunkSkin(h) : [B.spine3, angle > 0 ? B.upperArmL : B.upperArmR, share];
}

/** Half the hole's width as an angle. */
function lens(h: number): number {
  const k = (2 * h - CHEST - HOLE_TOP) / (HOLE_TOP - CHEST);
  return HOLE * Math.sqrt(Math.max(0, 1 - k * k));
}

/** The point of the arm hole number `k` of `2 * HOLE_ROWS`, from the armpit up the front and down behind, with the arm hanging. */
export function holePoint(k: number): Vector3 {
  const front = k <= HOLE_ROWS;
  const h = lerp(CHEST, HOLE_TOP, (front ? k : 2 * HOLE_ROWS - k) / HOLE_ROWS);
  return coat(h, ARM_ANGLE + (front ? -1 : 1) * lens(h));
}

function rowHeight(j: number): number {
  if (j <= BODY_ROWS) return LOWER[j]!;
  if (j <= BODY_ROWS + HOLE_ROWS) return lerp(CHEST, HOLE_TOP, (j - BODY_ROWS) / HOLE_ROWS);
  return lerp(HOLE_TOP, NECKLINE, (j - BODY_ROWS - HOLE_ROWS) / NECK_ROWS);
}

/** Turns angles on the coat into metres. */
const RADIUS = 0.115;
/** Few and long: pulled from under the arm toward the belt. By the angle toward their left and the height. */
const FOLDS: readonly Fold[] = [
  [1.3, 1.26, 0.62, 1.1, 0.02, 0.003, 0.008], [-1.3, 1.25, -0.56, 1.085, 0.02, 0.003, -0.008],
  [1.95, 1.25, 2.75, 1.105, 0.024, 0.003, 0.012], [-1.95, 1.255, -2.65, 1.09, 0.024, 0.003, -0.012], [2.05, 1.072, 1.75, 1.17, 0.014, 0.003, 0.003], [-2.1, 1.072, -1.75, 1.16, 0.014, 0.003, -0.003],
];
/** The sides under the arms lie in shade. */
const FLANKS: readonly Fold[] = [[1.8, 0.95, 1.56, 1.34, 0.075], [-1.74, 0.95, -1.56, 1.34, 0.075]];

const axis = new Vector3();

/** A place on the coat as it lies at rest, with its shade and bones. The angle grows toward their left. */
function onCoat(h: number, angle: number, off = 0): Required<Dot> {
  const calm = coat(h, angle, off);
  const { d } = folded(FLANKS, angle, h, RADIUS);
  const { press } = folded(FOLDS, angle, h, RADIUS);
  const p = calm.clone().addScaledVector(axis.set(0, calm.y, 0).sub(calm).normalize(), press);
  const share = 0.5 * nearHole(h, angle);
  if (share >= 0.01) {
    const s = angle > 0 ? 1 : -1;
    for (const q of [calm, p]) {
      unhang(q.setX(q.x * s), share);
      q.x *= s;
    }
  }
  // Under the cape all is in the shade.
  return { p, calm, paint: shade(Math.min(d, 1.235 - h)), skin: coatSkin(h, angle) };
}

/** Its calm surface at rest, for what is sewn on or lies over it. */
export const coatAt: Surface = (h, a, off = 0) => {
  const angle = wrapAngle(a);
  const p = coat(h, angle, off);
  const share = 0.5 * nearHole(h, angle);
  if (share < 0.01) return p;
  const s = angle > 0 ? 1 : -1;
  unhang(p.setX(p.x * s), share);
  return p.setX(p.x * s);
};

/** One front, from its open edge to the arm hole; the edge is faced with darker cloth. */
function front(b: MeshBuilder, s: 1 | -1): void {
  const all = FRONT_COLS + YOKE;
  // Columns run toward their left on both sides.
  const from = (i: number): number => (s > 0 ? i : all - i);
  const angle = (k: number, j: number): number => {
    const h = rowHeight(j);
    const line = j <= BODY_ROWS ? ARM_ANGLE : FRONT_LINE(h, 1);
    const edge = OPEN(h, 1);
    if (k > FRONT_COLS) return s * lerp(line, ARM_ANGLE - lens(h), (k - FRONT_COLS) / YOKE);
    return s * (k === 1 ? edge + 0.1 * smoothstep((line - edge) / 0.6) + 0.02 : lerp(edge, line, k / FRONT_COLS));
  };
  sheet(b, {
    nu: all, nv: ROWS, loose: true, color: (i) => ((s > 0 ? i : all - 1 - i) === 0 ? C.slateDeep : C.slate),
    skip: (i, j) => (s > 0 ? i >= FRONT_COLS : i < YOKE) && j < BODY_ROWS,
    beyond: (i, j) => {
      if (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS)) return undefined;
      const outer = (i > all) === (s > 0);
      return onCoat(rowHeight(j), s * (outer ? ARM_ANGLE + 0.12 : OPEN(rowHeight(j), 1) - 0.08)).calm;
    },
    at: (i, j) => onCoat(rowHeight(j), angle(from(i), j)),
    back: { thickness: 0.006, color: C.lining, hem: C.slateDeep, paint: () => 0.3, only: (i) => (s > 0 ? i < 2 : i >= all - 2) },
  });
}

function back(b: MeshBuilder): void {
  const half = BACK_COLS + YOKE;
  const angle = (i: number, j: number): number => {
    const h = rowHeight(j);
    const line = j <= BODY_ROWS ? ARM_ANGLE : BACK_LINE(h, 1);
    const k = Math.min(i, 2 * half - i);
    const a = k <= YOKE ? lerp(ARM_ANGLE + lens(h), line, k / YOKE) : lerp(line, Math.PI, (k - YOKE) / BACK_COLS);
    return i <= half ? a : -a;
  };
  sheet(b, {
    nu: 2 * half, nv: ROWS, loose: true, color: C.slate,
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS) ? undefined : onCoat(rowHeight(j), (i < 0 ? 1 : -1) * (ARM_ANGLE - 0.12)).calm),
    at: (i, j) => onCoat(rowHeight(j), angle(i, j)),
  });
}

export function coatBody(b: MeshBuilder): void {
  front(b, 1);
  front(b, -1);
  back(b);
  creases(b, coatAt, FOLDS, RADIUS, (h, a) => coatSkin(h, a), C.slate, 0.0018);
  const sewn = (_: Vector3, h: number, a: number): Skin => coatSkin(h, a);
  thread(b, coatAt, [1.075, 1.1, 1.13, 1.16, 1.19, 1.22].map((h) => [h, Math.PI] as const), 0.002, sewn, C.ink, 0.0022);
  for (const s of [1, -1]) {
    // One of the two rows of buttons on each front.
    for (const h of [1.108, 1.16, 1.212]) button(b, seatOn(coatAt, h, s * (OPEN(h, 1) + 0.24), 0.003, coatSkin(h, s * 0.6)), 0.0105);
  }
}
