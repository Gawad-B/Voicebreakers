/**
 * Her coat above the cord: dark red velvet cut from a stage curtain, close over narrow shoulders and worn open. What was the
 * heading of the curtain, its row of small pleats, stands round her neck as a collar.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { CHEST, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';

const OFF = 0.012;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.6;
const HOLE_TOP = 1.166;
export const HOLE_ROWS = 10;
const NECK_ROWS = 4;
/** Below the arm hole; the first ones go on inside the skirt of the coat, under the cord. */
const LOWER = [0.89, 0.915, 0.935, 0.952, 0.97, 0.988, 1.006, 1.026, 1.047, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the front edge, or the middle of the back, to under the arm, and over the shoulder. */
const FRONT_COLS = 7;
const BACK_COLS = 9;
const YOKE = 4;

const FRONT_LINE = curves([[CHEST, 1.53], [1.082, 1.05], [1.097, 0.9], [1.118, 0.82], [1.145, 0.82], [HOLE_TOP, 0.87], [NECKLINE, 1.0]]);
const BACK_LINE = curves([[CHEST, 1.53], [1.082, 2.02], [1.097, 2.16], [1.118, 2.24], [1.145, 2.26], [HOLE_TOP, 2.22], [NECKLINE, 2.2]]);
/** Where it stands open: the angle of either front edge by the height. */
export const OPEN = curves([[0.89, 0.8], [0.93, 0.76], [0.98, 0.68], [1.03, 0.63], [CHEST, 0.6], [1.12, 0.52], [1.18, 0.5], [NECKLINE, 0.56]]);

/** 1 at the edge of the arm hole, 0 from some centimetres away. */
function nearHole(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 1 - smoothstep((Math.hypot(across, up) - 1) / 0.9);
}

/** The coat's calm surface, drawn with the arms hanging. Above the cord the gathered cloth swells. */
export function coat(h: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const behind = smoothstep(-Math.cos(angle) * 1.4 + 0.3);
  return trunk(h, angle, OFF + off + (0.002 + 0.003 * behind) * bell(h - 0.97, 0.018) + 0.002 * nearHole(h, angle), out);
}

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
const RADIUS = 0.11;
/** From the arm holes, and gathered over the cord, longer behind. By the angle toward her left and the height. */
const FOLDS: readonly Fold[] = [
  [1.12, 1.07, 0.76, 1.03, 0.017, 0.003, 0.004], [-1.12, 1.075, -0.74, 1.026, 0.016, 0.003, -0.004], [1.98, 1.066, 2.5, 1.02, 0.02, 0.0035, 0.008], [-1.96, 1.066, -2.55, 1.03, 0.019, 0.0035, -0.008],
  [1.02, 0.942, 0.92, 0.992, 0.013, 0.003, 0.002], [-1.12, 0.942, -1.0, 1.0, 0.014, 0.003, -0.002], [1.62, 0.942, 1.54, 1.01, 0.016, 0.0035, 0.003], [-1.66, 0.942, -1.62, 0.998, 0.015, 0.0035, 0.003],
  [2.18, 0.942, 2.1, 1.0, 0.016, 0.004, -0.003], [-2.2, 0.942, -2.08, 1.012, 0.016, 0.004, 0.003],
];
/** The sides under the arms lie in shade. */
const FLANKS: readonly Fold[] = [[1.78, 0.88, 1.56, 1.12, 0.06], [-1.72, 0.88, -1.56, 1.12, 0.06]];

const axis = new Vector3();

/** A place on the coat as it lies at rest, with its shade and bones. The angle grows toward her left. */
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
  return { p, calm, paint: shade(Math.min(d, NECKLINE - 0.012 - h)), skin: coatSkin(h, angle) };
}

/** Its calm surface at rest, for what is sewn on or lies over it. */
export const coatAt: Surface = (h, a, off = 0) => onCoat(h, Math.atan2(Math.sin(a), Math.cos(a)), off).calm;

/** One front, from its open edge to the arm hole. */
function front(b: MeshBuilder, s: 1 | -1): void {
  const all = FRONT_COLS + YOKE;
  // Columns run toward her left on both sides.
  const from = (i: number): number => (s > 0 ? i : all - i);
  const angle = (k: number, j: number): number => {
    const h = rowHeight(j);
    const line = j <= BODY_ROWS ? ARM_ANGLE : FRONT_LINE(h, 1);
    const edge = OPEN(h, 1);
    if (k > FRONT_COLS) return s * lerp(line, ARM_ANGLE - lens(h), (k - FRONT_COLS) / YOKE);
    return s * (k === 1 ? edge + lerp(0.11, 0.05, smoothstep((h - 1.05) / 0.08)) : lerp(edge, line, k / FRONT_COLS));
  };
  const skip = (i: number, j: number): boolean => (s > 0 ? i >= FRONT_COLS : i < YOKE) && j < BODY_ROWS;
  sheet(b, {
    nu: all, nv: ROWS, loose: true, skip, color: (i) => ((s > 0 ? i : all - 1 - i) === 0 ? C.redDeep : C.red),
    beyond: (i, j) => {
      if (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS)) return undefined;
      const outer = (i > all) === (s > 0);
      return onCoat(rowHeight(j), s * (outer ? ARM_ANGLE + 0.12 : OPEN(rowHeight(j), 1) - 0.08)).calm;
    },
    at: (i, j) => onCoat(rowHeight(j), angle(from(i), j)),
    back: { thickness: 0.005, color: C.lining, hem: C.redDeep, paint: () => 0.3, only: (i) => (s > 0 ? i < 2 : i >= all - 2) },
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
    nu: 2 * half, nv: ROWS, loose: true, color: C.red,
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS) ? undefined : onCoat(rowHeight(j), (i < 0 ? 1 : -1) * (ARM_ANGLE - 0.12)).calm),
    at: (i, j) => onCoat(rowHeight(j), angle(i, j)),
  });
}

/** The pleated heading: it leans away from her neck, and toward the front it stays lower and its pleats run out.
 * Its edge goes with her neck, as the roll of the top inside it does. */
function heading(b: MeshBuilder): void {
  const cols = 44;
  const rows = [0, 0.3, 0.7, 0.9, 1] as const;
  const first = 0.62;
  const at = (i: number, t: number, wave: number): Vector3 => {
    const a = lerp(first, Math.PI * 2 - first, i / cols);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const ahead = smoothstep((c + 0.4) / 1.3);
    const foot = coatAt(NECKLINE, a, -0.001);
    const high = lerp(0.02, 0.012, ahead);
    const out = Math.sqrt(t) * lerp(0.0155, 0.014, ahead) + wave * (0.0012 + 0.0032 * t) * (1 - 0.9 * smoothstep((c + 0.6) / 0.9)) * (i % 2 ? 1 : -1);
    return foot.set(foot.x + s * out, foot.y + high * t - (t === 0 ? 0.004 : 0), foot.z + c * out);
  };
  sheet(b, {
    nu: cols, nv: rows.length - 1, loose: true, color: (_, j) => (j === rows.length - 2 ? C.gold : C.red),
    at: (i, j) => ({ p: at(i, rows[j]!, 1), calm: at(i, rows[j]!, 0), paint: j === 0 ? 0.2 : i % 2 ? 1 : 0.55, skin: [B.spine3, B.neck, 0.65 * smoothstep(rows[j]! / 0.8)] }),
    back: { thickness: 0.004, color: C.lining, hem: C.redDeep, paint: () => 0.3, only: (_, j) => j > 0 },
  });
}

export function coatBody(b: MeshBuilder): void {
  front(b, 1);
  front(b, -1);
  back(b);
  heading(b);
  creases(b, coatAt, FOLDS, RADIUS, (h, a) => coatSkin(h, a), C.red, 0.0018);
  // The seam down the back, and over each shoulder.
  thread(b, coatAt, Array.from({ length: 12 }, (_, k) => [lerp(NECKLINE - 0.012, 1.07, k / 11), Math.PI] as const), 0.0017, (_, h, a) => coatSkin(h, a), C.ink, 0.0022);
  for (const s of [1, -1]) {
    thread(b, coatAt, Array.from({ length: 6 }, (_, k) => [lerp(HOLE_TOP + 0.008, NECKLINE - 0.01, k / 5), s * 1.62] as const), 0.0017, (_, h, a) => coatSkin(h, a), C.ink, 0.0022);
  }
}
