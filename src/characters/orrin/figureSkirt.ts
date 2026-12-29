/**
 * The coat below the belt: two heavy halves that part in front, lie one over the other behind and hang free of each other below
 * the vent. Each hangs from two spring chains, one over the hip and one beside the vent.
 */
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

const TOP = 1.052;
const HEM = 0.36;
/** The way down at which the vent opens. */
const VENT = 0.36;

/** The calm round of the hanging cloth: height, half width, in front and behind. */
const ROUND = curves([
  [HEM, 0.186, 0.116, 0.166], [0.5, 0.18, 0.112, 0.158], [0.65, 0.173, 0.108, 0.148], [0.78, 0.165, 0.103, 0.138], [0.88, 0.154, 0.097, 0.127], [0.97, 0.141, 0.0915, 0.116], [TOP, 0.1185, 0.0885, 0.087],
]);
/** Its front edges, by the way down: open enough for a stride. */
const edgeAt = (t: number): number => lerp(0.36, 1.02, smoothstep(t * 1.1));
/** How far past the middle of the back a half reaches. */
const OVER = 0.07;

/** The few long folds of each half, by the share of the way from the front edge to the back, and how deep each is. */
const VALLEYS: Record<Side, readonly (readonly [u: number, deep: number])[]> = { L: [[0.25, 0.9], [0.5, 1], [0.76, 0.85]], R: [[0.29, 1], [0.54, 0.85], [0.78, 1]] };
/** Columns between the valleys; three to each valley. */
const US = (side: Side): number[] => {
  const [a, c, e] = VALLEYS[side].map(([u]) => u) as [number, number, number];
  const near = (u: number): number[] => [u - 0.055, u - 0.024, u, u + 0.024, u + 0.055];
  return [0, 0.045, 0.125, ...near(a), (a + c) / 2, ...near(c), (c + e) / 2, ...near(e), (e + 1.055) / 2, 0.955, 1];
};
const ROWS: readonly number[] = [0, 0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.49, 0.51, 0.58, 0.66, 0.74, 0.82, 0.9, 0.955, 1];
const LAST = ROWS.length - 1;
/** Rows sewn to the coat under the belt: they turn with the waist, or a twist would push them over the belt. */
const SEWN = 2;

const least = new Vector3();
const front = new Vector3();

/** The angle from the front of a place on the cloth of one half, always as on their left. */
const angleAt = (u: number, t: number): number => lerp(edgeAt(t), Math.PI + OVER, u);

/** The cloth of a half as on their left: `u` from the front edge to the back, `t` from the belt to the hem, with `folds` of its folds. */
function hanging(side: Side, u: number, t: number, folds: number, off = 0): Vector3 {
  const y = lerp(TOP, HEM, t);
  const a = angleAt(u, t);
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const grown = smoothstep(t * 1.5);
  let wave = 0.006 * grown;
  // Broad flat stretches of cloth between narrow valleys, each with one steeper side.
  for (const [v, deep] of VALLEYS[side]) wave -= 0.03 * deep * grown * bell(u - v, u > v ? 0.034 : 0.05);
  // Their left half lies over the right one behind.
  const lies = (side === 'L' ? 0.007 : 0) * smoothstep((u - 0.8) / 0.12) * smoothstep((t - 0.03) / 0.1);
  const out = wave * folds + lies + off;
  const p = new Vector3(squared(s, 2.2) * (ROUND(y, 1) + out), y, squared(c, 2.2) * ((c > 0 ? ROUND(y, 2) : ROUND(y, 3)) + out));
  if (y > 0.9) {
    trunk(y, a, 0.0145 + lies + off + 0.008 * smoothstep((TOP - 0.02 - y) / 0.05), least);
    const far = Math.max(1, Math.hypot(least.x, least.z) / Math.hypot(p.x, p.z));
    p.x *= far;
    p.z *= far;
  }
  // And clear of the leg, but softly where that begins.
  const near = smoothstep((0.93 - y) / 0.08) * smoothstep((y - 0.42) / 0.08);
  if (near > 0) {
    const middle = leg(y, 0, 0, front).add(leg(y, Math.PI, 0, least)).multiplyScalar(0.5);
    leg(y, Math.atan2(p.x - middle.x, p.z - middle.z), 0.0165 + off, least);
    const far = Math.hypot(least.x - middle.x, least.z - middle.z) / Math.hypot(p.x - middle.x, p.z - middle.z);
    if (far > 1) p.set(middle.x + (p.x - middle.x) * lerp(1, far, near), y, middle.z + (p.z - middle.z) * lerp(1, far, near));
  }
  return p;
}

/** Where along the way across the two chains of a half hang, as angles, and where along the way down their joints lie. */
const CHAINS = [1.32, 2.66] as const;
const JOINTS = [0.02, 0.5, 1] as const;

export function skirt(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const make = (s: 1 | -1, a: number): { a: number; bones: number[]; end: Vector3; middles: Vector3[] } => {
    const [p0, p1, end] = JOINTS.map((t) => {
      const p = hanging('R', (a - edgeAt(t)) / (Math.PI + OVER - edgeAt(t)), t, 0);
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
        const middle = v + 0.012 * s;
        d = Math.min(d, Math.abs(u - middle) * lerp(0.26, 0.42, t) - deep * lerp(-0.004, 0.0185, smoothstep(t * 1.3)));
      }
      return d;
    };
    sheet(b, {
      nu: cols, nv: LAST, loose: true, flip: s > 0, color: (i, j) => (i === 0 || j === LAST - 1 ? C.slateDeep : C.slate),
      at: (i, j) => {
        const [u, t] = [us[i]!, ROWS[j]!];
        const p = mirror(hanging(side, u, t, 1));
        // Under the belt it is dark.
        return { p, calm: mirror(hanging(side, u, t, 0.12)), paint: clamp(0.45 + Math.min(hollow(u, t) / 0.034, (1.0 - p.y) / 0.08), 0.2, 1), skin: j < SEWN ? trunkSkin(p.y) : skinAt(side, u, t) };
      },
      back: {
        thickness: 0.0065, color: C.lining, hem: C.slateDeep,
        paint: (i, j) => clamp01(0.45 + (Math.min(...VALLEYS[side].map(([v]) => 0.13 - Math.abs(us[i]! - v))) * -0.3 + (ROWS[j]! - 0.55) * 0.09) / 0.034),
      },
    });
    const on: Surface = (t, u, off = 0) => mirror(hanging(side, u, t, 1, off));
    const sewn = (_: Vector3, t: number, u: number): Skin => skinAt(side, u, t);
    // Stitched above the heavy hem and beside the front edge, and two buttons more on it.
    b.line = 1;
    thread(b, on, us.map((u) => [ROWS[LAST - 1]! - 0.012, u] as const), 0.0018, sewn, C.ink, 0.0022);
    for (const t of [0.13, 0.225]) {
      const u = 0.115;
      const seat = seatOn((h, a, off = 0) => on(-h, s * a, off), -t, s * u, 0.003, skinAt(side, u, t));
      button(b, seat, 0.0105);
    }
    // A slanted pocket with a flap over the hip.
    const [top, low] = [0.165, 0.225];
    sheet(b, {
      nu: 5, nv: 2, flip: s > 0, color: C.slateDeep,
      at: (i, j) => {
        const u = lerp(0.335, 0.455, i / 5);
        const t = lerp(top, low, j / 2) + 0.025 * (i / 5);
        return { p: on(t, u, j === 0 ? 0.004 : 0.0075), skin: skinAt(side, u, t) };
      },
      back: { thickness: 0.004, color: C.slateDeep, only: () => false },
    });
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
