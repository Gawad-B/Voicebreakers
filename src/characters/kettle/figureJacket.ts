/**
 * Her short padded jacket: broad quilted panels with drawn seams, one red stripe all round, open in front. It is cut with a
 * hole for each arm that the sleeve is set into point by point.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep, wrapAngle } from '../../core/math';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { CHEST, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';

/** Where the jacket stands off the skin: a finger of padding. */
const OFF = 0.0135;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.66;
const HOLE_TOP = 1.296;
/** The binding along every edge. */
export const BINDING = 0.008;
/** The red stripe, from and to: on the arms it runs on at the same height when they hang. */
const STRIPE = [1.117, 1.157] as const;
/** The seams of the quilting, all round. The stripe's edges are seams as well. */
const SEAMS = [1.08, 1.1961, 1.2506] as const;

export const HOLE_ROWS = 12;
const NECK_ROWS = 5;
/** Heights of the rows below the arm hole; the first two hang on the hem. */
const LOWER = [1.045, 1.045 + BINDING, 1.066, 1.08, 1.093, 1.105, STRIPE[0], 1.13, 1.144, STRIPE[1], 1.172, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the front edge to under the arm, over the shoulder, and from there to the middle of the back. */
const FRONT = 11;
const YOKE = 4;
const BACK = 10;

/** How far the front edges stand from the middle, by height. */
const EDGE = curves([[1.04, 0.054], [1.08, 0.05], [1.13, 0.052], [1.187, 0.05]]);
/** The angle of the front edge and of the lines that lead round the arm hole, above the chest. */
const EDGE_ANGLE = curves([[CHEST, 0], [1.236, 0.05], [1.296, 0.2], [NECKLINE, 0.5]]);
const FRONT_LINE = curves([[CHEST, 1.53], [1.204, 0.99], [1.221, 0.84], [1.242, 0.76], [1.27, 0.76], [HOLE_TOP, 0.82], [NECKLINE, 1.0]]);
const BACK_LINE = curves([[CHEST, 1.53], [1.204, 2.08], [1.221, 2.22], [1.242, 2.3], [1.27, 2.32], [HOLE_TOP, 2.28], [NECKLINE, 2.2]]);

/** The front edge as an angle from the front. */
export function edgeAngle(h: number): number {
  const y = Math.min(h, CHEST);
  const wide = trunk(y, Math.PI / 2, OFF).x;
  const plain = Math.asin(clamp01(EDGE(y, 1) / wide) ** 1.15);
  return plain + (h > CHEST ? EDGE_ANGLE(h, 1) : 0);
}

const hanging = new Vector3();

/** The jacket's calm surface. Below the bust it hangs from it, too stiff to cling to the waist. */
export function jacket(h: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  trunk(h, angle, OFF + off, out);
  if (h < 1.12) {
    const c = Math.cos(angle);
    trunk(1.12, angle, OFF + off, hanging);
    const k = (c > 0 ? lerp(0.55, 0.62, c) : lerp(0.55, 0.42, -c)) * smoothstep((1.125 - h) / 0.05);
    out.x = lerp(out.x, hanging.x * 0.985, k);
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
  if (share < 0.01) return trunkSkin(h < 1.1 ? lerp(1.1, h, 0.55) : Math.min(h, 1.26));
  return [B.spine3, angle > 0 ? B.upperArmL : B.upperArmR, share];
}

/** Half the hole's width as an angle. */
const lens = (h: number): number => {
  const k = (2 * h - CHEST - HOLE_TOP) / (HOLE_TOP - CHEST);
  return HOLE * Math.sqrt(Math.max(0, 1 - k * k));
};

/** The hem runs nearly level, a little lower at the front corners and higher behind. */
const hemLift = (angle: number): number => 0.004 - 0.008 * Math.max(0, Math.cos(angle)) + 0.008 * bell(Math.PI - Math.abs(angle), 0.8);

function rowHeight(j: number, angle: number): number {
  if (j <= BODY_ROWS) return LOWER[j]! + (j < 3 ? hemLift(angle) * (j === 2 ? 0.5 : 1) : 0);
  if (j <= BODY_ROWS + HOLE_ROWS) return lerp(CHEST, HOLE_TOP, (j - BODY_ROWS) / HOLE_ROWS);
  return lerp(HOLE_TOP, NECKLINE, (j - BODY_ROWS - HOLE_ROWS) / NECK_ROWS);
}

/** Drawn in along the seams: broad and soft, so that the panels between them swell. */
function quilted(h: number): number {
  let press = 0;
  for (const seam of [...SEAMS, ...STRIPE]) press = Math.max(press, bell(h - seam, 0.009));
  return press * 0.0048;
}

/** Turns angles on the jacket into metres. */
const RADIUS = 0.13;
/** The sides under the arms lie in shade, wider toward the hem. By the angle toward her left and the height. */
const SIDES: readonly Fold[] = [[1.68, 1.02, 1.54, 1.23, 0.075], [-1.62, 1.02, -1.54, 1.23, 0.075]];
/** Pulled from the arm hole across the breast and the back, and up from the hem; all clear of the stripe. */
const FOLDS: readonly Fold[] = [
  [1.24, 1.186, 0.62, 1.164, 0.017, 0.002, 0.005], [-1.26, 1.188, -0.6, 1.166, 0.017, 0.002, -0.005],
  [1.0, 1.052, 0.8, 1.106, 0.013, 0.002, 0.003], [-0.96, 1.052, -0.82, 1.102, 0.012, 0.002, -0.003],
  [1.98, 1.19, 2.72, 1.165, 0.018, 0.002, 0.006], [-1.98, 1.19, -2.66, 1.162, 0.018, 0.002, -0.006],
  [2.1, 1.054, 2.32, 1.108, 0.014, 0.002, -0.003], [-2.06, 1.054, -2.3, 1.106, 0.014, 0.002, 0.003],
];

const middle = new Vector3();

/** A place on the jacket as it lies at rest, `off` metres out, with its shade and bones. The angle grows toward her left. */
export function onJacket(h: number, angle: number, off = 0): Required<Dot> {
  const at = jacket(h, angle, off);
  const { d } = folded(SIDES, angle, h, RADIUS);
  const { press } = folded(FOLDS, angle, h, RADIUS);
  // Under the collar all round.
  const collar = NECKLINE - 0.03 - h;
  const skin = jacketSkin(h, angle);
  const p = at.clone().addScaledVector(middle.set(0, at.y, 0).sub(at).normalize(), press + quilted(h));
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
const striped = (j: number): boolean => j < BODY_ROWS && LOWER[j]! >= STRIPE[0] && LOWER[j]! < STRIPE[1];
const tone = (j: number): number => (j === 0 ? C.redDeep : striped(j) ? C.red : C.cream);

/** The point of the arm hole number `k` of `2 * HOLE_ROWS`, from the armpit up the front and down behind, with the arm hanging. */
export function holePoint(k: number): Vector3 {
  const front = k <= HOLE_ROWS;
  const h = lerp(CHEST, HOLE_TOP, (front ? k : 2 * HOLE_ROWS - k) / HOLE_ROWS);
  return jacket(h, ARM_ANGLE + (front ? -1 : 1) * lens(h));
}

const LINING = 0.006;

function frontPanel(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const angle = (i: number, j: number): number => {
    const h = rowHeight(j, 0.6);
    const edge = edgeAngle(h);
    const line = j <= BODY_ROWS ? ARM_ANGLE : FRONT_LINE(h, 1);
    // The first column is the binding, equally wide all along.
    const bound = edge + BINDING / (h > CHEST ? 0.115 : 0.135);
    if (i <= FRONT) return i === 0 ? edge : lerp(bound, line, (i - 1) / (FRONT - 1));
    return lerp(line, ARM_ANGLE - lens(h), (i - FRONT) / YOKE);
  };
  sheet(b, {
    nu: FRONT + YOKE, nv: ROWS, flip: s < 0, loose: true,
    color: (i, j) => (i === 0 ? C.redDeep : tone(j)),
    skip: (i, j) => i >= FRONT && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS ? undefined : i > FRONT + YOKE && (j <= BODY_ROWS || j >= BODY_ROWS + HOLE_ROWS)
      ? row(j, s * (ARM_ANGLE + 0.12)).calm : undefined),
    at: (i, j) => row(j, s * angle(i, j)),
    back: { thickness: LINING, color: C.top, hem: C.redDeep, paint: () => 0.2, only: (i, j) => i < 2 || (j < 2 && i < FRONT) },
  });
}

function backPanel(b: MeshBuilder): void {
  const half = BACK + YOKE;
  const angle = (i: number, j: number): number => {
    const k = Math.min(i, 2 * half - i);
    const h = rowHeight(j, 2.2);
    const line = j <= BODY_ROWS ? ARM_ANGLE : BACK_LINE(h, 1);
    const own = k <= YOKE ? lerp(ARM_ANGLE + lens(h), line, k / YOKE) : lerp(line, Math.PI, (k - YOKE) / BACK);
    return i <= half ? own : 2 * Math.PI - own;
  };
  const signed = (a: number): number => (a > Math.PI ? a - 2 * Math.PI : a);
  sheet(b, {
    nu: 2 * half, nv: ROWS, loose: true,
    color: (_, j) => tone(j),
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS) ? undefined
      : row(j, (i < 0 ? 1 : -1) * (ARM_ANGLE - 0.12)).calm),
    at: (i, j) => row(j, signed(angle(i, j))),
    back: { thickness: LINING, color: C.top, hem: C.redDeep, paint: () => 0.2, only: (i, j) => j < 2 && i >= YOKE && i < 2 * half - YOKE },
  });
}

/** Of a line at one height, what the arm holes leave: a few stretches of angles. */
function stretches(h: number): (readonly [from: number, to: number])[] {
  const edge = edgeAngle(h) + 0.075;
  if (h <= CHEST) return [[edge, Math.PI * 2 - edge]];
  const [front, back] = [ARM_ANGLE - lens(h) - 0.03, ARM_ANGLE + lens(h) + 0.03];
  return [[edge, front], [back, Math.PI * 2 - back], [Math.PI * 2 - front, Math.PI * 2 - edge]];
}

/** Steps between two points of a seam in which folds are looked for. */
const FINE = 8;

function seams(b: MeshBuilder): void {
  const crossed = (h: number, a: number): boolean => folded(FOLDS, wrapAngle(a), h, RADIUS).d < 0.002;
  // In the furrow of the quilting, but over a fold that crosses it.
  const on = (h: number, a: number, off = 0): Vector3 => onJacket(h, wrapAngle(a), off)[crossed(h, a) ? 'calm' : 'p'];
  for (const h of [...SEAMS, ...STRIPE]) {
    for (const [from, to] of stretches(h)) {
      const count = Math.max(4, Math.round((to - from) / 0.17));
      const line: (readonly [number, number])[] = [];
      for (let k = 0; k <= count * FINE; k++) {
        const a = (t: number): number => lerp(from, to, t / (count * FINE));
        // Points are added where it climbs a fold and where it comes down.
        const edge = crossed(h, a(k)) && !(crossed(h, a(k - 1)) && crossed(h, a(k + 1)));
        if (k % FINE === 0 || edge) line.push([h, a(k)]);
      }
      thread(b, on, line, 0.0022, (_, y, a) => jacketSkin(y, wrapAngle(a)), C.ink, 0.0032);
    }
  }
}

export function jacketBody(b: MeshBuilder): void {
  frontPanel(b, 'L');
  frontPanel(b, 'R');
  backPanel(b);
  creases(b, (h, a, off = 0) => onJacket(h, wrapAngle(a), off).calm, FOLDS, RADIUS, (h, a) => jacketSkin(h, wrapAngle(a)), C.cream);
  seams(b);
}
