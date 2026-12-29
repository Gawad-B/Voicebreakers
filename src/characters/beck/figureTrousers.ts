/** His oilskin trousers: stiff heavy cloth in flat planes that breaks sharply at hip and knee, stuffed into the boots and bagging over their tops. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { strap } from '../kettle/figureFittings';
import { sewn } from '../marrow/figureFittings';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { hipSkin, leg, legSkin, trunk, trunkSkin } from './figureForm';

/** Cells round the outer side of a leg, from the middle in front to the middle behind, and under the crotch. */
const OUTER = 20;
const INNER = 6;
const ROUND = OUTER + INNER;
/** Rows over the hips and from there to the thigh. */
const HIP_ROWS = 7;
const JOIN_ROWS = 6;
const TOP = 1.0;
const THIGH = 0.755;
/** Heights of the rows down the leg: closer where the knee breaks and where the cloth bags over the boot. */
const ROWS = [THIGH, 0.725, 0.695, 0.665, 0.635, 0.608, 0.585, 0.565, 0.548, 0.532, 0.516, 0.5, 0.484, 0.468, 0.452, 0.438, 0.425, 0.413, 0.402, 0.394, 0.3885, 0.385] as const;

/** How far the cloth stands off: roomy on the thigh, and thrown out over the boot before it goes in. */
const SLACK = curves([
  [0.385, 0.001], [0.3885, 0.017], [0.394, 0.0265], [0.404, 0.0325], [0.418, 0.0315], [0.438, 0.0235], [0.465, 0.0135], [0.5, 0.0095], [0.532, 0.0085], [0.56, 0.0105],
  [0.62, 0.013], [0.7, 0.013], [0.76, 0.0115], [0.85, 0.009], [0.93, 0.0075], [1.0, 0.006],
]);
export function slack(y: number, angle = 0): number {
  const bag = smoothstep((0.47 - y) / 0.06);
  return SLACK(y, 1) * (1 + bag * (0.16 * Math.sin(angle * 2 + 1) + 0.1 * Math.sin(angle * 5)));
}

/** The column in the middle of the front lies this far round the inside of the thigh. */
const FIRST = -0.87;
const legAngle = (i: number): number => FIRST + (i * Math.PI * 2) / ROUND;

/** Pressed into the hips, by his left (+) and the height: from the crotch outward, and under the seat. */
const FRONT_HIPS: readonly Fold[] = [[0.02, 0.85, 0.15, 0.9, 0.03, 0.004, -0.004], [-0.02, 0.85, -0.15, 0.905, 0.03, 0.004, 0.004]];
const BACK_HIPS: readonly Fold[] = [[0.01, 0.824, 0.165, 0.812, 0.04, 0.003, 0.01], [-0.01, 0.824, -0.165, 0.81, 0.04, 0.003, -0.01]];
/** The same drawn, by the angle from the front toward his left: straight and sharp, as stiff cloth breaks. */
const HIP_FOLDS: readonly Fold[] = [
  [0.04, 0.852, 0.72, 0.905, 0.022, 0, -0.002], [-0.04, 0.852, -0.78, 0.91, 0.023, 0, 0.002],
];

/** Round a leg, by the angle from the front to the outside and the height: few, straight, broad where they begin. */
const LEG_FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    // The plane of the thigh breaks to the knee.
    [1.35, 0.565, 0.55, 0.7, 0.03, 0.005, -0.002], [-1.45, 0.565, -0.55, 0.66, 0.024, 0.005, 0.002],
    // Under the knee cap, and behind it.
    [-0.75, 0.497, 0.95, 0.482, 0.02, 0.005, -0.004], [1.5, 0.535, 3.5, 0.508, 0.028, 0.005, 0.004], [4.6, 0.49, 2.6, 0.468, 0.022, 0.005, 0.003],
    // Thrown up out of the bag over the boot.
    [0.35, 0.398, 0.75, 0.465, 0.024, 0.005, 0], [1.75, 0.398, 1.45, 0.472, 0.026, 0.005, 0], [-0.7, 0.398, -0.5, 0.452, 0.02, 0.004, 0], [2.9, 0.398, 3.2, 0.462, 0.026, 0.005, 0],
  ],
  R: [
    [1.4, 0.56, 0.5, 0.69, 0.029, 0.005, -0.002], [-1.45, 0.57, -0.5, 0.67, 0.025, 0.005, 0.002],
    [-0.65, 0.492, 1.05, 0.486, 0.02, 0.005, -0.004], [1.55, 0.53, 3.6, 0.505, 0.028, 0.005, 0.004], [4.5, 0.492, 2.5, 0.466, 0.022, 0.005, 0.003],
    [0.5, 0.398, 0.3, 0.462, 0.023, 0.005, 0], [1.6, 0.398, 1.85, 0.468, 0.026, 0.005, 0], [-0.55, 0.398, -0.75, 0.455, 0.02, 0.004, 0], [3.1, 0.398, 2.8, 0.466, 0.026, 0.005, 0],
  ],
};
/** The inside of thigh and calf, away from the light. */
const INSIDE: Record<Side, readonly Fold[]> = {
  L: [[-1.8, 0.86, -1.5, 0.52, 0.11], [-1.75, 0.49, -1.45, 0.34, 0.07]],
  R: [[-1.78, 0.86, -1.45, 0.51, 0.115], [-1.75, 0.49, -1.5, 0.34, 0.07]],
};
const RADIUS = 0.085;

/** The shade over the hips at a place of the body: the jumper throws it. */
function hipShade(p: Vector3): { d: number; press: number } {
  return { d: 0.936 + 0.05 * Math.abs(p.x) - p.y, press: folded(p.z > 0 ? FRONT_HIPS : BACK_HIPS, p.x, p.y, 1).press };
}

const axis = new Vector3();
/** Presses a point in toward the middle of what it lies round. */
const pressed = (calm: Vector3, middle: Vector3, by: number): Vector3 => calm.clone().addScaledVector(axis.copy(middle).sub(calm).setY(0).normalize(), by);

const spine = new Vector3();

/** Where the front runs under between the legs, and how the line of the hip rises from there to the side. */
const CROTCH = 0.84;
const partingAt = (a: number): number => CROTCH + 0.05 * Math.sin(a) ** 2;

/** The line where the legs part: outside it runs up over the hip, inside it goes under from back to front. */
function parting(i: number): Vector3 {
  if (i <= OUTER) {
    const a = (Math.PI * i) / OUTER;
    return trunk(partingAt(a), a, slack(partingAt(a)));
  }
  const t = (i - OUTER) / INNER;
  const behind = trunk(CROTCH, Math.PI, slack(CROTCH)).z;
  const front = trunk(CROTCH, 0, slack(CROTCH)).z;
  return new Vector3(0, CROTCH - 0.035 * Math.sin(Math.PI * t) ** 0.8, lerp(behind, front, t));
}

/** Bones above the hips follow the spine: there the band and the hem lie on it. */
const waistSkin = (p: Vector3): Skin => (p.y > 0.965 ? trunkSkin(p.y) : hipSkin(p.x >= 0 ? 'L' : 'R', p));

/** A point of the line where a leg is sewn to the hips. Both sheets take it from here, or pinholes would show between them. */
function joined(side: Side, i: number): Dot {
  const at = parting(i);
  at.x *= sideSign(side);
  const { d, press } = hipShade(at);
  return { p: pressed(at, spine.set(0, at.y, 0), press), calm: at, paint: shade(d), skin: hipSkin(side, at) };
}

function hips(b: MeshBuilder): void {
  const round = OUTER * 2;
  sheet(b, {
    nu: round, nv: HIP_ROWS, closed: true, loose: true, color: C.oilskin,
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
    lead.copy(trunk(start.y - 0.01, a, slack(start.y))).sub(start).multiplyScalar(10);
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

/** The bag hangs lower here and there. */
const sag = (y: number, a: number): number => y + 0.004 * smoothstep((0.43 - y) / 0.03) * Math.sin(a * 3 + 0.5);

function trouserLeg(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const rows = JOIN_ROWS + ROWS.length - 1;
  const calm = (i: number, j: number): Vector3 => {
    if (j <= JOIN_ROWS) return thighTop(side, i, j);
    const y = ROWS[j - JOIN_ROWS]!;
    const a = legAngle(i);
    const p = leg(y, a, slack(y, a));
    return p.set(p.x * s, sag(y, a), p.z);
  };
  sheet(b, {
    nu: ROUND, nv: rows, closed: true, flip: s > 0, loose: true, color: C.oilskin,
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
      const { d } = folded(INSIDE[side], legAngle(i), at.y, RADIUS);
      const { press } = folded(LEG_FOLDS[side], legAngle(i), at.y, RADIUS);
      // The folds of the leg begin below the line it shares with the hips; on that line it is pressed in as they are.
      const low = Math.max(0, 0.82 - at.y);
      const hip = at.y > 0.735 ? hipShade(at) : { d: 1, press: 0 };
      const near = Math.min(hip.d, d + Math.max(0, 0.03 - low * 1.2), at.y - 0.399);
      return {
        p: pressed(at, spine.set(s * 0.14 * Math.min(1, j / 3), at.y, 0), press * Math.min(1, low * 20) + hip.press), calm: at,
        paint: shade(near), skin: j <= JOIN_ROWS ? hipSkin(side, at) : legSkin(side, at.y),
      };
    },
  });
}

/** The cloth of one leg, angles from the front to the outside. */
const on = (side: Side): Surface => {
  const s = sideSign(side);
  return (h, a, off = 0) => {
    const p = leg(h, a, slack(h, a) + off);
    return p.set(p.x * s, sag(h, a), p.z);
  };
};
const hip: Surface = (h, a, off = 0) => trunk(h, a, slack(h) + off);

/** The band of the trousers, where the braces are buttoned on: under the hem of the jumper and a hand's breadth down. */
export const BAND = 0.973;
const BAND_OFF = 0.0065;
export const waistband: Surface = (h, a, off = 0) => trunk(h, a, slack(h) + BAND_OFF + off);

function band(b: MeshBuilder): void {
  strap(b, hip, { line: () => BAND, half: 0.03, off: BAND_OFF, thick: 0.0065, cols: 44, color: C.oilskin, skin: (h) => trunkSkin(h) });
  const round = Array.from({ length: 49 }, (_, k) => [0.95, (k * Math.PI) / 24 - Math.PI] as const);
  sewn(b, waistband, round, 0.0016, (_, h) => trunkSkin(h), 0.0012, C.ink);
}

function seams(b: MeshBuilder): void {
  const skin = (p: Vector3): Skin => waistSkin(p);
  sewn(b, hip, [0.94, 0.92, 0.9, 0.88, 0.862, 0.845].map((h) => [h, Math.PI] as const), 0.002, skin, 0.003, C.ink);
  // The fly, with its flap stitched down on his left.
  sewn(b, hip, [0.94, 0.915, 0.89, 0.868, 0.85].map((h) => [h, 0] as const), 0.002, skin, 0.003, C.ink);
  sewn(b, hip, [[0.94, 0.115], [0.915, 0.113], [0.892, 0.1], [0.877, 0.065], [0.87, 0.012]], 0.0018, skin, 0.003, C.ink);
  for (const side of SIDES) {
    const s = sideSign(side);
    sewn(b, on(side), Array.from({ length: 20 }, (_, k) => [0.74 - k * 0.0172, 1.5] as const), 0.002, (p) => legSkin(side, p.y), 0.0042, C.ink);
    // A slanting pocket on each hip.
    sewn(b, hip, [[0.94, s * 0.62], [0.918, s * 0.72], [0.895, s * 0.86], [0.88, s * 1.02]], 0.0026, skin, 0.003, C.ink);
  }
}

/** Where the light lies on the oilskin: long straight-edged shapes with a light of their own, on the planes that look up and out. */
function shine(b: MeshBuilder): void {
  const held = b.line;
  b.line = 0;
  /** By height and the angles of its two edges, pointed above and below. */
  const streak = (f: Surface, rows: readonly (readonly [h: number, a0: number, a1: number])[], skin: (h: number, p: Vector3) => Skin): void => {
    const made = rows.map(([h, a0, a1]) => [a0, a1].map((a) => {
      const p = f(h, a, 0.0034);
      return { p, out: f(h, a, 0.014).sub(p).normalize(), h };
    }));
    const [p, q, r] = [made[1]![0]!.p, made[1]![1]!.p, made[2]![0]!.p];
    const outward = axis.copy(q).sub(p).cross(spine.copy(r).sub(p)).dot(made[1]![0]!.out) > 0;
    const ids = made.map((row) => row.map((k) => b.vertex(k.p, C.oilskin, skin(k.h, k.p), -0.5, { plain: k.out, paint: 0.9 })));
    for (let k = 0; k + 1 < ids.length; k++) {
      const [a, c, d, e] = [ids[k]![0]!, ids[k]![1]!, ids[k + 1]![1]!, ids[k + 1]![0]!];
      if (outward) b.quad(a, c, d, e);
      else b.quad(e, d, c, a);
    }
  };
  for (const side of SIDES) {
    const own = side === 'L' ? 0 : 0.07;
    const skin = (h: number): Skin => legSkin(side, h);
    streak(on(side), [[0.75, 0.62 + own, 0.66 + own], [0.728, 0.5 + own, 0.78 + own], [0.68, 0.48 + own, 0.72 + own], [0.63, 0.5 + own, 0.65 + own], [0.585, 0.54 + own, 0.56 + own]], skin);
    streak(on(side), [[0.725, 0.94 + own, 0.96 + own], [0.705, 0.89 + own, 0.98 + own], [0.665, 0.83 + own, 0.9 + own], [0.63, 0.79 + own, 0.8 + own]], skin);
  }
  b.line = held;
}

/** A darker piece over his left knee, sewn on with long stitches: it bends with the knee it lies on. */
function patch(b: MeshBuilder): void {
  const [cols, rows] = [8, 9];
  const [high, mid, wide, tall, tilt] = [0.545, 0.1, 0.098, 0.118, 0.07];
  const knee = on('L');
  const spot = (x: number, y: number, off: number): Vector3 => knee(high + y * Math.cos(tilt) - x * Math.sin(tilt), mid + (x * Math.cos(tilt) + y * Math.sin(tilt)) / 0.074, off);
  sheet(b, {
    nu: cols, nv: rows, color: C.patch, loose: true,
    at: (i, j) => {
      const [u, w] = [(i / cols) * 2 - 1, (j / rows) * 2 - 1];
      const round = 1 - 0.07 * (u * w) ** 2;
      const p = spot((u * wide * round) / 2 + 0.0015 * Math.sin(w * 4), (w * tall * round) / 2 + 0.0015 * Math.sin(u * 5), 0.0052);
      return { p, skin: legSkin('L', p.y), paint: shade(p.y - 0.494) };
    },
    back: { thickness: 0.005, color: C.patch, only: () => false },
  });
  const stitch = (x0: number, y0: number, x1: number, y1: number): void =>
    sewn(b, (h, a, off = 0) => spot(a, h, off), [[y0, x0], [(y0 + y1) / 2, (x0 + x1) / 2], [y1, x1]], 0.0034, (p) => legSkin('L', p.y), 0.0072, C.welt);
  for (let k = 0; k < 5; k++) {
    const t = (k + 0.5) / 5 - 0.5;
    for (const s of [1, -1]) {
      stitch(t * wide * 0.96 - 0.001, s * (tall / 2 - 0.008), t * wide * 0.96 + 0.002, s * (tall / 2 + 0.006));
      stitch(s * (wide / 2 - 0.008), t * tall * 0.96 - 0.001, s * (wide / 2 + 0.006), t * tall * 0.96 + 0.002);
    }
  }
}

export function trousers(b: MeshBuilder): void {
  hips(b);
  for (const side of SIDES) trouserLeg(b, side);
  creases(b, hip, HIP_FOLDS, 0.19, (_h, _a, p) => waistSkin(p), C.oilskin, 0.0036);
  for (const side of SIDES) creases(b, on(side), LEG_FOLDS[side], RADIUS, (h) => legSkin(side, h), C.oilskin, 0.0036);
  band(b);
  seams(b);
  shine(b);
  patch(b);
}
