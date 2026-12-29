/** Her red trousers: high at the waist, roomy at hip and thigh, narrow at the knee, turned up over the calf. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { C } from './build';
import { button } from './figureFittings';
import { hipSkin, leg, legSkin, trunk, trunkSkin } from './figureForm';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 21;
const INNER = 6;
const ROUND = OUTER + INNER;
/** Rows over the hips, from there to the thigh, and down the leg to inside the turned-up cuff. */
const HIP_ROWS = 8;
const JOIN_ROWS = 6;
const TOP = 1.03;
const THIGH = 0.745;
const END = 0.312;

/** How far the cloth stands off: close at the waist, and pushed up in two soft rolls over the cuff. */
const slack = (y: number): number => 0.004 + 0.0035 * smoothstep((y - 1.0) / 0.03) + 0.001 * smoothstep((0.42 - y) / 0.07) + 0.003 * bell(y - 0.366, 0.011) + 0.0012 * bell(y - 0.394, 0.012);

/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.87;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;

/** Heights of the rows down the leg: closer where the knee bends and where the cloth is stacked. */
const ROWS: readonly number[] = (() => {
  const rows = [THIGH];
  while (rows[rows.length - 1]! > END + 0.008) {
    const y = rows[rows.length - 1]!;
    rows.push(y - (y < 0.58 && y > 0.41 ? 0.0185 : y < 0.41 ? 0.0155 : 0.031));
  }
  return rows;
})();

/** Pressed into the hips, by her left (+) and the height: from the crotch outward, and under the seat. */
const FRONT_HIPS: readonly Fold[] = [[0.02, 0.852, 0.12, 0.9, 0.026, 0.0025, -0.007], [-0.02, 0.852, -0.12, 0.905, 0.026, 0.0025, 0.007]];
const BACK_HIPS: readonly Fold[] = [[0.01, 0.824, 0.145, 0.81, 0.036, 0.0015, 0.014], [-0.01, 0.824, -0.145, 0.808, 0.036, 0.0015, -0.014]];
/** The same drawn, by the angle from the front toward her left. */
const HIP_FOLDS: readonly Fold[] = [
  [0.08, 0.851, 0.95, 0.897, 0.017, 0, -0.007], [-0.08, 0.851, -1.02, 0.903, 0.018, 0, 0.008],
];

/** Round a leg, by the angle from the front to the outside and the height: few, long and pointed, the cloth between them calm. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // The roomy thigh falls in to the knee.
    [1.5, 0.545, 0.35, 0.665, 0.019, 0.003, -0.009], [-1.5, 0.548, -0.45, 0.628, 0.015, 0.003, 0.007],
    // Behind and above the knee.
    [1.45, 0.528, 3.7, 0.503, 0.021, 0.003, 0.009], [4.6, 0.482, 2.6, 0.466, 0.017, 0.003, 0.006], [-0.95, 0.541, 0.5, 0.532, 0.012, 0.002, 0.005],
    // Stacked twice over the cuff, and one long pull down the calf.
    [2.2, 0.392, 0.05, 0.374, 0.014, 0.003, 0.007], [-1.75, 0.379, -0.1, 0.362, 0.013, 0.003, -0.005], [1.6, 0.476, 0.7, 0.402, 0.013, 0.002, 0.006],
  ],
  R: [
    [1.55, 0.54, 0.3, 0.652, 0.018, 0.003, -0.009], [-1.5, 0.552, -0.4, 0.64, 0.016, 0.003, 0.007],
    [1.5, 0.524, 3.8, 0.5, 0.021, 0.003, 0.009], [4.5, 0.486, 2.5, 0.465, 0.017, 0.003, 0.006], [-0.9, 0.536, 0.6, 0.529, 0.012, 0.002, 0.005],
    [-1.7, 0.395, 0.2, 0.376, 0.014, 0.003, -0.006], [2.0, 0.381, 0.35, 0.363, 0.013, 0.003, 0.005], [1.55, 0.468, 0.6, 0.396, 0.013, 0.002, 0.006],
  ],
};
/** The inside of thigh and calf, away from the light. */
const INSIDE: Record<Side, readonly Fold[]> = {
  L: [[-1.8, 0.86, -1.5, 0.51, 0.095], [-1.75, 0.47, -1.45, 0.24, 0.05]],
  R: [[-1.78, 0.86, -1.45, 0.5, 0.1], [-1.75, 0.47, -1.5, 0.24, 0.052]],
};

/** The shade over the hips at a place of the body. */
function hipShade(p: Vector3): { d: number; press: number } {
  const { press } = folded(p.z > 0 ? FRONT_HIPS : BACK_HIPS, p.x, p.y, 1);
  // Under the belt, but not above it.
  return { d: p.y > 0.99 ? 1 : 0.944 + 0.006 * Math.cos(p.x * 20) - p.y, press };
}

const axis = new Vector3();
/** Presses a point in toward the middle of what it lies round. */
function pressed(calm: Vector3, middle: Vector3, by: number): Vector3 {
  return calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);
}

const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.843;
const partingAt = (a: number): number => CROTCH + 0.043 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    return trunk(partingAt(a), a, 0.004);
  }
  const t = (i - OUTER) / INNER;
  const behind = trunk(CROTCH, Math.PI, 0.004).z;
  const front = trunk(CROTCH, 0, 0.004).z;
  return new Vector3(0, CROTCH - 0.033 * Math.sin(Math.PI * t) ** 0.8, lerp(behind, front, t));
}

/** Bones above the hips follow the spine: there the belt lies on it. */
const waistSkin = (p: Vector3): Skin => (p.y > 0.945 ? trunkSkin(p.y) : hipSkin(p.x >= 0 ? 'L' : 'R', p));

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
    nu: round, nv: HIP_ROWS, closed: true, loose: true, color: C.trousers,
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
  // Over the upper edge and a little way down inside.
  sheet(b, {
    nu: round, nv: 2, closed: true, color: C.redDeep,
    at: (i, j) => {
      const p = trunk(j < 2 ? TOP : TOP - 0.02, (Math.PI * i) / OUTER, slack(TOP) - (j > 0 ? 0.004 : 0));
      return { p, skin: waistSkin(p) };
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
    lead.copy(trunk(start.y - 0.01, a, 0.004)).sub(start).multiplyScalar(10);
    // Toward the middle the cloth turns under instead of running on.
    lead.multiplyScalar(0.35 + 0.65 * Math.sin(a));
  } else lead.set(0.02, -0.09, 0);
  leg(THIGH, legAngle(i), slack(THIGH), goal);
  leg(THIGH - 0.01, legAngle(i), slack(THIGH), arrive).sub(goal).multiplyScalar(11);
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
    const y = ROWS[j - JOIN_ROWS]!;
    const p = leg(y, legAngle(i), slack(y));
    p.x *= s;
    return p;
  };
  sheet(b, {
    nu: ROUND, nv: rows, closed: true, flip: s > 0, loose: true, color: C.trousers,
    beyond: (i, j) => {
      const outer = i % ROUND;
      if (j >= 0 || outer > OUTER) return undefined;
      const a = (Math.PI * outer) / OUTER;
      const p = trunk(lerp(partingAt(a), TOP, 1 / HIP_ROWS), a, 0.004);
      p.x *= s;
      return p;
    },
    at: (i, j): Dot => {
      if (j === 0 && i <= OUTER) return joined(side, i);
      const at = calm(i, j);
      const { d } = folded(INSIDE[side], legAngle(i), at.y, 0.085);
      const { press } = folded(LEG_FOLDS[side], legAngle(i), at.y, 0.068);
      // The folds of the leg begin below the line it shares with the hips; on that line it is pressed in as they are.
      const low = Math.max(0, 0.82 - at.y);
      const hip = at.y > 0.725 ? hipShade(at) : { d: 1, press: 0 };
      const near = Math.min(hip.d, d + Math.max(0, 0.03 - low * 1.2));
      return {
        p: pressed(at, spine.set(s * 0.095 * Math.min(1, j / 3), at.y, 0), press * Math.min(1, low * 20) + hip.press), calm: at,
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
 * The end of the leg turned up twice: a flat band of 5 cm, from inside the cloth round its lower fold and up to the open
 * edge. By height and how far it stands off the leg.
 */
const BAND: readonly (readonly [y: number, off: number])[] = [[0.31, 0.005], [0.3015, 0.0085], [0.3, 0.0112], [0.3035, 0.0132], [0.322, 0.0128], [0.3245, 0.0104], [0.327, 0.0118], [0.347, 0.0124], [0.3505, 0.0112], [0.346, 0.0055]];

function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 24;
  const at = (y: number, a: number, off: number): Vector3 => {
    // No edge is quite even, and behind it hangs a little lower.
    const p = leg(y, a, off + 0.0008 * Math.sin(a * 3 + s));
    return p.set(p.x * s, y + 0.0022 * Math.sin(a * 2 + 2 * s) + 0.003 * Math.cos(a), p.z);
  };
  sheet(b, {
    nu: cols, nv: BAND.length - 1, closed: true, flip: s < 0, loose: true, color: C.redDeep,
    at: (i, j): Dot => {
      const [y, off] = BAND[j]!;
      const a = (i * Math.PI * 2) / cols;
      const inside = Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) < 0.75;
      return { p: at(y, a, off), paint: j < 2 || j === 5 ? 0.2 : inside ? 0.25 : 1, skin: legSkin(side, y) };
    },
  });
  // The side seam goes on over it.
  thread(b, (h, a, off = 0) => at(h, a, 0.0132 + off), [[0.304, 1.45], [0.322, 1.45], [0.328, 1.45], [0.348, 1.45]], 0.0015, (_, h) => legSkin(side, h), C.ink, 0.001);
}

/** Seams: down the middle, along the outside of each leg, and the buttoned flap in front with its two rows of brass. */
function seams(b: MeshBuilder): void {
  const hip: Surface = (h, a, off = 0) => trunk(h, a, slack(h) + off);
  const skin = (p: Vector3): Skin => waistSkin(p);
  thread(b, hip, [0.95, 0.93, 0.91, 0.89, 0.87, 0.848].map((h) => [h, Math.PI] as const), 0.0016, skin, C.ink, 0.0024);
  thread(b, hip, [0.866, 0.858, 0.848].map((h) => [h, 0] as const), 0.0016, skin, C.ink);
  // The flap: down on both sides and across below, its corners cut.
  const flap = [[0.962, 0.6], [0.94, 0.585], [0.918, 0.56], [0.896, 0.53], [0.882, 0.5], [0.8725, 0.42], [0.87, 0.3], [0.8685, 0.15]] as const;
  thread(b, hip, [...flap, [0.868, 0] as const, ...[...flap].reverse().map(([h, a]) => [h, -a] as const)], 0.0019, skin, C.ink, 0.002);
  for (const s of [1, -1]) {
    for (const [h, a] of [[0.946, 0.44], [0.92, 0.41], [0.894, 0.37]] as const) button(b, seatOn(hip, h, s * a, 0.003, waistSkin(hip(h, s * a))), 0.0092);
  }
  for (const side of SIDES) {
    const line = Array.from({ length: 23 }, (_, k) => [0.755 - k * 0.0182, 1.45] as const);
    // Above the folds that cross it.
    thread(b, on(side), line, 0.0016, (p) => legSkin(side, p.y), C.ink, 0.0042);
    // Over the hip the seam runs on under the belt.
    const s = sideSign(side);
    thread(b, hip, [0.95, 0.93, 0.91, 0.892].map((h) => [h, s * 1.5] as const), 0.0016, skin, C.ink, 0.0024);
  }
}

/** A square of darker cloth on her left thigh, a little aslant, held by long stitches. */
function patch(b: MeshBuilder): void {
  const [cols, rows] = [6, 6];
  const [high, mid, wide, tall, tilt] = [0.665, 0.42, 0.056, 0.062, 0.14];
  const thigh = on('L');
  const spot = (x: number, y: number, off: number): Vector3 =>
    thigh(high + y * Math.cos(tilt) - x * Math.sin(tilt), mid + (x * Math.cos(tilt) + y * Math.sin(tilt)) / 0.088, off);
  sheet(b, {
    nu: cols, nv: rows, color: C.redDeep,
    at: (i, j) => {
      const [u, v] = [(i / cols) * 2 - 1, (j / rows) * 2 - 1];
      // Its corners are rounded and its edges cut by hand.
      const round = 1 - 0.09 * (u * v) ** 2;
      const p = spot((u * wide * round) / 2 + 0.001 * Math.sin(v * 4), (v * tall * round) / 2 + 0.001 * Math.sin(u * 5), 0.0034);
      return { p, skin: legSkin('L', p.y) };
    },
    back: { thickness: 0.003, color: C.redDeep, only: () => false },
  });
  const stitch = (x0: number, y0: number, x1: number, y1: number): void =>
    thread(b, (h, a, off = 0) => spot(a, h, off), [[y0, x0], [(y0 + y1) / 2, (x0 + x1) / 2], [y1, x1]], 0.0024, (p) => legSkin('L', p.y), C.cream, 0.0052);
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4 - 0.5;
    for (const s of [1, -1]) {
      stitch(t * wide - 0.001, s * (tall / 2 - 0.0055), t * wide + 0.0015, s * (tall / 2 + 0.0045));
      stitch(s * (wide / 2 - 0.0055), t * tall - 0.001, s * (wide / 2 + 0.0045), t * tall + 0.0015);
    }
  }
}

/** The folds pulled from the crotch, then those of each leg. */
function drawn(b: MeshBuilder): void {
  creases(b, (h, a, off = 0) => trunk(h, a, slack(h) + off), HIP_FOLDS, 0.145, (_h, _a, p) => waistSkin(p), C.trousers, 0.0034);
  for (const side of SIDES) creases(b, on(side), LEG_FOLDS[side], 0.068, (h) => legSkin(side, h), C.trousers, 0.0032);
}

export function trousers(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) {
    trouserLeg(b, side);
    cuff(b, side);
  }
  drawn(b);
  seams(b);
  patch(b);
}
