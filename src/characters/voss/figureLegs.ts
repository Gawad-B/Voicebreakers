/** Her trousers: one piece of cloth over hips and legs, close to the body, with the few folds that pull makes. */
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { creases, folded, shade, sheet, thread } from './figureCloth';
import type { Dot, Fold, Surface } from './figureCloth';
import { hipSkin, leg, legSkin, trunk } from './figureForm';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 22;
const INNER = 6;
const ROUND = OUTER + INNER;
/** Rows over the hips, from there to the thigh, and down the leg to inside the boot. */
const HIP_ROWS = 7;
const JOIN_ROWS = 6;
const TOP = 1.11;
const THIGH = 0.89;
const END = 0.375;
const OFF = 0.003;

/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.87;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;

/** Heights of the rows down the leg: closer where the knee bends. */
const ROWS: readonly number[] = (() => {
  const rows = [THIGH];
  while (rows[rows.length - 1]! > END + 0.012) {
    const y = rows[rows.length - 1]!;
    rows.push(y - (y < 0.67 && y > 0.49 ? 0.02 : y < 0.49 ? 0.022 : 0.031));
  }
  return rows;
})();

/** Pressed into the hips, by her left (+) and the height: from the crotch outward, and under the seat. */
const FRONT_HIPS: readonly Fold[] = [[0.02, 1.0, 0.11, 1.045, 0.024, 0.002, -0.006], [-0.02, 1.0, -0.11, 1.05, 0.024, 0.002, 0.006]];
const BACK_HIPS: readonly Fold[] = [[0.01, 0.972, 0.13, 0.957, 0.034, 0.003, 0.014], [-0.01, 0.972, -0.13, 0.955, 0.034, 0.003, -0.014]];
/** The same drawn, by the angle from the front toward her left. */
const HIP_FOLDS: readonly Fold[] = [
  [0.1, 0.998, 0.84, 1.034, 0.01, 0, -0.005], [-0.1, 0.998, -0.9, 1.04, 0.011, 0, 0.006],
];

/** Round a leg, by the angle from the front to the outside and the height: few, long and pointed, the cloth between them calm. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // On the inside of the knee, and one under the kneecap.
    [-1.6, 0.64, -0.35, 0.612, 0.013, 0.002, -0.006], [-1.5, 0.552, 0.1, 0.533, 0.013, 0.002, -0.006],
    // Gathered behind the knee.
    [1.5, 0.618, 3.7, 0.592, 0.02, 0.003, 0.008], [4.6, 0.574, 2.6, 0.556, 0.018, 0.003, 0.007],
    // Pushed up over the boot.
    [1.7, 0.428, 0.0, 0.41, 0.012, 0.002, 0.005], [-1.6, 0.446, -0.3, 0.42, 0.01, 0.002, 0.003],
    // Long pulls from the knee: up the thigh, and down over the calf.
    [1.45, 0.622, 0.25, 0.706, 0.014, 0.002, -0.008], [1.55, 0.566, 0.45, 0.468, 0.013, 0.002, 0.008], [-1.75, 0.6, -0.55, 0.494, 0.011, 0.002, -0.006],
  ],
  R: [
    [-1.6, 0.646, -0.2, 0.616, 0.013, 0.002, -0.006], [1.45, 0.548, -0.1, 0.534, 0.012, 0.002, 0.005],
    [1.6, 0.612, 3.9, 0.59, 0.02, 0.003, 0.008], [4.5, 0.578, 2.4, 0.554, 0.018, 0.003, 0.007],
    [-1.6, 0.43, 0.2, 0.411, 0.012, 0.002, -0.005], [1.8, 0.448, 0.6, 0.426, 0.009, 0.002, 0.003],
    [1.5, 0.634, 0.3, 0.716, 0.013, 0.002, -0.008], [1.6, 0.572, 0.4, 0.474, 0.014, 0.002, 0.008], [-1.7, 0.594, -0.5, 0.486, 0.011, 0.002, -0.006],
  ],
};
/** The inside of thigh and calf, away from the light. */
const INSIDE: Record<Side, readonly Fold[]> = {
  L: [[-1.8, 1.0, -1.5, 0.6, 0.085], [-1.75, 0.56, -1.45, 0.35, 0.044]],
  R: [[-1.78, 1.0, -1.45, 0.59, 0.09], [-1.75, 0.56, -1.5, 0.35, 0.046]],
};

/** The shade over the hips at a place of the body. */
function hipShade(p: Vector3): { d: number; press: number } {
  const f = folded(p.z > 0 ? FRONT_HIPS : BACK_HIPS, p.x, p.y, 1);
  // Under the belts.
  const under = 1.083 - 0.03 * Math.max(0, p.x) / 0.15 - p.y;
  return { d: under, press: f.press };
}

const axis = new Vector3();
/** Presses a point in toward the middle of what it lies round. */
function pressed(calm: Vector3, middle: Vector3, by: number): Vector3 {
  return calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);
}

const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.992;
const partingAt = (a: number): number => CROTCH + 0.043 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    return trunk(partingAt(a), a, OFF);
  }
  const t = (i - OUTER) / INNER;
  const behind = trunk(CROTCH, Math.PI, OFF).z;
  const front = trunk(CROTCH, 0, OFF).z;
  return new Vector3(0, CROTCH - 0.032 * Math.sin(Math.PI * t) ** 0.8, lerp(behind, front, t));
}

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  const calm = (i: number, j: number): Vector3 => {
    const a = (Math.PI * i) / OUTER;
    const low = partingAt(a);
    return trunk(lerp(low, TOP, j / HIP_ROWS), a, OFF);
  };
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, color: C.trousers,
    beyond: (i, j) => (j < 0 && i <= OUTER ? thighTop('L', i, 1) : j < 0 ? thighTop('R', round - i, 1) : undefined),
    at: (i, j) => {
      const at = calm(i, j);
      const { d, press } = hipShade(at);
      return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: hipSkin(at.x >= 0 ? 'L' : 'R', at) };
    },
  });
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
    lead.copy(trunk(start.y - 0.01, a, OFF)).sub(start).multiplyScalar(10);
    // Toward the middle the cloth turns under instead of running on.
    lead.multiplyScalar(0.35 + 0.65 * Math.sin(a));
  } else lead.set(0.02, -0.09, 0);
  leg(THIGH, legAngle(i), OFF, goal);
  leg(THIGH - 0.01, legAngle(i), OFF, arrive).sub(goal).multiplyScalar(11);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  p.x *= sideSign(side);
  return p;
}

function trouserLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = JOIN_ROWS + ROWS.length - 1;
  const calm = (i: number, j: number): Vector3 => {
    if (j <= JOIN_ROWS) return thighTop(side, i, j);
    const p = leg(ROWS[j - JOIN_ROWS]!, legAngle(i), OFF);
    p.x *= s;
    return p;
  };
  sheet(b, {
    nu: ROUND, nv: rows, closed: true, flip: s > 0, color: C.trousers,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const p = trunk(lerp(partingAt(a), TOP, 1 / HIP_ROWS), a, OFF);
      p.x *= s;
      return p;
    },
    at: (i, j): Dot => {
      const at = calm(i, j);
      const { d } = folded(INSIDE[side], legAngle(i), at.y, 0.075);
      const { press } = folded(LEG_FOLDS[side], legAngle(i), at.y, 0.06);
      // The folds of the leg begin below the line it shares with the hips.
      const low = Math.max(0, 0.965 - at.y);
      const hip = at.y > 0.87 ? hipShade(at) : { d: 1, press: 0 };
      const near = Math.min(hip.d, d + Math.max(0, 0.03 - low * 1.2));
      return {
        p: pressed(at, spine.set(s * 0.083, at.y, 0), press * Math.min(1, low * 20) + hip.press), calm: at,
        paint: shade(near), skin: j <= JOIN_ROWS ? hipSkin(side, at) : legSkin(side, at.y),
      };
    },
  });
}

/** Seams: down the middle in front with the fly beside it, down the middle behind, and along the outside of each leg. */
function seams(b: MeshBuilder): void {
  const hip: Surface = (h, a, off = 0) => trunk(h, a, OFF + off);
  const skin = (p: Vector3): Skin => hipSkin(p.x > 0 ? 'L' : 'R', p);
  const down = [1.09, 1.07, 1.05, 1.03, 1.012, 0.996];
  thread(b, hip, down.map((h) => [h, 0] as const), 0.0016, skin);
  thread(b, hip, [[1.09, 0.36], [1.065, 0.36], [1.045, 0.355], [1.03, 0.32], [1.022, 0.22], [1.016, 0.06]], 0.0015, skin);
  thread(b, hip, down.map((h) => [h, Math.PI] as const), 0.0016, skin);
  for (const side of SIDES) {
    const s = sideSign(side);
    const outer: Surface = (h, a, off = 0) => {
      const p = leg(h, s * a, OFF + off);
      return p.setX(p.x * s);
    };
    const line = Array.from({ length: 24 }, (_, k) => [0.9 - k * 0.0215, s * 1.45] as const);
    thread(b, outer, line, 0.0016, (p) => legSkin(side, p.y));
  }
}

/** The folds pulled from the crotch and hung under the seat, then those of each leg. */
function drawn(b: MeshBuilder): void {
  creases(b, (h, a, off = 0) => trunk(h, a, OFF + off), HIP_FOLDS, 0.13, (_h, _a, p) => hipSkin(p.x > 0 ? 'L' : 'R', p), C.trousers, 0.0034);
  for (const side of SIDES) {
    const s = sideSign(side);
    const cloth: Surface = (h, a, off = 0) => {
      const p = leg(h, a, OFF + off);
      return p.setX(p.x * s);
    };
    creases(b, cloth, LEG_FOLDS[side], 0.06, (h) => legSkin(side, h), C.trousers, 0.0032);
  }
}

export function trousers(b: MeshBuilder): void {
  hips(b);
  trouserLeg(b, 'L');
  trouserLeg(b, 'R');
  drawn(b);
  seams(b);
}
