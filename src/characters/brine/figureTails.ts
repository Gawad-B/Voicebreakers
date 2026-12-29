/** The two tails of their coat, from the waist to the knee behind. Each hangs from two spring chains, one at its outer edge and one beside the middle. */
import { Vector3 } from 'three';
import { clamp, clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { Side } from '../bones';
import { squared } from '../kettle/figureForm';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { seatOn, sheet, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { drape } from './figureDrape';
import type { Halves } from './figureDrape';
import { leg, trunk, trunkSkin } from './figureForm';
import { button } from './figureKit';

const TOP = 1.05;
const HEM = 0.42;
/** The way down at which they part. */
const VENT = 0.2;

/** The calm round of the hanging cloth: height, half width and how far behind. */
const ROUND = curves([
  [HEM, 0.236, 0.192], [0.55, 0.24, 0.193], [0.7, 0.243, 0.19], [0.8, 0.244, 0.186], [0.88, 0.24, 0.176], [0.96, 0.22, 0.156], [TOP, 0.18, 0.13],
]);
/** Its outer edge, by the way down: cut back from the hip to the hem. */
const edgeAt = (t: number): number => lerp(1.5, 2.26, smoothstep(t * 1.15) ** 0.8);
/** How far past the middle of the back a tail reaches. */
const OVER = 0.05;
/** Where that edge lies further down: the tails draw apart a little. */
const innerAt = (t: number): number => Math.PI + OVER - 0.13 * smoothstep((t - VENT) / (1 - VENT));

/** The long folds of each tail, by the share of the way from the outer edge to the middle, and how deep each is. */
const VALLEYS: Record<Side, readonly (readonly [u: number, deep: number])[]> = { L: [[0.33, 1], [0.7, 0.85]], R: [[0.37, 0.85], [0.72, 1]] };
/** Columns between the valleys; five to each valley. */
const US = (side: Side): number[] => {
  const [a, c] = VALLEYS[side].map(([u]) => u) as [number, number];
  const near = (u: number): number[] => [u - 0.095, u - 0.042, u, u + 0.042, u + 0.095];
  return [0, 0.06, 0.15, ...near(a), (a + c) / 2, ...near(c), 0.9, 1];
};
const ROWS: readonly number[] = [0, 0.05, 0.12, 0.21, 0.31, 0.41, 0.49, 0.51, 0.6, 0.69, 0.78, 0.87, 0.955, 1];
const LAST = ROWS.length - 1;
/** Rows sewn to the coat under the waist strap: they turn with the waist. */
const SEWN = 2;

const least = new Vector3();
const front = new Vector3();

/** The angle from the front of a place on one tail, always as on their left. */
const angleAt = (u: number, t: number): number => lerp(edgeAt(t), innerAt(t), u);

/** The hem hangs lowest in the middle of each tail, its outer corner rounded off. */
const downAt = (u: number, t: number): number => t - 0.13 * (1 - smoothstep(u / 0.4)) ** 2 * smoothstep((t - 0.52) / 0.48);

/** The cloth of a tail as on their left: `u` from the outer edge to the middle, `t` from the waist to the hem, with `folds` of its folds. */
function hanging(side: Side, u: number, t: number, folds: number, off = 0): Vector3 {
  const y = lerp(TOP, HEM, downAt(u, t));
  const a = angleAt(u, t);
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const grown = smoothstep(t * 1.5);
  let wave = 0.005 * grown;
  // Broad flat stretches of cloth between narrow valleys, each with one steeper side.
  for (const [v, deep] of VALLEYS[side]) wave -= 0.026 * deep * grown * bell(u - v, u > v ? 0.06 : 0.09);
  // Their left tail lies over the right one.
  const lies = (side === 'L' ? 0.007 : 0) * smoothstep((u - 0.7) / 0.2) * smoothstep((t - 0.03) / 0.1);
  const out = wave * folds + lies + off;
  const p = new Vector3(squared(s, 2.2) * (ROUND(y, 1) + out), y, squared(c, 2.2) * (ROUND(y, 2) + out));
  if (y > 0.78) {
    trunk(y, a, 0.0145 + lies + off + 0.006 * smoothstep((TOP - 0.02 - y) / 0.05), least);
    const far = Math.max(1, Math.hypot(least.x, least.z) / Math.hypot(p.x, p.z));
    p.x *= far;
    p.z *= far;
  }
  // And clear of the leg, but softly where that begins.
  const near = smoothstep((0.83 - y) / 0.08);
  if (near > 0) {
    const middle = leg(y, 0, 0, front).add(leg(y, Math.PI, 0, least)).multiplyScalar(0.5);
    leg(y, Math.atan2(p.x - middle.x, p.z - middle.z), 0.0165 + off, least);
    const far = Math.hypot(least.x - middle.x, least.z - middle.z) / Math.hypot(p.x - middle.x, p.z - middle.z);
    if (far > 1) p.set(middle.x + (p.x - middle.x) * lerp(1, far, near), y, middle.z + (p.z - middle.z) * lerp(1, far, near));
  }
  return p;
}

/** Where along the way across the two chains of a tail hang, as angles, and where along the way down their joints lie. */
const CHAINS = [2.0, 2.78] as const;
const JOINTS = [0.02, 0.5, 1] as const;

export function tails(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const make = (s: 1 | -1, a: number): { a: number; bones: number[]; end: Vector3; middles: Vector3[] } => {
    const [p0, p1, end] = JOINTS.map((t) => {
      const p = hanging('R', (a - edgeAt(t)) / (innerAt(t) - edgeAt(t)), t, 0);
      return p.setX(p.x * s);
    }) as [Vector3, Vector3, Vector3];
    return { a: a * s, bones: addChain(rig, B.hips, [p0, p1]), end, middles: [p0.clone().add(p1), p1.clone().add(end)] };
  };
  const chains = { L: CHAINS.map((a) => make(1, a)), R: CHAINS.map((a) => make(-1, a)) };

  /** A point goes with one bone of each of two chains, both at the same height: those of its half, and above the vent, in the middle, both behind. */
  const skinAt = (side: Side, u: number, t: number): Skin => {
    const level = t < JOINTS[1] ? 0 : 1;
    const [hip, behind] = chains[side] as [typeof chains.L[0], typeof chains.L[0]];
    const other = chains[side === 'L' ? 'R' : 'L'][1]!;
    const a = angleAt(u, t);
    if (a <= CHAINS[1]) return [hip.bones[level]!, behind.bones[level]!, smoothstep((a - CHAINS[0]) / (CHAINS[1] - CHAINS[0]))];
    const across = smoothstep((a - CHAINS[1]) / (2 * (Math.PI - CHAINS[1])));
    return [behind.bones[level]!, other.bones[level]!, across * (1 - smoothstep((t - VENT + 0.08) / 0.16))];
  };

  for (const side of ['R', 'L'] as const) {
    const s = side === 'L' ? 1 : -1;
    const us = US(side);
    const cols = us.length - 1;
    const mirror = (p: Vector3): Vector3 => p.setX(p.x * s);
    /** Metres from the shade in a valley, which opens from the belt to the hem on the side that turns from the light. */
    const hollow = (u: number, t: number): number => {
      let d = 1;
      for (const [v, deep] of VALLEYS[side]) {
        const middle = v + 0.02 * s;
        d = Math.min(d, Math.abs(u - middle) * lerp(0.26, 0.28, t) - deep * lerp(-0.004, 0.019, smoothstep(t * 1.3)));
      }
      return d;
    };
    sheet(b, {
      nu: cols, nv: LAST, loose: true, flip: s > 0, color: (i, j) => (i === 0 || j === LAST - 1 ? C.velvetDeep : C.velvet),
      at: (i, j) => {
        const [u, t] = [us[i]!, ROWS[j]!];
        const p = mirror(hanging(side, u, t, 1));
        // Under the belt it is dark.
        return { p, calm: mirror(hanging(side, u, t, 0.12)), paint: clamp(0.45 + Math.min(hollow(u, t) / 0.034, (1.0 - p.y) / 0.08), 0.2, 1), skin: j < SEWN ? trunkSkin(p.y) : skinAt(side, u, t) };
      },
      back: {
        thickness: 0.0065, color: C.lining, hem: C.velvetDeep,
        paint: (i, j) => clamp01(0.45 + (Math.min(...VALLEYS[side].map(([v]) => 0.18 - Math.abs(us[i]! - v))) * -0.25 + (ROWS[j]! - 0.55) * 0.09) / 0.034),
      },
    });
    const on: Surface = (t, u, off = 0) => mirror(hanging(side, u, t, 1, off));
    const sewn = (_: Vector3, t: number, u: number): Skin => skinAt(side, u, t);
    // Stitched above the heavy hem, and a button where the tail begins.
    b.line = 1;
    thread(b, on, us.map((u) => [ROWS[LAST - 1]! - 0.012, u] as const), 0.0018, sewn, C.ink, 0.0022);
    {
      const [t, u] = [0.13, 0.16];
      const seat = seatOn((h, a, off = 0) => on(-h, s * a, off), -t, s * u, 0.003, skinAt(side, u, t));
      button(b, seat, 0.0105);
    }
  }

  const spec = (side: Side, k: 0 | 1): ChainSpec => {
    const { a, bones, end } = chains[side][k]!;
    return {
      bones, end, stiffness: 0.032, damping: 0.87, gravity: 9, maxAngle: k === 0 ? 0.65 : 0.6, keep: { side: -1, slack: k === 0 ? 0.06 : -0.1 }, wall: new Vector3(Math.sin(a), 0, Math.cos(a)),
    };
  };
  const halves: Halves = { L: [], R: [] };
  return (['L', 'R'] as const).flatMap((side) => {
    const [hip, behind] = chains[side] as [typeof chains.L[0], typeof chains.L[0]];
    const across = hip.middles.map((m, k) => behind.middles[k]!.clone().sub(m));
    return [{ ...spec(side, 0), cover: drape(behind.bones[0]!, side, across, halves) }, spec(side, 1)];
  });
}
