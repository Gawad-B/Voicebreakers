/** Their tailcoat above the waist: bottle-green velvet, short in front and open over the waistcoat, with a hole for each sleeve and broad dark lapels. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { CHEST, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';
import { button } from './figureKit';

const OFF = 0.0145;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.5;
const HOLE_TOP = 1.336;
export const HOLE_ROWS = 10;
const NECK_ROWS = 4;
/** Below the arm hole, from the hem that ends just under the waist strap. */
const LOWER = [1.0, 1.022, 1.045, 1.068, 1.09, 1.112, 1.135, 1.158, 1.18, 1.203, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the front edge, or the middle of the back, to under the arm, and over the shoulder. */
const FRONT_COLS = 8;
const BACK_COLS = 9;
const YOKE = 4;

const FRONT_LINE = curves([[CHEST, 1.53], [1.242, 1.1], [1.259, 0.98], [1.281, 0.92], [1.31, 0.9], [HOLE_TOP, 0.92], [NECKLINE, 1.05]]);
const BACK_LINE = curves([[CHEST, 1.53], [1.242, 1.98], [1.259, 2.1], [1.281, 2.18], [1.31, 2.22], [HOLE_TOP, 2.2], [NECKLINE, 2.15]]);
/** Where it stands open: the angle of either front edge by the height. */
export const OPEN = curves([[0.99, 0.74], [1.03, 0.66], [1.08, 0.58], [1.14, 0.55], [CHEST, 0.58], [1.3, 0.64], [NECKLINE, 0.74]]);

/** 1 at the edge of the arm hole, 0 from some centimetres away. */
function nearHole(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 1 - smoothstep((Math.hypot(across, up) - 1) / 0.5);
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
const RADIUS = 0.18;
/** Few and long: pulled from under the arm toward the waist strap. By the angle toward their left and the height. */
const FOLDS: readonly Fold[] = [
  [1.35, 1.2, 0.85, 1.07, 0.02, 0.003, 0.008], [-1.35, 1.195, -0.8, 1.075, 0.02, 0.003, -0.008],
  [1.85, 1.2, 2.5, 1.075, 0.024, 0.003, 0.012], [-1.85, 1.205, -2.45, 1.07, 0.024, 0.003, -0.012],
];
/** Where the straps of the harness press the cloth in, and the shade they throw below and beside them. */
const STRAPS: readonly Fold[] = [1, -1].flatMap((s): Fold[] => [[s * 0.87, 1.34, s * 0.87, 1.16, 0.044, 0.003], [s * 0.95, 1.15, s * 2.1, 1.07, 0.044, 0.003]]);
const UNDER_STRAPS: readonly Fold[] = [1, -1].flatMap((s): Fold[] => [[s * 0.95 - 0.06, 1.3, s * 0.95 - 0.06, 1.15, 0.05], [s * 0.95, 1.133, s * 2.1, 1.055, 0.04]]);
/** The sides under the arms lie in shade. */
const FLANKS: readonly Fold[] = [[1.85, 0.93, 1.58, 1.27, 0.09], [-1.76, 0.93, -1.58, 1.27, 0.09]];

const axis = new Vector3();

/** A place on the coat as it lies at rest, with its shade and bones. The angle grows toward their left. */
function onCoat(h: number, angle: number, off = 0): Required<Dot> {
  const calm = coat(h, angle, off);
  const { d } = folded(FLANKS, angle, h, RADIUS);
  const press = folded(FOLDS, angle, h, RADIUS).press + folded(STRAPS, angle, h, RADIUS).press + 0.004 * bell(h - 1.045, 0.016);
  const p = calm.clone().addScaledVector(axis.set(0, calm.y, 0).sub(calm).normalize(), press);
  const share = 0.5 * nearHole(h, angle);
  if (share >= 0.01) {
    const s = angle > 0 ? 1 : -1;
    for (const q of [calm, p]) {
      unhang(q.setX(q.x * s), share);
      q.x *= s;
    }
  }
  return { p, calm, paint: shade(Math.min(d, folded(UNDER_STRAPS, angle, h, RADIUS).d + 0.006)), skin: coatSkin(h, angle) };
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
    return s * (k === 1 ? edge + 0.1 * smoothstep((line - edge) / 0.6) + 0.012 : lerp(edge, line, k / FRONT_COLS));
  };
  sheet(b, {
    nu: all, nv: ROWS, loose: true, color: (i) => ((s > 0 ? i : all - 1 - i) === 0 ? C.velvetDeep : C.velvet),
    skip: (i, j) => (s > 0 ? i >= FRONT_COLS : i < YOKE) && j < BODY_ROWS,
    beyond: (i, j) => {
      if (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS)) return undefined;
      const outer = (i > all) === (s > 0);
      return onCoat(rowHeight(j), s * (outer ? ARM_ANGLE + 0.12 : OPEN(rowHeight(j), 1) - 0.08)).calm;
    },
    at: (i, j) => onCoat(rowHeight(j), angle(from(i), j)),
    back: { thickness: 0.006, color: C.lining, hem: C.velvetDeep, paint: () => 0.3, only: (i, j) => j < 1 || (s > 0 ? i < 2 : i >= all - 2) },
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
    nu: 2 * half, nv: ROWS, loose: true, color: C.velvet,
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS) ? undefined : onCoat(rowHeight(j), (i < 0 ? 1 : -1) * (ARM_ANGLE - 0.12)).calm),
    at: (i, j) => onCoat(rowHeight(j), angle(i, j)),
  });
}

/** How broad a lapel is by the height, as an angle: from nothing at the first button to its peak, with the notch over it. */
const LAPEL = curves([[1.075, 0.02], [1.11, 0.13], [1.16, 0.27], [1.21, 0.4], [1.25, 0.5], [1.262, 0.45], [1.274, 0.28], [1.29, 0.29], [1.34, 0.3], [NECKLINE, 0.34]]);
const LAPEL_ROWS = [1.075, 1.11, 1.145, 1.18, 1.215, 1.25, 1.262, 1.274, 1.3, 1.33, 1.36, 1.39, NECKLINE] as const;

function lapel(b: MeshBuilder, s: 1 | -1): void {
  const [cols, rows] = [4, LAPEL_ROWS.length - 1];
  const at = (u: number, h: number): Vector3 => {
    // Turned over at the front edge in a soft roll, it lies down toward its own.
    const off = 0.004 + 0.0045 * Math.sin(Math.PI * clamp01(u * 0.8 + 0.12)) * smoothstep((h - 1.07) / 0.06);
    return coatAt(h, s * (OPEN(h, 1) - 0.012 + LAPEL(h, 1) * u), off);
  };
  sheet(b, {
    nu: cols, nv: rows, loose: true, flip: s < 0, color: C.velvetDeep,
    at: (i, j) => {
      const [u, h] = [i / cols, LAPEL_ROWS[j]!];
      return { p: at(u, h), skin: coatSkin(h, s * (OPEN(h, 1) + LAPEL(h, 1) * u)) };
    },
    back: { thickness: 0.004, color: C.velvetDeep, only: () => false },
  });
}

/** The coat's collar round the back of the neck, from lapel to lapel: up from the neckline, over, and down on the outside. */
function collar(b: MeshBuilder): void {
  const cols = 22;
  const across = [[NECKLINE, -0.001, 0], [NECKLINE, 0.003, 0.014], [NECKLINE, 0.01, 0.015], [1.41, 0.014, 0], [1.385, 0.0125, 0], [1.366, 0.009, 0], [1.364, 0.001, 0]] as const;
  sheet(b, {
    nu: cols, nv: across.length - 1, loose: true, flip: true, color: C.velvetDeep,
    at: (i, j) => {
      const a = lerp(0.98, Math.PI * 2 - 0.98, i / cols);
      const [h, off, up] = across[j]!;
      const p = coatAt(h, a, off);
      p.y += up * smoothstep(Math.min(i, cols - i) / 3);
      return { p, paint: j < 1 ? 0.2 : 1, skin: coatSkin(h, wrapAngle(a)) };
    },
  });
}

export function coatBody(b: MeshBuilder): void {
  front(b, 1);
  front(b, -1);
  back(b);
  lapel(b, 1);
  lapel(b, -1);
  collar(b);
  creases(b, coatAt, FOLDS, RADIUS, (h, a) => coatSkin(h, a), C.velvet, 0.0018);
  const sewn = (_: Vector3, h: number, a: number): Skin => coatSkin(h, a);
  thread(b, coatAt, [1.0, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3].map((h) => [h, Math.PI] as const), 0.002, sewn, C.ink, 0.0022);
  for (const s of [1, -1]) {
    for (const h of [1.015, 1.085]) button(b, seatOn(coatAt, h, s * (OPEN(h, 1) + 0.13), 0.003, coatSkin(h, s * 0.7)), 0.0105);
  }
}
