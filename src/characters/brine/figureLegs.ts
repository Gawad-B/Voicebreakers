/** Plum breeches to below the knee: one piece of cloth over hips and legs, gathered into a buckled band. */
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { strap } from '../orrin/figureKit';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { C } from './build';
import { hipSkin, leg, legSkin, trunk } from './figureForm';
import { buckle } from './figureKit';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 19;
const INNER = 5;
const ROUND = OUTER + INNER;
const HIP_ROWS = 5;
const JOIN_ROWS = 5;
const TOP = 1.05;
const THIGH = 0.685;
const OFF = 0.0055;
/** Pushed up in a soft roll over the band. */
const slack = (y: number): number => OFF + 0.0065 * bell(y - 0.492, 0.016) - 0.0025 * bell(y - 0.462, 0.012);
/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.8;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;
/** Heights of the rows down the leg to under the band: closer where the knee bends. */
const ROWS: readonly number[] = [THIGH, 0.65, 0.618, 0.59, 0.565, 0.543, 0.524, 0.507, 0.492, 0.477, 0.46];

/** Pressed into the hips, by their left (+) and the height: from the crotch outward, and under the seat. */
const FRONT_HIPS: readonly Fold[] = [[0.025, 0.805, 0.17, 0.865, 0.03, 0.003, -0.009], [-0.025, 0.805, -0.17, 0.87, 0.03, 0.003, 0.009]];
const HIP_FOLDS: readonly Fold[] = [[0.13, 0.809, 0.95, 0.868, 0.018, 0, -0.008], [-0.13, 0.809, -1.0, 0.872, 0.018, 0, 0.009]];
/** Round a leg, by the angle from the front to the outside and the height. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    [1.5, 0.52, 0.35, 0.63, 0.02, 0.003, -0.009], [-1.5, 0.525, -0.5, 0.605, 0.017, 0.003, 0.008], [0.5, 0.483, 0.75, 0.535, 0.011, 0.002, 0.003], [-0.55, 0.483, -0.75, 0.53, 0.011, 0.002, -0.003],
    [1.45, 0.545, 3.7, 0.515, 0.024, 0.003, 0.01], [4.6, 0.5, 2.6, 0.488, 0.017, 0.003, 0.006],
  ],
  R: [
    [1.55, 0.515, 0.3, 0.615, 0.019, 0.003, -0.009], [-1.5, 0.53, -0.4, 0.615, 0.018, 0.003, 0.008], [0.35, 0.483, 0.6, 0.53, 0.011, 0.002, 0.003], [-0.65, 0.483, -0.85, 0.535, 0.011, 0.002, -0.003],
    [1.5, 0.54, 3.8, 0.512, 0.024, 0.003, 0.01], [4.5, 0.503, 2.5, 0.487, 0.017, 0.003, 0.006],
  ],
};
/** The inside of the thigh, away from the light. */
const INSIDE: readonly Fold[] = [[-1.8, 0.8, -1.45, 0.47, 0.11]];

function hipShade(p: Vector3): { d: number; press: number } {
  // Under belt and coat.
  return { d: 0.985 - p.y, press: p.z > 0 ? folded(FRONT_HIPS, p.x, p.y, 1).press : 0 };
}

const axis = new Vector3();
const pressed = (calm: Vector3, middle: Vector3, by: number): Vector3 => calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);
const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.8;
const partingAt = (a: number): number => CROTCH + 0.05 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    return trunk(partingAt(a), a, OFF);
  }
  const t = (i - OUTER) / INNER;
  return new Vector3(0, CROTCH - 0.03 * Math.sin(Math.PI * t) ** 0.8, lerp(trunk(CROTCH, Math.PI, OFF).z, trunk(CROTCH, 0, OFF).z, t));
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
    // Toward the middle the cloth turns under instead of running on.
    lead.copy(trunk(start.y - 0.01, a, OFF)).sub(start).multiplyScalar(10 * (0.35 + 0.65 * Math.sin(a)));
  } else lead.set(0.02, -0.11, 0);
  leg(THIGH, legAngle(i), OFF, goal);
  leg(THIGH - 0.01, legAngle(i), OFF, arrive).sub(goal).multiplyScalar(12);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  return p.setX(p.x * sideSign(side));
}

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, color: C.plum,
    beyond: (i, j) => (j < 0 && i <= OUTER ? thighTop('L', i, 1) : j < 0 ? thighTop('R', round - i, 1) : undefined),
    at: (i, j) => {
      const a = (Math.PI * i) / OUTER;
      const at = trunk(lerp(partingAt(a), TOP, j / HIP_ROWS), a, OFF);
      const { d, press } = hipShade(at);
      return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: hipSkin(at.x >= 0 ? 'L' : 'R', at) };
    },
  });
}

function breechesLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: JOIN_ROWS + ROWS.length - 1, closed: true, flip: s > 0, color: C.plum,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const p = trunk(lerp(partingAt(a), TOP, 1 / HIP_ROWS), a, OFF);
      return p.setX(p.x * s);
    },
    at: (i, j): Dot => {
      const at = j <= JOIN_ROWS ? thighTop(side, i, j) : leg(ROWS[j - JOIN_ROWS]!, legAngle(i), slack(ROWS[j - JOIN_ROWS]!));
      if (j > JOIN_ROWS) at.x *= s;
      const { d } = folded(INSIDE, legAngle(i), at.y, 0.095);
      const { press } = folded(LEG_FOLDS[side], legAngle(i), at.y, 0.08);
      const low = Math.max(0, 0.78 - at.y);
      const hip = at.y > 0.68 ? hipShade(at) : { d: 1, press: 0 };
      return {
        p: pressed(at, spine.set(s * 0.13, at.y, 0), press * Math.min(1, low * 20) + hip.press), calm: at,
        paint: shade(Math.min(hip.d, d + Math.max(0, 0.03 - low * 1.2))), skin: j <= JOIN_ROWS ? hipSkin(side, at) : legSkin(side, at.y),
      };
    },
  });
  const cloth: Surface = (h, a, off = 0) => {
    const p = leg(h, a, slack(h) + off);
    return p.setX(p.x * s);
  };
  creases(b, cloth, LEG_FOLDS[side], 0.08, (h) => legSkin(side, h), C.plum, 0.0022);
  const outer: Surface = (h, a, off = 0) => cloth(h, s * a, off);
  thread(b, outer, Array.from({ length: 12 }, (_, k) => [0.7 - k * 0.0195, s * 1.45] as const), 0.0016, (p) => legSkin(side, p.y), C.ink);
}

/** The band under the knee, with a buckle on the outside. */
function band(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const shin = rigid(side === 'L' ? B.shinL : B.shinR);
  const on: Surface = (h, a, off = 0) => {
    const p = leg(h, a, 0.003 + off);
    return p.setX(p.x * s);
  };
  strap(b, on, { line: () => 0.461, half: 0.0125, off: 0.0065, thick: 0.0055, cols: 22, color: C.plumDeep, skin: () => shin }, s < 0);
  buckle(b, seatOn((h, a, off = 0) => on(h, s * a, off), 0.461, s * 1.1, 0.009, shin), 0.0125, 0.0125, 0.0023);
}

export function breeches(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) {
    breechesLeg(b, side);
    band(b, side);
  }
  const hip: Surface = (h, a, off = 0) => trunk(h, a, OFF + off);
  const skin = (p: Vector3): Skin => hipSkin(p.x > 0 ? 'L' : 'R', p);
  creases(b, hip, HIP_FOLDS, 0.17, (_h, _a, p) => skin(p), C.plum, 0.0036);
  thread(b, hip, [1.0, 0.96, 0.92, 0.88, 0.84, 0.81].map((h) => [h, 0] as const), 0.0016, skin, C.ink);
}
