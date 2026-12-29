/**
 * Her saffron jacket: short, without sleeves, close to the ribs. It closes aslant from the collar to her left ribs, where
 * three wooden toggles hold it, and shows the white of the undershirt in its arm holes.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { squared } from '../kettle/figureForm';
import { fine } from '../kettle/figureFittings';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { piping } from '../voss/clockwork';
import type { Knot, Seat } from '../voss/clockwork';
import { lathe, normalOf, spot, sweep } from '../voss/clockworkKit';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { CHEST, NECKLINE, trunk, trunkSkin, unhang } from './figureForm';
import { band } from './figureKit';

const OFF = 0.0085;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.6;
const HOLE_TOP = 1.27;
/** How much of the upper arm's turn the edge of the arm hole goes along with. */
const SHARE = 0.32;

const HEM = 1.024;
const HOLE_ROWS = 10;
const NECK_ROWS = 4;
/** Heights of the rows below the arm hole; the first is the hem's turned edge. */
const LOWER = [HEM, HEM + 0.0075, 1.043, 1.056, 1.07, 1.084, 1.098, 1.112, 1.126, 1.139, 1.151, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the middle to under the arm, and over the shoulder. */
const HALF = 10;
const YOKE = 4;
const FULL = HALF + YOKE;

/** The lines that lead round the arm hole, above the chest, in front and behind. */
const FRONT_LINE = curves([[CHEST, 1.53], [1.18, 1.05], [1.197, 0.9], [1.218, 0.82], [1.246, 0.82], [HOLE_TOP, 0.87], [NECKLINE, 1.0]]);
const BACK_LINE = curves([[CHEST, 1.53], [1.18, 2.02], [1.197, 2.16], [1.218, 2.24], [1.246, 2.26], [HOLE_TOP, 2.22], [NECKLINE, 2.2]]);

/** The jacket's calm surface, drawn with the arms hanging. At the hem it stands off the sash. */
function jacket(h: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  return trunk(h, angle, OFF + off + 0.0075 * smoothstep((1.06 - h) / 0.034) + 0.002 * nearHole(h, angle), out);
}

/** 1 at the edge of the arm hole, 0 from about six centimetres away. */
function nearHole(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 1 - smoothstep((Math.hypot(across, up) - 1) / 0.9);
}

function jacketSkin(h: number, angle: number): Skin {
  const share = SHARE * nearHole(h, angle);
  return share < 0.01 ? trunkSkin(Math.min(h, 1.24)) : [B.spine3, angle > 0 ? B.upperArmL : B.upperArmR, share];
}

/** Half the hole's width as an angle. */
const lens = (h: number): number => {
  const k = (2 * h - CHEST - HOLE_TOP) / (HOLE_TOP - CHEST);
  return HOLE * Math.sqrt(Math.max(0, 1 - k * k));
};

/** The hem dips a little in front and rises over the hips. */
const hemLift = (angle: number): number => 0.004 - 0.009 * Math.max(0, Math.cos(angle)) ** 3;

function rowHeight(j: number, angle: number): number {
  if (j <= BODY_ROWS) return LOWER[j]! + (j < 3 ? hemLift(angle) * (j === 2 ? 0.5 : 1) : 0);
  if (j <= BODY_ROWS + HOLE_ROWS) return lerp(CHEST, HOLE_TOP, (j - BODY_ROWS) / HOLE_ROWS);
  return lerp(HOLE_TOP, NECKLINE, (j - BODY_ROWS - HOLE_ROWS) / NECK_ROWS);
}

/** Turns angles on the jacket into metres. */
const RADIUS = 0.12;
/** The sides under the arms lie in shade, wider toward the hem. By the angle toward her left and the height. */
const FLANKS: readonly Fold[] = [[1.72, 1.0, 1.56, 1.2, 0.07], [-1.66, 1.0, -1.56, 1.2, 0.07]];
/** Pulled by the toggles across the waist, under the bust, from the arm holes, and up from the hem. */
const FOLDS: readonly Fold[] = [
  [0.62, 1.076, -0.6, 1.044, 0.018, 0.003, 0.006], [0.52, 1.1, -0.36, 1.083, 0.014, 0.0025, 0.004], [-1.08, 1.098, -0.42, 1.082, 0.017, 0.0025, -0.005],
  [-1.22, 1.156, -0.72, 1.138, 0.015, 0.002, -0.004], [0.24, 1.19, -0.3, 1.158, 0.013, 0.002, 0.005], [1.2, 1.075, 1.34, 1.13, 0.013, 0.0025, 0.004],
  [2.0, 1.156, 2.66, 1.128, 0.017, 0.0025, 0.006], [-2.0, 1.156, -2.6, 1.125, 0.017, 0.0025, -0.006],
  [2.62, 1.036, 2.3, 1.092, 0.016, 0.003, -0.004], [-2.5, 1.036, -2.24, 1.088, 0.016, 0.003, 0.004],
];

const middle = new Vector3();

/** A place on the jacket as it lies at rest, `off` metres out, with its shade and bones. The angle grows toward her left. */
function onJacket(h: number, angle: number, off = 0): Required<Dot> {
  const at = jacket(h, angle, off);
  const { d } = folded(FLANKS, angle, h, RADIUS);
  const { press } = folded(FOLDS, angle, h, RADIUS);
  const collar = NECKLINE - 0.022 - h;
  const p = at.clone().addScaledVector(middle.set(0, at.y, 0).sub(at).normalize(), press);
  for (const q of [at, p]) settled(q, h, angle);
  return { p, calm: at, paint: shade(Math.min(d, collar)), skin: jacketSkin(h, angle) };
}

/** Takes a point drawn with the arm hanging to where it lies at rest. */
function settled(q: Vector3, h: number, angle: number): Vector3 {
  const share = SHARE * nearHole(h, angle);
  if (share < 0.01) return q;
  const s = angle > 0 ? 1 : -1;
  unhang(q.setX(q.x * s), share);
  return q.setX(q.x * s);
}

/** Pressed into its folds, for what is sewn on. */
const jacketAt: Surface = (h, a, off = 0) => onJacket(h, wrapAngle(a), off).p;
const calmAt: Surface = (h, a, off = 0) => onJacket(h, wrapAngle(a), off).calm;
const skinAt = (h: number, a: number): Skin => jacketSkin(h, wrapAngle(a));

const row = (j: number, angle: number): Dot => onJacket(rowHeight(j, angle), angle);
const tone = (j: number): number => (j === 0 ? C.saffronDeep : C.saffron);

/** The front or the back, from arm hole to arm hole. */
function panel(b: MeshBuilder, front: boolean): void {
  const angle = (i: number, j: number): number => {
    const k = Math.abs(i - FULL);
    const side = Math.sign(i - FULL);
    const h = rowHeight(j, front ? 0.6 : 2.4);
    const line = j <= BODY_ROWS ? ARM_ANGLE : (front ? FRONT_LINE : BACK_LINE)(h, 1);
    const zero = front ? 0 : Math.PI;
    const edge = ARM_ANGLE + (front ? -1 : 1) * lens(h);
    const a = k <= HALF ? lerp(zero, line, k / HALF) : lerp(line, edge, (k - HALF) / YOKE);
    return front ? side * a : wrapAngle(side * (Math.PI - a) + Math.PI);
  };
  const outside = (i: number): boolean => i < YOKE || i >= 2 * FULL - YOKE;
  sheet(b, {
    nu: 2 * FULL, nv: ROWS, loose: true, color: (_, j) => tone(j),
    skip: (i, j) => outside(i) && j < BODY_ROWS,
    beyond: (i, j) => {
      if (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS)) return undefined;
      const s = (i < 0 ? -1 : 1) * (front ? 1 : -1);
      return row(j, s * (ARM_ANGLE + (front ? 0.12 : -0.12))).calm;
    },
    at: (i, j) => row(j, angle(i, j)),
    back: { thickness: 0.0045, color: C.inner, hem: C.saffronDeep, paint: () => 0.2, only: (i, j) => j < 2 && !outside(i) },
  });
}

/** Point number `k` of `2 * HOLE_ROWS` round the arm hole on her left, from the armpit up the front and down behind. */
function holeAt(k: number): readonly [h: number, a: number] {
  // Closer together where the hole turns.
  const t = k / HOLE_ROWS;
  const h = lerp(CHEST, HOLE_TOP, (1 - Math.cos(Math.PI * t)) / 2);
  return [h, ARM_ANGLE + (k <= HOLE_ROWS ? -1 : 1) * lens(h)];
}

/** The undershirt in an arm hole: a white edge that stands out from under the saffron, and its cloth going in, in the shade. */
function armHole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const n = 2 * HOLE_ROWS;
  // Toward the middle of the hole and out along the arm, by the share of the way to its middle and metres.
  const steps = [[0.0, -0.003], [0.02, 0.0025], [0.075, 0.0032], [0.1, -0.001], [0.12, -0.012], [0.2, -0.014]] as const;
  const heart = new Vector3();
  for (let k = 0; k < n; k++) heart.add(jacket(...holeAt(k)));
  heart.multiplyScalar(1 / n);
  const out = new Vector3(Math.cos(0.8), -Math.sin(0.8), 0);
  sheet(b, {
    nu: n, nv: steps.length - 1, closed: true, flip: s < 0, color: C.inner,
    at: (i, j) => {
      const [h, a] = holeAt(i);
      const [inward, forth] = steps[j]!;
      const p = settled(jacket(h, a).lerp(heart, inward).addScaledVector(out, forth), h, a);
      return { p: p.setX(p.x * s), skin: jacketSkin(h, s * a), paint: j > 2 ? 0.15 : 1 };
    },
  });
  const cord = Array.from({ length: n + 1 }, (_, k): Knot => {
    const [h, a] = holeAt(k % n);
    const { calm } = onJacket(h, s * a, 0.0012);
    return { p: calm, skin: jacketSkin(h, s * a) };
  });
  piping(b, cord, 0.0036, C.saffronDeep);
}

/** The edge of the upper front, by height: from the collar aslant to her left ribs, then down to the hem. */
const CLOSE = curves([[HEM, 0.98], [1.06, 0.93], [1.1, 0.78], [CHEST, 0.5], [1.215, 0.31], [1.27, 0.2], [1.32, 0.13], [NECKLINE, 0.08]]);
/** Where the toggles sit. */
const TOGGLES = [1.222, 1.15, 1.082] as const;

const crossed: Surface = (h, a, off = 0) => (folded(FOLDS, a, h, RADIUS).d < 0.003 ? calmAt : jacketAt)(h, a, off);

/** The upper front's edge as a turned band with its cord, and the shade it throws on the front under it. */
function closing(b: MeshBuilder): void {
  const from = HEM + 0.004 + hemLift(0.98);
  const way = Array.from({ length: 18 }, (_, k) => {
    const h = lerp(NECKLINE - 0.002, from, k / 17);
    return [h, CLOSE(h, 1)] as const;
  });
  const skin = (h: number, a: number): Skin => skinAt(h, a);
  band(b, calmAt, way, { across: [[0, 0.0045, C.saffron], [0.008, 0.0048, C.saffron], [0.02, 0.0036, C.saffron], [0.031, 0.0006, C.saffron]], skin, thick: 0.004 });
  band(b, crossed, way, { across: [[-0.0085, 0.0021, C.saffron], [0.001, 0.0021, C.saffron]], skin, paint: () => 0.2 });
  piping(b, way.map(([h, a]) => ({ p: calmAt(h, a, 0.0036), skin: skin(h, a) })), 0.0031, C.saffronDeep);
}

/** A place on a seat that follows the round of her ribs under it. */
const laid = (s: Seat, n: Vector3, x: number, y: number, off: number): Vector3 => spot(s, n, x, y, off - (x * x) / 0.19);

/** A wooden peg across the edge, held by a loop of ink-blue cord from either side. */
function toggle(b: MeshBuilder, h: number): void {
  const a = CLOSE(h, 1);
  const [up, down] = [calmAt(h + 0.012, CLOSE(h + 0.012, 1)), calmAt(h - 0.012, CLOSE(h - 0.012, 1))];
  const level = seatOn(calmAt, h, a, 0, skinAt(h, a));
  const way = up.sub(down).normalize();
  // Square to the edge.
  const seat = seatOn(calmAt, h, a, 0, skinAt(h, a), -Math.atan2(way.dot(level.u), way.dot(level.w)));
  const n = normalOf(seat);
  const cord = (line: readonly (readonly [number, number, number])[]): void =>
    piping(b, line.map(([x, y, off]) => ({ p: laid(seat, n, x, y, off), skin: seat.skin })), 0.0017, C.tie);
  for (const s of [1, -1]) {
    cord([[s * 0.036, 0.0024, 0.0052], [s * 0.024, 0.006, 0.008], [s * 0.009, 0.0078, 0.012], [-s * 0.0005, 0.003, 0.0188], [-s * 0.0005, -0.003, 0.0188], [s * 0.009, -0.0078, 0.012], [s * 0.024, -0.006, 0.008], [s * 0.036, -0.0024, 0.0052]]);
    const foot: Seat = { ...seat, at: laid(seat, n, s * 0.038, 0, 0.004) };
    fine(b, 0.5, () => lathe(b, foot, [[0.0058, -0.003], [0.0058, 0.002], [0.004, 0.0036], [0, 0.004]], 9, C.tie, seat.skin));
  }
  const rings = [[-0.0245, 0.0025], [-0.022, 0.0056], [-0.012, 0.0072], [-0.0035, 0.0056], [0.0035, 0.0056], [0.012, 0.0072], [0.022, 0.0056], [0.0245, 0.0025]].map(([x, r]) =>
    Array.from({ length: 6 }, (_, k) => {
      const t = (k * Math.PI) / 3;
      return laid(seat, n, x!, squared(Math.cos(t), 2) * r!, 0.0122 + Math.sin(t) * r!);
    }));
  fine(b, 0.35, () => sweep(b, rings, { color: () => C.toggle, skin: () => seat.skin, round: true }));
}

function seams(b: MeshBuilder): void {
  // Down the middle of the back, and on each side from the arm hole to the hem.
  thread(b, crossed, Array.from({ length: 15 }, (_, k) => [lerp(NECKLINE - 0.012, HEM + 0.009, k / 14), Math.PI] as const), 0.0015, (_, h, a) => skinAt(h, a), C.ink, 0.0024);
  const side = curves([[HEM, 2.34], [1.07, 2.3], [1.13, 2.24], [1.19, 2.16], [1.215, 2.12]]);
  for (const s of [1, -1]) {
    const line = Array.from({ length: 13 }, (_, k) => {
      const h = lerp(1.2, HEM + 0.009, k / 12);
      return [h, s * side(h, 1)] as const;
    });
    thread(b, crossed, line, 0.0015, (_, h, a) => skinAt(h, a), C.ink, 0.0024);
  }
  // The shoulder seam from the arm hole to the collar.
  for (const s of [1, -1]) {
    thread(b, calmAt, Array.from({ length: 6 }, (_, k) => [lerp(HOLE_TOP + 0.006, NECKLINE - 0.01, k / 5), s * 1.62] as const), 0.0015, (_, h, a) => skinAt(h, a), C.ink, 0.0018);
  }
}

export function jacketBody(b: MeshBuilder): void {
  panel(b, true);
  panel(b, false);
  for (const side of SIDES) armHole(b, side);
  creases(b, calmAt, FOLDS, RADIUS, (h, a) => skinAt(h, a), C.saffron, 0.0016);
  seams(b);
  closing(b);
  for (const h of TOGGLES) toggle(b, h);
}

/** Its neckline by the angle, for the collar that is sewn to it. */
export const neckline = (a: number, off = 0): Vector3 => jacket(NECKLINE, a, off);
