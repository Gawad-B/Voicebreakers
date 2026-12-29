/**
 * His jumper: heavy wool that falls from the shoulders and pouches over the trouser band, with a ribbed hem and a rolled neck.
 * It is cut with a hole for each arm that the sleeve is set into point by point.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { CHEST, NECKLINE, neckLift, trunk, trunkSkin, unhang } from './figureForm';

/** Where the wool stands off the body. */
const OFF = 0.014;
/** The arm hole: its middle as an angle, half its width there, and how high it reaches. */
const ARM_ANGLE = 1.53;
const HOLE = 0.5;
const HOLE_TOP = CHEST + 0.108;
export const HOLE_ROWS = 12;
const NECK_ROWS = 6;
/** Heights of the rows below the arm hole; the first ones turn in under the pouch, behind the hem. */
const LOWER = [1.034, 1.038, 1.043, 1.052, 1.068, 1.09, 1.118, 1.155, 1.2, 1.25, 1.3, 1.34, CHEST] as const;
const BODY_ROWS = LOWER.length - 1;
const ROWS = BODY_ROWS + HOLE_ROWS + NECK_ROWS;
/** Cells from the middle in front or behind to the line that leads round the arm hole, and from there over the shoulder. */
const HALF = 10;
const YOKE = 4;

const FRONT_LINE = curves([[CHEST, 1.53], [CHEST + 0.017, 1.1], [CHEST + 0.034, 0.98], [CHEST + 0.055, 0.92], [CHEST + 0.082, 0.92], [HOLE_TOP, 0.95], [NECKLINE, 1.0]]);
const BACK_LINE = curves([[CHEST, 1.53], [CHEST + 0.017, 1.97], [CHEST + 0.034, 2.08], [CHEST + 0.055, 2.14], [CHEST + 0.082, 2.16], [HOLE_TOP, 2.13], [NECKLINE, 2.1]]);

/** The wool's calm surface. The pouch hangs lower and fuller in some places than in others, as wool does. */
export function jumper(h: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const own = 1 + 0.16 * Math.sin(angle * 2 + 0.7) + 0.12 * Math.sin(angle * 5 - 0.4);
  const pouch = smoothstep((h - 1.032) / 0.02) * (0.02 * bell(h - 1.066, h > 1.066 ? 0.045 : 0.03) * own + 0.006 * bell(h - 1.13, 0.06));
  return trunk(h, angle, OFF - 0.007 * smoothstep((1.05 - h) / 0.014) + pouch + off, out);
}

/** The share of the upper arm in what lies near its hole: half at the seam, none a hand's breadth away. */
function armShare(h: number, angle: number): number {
  const across = (Math.abs(angle) - ARM_ANGLE) / HOLE;
  const up = (h - (CHEST + HOLE_TOP) / 2) / ((HOLE_TOP - CHEST) / 2);
  return 0.5 * (1 - smoothstep((Math.hypot(across, up) - 1) / 0.9));
}

export function jumperSkin(h: number, angle: number): Skin {
  const share = armShare(h, angle);
  if (share >= 0.01) return [B.spine3, angle > 0 ? B.upperArmL : B.upperArmR, share];
  // Round the throat it gives a little with the neck.
  const neck = 0.3 * smoothstep((h - 1.52) / 0.05);
  return neck > 0.01 ? [B.spine3, B.neck, neck] : trunkSkin(h);
}

/** Half the hole's width as an angle. */
const lens = (h: number): number => {
  const k = (2 * h - CHEST - HOLE_TOP) / (HOLE_TOP - CHEST);
  return HOLE * Math.sqrt(Math.max(0, 1 - k * k));
};

function rowHeight(j: number): number {
  if (j <= BODY_ROWS) return LOWER[j]!;
  if (j <= BODY_ROWS + HOLE_ROWS) return lerp(CHEST, HOLE_TOP, (j - BODY_ROWS) / HOLE_ROWS);
  return lerp(HOLE_TOP, NECKLINE, (j - BODY_ROWS - HOLE_ROWS) / NECK_ROWS);
}

/** Turns angles on the jumper into metres. */
const RADIUS = 0.19;
/** Few and long: from the arm holes toward the belly, up out of the pouch, and from the shoulder blades to the loins. */
const FOLDS: readonly Fold[] = [
  [1.2, 1.375, 0.92, 1.2, 0.03, 0.005, 0.012], [-1.16, 1.38, -0.94, 1.225, 0.028, 0.005, -0.012],
  [1.28, 1.044, 1.12, 1.18, 0.03, 0.005, 0.006], [-1.24, 1.044, -1.1, 1.165, 0.028, 0.005, -0.006],
  [0.98, 1.33, 0.4, 1.262, 0.024, 0.004, 0.008], [-1.0, 1.335, -0.46, 1.27, 0.022, 0.004, -0.008],
  [0.76, 1.044, 0.68, 1.16, 0.024, 0.004, -0.005], [-0.7, 1.044, -0.76, 1.145, 0.022, 0.004, 0.004],
  [2.02, 1.37, 2.36, 1.2, 0.032, 0.005, -0.012], [-2.0, 1.375, -2.34, 1.215, 0.03, 0.005, 0.012],
  [2.0, 1.044, 2.14, 1.165, 0.028, 0.005, -0.006], [-2.04, 1.044, -2.16, 1.15, 0.026, 0.005, 0.006],
];

const middle = new Vector3();

/** A place on the jumper as it lies at rest, `off` metres out, with its shade and bones. The angle grows toward his left. */
export function onJumper(h: number, angle: number, off = 0): Required<Dot> {
  const at = jumper(h, angle, off);
  const { press } = folded(FOLDS, angle, h, RADIUS);
  const skin = jumperSkin(h, angle);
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
  // The underside of the pouch.
  return { p, calm: at, paint: shade(h - 1.049), skin };
}

/** The angle at which the jumper is `x` metres from the middle, in front or behind: for what runs straight up and down on it. */
export function angleAt(h: number, x: number, behind = false): number {
  let [low, high] = [0, Math.PI / 2];
  for (let k = 0; k < 14; k++) {
    const a = (low + high) / 2;
    if (jumper(h, behind ? Math.PI - a : a, 0, middle).x < Math.abs(x)) low = a;
    else high = a;
  }
  return Math.sign(x) * (behind ? Math.PI - low : low);
}

/** The height at which the jumper is `x` metres from the middle, over the shoulder, where it runs in to the neck. */
export function heightAt(a: number, x: number): number {
  let [low, high] = [HOLE_TOP, NECKLINE];
  for (let k = 0; k < 14; k++) {
    const h = (low + high) / 2;
    if (Math.abs(jumper(h, a, 0, middle).x) > x) low = h;
    else high = h;
  }
  return low;
}

/** The point of the arm hole number `k` of `2 * HOLE_ROWS`, from the armpit up the front and down behind, with the arm hanging. */
const holeAt = (k: number): Vector3 => {
  const front = k <= HOLE_ROWS;
  const h = lerp(CHEST, HOLE_TOP, (front ? k : 2 * HOLE_ROWS - k) / HOLE_ROWS);
  return jumper(h, ARM_ANGLE + (front ? -1 : 1) * lens(h));
};
const HOLE_POINTS: readonly Vector3[] = Array.from({ length: 2 * HOLE_ROWS }, (_, k) => holeAt(k));
export const holePoint = (k: number): Vector3 => HOLE_POINTS[k]!.clone();

/** Front or back, from one side seam to the other. */
function panel(b: MeshBuilder, front: boolean): void {
  const half = HALF + YOKE;
  const angle = (i: number, j: number): number => {
    const k = Math.min(i, 2 * half - i);
    const h = rowHeight(j);
    const line = j <= BODY_ROWS ? ARM_ANGLE : (front ? FRONT_LINE : BACK_LINE)(h, 1);
    const own = k <= YOKE ? lerp(ARM_ANGLE + (front ? -1 : 1) * lens(h), line, k / YOKE) : lerp(line, front ? 0 : Math.PI, (k - YOKE) / HALF);
    return (i <= half) === front ? -own : own;
  };
  sheet(b, {
    nu: 2 * half, nv: ROWS, loose: true, color: C.wool,
    skip: (i, j) => (i < YOKE || i >= 2 * half - YOKE) && j < BODY_ROWS,
    beyond: (i, j) => {
      if (j < 0 || j > ROWS || (j > BODY_ROWS && j < BODY_ROWS + HOLE_ROWS)) return undefined;
      const a = (i < 0) === front ? -1 : 1;
      return onJumper(rowHeight(j), a * (ARM_ANGLE + (front ? 0.12 : -0.12))).calm;
    },
    at: (i, j) => onJumper(rowHeight(j), angle(i, j)),
  });
}

/** A ribbed edge is drawn: every other column lies in a groove as narrow as a line. */
export const RIB = 0.34;

const HEM_COLS = 92;
/** Its columns stand evenly round him: by the angle alone they would crowd at the corners of so square a body. */
const HEM_ANGLES: readonly number[] = (() => {
  const steps = 720;
  const way = [0];
  let last = trunk(1.02, 0, 0.016);
  for (let k = 1; k <= steps; k++) {
    const next = trunk(1.02, (k * Math.PI * 2) / steps, 0.016);
    way.push(way[k - 1]! + next.distanceTo(last));
    last = next;
  }
  let k = 0;
  return Array.from({ length: HEM_COLS }, (_, i) => {
    const goal = (way[steps]! * i) / HEM_COLS;
    while (way[k + 1]! < goal) k++;
    return ((k + (goal - way[k]!) / (way[k + 1]! - way[k]!)) * Math.PI * 2) / steps;
  });
})();

/** The hem, ribbed, close round the hips over the trouser band. */
function hem(b: MeshBuilder): void {
  const profile = [[1.047, 0.012], [1.04, 0.0165], [1.004, 0.0175], [0.9985, 0.014], [1.003, 0.007]] as const;
  sheet(b, {
    nu: HEM_COLS, nv: profile.length - 1, closed: true, loose: true, flip: true, color: C.wool,
    at: (i, j) => {
      const [h, off] = profile[j]!;
      const a = HEM_ANGLES[i]!;
      const rib = i % 2 === 0;
      return { p: trunk(h, a, off - (rib ? 0.0015 : 0)), paint: j === 0 || j > 2 ? 0.2 : rib ? RIB : 1, skin: trunkSkin(h) };
    },
  });
}

/** The rolled neck, from inside its lower edge up the outside, over and down to the throat: height in front, half width, how far it goes with the neck. */
const ROLL: readonly (readonly [y: number, half: number, neck: number])[] = [
  [1.504, 0.086, 0.3], [1.496, 0.096, 0.3], [1.5, 0.103, 0.34], [1.512, 0.1035, 0.45], [1.523, 0.099, 0.6], [1.53, 0.092, 0.7], [1.532, 0.085, 0.75], [1.5285, 0.0785, 0.75], [1.51, 0.0765, 0.6],
];

function neck(b: MeshBuilder): void {
  const cols = 64;
  sheet(b, {
    nu: cols, nv: ROLL.length - 1, closed: true, loose: true, color: C.wool,
    at: (i, j) => {
      const [y, half, share] = ROLL[j]!;
      const a = (i * Math.PI * 2) / cols;
      const rib = i % 2 === 0;
      // Turned down by hand: its lower edge does not run level.
      const wave = j < 4 ? 0.0035 * Math.sin(a * 2 + 1.1) + 0.002 * Math.sin(a * 5) : 0.0015 * Math.sin(a * 3);
      const r = half - (rib && j > 0 && j < 7 ? 0.0016 : 0);
      const p = new Vector3(Math.sin(a) * r, y + wave + neckLift(a) * lerp(1, 1.15, share), -0.024 + Math.cos(a) * r * 0.97);
      return { p, paint: j < 1 || j > 6 ? 0.2 : rib ? RIB : 1, skin: [B.spine3, B.neck, share] };
    },
  });
}

/** One of the two strands of a cable rises over the other each time they cross. */
const TWIST = 0.145;
const SWING = 0.0155;
const HALF_STRAND = 0.0155;
/** Across a strand: share of its half width and of its height, and its shade. */
const STRAND = [[-1, 0, 0.2], [-0.78, 0.6, 0.28], [-0.5, 0.95, 1], [0.5, 0.95, 1], [0.78, 0.6, 0.28], [1, 0, 0.2]] as const;

/**
 * A cable of two thick strands on a surface, given by the metres along it, across it and off it. Drawn: a line runs along
 * each side of a strand, and between them the wool is calm.
 */
export function cable(b: MeshBuilder, on: (along: number, across: number, off: number) => Vector3, skin: (along: number, across: number) => Skin,
  from: number, to: number, flip = false): void {
  const rows = Math.round((Math.abs(to - from) / TWIST) * 10);
  const held = b.line;
  b.line = 0.45;
  for (const k of [0, 1]) {
    sheet(b, {
      nu: STRAND.length - 1, nv: rows, loose: true, flip, color: C.wool,
      at: (i, j) => {
        const [x, up, paint] = STRAND[i]!;
        const along = lerp(from, to, j / rows);
        const turn = ((along - from) / TWIST) * Math.PI * 2 + k * Math.PI;
        const end = Math.min(1, j / 2, (rows - j) / 2);
        const across = SWING * Math.sin(turn) + x * HALF_STRAND * lerp(0.6, 1, end);
        const off = -0.0015 + (0.009 * up + 0.003 * (1 + Math.cos(turn))) * end;
        return { p: on(along, across, off), paint, skin: skin(along, across) };
      },
    });
  }
  b.line = held;
}

/** How far from the middle the two cables in front run. */
const CABLE = 0.054;
const ACROSS_STEP = 0.0165;
const ACROSS: readonly number[] = [0, 1, 2, 3, 4].map((k) => 0.021 + k * ACROSS_STEP);

export function jumperBody(b: MeshBuilder): void {
  panel(b, true);
  panel(b, false);
  hem(b);
  neck(b);
  creases(b, (h, a, off = 0) => onJumper(h, wrapAngle(a), off).calm, FOLDS, RADIUS, (h, a) => jumperSkin(h, wrapAngle(a)), C.wool, 0.0022);
  // Both cables and both strands ask for the same places again and again: a few angles across each height are enough.
  const known = new Map<number, readonly number[]>();
  const place = (h: number, x: number): number => {
    let own = known.get(h);
    if (!own) {
      own = ACROSS.map((at) => angleAt(h, at));
      known.set(h, own);
    }
    const k = Math.min(ACROSS.length - 2, Math.max(0, Math.floor((x - ACROSS[0]!) / ACROSS_STEP)));
    return lerp(own[k]!, own[k + 1]!, (x - ACROSS[k]!) / ACROSS_STEP);
  };
  for (const s of [1, -1]) {
    // Each is wound the other way.
    cable(b, (h, x, off) => onJumper(h, s * place(h, CABLE + x), off).p, (h, x) => jumperSkin(h, s * place(h, CABLE + x)), 1.056, 1.545, s < 0);
  }
}
