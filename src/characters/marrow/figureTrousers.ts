/** His plum trousers: wide and heavy, falling from belly and seat, stacked over a rolled cuff at mid calf, with two patches. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { C } from './build';
import { sewn } from './figureFittings';
import { hipSkin, leg, legSkin, trunk, trunkSkin } from './figureForm';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 20;
const INNER = 6;
const ROUND = OUTER + INNER;
/** Rows over the hips, from there to the thigh, and down the leg to inside the rolled cuff. */
const HIP_ROWS = 9;
const JOIN_ROWS = 6;
/** Inside the apron's band. */
const TOP = 1.078;
const THIGH = 0.725;
const END = 0.285;

/** How far the cloth stands off: close under the band, roomy at the thigh, pushed up in two soft rolls over the cuff. */
const slack = (y: number): number => 0.012 - 0.002 * smoothstep((y - 1.0) / 0.05) + 0.004 * bell(y - 0.7, 0.12) + 0.0095 * bell(y - 0.366, 0.016) + 0.004 * bell(y - 0.412, 0.017);

/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.87;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;

/** Heights of the rows down the leg: closer where the knee bends and where the cloth is stacked. */
const ROWS: readonly number[] = (() => {
  const rows = [THIGH];
  while (rows[rows.length - 1]! > END + 0.008) {
    const y = rows[rows.length - 1]!;
    rows.push(y - (y > 0.62 ? 0.038 : y > 0.435 ? 0.0255 : 0.016));
  }
  return rows;
})();

/** Pressed into the hips, by his left (+) and the height: under the seat, and down from the band. */
const FRONT_HIPS: readonly Fold[] = [[0.02, 0.855, 0.2, 0.93, 0.04, 0.004, -0.01], [-0.02, 0.855, -0.2, 0.935, 0.04, 0.004, 0.01]];
const BACK_HIPS: readonly Fold[] = [
  [0.015, 0.815, 0.23, 0.79, 0.05, 0.004, 0.02], [-0.015, 0.815, -0.23, 0.787, 0.05, 0.004, -0.02],
  [0.17, 1.03, 0.12, 0.93, 0.03, 0.004, 0.006], [-0.16, 1.03, -0.12, 0.94, 0.028, 0.004, -0.005],
];
/** The same drawn, by the angle from the front toward his left. */
const HIP_FOLDS: readonly Fold[] = [
  [0.1, 0.855, 0.95, 0.93, 0.024, 0, -0.01], [-0.1, 0.855, -1.0, 0.936, 0.024, 0, 0.01],
  [2.42, 1.032, 2.66, 0.925, 0.024, 0, 0.006], [-2.46, 1.032, -2.68, 0.935, 0.022, 0, -0.005], [1.72, 1.032, 1.62, 0.9, 0.022, 0, 0.005], [-1.75, 1.03, -1.6, 0.89, 0.022, 0, -0.005],
];

/** Round a leg, by the angle from the front to the outside and the height: few, long and pointed, the cloth between them calm. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // The roomy thigh falls in to the knee, on both sides of it.
    [1.35, 0.565, 0.55, 0.755, 0.034, 0.006, -0.014], [-1.3, 0.57, -0.75, 0.7, 0.026, 0.005, 0.01],
    // From the seat down the back, and across behind the knee.
    [2.7, 0.75, 2.35, 0.59, 0.03, 0.005, 0.01], [1.5, 0.548, 3.7, 0.52, 0.03, 0.006, 0.013], [4.6, 0.505, 2.7, 0.475, 0.025, 0.005, 0.009],
    // Stacked over the cuff in turns that do not meet, and one long pull down the shin.
    [2.3, 0.408, -0.35, 0.386, 0.022, 0.006, 0.01], [-1.9, 0.396, 0.35, 0.356, 0.02, 0.006, -0.008], [4.2, 0.402, 2.3, 0.362, 0.02, 0.006, 0.008], [0.9, 0.49, 0.75, 0.405, 0.02, 0.005, 0.006],
  ],
  R: [
    [1.4, 0.56, 0.5, 0.74, 0.033, 0.006, -0.014], [-1.35, 0.575, -0.7, 0.715, 0.027, 0.005, 0.01],
    [2.75, 0.74, 2.45, 0.585, 0.03, 0.005, 0.01], [1.55, 0.544, 3.8, 0.516, 0.03, 0.006, 0.013], [4.5, 0.5, 2.6, 0.478, 0.024, 0.005, 0.009],
    [-1.8, 0.41, 0.55, 0.384, 0.022, 0.006, -0.01], [2.1, 0.397, 0.1, 0.358, 0.02, 0.006, 0.008], [2.2, 0.404, 4.1, 0.366, 0.02, 0.006, -0.008], [-0.75, 0.485, -0.6, 0.41, 0.019, 0.005, -0.005],
  ],
};
/** The inside of thigh and calf, away from the light. */
const INSIDE: Record<Side, readonly Fold[]> = {
  L: [[-1.8, 0.87, -1.5, 0.52, 0.14], [-1.75, 0.5, -1.45, 0.25, 0.08]],
  R: [[-1.78, 0.87, -1.45, 0.51, 0.145], [-1.75, 0.5, -1.5, 0.25, 0.082]],
};
/** Turns angles round a leg into metres. */
const RADIUS = 0.1;
/** And round the hips. */
const HIP_RADIUS = 0.22;

/** The shade over the hips at a place of the body. */
function hipShade(p: Vector3): { d: number; press: number } {
  const { press } = folded(p.z > 0 ? FRONT_HIPS : BACK_HIPS, p.x, p.y, 1);
  // Under the band.
  return { d: 1.036 + 0.004 * Math.cos(p.x * 14) - p.y, press };
}

const axis = new Vector3();
/** Presses a point in toward the middle of what it lies round. */
function pressed(calm: Vector3, middle: Vector3, by: number): Vector3 {
  return calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);
}

const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.84;
const partingAt = (a: number): number => CROTCH + 0.065 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    const h = partingAt(a);
    return trunk(h, a, slack(h));
  }
  const t = (i - OUTER) / INNER;
  const behind = trunk(CROTCH, Math.PI, slack(CROTCH)).z;
  const front = trunk(CROTCH, 0, slack(CROTCH)).z;
  return new Vector3(0, CROTCH - 0.045 * Math.sin(Math.PI * t) ** 0.8, lerp(behind, front, t));
}

/** Bones above the hips follow the spine: there the band lies on it. */
const waistSkin = (p: Vector3): Skin => (p.y > 1.0 ? trunkSkin(p.y) : hipSkin(p.x >= 0 ? 'L' : 'R', p));

/** A point of the line where a leg is sewn to the hips. Both sheets take it from here, to the last digit, or pinholes would show between them. */
function joined(side: Side, i: number): Dot {
  const at = parting(i);
  at.x *= sideSign(side);
  const { d, press } = hipShade(at);
  return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: hipSkin(side, at) };
}

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, loose: true, color: C.plum,
    beyond: (i, j) => (j < 0 && i <= OUTER ? thighTop('L', i, 1) : j < 0 ? thighTop('R', round - i, 1) : undefined),
    at: (i, j) => {
      if (j === 0) return i <= OUTER ? joined('L', i) : joined('R', round - i);
      const a = (Math.PI * i) / OUTER;
      const h = lerp(partingAt(a), TOP, j / HIP_ROWS);
      const at = trunk(h, a, slack(h));
      const { d, press } = hipShade(at);
      return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: waistSkin(at) };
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
    lead.copy(trunk(start.y - 0.01, a, slack(start.y))).sub(start).multiplyScalar(14);
    // Toward the middle the cloth turns under instead of running on.
    lead.multiplyScalar(0.35 + 0.65 * Math.sin(a));
  } else lead.set(0.03, -0.12, 0);
  leg(THIGH, legAngle(i), slack(THIGH), goal);
  leg(THIGH - 0.01, legAngle(i), slack(THIGH), arrive).sub(goal).multiplyScalar(14);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  // Never past the middle: there is the other leg.
  p.x = Math.max(p.x, 0.004 * t);
  p.x *= sideSign(side);
  return p;
}

function trouserLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = JOIN_ROWS + ROWS.length - 1;
  const calm = (i: number, j: number): Vector3 => {
    if (j <= JOIN_ROWS) return thighTop(side, i, j);
    const y = ROWS[j - JOIN_ROWS]!;
    const p = leg(y, legAngle(i), slack(y));
    p.x = Math.max(p.x, 0.004) * s;
    return p;
  };
  sheet(b, {
    nu: ROUND, nv: rows, closed: true, flip: s > 0, loose: true, color: C.plum,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const h = lerp(partingAt(a), TOP, 1 / HIP_ROWS);
      const p = trunk(h, a, slack(h));
      p.x *= s;
      return p;
    },
    at: (i, j): Dot => {
      if (j === 0 && i <= OUTER) return joined(side, i);
      const at = calm(i, j);
      const { d } = folded(INSIDE[side], legAngle(i), at.y, 0.125);
      const { press } = folded(LEG_FOLDS[side], legAngle(i), at.y, RADIUS);
      // The folds of the leg begin below the line it shares with the hips; on that line it is pressed in as they are.
      const low = Math.max(0, 0.81 - at.y);
      const hip = at.y > 0.7 ? hipShade(at) : { d: 1, press: 0 };
      const near = Math.min(hip.d, d + Math.max(0, 0.04 - low * 1.2));
      return {
        p: pressed(at, spine.set(s * 0.14 * Math.min(1, j / 3), at.y, 0), press * Math.min(1, low * 16) + hip.press), calm: at,
        paint: shade(near), skin: j <= JOIN_ROWS ? hipSkin(side, at) : legSkin(side, at.y),
      };
    },
  });
}

const on = (side: Side): Surface => {
  const s = sideSign(side);
  return (h, a, off = 0) => {
    const p = leg(h, a, slack(h) + off);
    return p.setX(p.x * s);
  };
};

/**
 * The end of the leg rolled up twice: a heavy band of 6 cm, from inside the cloth round its lower fold and up to the open
 * edge. By height and how far it stands off the leg.
 */
const BAND: readonly (readonly [y: number, off: number])[] = [
  [0.292, 0.009], [0.274, 0.014], [0.27, 0.0195], [0.2745, 0.0245], [0.2975, 0.0255], [0.3015, 0.0215], [0.306, 0.0245], [0.329, 0.0255], [0.335, 0.0225], [0.328, 0.011],
];

function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 26;
  const at = (y: number, a: number, off: number): Vector3 => {
    // No edge is quite even, and behind it hangs a little lower.
    const p = leg(y, a, off + 0.0018 * Math.sin(a * 3 + s) + 0.001 * Math.sin(a * 5 + 2 * s));
    return p.set(p.x * s, y + 0.004 * Math.sin(a * 2 + 2 * s) + 0.006 * Math.cos(a), p.z);
  };
  sheet(b, {
    nu: cols, nv: BAND.length - 1, closed: true, flip: s < 0, loose: true, color: C.plum,
    at: (i, j): Dot => {
      const [y, off] = BAND[j]!;
      const a = (i * Math.PI * 2) / cols;
      const inside = (Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - 0.75) * 0.08;
      return { p: at(y, a, off), paint: j < 2 || j === 5 || j > 8 ? 0.2 : shade(inside), skin: legSkin(side, y) };
    },
  });
  // The side seam goes on over it.
  sewn(b, (h, a, off = 0) => at(h, a, 0.0255 + off), [[0.278, 1.45], [0.297, 1.45], [0.308, 1.45], [0.33, 1.45]], 0.002, (_, h) => legSkin(side, h), 0.0014);
}

/** Seams: down the middle behind and along the outside of each leg. */
function seams(b: MeshBuilder): void {
  const hip: Surface = (h, a, off = 0) => trunk(h, a, slack(h) + off);
  const skin = (p: Vector3): Skin => waistSkin(p);
  sewn(b, hip, [1.045, 1.01, 0.98, 0.95, 0.92, 0.89, 0.865, 0.845].map((h) => [h, Math.PI] as const), 0.0022, skin, 0.003);
  for (const side of SIDES) {
    // Above the folds that cross it.
    sewn(b, on(side), Array.from({ length: 21 }, (_, k) => [0.75 - k * 0.0203, 1.45] as const), 0.0022, (p) => legSkin(side, p.y), 0.0066);
    const s = sideSign(side);
    sewn(b, hip, [1.04, 1.01, 0.98, 0.95, 0.92].map((h) => [h, s * 1.5] as const), 0.0022, skin, 0.003);
  }
}

interface Patch { side: Side; high: number; angle: number; wide: number; tall: number; tilt: number; color: number; thread: number }
const PATCHES: readonly Patch[] = [
  { side: 'L', high: 0.545, angle: 0.22, wide: 0.088, tall: 0.098, tilt: 0.16, color: C.patch, thread: C.linen },
  { side: 'R', high: 0.46, angle: 2.15, wide: 0.07, tall: 0.082, tilt: -0.2, color: C.patchTwo, thread: C.linen },
];

/** A piece of other cloth sewn on a little aslant with long stitches, one corner cut askew. */
function patch(b: MeshBuilder, o: Patch): void {
  const [cols, rows] = [6, 7];
  const cloth = on(o.side);
  const spot = (x: number, y: number, off: number): Vector3 =>
    cloth(o.high + y * Math.cos(o.tilt) - x * Math.sin(o.tilt), o.angle + (x * Math.cos(o.tilt) + y * Math.sin(o.tilt)) / RADIUS, off);
  sheet(b, {
    nu: cols, nv: rows, flip: o.side === 'R', loose: true, color: o.color,
    at: (i, j) => {
      const [u, v] = [(i / cols) * 2 - 1, (j / rows) * 2 - 1];
      const round = 1 - 0.09 * (u * v) ** 2;
      const p = spot((u * o.wide * round) / 2 + 0.002 * Math.sin(v * 4), (v * o.tall * round) / 2 + 0.004 * u * v + 0.0015 * Math.sin(u * 5), 0.0075);
      return { p, skin: legSkin(o.side, p.y), paint: shade((o.angle > 1 ? 0.6 + u : 1) * 0.05) };
    },
    back: { thickness: 0.0065, color: o.color, only: () => false },
  });
  const stitch = (x0: number, y0: number, x1: number, y1: number): void =>
    sewn(b, (h, a, off = 0) => spot(a, h, off), [[y0, x0], [(y0 + y1) / 2, (x0 + x1) / 2], [y1, x1]], 0.0038, (p) => legSkin(o.side, p.y), 0.0098, o.thread);
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4 - 0.5;
    for (const s of [1, -1]) {
      stitch(t * o.wide - 0.002, s * (o.tall / 2 - 0.009), t * o.wide + 0.003, s * (o.tall / 2 + 0.0075));
      stitch(s * (o.wide / 2 - 0.009), t * o.tall - 0.002, s * (o.wide / 2 + 0.0075), t * o.tall + 0.003);
    }
  }
}

/** The folds pulled from the crotch and down from the band, then those of each leg. */
function drawn(b: MeshBuilder): void {
  creases(b, (h, a, off = 0) => trunk(h, a, slack(h) + off), HIP_FOLDS, HIP_RADIUS, (_h, _a, p) => waistSkin(p), C.plum, 0.0036);
  for (const side of SIDES) creases(b, on(side), LEG_FOLDS[side], RADIUS, (h) => legSkin(side, h), C.plum, 0.0048);
}

export function trousers(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) {
    trouserLeg(b, side);
    cuff(b, side);
  }
  drawn(b);
  seams(b);
  for (const o of PATCHES) patch(b, o);
}
