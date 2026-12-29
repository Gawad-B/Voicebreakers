/** Her short dark shorts: they lie on the hips, stand a little off the thigh and end in a turned edge. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { C } from './build';
import { hipSkin, leg, legSkin, trunk, trunkSkin } from './figureForm';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 18;
const INNER = 6;
const ROUND = OUTER + INNER;
/** Rows over the hips, and from there to the thigh. */
const HIP_ROWS = 7;
const JOIN_ROWS = 5;
const TOP = 0.906;
const THIGH = 0.672;
/** Below the thigh: height and metres off the leg, down to the edge and round it to the inside. */
const EDGE: readonly (readonly [y: number, off: number])[] = [[0.659, 0.0078], [0.656, 0.0092], [0.638, 0.0098], [0.635, 0.008], [0.637, 0.002]];

const slack = (y: number): number => 0.004 + 0.003 * smoothstep((0.87 - y) / 0.06);
const onHips: Surface = (h, a, off = 0) => trunk(h, a, slack(h) + off);

/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.87;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;

/** Pressed into the hips, by her left (+) and the height: from the crotch outward, and under the seat. */
const FRONT: readonly Fold[] = [[0.02, 0.766, 0.105, 0.822, 0.024, 0.0025, -0.006], [-0.02, 0.766, -0.105, 0.826, 0.024, 0.0025, 0.006]];
const BACK: readonly Fold[] = [[0.01, 0.744, 0.11, 0.732, 0.03, 0.0015, 0.011], [-0.01, 0.744, -0.11, 0.731, 0.03, 0.0015, -0.011]];
/** The same drawn, by the angle from the front toward her left. */
const DRAWN: readonly Fold[] = [[0.09, 0.768, 0.92, 0.815, 0.014, 0, -0.006], [-0.09, 0.768, -0.98, 0.822, 0.015, 0, 0.007]];

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.757;
const partingAt = (a: number): number => CROTCH + 0.04 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    return onHips(partingAt(a), a);
  }
  const t = (i - OUTER) / INNER;
  return new Vector3(0, CROTCH - 0.03 * Math.sin(Math.PI * t) ** 0.8, lerp(onHips(CROTCH, Math.PI).z, onHips(CROTCH, 0).z, t));
}

const axis = new Vector3();
const pressed = (calm: Vector3, x: number, by: number): Vector3 => calm.clone().addScaledVector(axis.set(x, calm.y, 0).sub(calm).normalize(), by);
const pressAt = (p: Vector3): number => folded(p.z > 0 ? FRONT : BACK, p.x, p.y, 1).press;
/** In the shade of the coat, from column to column round the inside of the leg. */
const hipShade = (p: Vector3): number => shade(0.872 - p.y);
const insideShade = (i: number): number => shade(0.06 * (Math.sin(legAngle(i) + 0.25) + 0.72));

/** A point where a leg is sewn to the hips. Both sheets take it from here, to the last digit, or pinholes would show between them. */
function joined(side: Side, i: number): Dot {
  const at = parting(i);
  at.x *= sideSign(side);
  return { p: pressed(at, 0, pressAt(at)), calm: at, paint: hipShade(at), skin: hipSkin(side, at) };
}
const waistSkin = (p: Vector3): Skin => (p.y > 0.872 ? trunkSkin(p.y) : hipSkin(p.x >= 0 ? 'L' : 'R', p));

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, color: C.shorts,
    beyond: (i, j) => (j < 0 ? (i <= OUTER ? thighTop('L', i, 1) : thighTop('R', round - i, 1)) : undefined),
    at: (i, j) => {
      if (j === 0) return i <= OUTER ? joined('L', i) : joined('R', round - i);
      const a = (Math.PI * i) / OUTER;
      const at = onHips(lerp(partingAt(a), TOP, j / HIP_ROWS), a);
      return { p: pressed(at, 0, pressAt(at)), calm: at, paint: hipShade(at), skin: waistSkin(at) };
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
    // Toward the middle the cloth turns under instead of running on.
    lead.copy(onHips(start.y - 0.01, a)).sub(start).multiplyScalar(8 * (0.35 + 0.65 * Math.sin(a)));
  } else lead.set(0.02, -0.075, 0);
  leg(THIGH, legAngle(i), 0.0078, goal);
  leg(THIGH - 0.01, legAngle(i), 0.0078, arrive).sub(goal).multiplyScalar(8);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  p.x *= sideSign(side);
  return p;
}

function shortLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: JOIN_ROWS + EDGE.length, closed: true, flip: s > 0, color: C.shorts,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const p = onHips(lerp(partingAt(a), TOP, 1 / HIP_ROWS), a);
      return p.setX(p.x * s);
    },
    at: (i, j) => {
      if (j === 0 && i <= OUTER) return joined(side, i);
      if (j <= JOIN_ROWS) {
        const at = thighTop(side, i, j);
        return { p: pressed(at, 0, pressAt(at) * (1 - j / JOIN_ROWS)), calm: at, paint: insideShade(i), skin: hipSkin(side, at) };
      }
      const [y, off] = EDGE[j - JOIN_ROWS - 1]!;
      const p = leg(y, legAngle(i), off);
      p.x *= s;
      return { p, paint: j === JOIN_ROWS + 1 || j === JOIN_ROWS + EDGE.length ? 0.2 : insideShade(i), skin: legSkin(side, y) };
    },
  });
  // The seam along the outside.
  const on: Surface = (h, a, off = 0) => {
    const p = leg(h, a, 0.0098 + off);
    return p.setX(p.x * s);
  };
  thread(b, on, [[0.654, 1.45], [0.647, 1.45], [0.64, 1.45]], 0.0015, (_, h) => legSkin(side, h), C.ink, 0.0014);
}

export function shorts(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) shortLeg(b, side);
  creases(b, onHips, DRAWN, 0.115, (_h, _a, p) => waistSkin(p), C.shorts, 0.003);
  thread(b, onHips, [0.885, 0.86, 0.835, 0.81, 0.785, 0.766].map((h) => [h, 0] as const), 0.0015, waistSkin, C.ink, 0.0022);
  thread(b, onHips, [0.87, 0.845, 0.82, 0.795, 0.768].map((h) => [h, Math.PI] as const), 0.0015, waistSkin, C.ink, 0.0022);
}
