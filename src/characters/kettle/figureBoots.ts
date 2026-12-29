/** Her calves in linen wraps, and her heavy ankle boots: shaped leather, laces, a thick sole and a riveted iron cap over the toes. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { fine, rivet } from './figureFittings';
import { leg, legSkin, squared } from './figureForm';

/**
 * Cuts through the boot from its top to the tip of the toe: number, the point in front or on top (forward, height), the
 * one behind or below, half the width, where across the middle lies, and how flat it is below.
 */
const CUT = curves([
  [0, 0.0475, 0.25, -0.0725, 0.25, 0.0575, 0.1065, 2.1], [1, 0.044, 0.22, -0.0675, 0.218, 0.0535, 0.1068, 2.1], [2, 0.0405, 0.188, -0.0588, 0.182, 0.0478, 0.107, 2.1],
  [3, 0.043, 0.16, -0.0565, 0.148, 0.0456, 0.1072, 2.1], [4, 0.051, 0.137, -0.063, 0.115, 0.0465, 0.1075, 2.1], [5, 0.0645, 0.12, -0.0735, 0.083, 0.0485, 0.108, 2.2],
  [6, 0.08, 0.1065, -0.0765, 0.054, 0.0495, 0.1083, 2.4], [7, 0.098, 0.0945, -0.062, 0.031, 0.0502, 0.109, 3], [8, 0.117, 0.0845, -0.012, 0.027, 0.0518, 0.1097, 3.6],
  [9, 0.136, 0.0785, 0.042, 0.027, 0.0545, 0.1105, 4], [10, 0.154, 0.0765, 0.086, 0.027, 0.0565, 0.1115, 4], [11, 0.171, 0.0735, 0.122, 0.027, 0.0555, 0.1125, 4],
  [12, 0.186, 0.066, 0.153, 0.027, 0.049, 0.1132, 3.6], [13, 0.198, 0.053, 0.179, 0.0275, 0.035, 0.1138, 3], [14, 0.2045, 0.038, 0.2, 0.028, 0.012, 0.114, 2.2],
]);

/** The left boot by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
function boot(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.1;
  const k = squared(c, low) * (1 + off / half);
  return out.set(CUT(cut, 6) + squared(s, low) * (CUT(cut, 5) + off), (y0 + y1) / 2 + (k * (y0 - y1)) / 2, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
}

const ROUND = 22;
const CUTS: readonly number[] = [0, 0.5, 1, 1.5, 2, 2.4, 2.8, 3.2, 3.6, 4, 4.4, 4.9, 5.4, 6, 6.6, 7.3, 8, 8.7, 9.4, 10.2];

/** Which cut of the shaft lies at a height. */
const CUT_AT = curves([[0.08, 6], [0.1015, 5], [0.126, 4], [0.154, 3], [0.185, 2], [0.219, 1], [0.25, 0]]);
/** By the angle and the height: pushed together over the ankle, each of its own length. */
const FOLDS: readonly Fold[] = [
  [1.95, 0.176, 0.75, 0.146, 0.013, 0.003, 0.005], [-1.9, 0.17, -0.72, 0.15, 0.012, 0.003, -0.004], [2.1, 0.205, 3.7, 0.168, 0.016, 0.003, 0.007],
  [1.5, 0.226, 0.85, 0.182, 0.011, 0.002, 0.004],
];
const INSIDE: readonly Fold[] = [[-1.75, 0.27, -1.45, 0.07, 0.04]];

function footSkin(side: Side, cut: number, p: Vector3): Skin {
  const [shin, foot, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 7) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[foot, -0.128]], 0.04);
  return chainSkin(p.z, foot, [[toe, 0.112]], 0.022);
}

/** On the boot of one side, the angle toward her left and the height counted in cuts downward, as `seatOn` wants it. */
const surface = (side: Side): Surface => (h, a, off = 0) => {
  const p = boot(-h, sideSign(side) * a, off);
  p.x *= sideSign(side);
  return p;
};

const middle = new Vector3();

function leather(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  sheet(b, {
    nu: ROUND, nv: CUTS.length - 1, closed: true, flip: s > 0, color: C.boot,
    at: (i, j) => {
      const cut = CUTS[j]!;
      const a = (i * Math.PI * 2) / ROUND;
      const calm = boot(cut, a);
      const press = cut < 6 ? folded(FOLDS, a, calm.y, 0.05).press : 0;
      const inner = cut < 6 ? folded(INSIDE, a, calm.y, 0.05).d : 1;
      // Under the rim at the top, where the toes bend before the iron, and low over the sole.
      const top = 0.232 - calm.y;
      const toes = Math.abs(cut - 8.75 + 0.7 * Math.abs(Math.sin(a))) * 0.018 - 0.005 + 0.02 * Math.max(0, -Math.cos(a));
      const d = Math.min(inner, cut < 2 ? top : 1, cut > 7 ? toes : 1);
      middle.set(CUT(cut, 6), (CUT(cut, 2) + CUT(cut, 4)) / 2, (CUT(cut, 1) + CUT(cut, 3)) / 2);
      const p = calm.clone().addScaledVector(middle.sub(calm).normalize(), press);
      const skin = footSkin(side, cut, calm);
      p.x *= s;
      calm.x *= s;
      return { p, calm, paint: shade(d), skin };
    },
  });
  const shaft: Surface = (h, a, off = 0) => {
    const p = boot(CUT_AT(h, 1), a, off);
    return p.setX(p.x * s);
  };
  creases(b, shaft, FOLDS, 0.05, (h, _a, p) => footSkin(side, CUT_AT(h, 1), p), C.boot);
}

/** The padded rim at the top, of brown leather. */
function rim(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const cols = 24;
  const profile = [[0.226, 0.0012], [0.2275, 0.0042], [0.24, 0.0062], [0.252, 0.005], [0.255, 0.001], [0.244, -0.004]] as const;
  sheet(b, {
    nu: cols, nv: profile.length - 1, closed: true, flip: s < 0, color: C.belt,
    at: (i, j): Dot => {
      const [y, off] = profile[j]!;
      const a = (i * Math.PI * 2) / cols;
      const p = boot(CUT_AT(Math.min(0.25, y), 1), a, off);
      // It rises a little behind.
      return { p: p.set(p.x * s, y - 0.004 * Math.cos(a), p.z), paint: j === 0 || j > 4 ? 0.2 : 1, skin: legSkin(side, 0.24) };
    },
  });
}

/** The tongue in front with its laces crossed over it, and brass eyelets on both sides. */
function laces(b: MeshBuilder, side: Side): void {
  const on = surface(side);
  const skin = (cut: number) => (p: Vector3): Skin => footSkin(side, cut, p);
  const holes = [1.25, 2.1, 2.95, 3.85, 4.8, 5.8] as const;
  const wide = (cut: number): number => lerp(0.36, 0.52, cut / 6);
  // The two edges of the leather beside the tongue meet over the instep.
  const edge = [1, 1.8, 2.6, 3.4, 4.2, 5, 5.8, 6.5].map((cut) => [-cut, wide(cut) + 0.16] as const);
  for (const s of [1, -1]) thread(b, on, [...edge.map(([h, a]) => [h, s * a] as const), [-7, s * 0.3], [-7.15, 0]], 0.0022, (p) => footSkin(side, 4, p), C.ink, 0.0022);
  holes.forEach((cut, k) => {
    const a = wide(cut);
    if (k + 1 < holes.length) {
      const next = holes[k + 1]!;
      for (const s of [1, -1]) {
        // The one that comes from her left lies on top.
        const lift = s > 0 ? 0.0062 : 0.0046;
        const line = [0, 0.25, 0.5, 0.75, 1].map((t) => [-lerp(cut, next, t), s * lerp(a, -wide(next), t)] as const);
        lace(b, on, line, lift, (h, p) => footSkin(side, -h, p));
      }
    }
    for (const s of [1, -1]) rivet(b, seatOn(on, -cut, s * (a + 0.02), 0.0036, skin(cut)(on(-cut, s * a))), 0.0042, C.brass);
  });
  // The bow: two loops and two ends that lie on the leather.
  const knot = 1.1;
  for (const s of [1, -1]) {
    lace(b, on, [[-knot, 0], [-0.85, s * 0.3], [-1.1, s * 0.58], [-1.6, s * 0.6], [-1.65, s * 0.35], [-knot - 0.12, 0]], 0.0078, (h, p) => footSkin(side, -h, p));
    lace(b, on, [[-knot, 0], [-1.7, s * 0.2], [-2.35, s * 0.42], [-2.75, s * 0.44]], 0.0088, (h, p) => footSkin(side, -h, p));
  }
}

/** A flat cord on the leather, 5 mm wide, with an edge that stands. */
function lace(b: MeshBuilder, on: Surface, line: readonly (readonly [h: number, a: number])[], off: number, skin: (h: number, p: Vector3) => Skin): void {
  const points = line.map(([h, a]) => on(h, a, off));
  const way = new Vector3();
  const rows = line.map(([h, a], i) => {
    const p = points[i]!;
    const out = on(h, a, off + 0.01).sub(p).normalize();
    way.copy(points[Math.min(line.length - 1, i + 1)]!).sub(points[Math.max(0, i - 1)]!).normalize();
    const side = out.clone().cross(way).normalize();
    return { p, out, side, bones: skin(h, p) };
  });
  fine(b, 0.45, () => sheet(b, {
    nu: 2, nv: line.length - 1, color: C.wrap, flip: true,
    at: (i, j) => {
      const { p, out, side, bones } = rows[j]!;
      return { p: p.clone().addScaledVector(side, (i - 1) * 0.0026).addScaledVector(out, i === 1 ? 0.0008 : 0), skin: bones, calm: p.clone().addScaledVector(side, (i - 1) * 0.0026) };
    },
  }));
}

/** The iron cap: a round bumper with a turned edge and rivets along it. */
function toeCap(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [cols, rows] = [16, 8];
  const edge = (a: number): number => 9.55 + 1.0 * smoothstep(Math.abs(a) / 2);
  sheet(b, {
    nu: cols, nv: rows, flip: s > 0, color: C.iron,
    at: (i, j) => {
      const a = lerp(-2.05, 2.05, i / cols);
      const cut = lerp(edge(a), 14, j === 0 ? 0 : 0.07 + 0.93 * ((j - 1) / (rows - 1)) ** 0.85);
      const p = boot(cut, j === rows ? 0 : a, j < 2 ? 0.0055 : 0.0044);
      if (j === rows) p.y = lerp(p.y, 0.03, 0.5);
      p.y = Math.max(0.0285, p.y);
      p.x *= s;
      return { p, skin: footSkin(side, cut, p) };
    },
    back: { thickness: 0.004, color: C.ironDeep, hem: C.ironDeep, only: () => false },
  });
  const on = surface(side);
  for (const a of [-1.45, -0.87, -0.29, 0.29, 0.87, 1.45]) {
    const cut = edge(a) + 0.62;
    rivet(b, seatOn(on, -cut, a, 0.0048, footSkin(side, cut, on(-cut, a))), 0.0043, C.brass);
  }
}

/** The outline of the sole from the heel round the outer side to the toe and back: forward and across from its middle line. */
const HALF: readonly (readonly [z: number, across: number])[] = [
  [-0.0835, 0], [-0.0815, 0.021], [-0.072, 0.0385], [-0.05, 0.0485], [-0.02, 0.0495], [0.012, 0.0505], [0.045, 0.0545], [0.08, 0.0592], [0.112, 0.0612], [0.142, 0.0595], [0.168, 0.0535], [0.189, 0.0415], [0.204, 0.0245], [0.2105, 0],
];

/** Heavy and flat, 3 cm thick, cut out before the heel; a brown welt runs round it under the leather. */
function sole(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const [foot, toe] = side === 'L' ? [B.footL, B.toeL] : [B.footR, B.toeR];
  const line = [...HALF, ...HALF.slice(1, -1).reverse().map(([z, x]) => [z, -x * 0.96] as const)];
  const cx = (z: number): number => 0.1075 + 0.0065 * smoothstep((z + 0.02) / 0.2);
  // From the middle below over the edge up to the welt: height, share of the width, colour.
  const steps = [[0, 0.93, C.ink], [0.004, 1, C.ink], [0.0215, 0.985, C.ink], [0.022, 1.03, C.belt], [0.0295, 1.03, C.belt], [0.031, 0.9, C.belt]] as const;
  const hollow = (z: number): number => 0.0105 * clamp01(1.4 - Math.abs(z - 0.014) / 0.02);
  sheet(b, {
    nu: line.length, nv: steps.length - 1, closed: true, flip: s > 0, color: (_, j) => steps[Math.min(j + 1, steps.length - 1)]![2],
    at: (i, j) => {
      const [z, x] = line[i]!;
      const [y, share] = steps[j]!;
      const long = lerp(0.0635, z, share);
      return { p: new Vector3(s * (cx(z) + x * share), y + (j < 2 ? hollow(z) : 0), long), skin: chainSkin(z, foot, [[toe, 0.112]], 0.022), paint: j < 1 ? 0.3 : 1 };
    },
  });
  // Its under side, as strips from edge to edge.
  sheet(b, {
    nu: 1, nv: HALF.length - 1, flip: s < 0, color: C.ink,
    at: (i, j) => {
      const [z, x] = HALF[j]!;
      const long = lerp(0.0635, z, 0.93);
      return { p: new Vector3(s * (cx(z) + (i === 0 ? -0.96 : 1) * x * 0.93), hollow(z), long), skin: chainSkin(z, foot, [[toe, 0.112]], 0.022), paint: 0.3 };
    },
  });
}

/** Linen wound round the calf in rising turns, each lapping over the one below it, from inside the boot to inside the trousers. */
const TURNS = 4.6;
const PITCH = 0.0205;
const WIDTH = 0.0275;
const FROM = 0.2325;

function wraps(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const nu = Math.round(TURNS * 14);
  const at = (turn: number, v: number, more = 0): Vector3 => {
    const a = turn * Math.PI * 2;
    // Not wound by a machine: each turn has its own slant.
    const y = FROM + PITCH * turn + WIDTH * v + 0.004 * Math.sin(a + turn * 1.7) - 0.004;
    const p = leg(y, a, 0.0022 + 0.0042 * (1 - v) + more);
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu, nv: 2, flip: s < 0, color: C.wrap,
    at: (i, j) => {
      const turn = (i / nu) * TURNS;
      const v = j / 2;
      const a = turn * Math.PI * 2;
      const inside = Math.abs(Math.atan2(Math.sin(a + 1.6), Math.cos(a + 1.6))) - 0.7;
      const p = at(turn, v);
      return { p, paint: shade(Math.min(inside * 0.05, 0.302 - p.y)), skin: legSkin(side, p.y) };
    },
    back: { thickness: 0.002, color: C.wrap, only: () => false },
  });
}

/** The end of the linen on her left calf: it comes out from under the last turn and falls over the rim of the boot in one soft wave. */
function looseEnd(b: MeshBuilder): void {
  const [cols, rows] = [3, 9];
  const at = (u: number, v: number): Vector3 => {
    const y = 0.284 - 0.098 * v;
    // It turns a little as it hangs, and one edge is torn off longer.
    const a = 0.85 + u * 0.44 + 0.3 * v * v;
    const away = 0.0085 + 0.0165 * smoothstep((v - 0.12) / 0.32) - 0.006 * smoothstep((v - 0.55) / 0.45) + 0.0045 * Math.sin(v * 6.5) * v + 0.008 * u * v;
    return leg(Math.max(0.24, y), a, away).setY(y - 0.012 * u * v);
  };
  sheet(b, {
    nu: cols, nv: rows, flip: true, loose: true, color: C.wrap,
    at: (i, j) => ({ p: at(i / cols - 0.5, j / rows), skin: legSkin('L', 0.27), paint: shade(Math.min((j / rows) * 0.09 - 0.01, Math.abs(j / rows - 0.62) * 0.09 - 0.008)) }),
    back: { thickness: 0.0018, color: C.wrap, paint: () => 0.2 },
  });
}

export function boots(b: MeshBuilder): void {
  for (const side of SIDES) {
    wraps(b, side);
    leather(b, side);
    rim(b, side);
    laces(b, side);
    toeCap(b, side);
    sole(b, side);
  }
  looseEnd(b);
}
