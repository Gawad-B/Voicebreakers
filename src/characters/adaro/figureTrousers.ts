/**
 * Her white trousers: light cloth that lies on the front of the thigh, falls wide on its outside and behind in a few long
 * folds, and is gathered into an ink-blue tie under the knee, over which it sags.
 */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { hipSkin, leg, legMiddle, legSkin, trunk, trunkSkin } from './figureForm';
import { onGrid } from './figureKit';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 24;
const INNER = 8;
const ROUND = OUTER + INNER;
/** Rows over the hips, and from there to the thigh. */
const HIP_ROWS = 9;
const JOIN_ROWS = 6;
/** Inside the sash. */
const TOP = 0.988;
const THIGH = 0.705;
/** Inside the tie. */
const END = 0.425;

const hipSlack = (y: number): number => 0.0035 + 0.0095 * smoothstep((0.965 - y) / 0.07);

/** How far the cloth stands off the leg by the height: on the outside, the inside, in front and behind. */
const SLACK = curves([
  [0.425, 0.005, 0.005, 0.005, 0.005], [0.438, 0.0062, 0.006, 0.006, 0.0062], [0.448, 0.026, 0.012, 0.011, 0.018], [0.46, 0.054, 0.019, 0.017, 0.031],
  [0.476, 0.072, 0.0235, 0.0195, 0.039], [0.505, 0.084, 0.0255, 0.0185, 0.041], [0.55, 0.0885, 0.024, 0.0155, 0.037], [0.6, 0.0875, 0.02, 0.0135, 0.031],
  [0.66, 0.061, 0.0125, 0.012, 0.024], [0.705, 0.036, 0.0085, 0.012, 0.0195], [0.79, 0.014, 0.007, 0.0125, 0.0145],
]);

/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.87;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;

/** Heights of the rows down the leg: closer where the knee bends and where the cloth is gathered. */
const ROWS: readonly number[] = (() => {
  const rows = [THIGH];
  while (rows[rows.length - 1]! > END + 0.006) {
    const y = rows[rows.length - 1]!;
    rows.push(y - (y > 0.56 ? 0.024 : y > 0.49 ? 0.017 : 0.0105));
  }
  return rows;
})();

/** Turns angles round a leg into metres. */
const RADIUS = 0.11;
/** From the tie up to the hip, by the angle from the front to the outside and the height: few, long, and none like the next. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    [0.98, 0.468, 0.5, 0.79, 0.034, 0.012, 0.01], [1.72, 0.462, 1.3, 0.83, 0.044, 0.016, -0.01], [2.5, 0.464, 2.15, 0.8, 0.044, 0.015, 0.012],
    [3.35, 0.466, 3.0, 0.76, 0.038, 0.011, -0.01], [4.55, 0.474, 4.85, 0.66, 0.026, 0.006, 0.008], [0.22, 0.484, -0.35, 0.64, 0.022, 0.006, 0.008],
  ],
  R: [
    [0.84, 0.468, 0.34, 0.76, 0.032, 0.011, 0.01], [1.52, 0.461, 1.1, 0.82, 0.042, 0.015, -0.01], [2.28, 0.463, 1.95, 0.83, 0.045, 0.016, 0.012],
    [3.12, 0.465, 2.8, 0.77, 0.04, 0.012, 0.01], [4.35, 0.474, 4.7, 0.65, 0.026, 0.006, -0.008], [0.05, 0.485, -0.5, 0.62, 0.02, 0.006, 0.007],
  ],
};
/** The short pleats between them, drawn together by the tie: the same on both legs, set a little apart. */
const GATHERS: readonly Fold[] = [
  [0.6, 0.462, 0.5, 0.52, 0.011, 0, 0.002], [1.36, 0.458, 1.22, 0.545, 0.014, 0, -0.003], [2.1, 0.457, 1.98, 0.53, 0.013, 0, 0.003], [2.92, 0.46, 2.84, 0.525, 0.013, 0, -0.002],
  [3.85, 0.464, 3.8, 0.52, 0.011, 0, 0.002], [5.1, 0.468, 5.2, 0.52, 0.01, 0, -0.002],
];
/** Pressed into the hips, by her left (+) and the height: from the crotch outward, and under the seat. */
const FRONT_HIPS: readonly Fold[] = [[0.02, 0.848, 0.11, 0.905, 0.026, 0.0025, -0.007], [-0.02, 0.848, -0.11, 0.91, 0.026, 0.0025, 0.007]];
const BACK_HIPS: readonly Fold[] = [[0.01, 0.818, 0.12, 0.806, 0.034, 0.0015, 0.013], [-0.01, 0.818, -0.12, 0.804, 0.034, 0.0015, -0.013]];
/** The same drawn, and two that fall from the sash, by the angle from the front toward her left. */
const HIP_FOLDS: readonly Fold[] = [
  [0.09, 0.85, 0.92, 0.905, 0.017, 0, -0.007], [-0.09, 0.85, -0.98, 0.912, 0.018, 0, 0.008],
  [1.5, 0.95, 1.3, 0.86, 0.015, 0, 0.004], [-1.62, 0.95, -1.42, 0.85, 0.016, 0, -0.004],
];
/** The inside of the thigh, away from the light. */
const INSIDE: readonly Fold[] = [[-1.5, 0.44, -1.62, 0.835, 0.125]];

function hipShade(p: Vector3): { d: number; press: number } {
  const { press } = folded(p.z > 0 ? FRONT_HIPS : BACK_HIPS, p.x, p.y, 1);
  // Under the sash.
  return { d: 0.936 + 0.004 * Math.cos(p.x * 22) - p.y, press };
}

const axis = new Vector3();
/** Presses a point in toward the middle of what it lies round. */
const pressed = (calm: Vector3, middle: Vector3, by: number): Vector3 => calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);

const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.838;
const partingAt = (a: number): number => CROTCH + 0.045 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    const h = partingAt(a);
    return trunk(h, a, hipSlack(h));
  }
  const t = (i - OUTER) / INNER;
  const behind = trunk(CROTCH, Math.PI, hipSlack(CROTCH)).z;
  const front = trunk(CROTCH, 0, hipSlack(CROTCH)).z;
  return new Vector3(0, CROTCH - 0.034 * Math.sin(Math.PI * t) ** 0.8, lerp(behind, front, t));
}

/** Bones above the hips follow the spine: there the sash lies on it. */
const waistSkin = (p: Vector3): Skin => (p.y > 0.955 ? trunkSkin(p.y) : hipSkin(p.x >= 0 ? 'L' : 'R', p));

/** A point of the line where a leg is sewn to the hips. Both sheets take it from here, to the last digit, or pinholes would show between them. */
function joined(side: Side, i: number): Dot {
  const at = parting(i);
  at.x *= sideSign(side);
  const { d, press } = hipShade(at);
  return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: hipSkin(side, at) };
}

const onHips: Surface = (h, a, off = 0) => trunk(h, a, hipSlack(h) + off);

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, loose: true, color: C.white,
    beyond: (i, j) => (j < 0 && i <= OUTER ? thighTop('L', i, 1) : j < 0 ? thighTop('R', round - i, 1) : undefined),
    at: (i, j) => {
      if (j === 0) return i <= OUTER ? joined('L', i) : joined('R', round - i);
      const a = (Math.PI * i) / OUTER;
      const at = onHips(lerp(partingAt(a), TOP, j / HIP_ROWS), a);
      const { d, press } = hipShade(at);
      return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: waistSkin(at) };
    },
  });
}

/** The calm cloth round her left leg. It sags over the tie, lowest on the outside and behind. */
function cloth(y: number, a: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(a - 0.22);
  const c = Math.cos(a - 0.22);
  const wide = s * s * SLACK(y, s > 0 ? 1 : 2) + c * c * SLACK(y, c > 0 ? 3 : 4);
  leg(y, a, wide + off, out);
  out.y -= bell(y - 0.462, 0.02) * (0.014 + 0.012 * Math.cos(a - 1.9) + 0.0045 * Math.cos(4 * a + 0.6));
  return out;
}

const start = new Vector3();
const lead = new Vector3();
const goal = new Vector3();
const arrive = new Vector3();

/** From the parting line down to the plain round of the thigh. */
function thighTop(side: Side, i: number, row: number): Vector3 {
  const t = row / JOIN_ROWS;
  start.copy(parting(i));
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    lead.copy(onHips(start.y - 0.01, a)).sub(start).multiplyScalar(11);
    // Toward the middle the cloth turns under instead of running on.
    lead.multiplyScalar(0.35 + 0.65 * Math.sin(a));
  } else lead.set(0.02, -0.1, 0);
  cloth(THIGH, legAngle(i), 0, goal);
  cloth(THIGH - 0.01, legAngle(i), 0, arrive).sub(goal).multiplyScalar(12);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  p.x *= sideSign(side);
  return p;
}

function trouserLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const calm = (i: number, j: number): Vector3 => {
    if (j <= JOIN_ROWS) return thighTop(side, i, j);
    const p = cloth(ROWS[j - JOIN_ROWS]!, legAngle(i));
    return p.setX(p.x * s);
  };
  const heights = Array.from({ length: JOIN_ROWS + ROWS.length }, (_, j) => (j <= JOIN_ROWS ? lerp(0.86, THIGH, j / JOIN_ROWS) : ROWS[j - JOIN_ROWS]!));
  const { dots } = sheet(b, {
    nu: ROUND, nv: heights.length - 1, closed: true, flip: s > 0, loose: true, color: C.white,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const p = onHips(lerp(partingAt(a), TOP, 1 / HIP_ROWS), a);
      return p.setX(p.x * s);
    },
    at: (i, j): Dot => {
      if (j === 0 && i <= OUTER) return joined(side, i);
      const at = calm(i, j);
      const a = legAngle(i);
      const y = heights[j]!;
      // Folds begin below the line the leg shares with the hips; on that line it is pressed in as they are.
      const { press } = folded(LEG_FOLDS[side], a, y, RADIUS);
      const { d } = folded(INSIDE, a, y, RADIUS);
      const hip = j <= JOIN_ROWS ? hipShade(at) : { d: 1, press: 0 };
      const free = Math.min(1, j / JOIN_ROWS);
      // Drawn together in small pleats at the tie.
      const pleat = 0.0045 * bell(y - 0.46, 0.022) * Math.cos(8 * a + s);
      const under = y - 0.4575 - 0.003 * Math.cos(5 * a + s);
      return {
        p: pressed(at, spine.set(s * legMiddle(Math.min(0.78, y)) * free, at.y, 0), press * free + pleat + hip.press * (1 - free)), calm: at,
        paint: shade(Math.min(hip.d, d + 0.022 * Math.max(0, 3 - j), under)), skin: j <= JOIN_ROWS ? hipSkin(side, at) : legSkin(side, y),
      };
    },
  });
  // The shade in the folds lies on the cloth as it is cut into cells, however deep it is pressed.
  const on = onGrid(dots, ROUND, heights, (a) => (wrapAngle(a - FIRST - Math.PI) + Math.PI) / ((Math.PI * 2) / ROUND), new Vector3(s * 0.09, 0, 0));
  const skinAt = (h: number, _a: number, p: Vector3): Skin => (h > THIGH ? hipSkin(side, p) : legSkin(side, h));
  creases(b, on, LEG_FOLDS[side], RADIUS, skinAt, C.white, 0.0022);
  creases(b, on, GATHERS.map(([a0, h0, a1, h1, ...rest]) => [a0 + s * 0.06, h0, a1 + s * 0.06, h1, ...rest] as const), RADIUS, skinAt, C.white, 0.0024);
  // The seam along the outside.
  thread(b, on, Array.from({ length: 13 }, (_, k) => [0.8 - k * 0.0262, 1.5 - (side === 'L' ? 0.02 : 0.2)] as const), 0.0015, (p, h, a) => skinAt(h, a, p), C.ink, 0.002);
}

export function trousers(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) trouserLeg(b, side);
  creases(b, onHips, HIP_FOLDS, 0.125, (_h, _a, p) => waistSkin(p), C.white, 0.0034);
  thread(b, onHips, [0.945, 0.925, 0.905, 0.885, 0.865, 0.845].map((h) => [h, Math.PI] as const), 0.0015, waistSkin, C.ink, 0.0024);
  thread(b, onHips, [0.93, 0.905, 0.88, 0.858, 0.845].map((h) => [h, 0] as const), 0.0015, waistSkin, C.ink, 0.0024);
}
