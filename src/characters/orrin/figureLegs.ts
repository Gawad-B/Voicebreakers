/** Dark narrow trousers: one piece of cloth over hips and legs, with a few folds at the knee and above the boot. */
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { C } from './build';
import { hipSkin, leg, legSkin, trunk } from './figureForm';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 16;
const INNER = 4;
const ROUND = OUTER + INNER;
const HIP_ROWS = 5;
const JOIN_ROWS = 5;
const TOP = 1.05;
const THIGH = 0.81;
const OFF = 0.0035;
/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.7;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;
/** Heights of the rows down the leg to inside the boot: closer where the knee bends. */
const ROWS: readonly number[] = [THIGH, 0.77, 0.73, 0.69, 0.655, 0.625, 0.6, 0.577, 0.556, 0.535, 0.514, 0.493, 0.472, 0.452, 0.43];

/** Pressed into the hips, by their left (+) and the height: from the crotch outward. */
const FRONT_HIPS: readonly Fold[] = [[0.02, 0.918, 0.1, 0.96, 0.024, 0.002, -0.006], [-0.02, 0.918, -0.1, 0.965, 0.024, 0.002, 0.006]];
const HIP_FOLDS: readonly Fold[] = [[0.1, 0.922, 0.75, 0.955, 0.012, 0, -0.005], [-0.1, 0.922, -0.8, 0.96, 0.012, 0, 0.006]];
/** Round a leg, by the angle from the front to the outside and the height. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    [-1.6, 0.6, -0.1, 0.578, 0.014, 0.003, -0.006], [1.6, 0.592, 0.2, 0.568, 0.012, 0.002, 0.005], [-1.5, 0.512, 0.3, 0.498, 0.014, 0.003, -0.006],
    [1.5, 0.578, 3.7, 0.55, 0.02, 0.003, 0.008], [4.6, 0.535, 2.6, 0.518, 0.018, 0.003, 0.007], [1.7, 0.492, -0.2, 0.483, 0.013, 0.003, 0.004],
    [1.45, 0.61, 0.35, 0.72, 0.017, 0.002, -0.008], [-1.6, 0.64, -0.6, 0.76, 0.015, 0.002, 0.006],
  ],
  R: [
    [-1.6, 0.606, 0.1, 0.582, 0.014, 0.003, -0.006], [1.45, 0.508, -0.2, 0.494, 0.014, 0.003, 0.005],
    [1.6, 0.572, 3.9, 0.55, 0.02, 0.003, 0.008], [4.5, 0.538, 2.4, 0.514, 0.018, 0.003, 0.007], [-1.7, 0.494, 0.1, 0.482, 0.013, 0.003, 0.004],
    [1.5, 0.6, 0.4, 0.71, 0.017, 0.002, -0.008], [-1.6, 0.65, -0.5, 0.75, 0.015, 0.002, 0.006],
  ],
};
/** The inside of the thigh, away from the light. */
const INSIDE: readonly Fold[] = [[-1.8, 0.92, -1.45, 0.56, 0.085], [-1.75, 0.53, -1.45, 0.35, 0.05]];

function hipShade(p: Vector3): { d: number; press: number } {
  // Under belt and coat.
  return { d: 0.965 - p.y, press: p.z > 0 ? folded(FRONT_HIPS, p.x, p.y, 1).press : 0 };
}

const axis = new Vector3();
const pressed = (calm: Vector3, middle: Vector3, by: number): Vector3 => calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);
const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.915;
const partingAt = (a: number): number => CROTCH + 0.04 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    return trunk(partingAt(a), a, OFF);
  }
  const t = (i - OUTER) / INNER;
  return new Vector3(0, CROTCH - 0.028 * Math.sin(Math.PI * t) ** 0.8, lerp(trunk(CROTCH, Math.PI, OFF).z, trunk(CROTCH, 0, OFF).z, t));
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
  } else lead.set(0.02, -0.09, 0);
  leg(THIGH, legAngle(i), OFF, goal);
  leg(THIGH - 0.01, legAngle(i), OFF, arrive).sub(goal).multiplyScalar(11);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  return p.setX(p.x * sideSign(side));
}

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, color: C.trousers,
    beyond: (i, j) => (j < 0 && i <= OUTER ? thighTop('L', i, 1) : j < 0 ? thighTop('R', round - i, 1) : undefined),
    at: (i, j) => {
      const a = (Math.PI * i) / OUTER;
      const at = trunk(lerp(partingAt(a), TOP, j / HIP_ROWS), a, OFF);
      const { d, press } = hipShade(at);
      return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: hipSkin(at.x >= 0 ? 'L' : 'R', at) };
    },
  });
}

function trouserLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: JOIN_ROWS + ROWS.length - 1, closed: true, flip: s > 0, color: C.trousers,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const p = trunk(lerp(partingAt(a), TOP, 1 / HIP_ROWS), a, OFF);
      return p.setX(p.x * s);
    },
    at: (i, j): Dot => {
      const at = j <= JOIN_ROWS ? thighTop(side, i, j) : leg(ROWS[j - JOIN_ROWS]!, legAngle(i), OFF);
      if (j > JOIN_ROWS) at.x *= s;
      const { d } = folded(INSIDE, legAngle(i), at.y, 0.07);
      const { press } = folded(LEG_FOLDS[side], legAngle(i), at.y, 0.055);
      const low = Math.max(0, 0.9 - at.y);
      const hip = at.y > 0.8 ? hipShade(at) : { d: 1, press: 0 };
      return {
        p: pressed(at, spine.set(s * 0.08, at.y, 0), press * Math.min(1, low * 20) + hip.press), calm: at,
        paint: shade(Math.min(hip.d, d + Math.max(0, 0.03 - low * 1.2))), skin: j <= JOIN_ROWS ? hipSkin(side, at) : legSkin(side, at.y),
      };
    },
  });
  const cloth: Surface = (h, a, off = 0) => {
    const p = leg(h, a, OFF + off);
    return p.setX(p.x * s);
  };
  creases(b, cloth, LEG_FOLDS[side], 0.055, (h) => legSkin(side, h), C.trousers, 0.0032);
  const outer: Surface = (h, a, off = 0) => cloth(h, s * a, off);
  thread(b, outer, Array.from({ length: 18 }, (_, k) => [0.82 - k * 0.0215, s * 1.45] as const), 0.0016, (p) => legSkin(side, p.y), C.ink);
}

export function trousers(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) trouserLeg(b, side);
  const hip: Surface = (h, a, off = 0) => trunk(h, a, OFF + off);
  const skin = (p: Vector3): Skin => hipSkin(p.x > 0 ? 'L' : 'R', p);
  creases(b, hip, HIP_FOLDS, 0.12, (_h, _a, p) => skin(p), C.trousers, 0.0034);
  thread(b, hip, [1.03, 1.0, 0.97, 0.945, 0.92].map((h) => [h, 0] as const), 0.0016, skin, C.ink);
}
