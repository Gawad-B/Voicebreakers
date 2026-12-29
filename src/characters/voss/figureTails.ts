/**
 * The tails of her coat: a left and a right one, from under the belt to the calves, open over the legs in front and split
 * behind. Each hangs from two spring chains, one along either edge, so that it swings and twists as one cloth.
 */
import { Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { C } from './build';
import { sheet } from './figureCloth';
import { slung } from './figureBelts';
import { drape } from './figureDrape';
import { curves, trunk } from './figureForm';

const COLS = 18;
const ROWS = 18;
const TOP = 1.108;
/** The column of the gold seam between the side of the tail and its back. */
const SEAM = 4;
/** Where the front edge begins, as an angle from the front, and the split behind. */
const EDGE = 1.12;
const SPLIT = Math.PI - 0.02;
/**
 * The hem from the outer corner (0), long and pointed and far out to the side, to the split behind (1): out to the side,
 * height, forward. On her left it runs level from the split and drops to the corner only at the end; on her right, which
 * is a little longer, it falls all the way.
 */
const HEM = {
  1: curves([
    [0, 0.478, 0.3, 0.02], [0.1, 0.49, 0.345, -0.075], [0.25, 0.425, 0.415, -0.215], [0.45, 0.31, 0.492, -0.325], [0.65, 0.204, 0.532, -0.38],
    [0.85, 0.1, 0.556, -0.402], [1, 0.03, 0.57, -0.405],
  ]),
  [-1]: curves([
    [0, 0.45, 0.268, 0.02], [0.1, 0.468, 0.3, -0.075], [0.25, 0.41, 0.35, -0.215], [0.45, 0.3, 0.425, -0.325], [0.65, 0.198, 0.49, -0.38],
    [0.85, 0.099, 0.546, -0.402], [1, 0.03, 0.572, -0.405],
  ]),
} as const;
/** Where along the way across the two chains hang, and where along the way down their joints lie. */
const CHAINS = [0.1, 0.88] as const;
const JOINTS = [0.03, 0.34, 0.67, 1] as const;

/** About how wide a tail is, to measure its folds in metres. */
const WIDE = 0.5;
/** Paint `d` metres from the border of a shade. Its cells are some centimetres wide: over a shorter way the border would be all steps. */
const shade = (d: number): number => clamp(0.45 + d / 0.14, 0.2, 1);

/** The room a thigh takes under the tail: how far aside it stands, its radius with some air, and between which heights. */
const THIGH = { x: 0.079, reach: 0.115, top: 0.98, low: 0.58 } as const;

const start = new Vector3();
const lead = new Vector3();
const goal = new Vector3();
const arrive = new Vector3();
const body = new Vector3();

/** Broad waves that open toward the hem, as a height of the cloth between -1 and 1; the first valley lies at `VALLEY`. */
const WAVES = 2.35;
const VALLEY = { 1: 0.3, [-1]: 0.24 } as const;
const billow = (s: 1 | -1, u: number): number => -Math.cos((u - VALLEY[s]) * Math.PI * 2 * WAVES);

/** Straight out of the cloth at the hem, level. */
function outward(s: 1 | -1, u: number, out: Vector3): Vector3 {
  const hem = HEM[s];
  const [k, l] = [Math.max(0, u - 0.02), Math.min(1, u + 0.02)];
  return out.set(hem(k, 3) - hem(l, 3), 0, hem(l, 1) - hem(k, 1)).normalize();
}
const level = new Vector3();

/** A tail's cloth: `u` from the front edge to the split, `t` from the belt to the hem. */
function tailAt(s: 1 | -1, u: number, t: number, wave: number): Vector3 {
  const a = lerp(EDGE, SPLIT, u);
  trunk(TOP, a, 0.0095, start);
  trunk(TOP - 0.045, a, 0.0095, lead).sub(start).multiplyScalar(8);
  goal.set(HEM[s](u, 1), HEM[s](u, 2), HEM[s](u, 3));
  // It hangs along the hip first and swings out only then, most of all at the outer corner: the edge is a long hollow sweep.
  arrive.copy(goal).sub(start);
  arrive.set(arrive.x * lerp(2.05, 1.7, u), arrive.y * lerp(0.6, 0.76, u), arrive.z * 1.4);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  const swell = wave * billow(s, u);
  p.addScaledVector(outward(s, u, level), 0.034 * t ** 1.3 * swell);
  p.y += 0.018 * t2 * swell * smoothstep(u * 5) * smoothstep((1 - u) * 6);
  // Never into the seat it lies on.
  if (p.y > 0.86) {
    // Close under the belts, which lie over it, and right below them clear of the seat, which moves with the legs.
    const free = smoothstep((slung(s * a) - 0.004 - p.y) / 0.06);
    trunk(Math.max(0.99, p.y), a, lerp(0.0095, 0.022 + 0.011 * smoothstep(u * 3), free), body);
    const out = Math.max(1, Math.hypot(body.x, body.z) / Math.hypot(p.x, p.z));
    p.x *= out;
    p.z *= out;
  }
  // And clear of the thigh, which steps back and aside under it.
  const [dx, reach] = [p.x - THIGH.x, THIGH.reach * smoothstep((THIGH.top - p.y) / 0.1) * smoothstep((p.y - THIGH.low) / 0.12)];
  const away = Math.hypot(dx, p.z);
  if (away < reach) {
    p.x = THIGH.x + (dx * reach) / away;
    p.z *= reach / away;
  }
  p.x *= s;
  return p;
}

function tail(b: MeshBuilder, rig: Rig, s: 1 | -1): ChainSpec[] {
  const chains = CHAINS.map((u) => {
    const [p0, p1, p2, end] = JOINTS.map((t) => tailAt(s, u, t, 0)) as [Vector3, Vector3, Vector3, Vector3];
    return { bones: addChain(rig, B.hips, [p0, p1, p2]), end, middles: [[p0, p1], [p1, p2], [p2, end]].map(([a, c]) => a!.clone().add(c!)) };
  });
  const apart = chains[1]!.middles.map((m, k) => m.clone().sub(chains[0]!.middles[k]!));
  /**
   * A point goes with one bone of each chain, both at the same height. To soften the bend at a joint as well would take four
   * bones, and with the two there are the cloth would turn itself inside out between the chains.
   */
  const skin = (u: number, t: number): Skin => {
    const split = smoothstep((u - 0.12) / 0.74);
    // Under the belts it is still held by the hips, and the chain at the split hardly moves against them.
    if (t < 0.15) return [B.hips, chains[0]!.bones[0]!, (1 - split) * smoothstep(t / 0.15)];
    const level = t < JOINTS[1] ? 0 : t < JOINTS[2] ? 1 : 2;
    return [chains[0]!.bones[level]!, chains[1]!.bones[level]!, split];
  };

  // A narrow row and column along each edge for the gold.
  const us = [0, 0.032, 0.1, 0.17, 0.235, 0.26, 0.325, 0.39, 0.455, 0.52, 0.585, 0.65, 0.715, 0.775, 0.83, 0.88, 0.925, 0.972, 1];
  /** The seam of the side panel starts behind the hip and runs down and forward. */
  const across = (i: number, t: number): number => {
    if (i > COLS - 5) return 1 - (1 - us[i]!) * (i < COLS - 1 ? 0.12 + 0.88 * t : 0.55 + 0.45 * t);
    return i > 1 && i < COLS - 5 ? us[i]! + 0.13 * (1 - t) ** 1.3 * Math.sin(Math.PI * us[i]!) : us[i]!;
  };
  const ts = Array.from({ length: ROWS + 1 }, (_, j) => (j === 0 ? 1 : lerp(0.984, 0, (j - 1) / (ROWS - 1))));
  const gold = (i: number, j: number): boolean => i === 0 || j === 0 || (i === COLS - 1 && j < ROWS - 3);
  const seam = (i: number): boolean => i === SEAM;
  // The inset beside the split, wider toward the hem as the columns are.
  // Beside the split a strip, narrow above: navy on her left, on her right the edge turned back to show its lining.
  const strip = (i: number): boolean => i >= COLS - 4;
  /**
   * Metres from the shade in a hollow of the waves that opens from a point `from` down the cloth to `wide` at the hem. It is
   * painted into the cloth: a shape laid on it would come apart from it where the chains swing against each other.
   */
  const hollow = (u: number, t: number, middle: number, from: number, wide: number): number =>
    (Math.abs(u - middle) - (wide / 2) * ((t - from) / (1 - from))) * WIDE;
  const valley = VALLEY[s];
  sheet(b, {
    nu: COLS, nv: ROWS, flip: s < 0, loose: true, color: (i, j) => (gold(i, j) || seam(i) ? C.gold : strip(i) ? (s > 0 ? C.navy : C.lining) : C.teal),
    at: (i, j) => {
      const t = ts[j]!;
      const u = across(i, t);
      const p = tailAt(s, u, t, 1);
      const under = slung(s * lerp(EDGE, SPLIT, u)) - 0.034 - p.y;
      const folds = Math.min(hollow(u, t, valley + 0.02, 0.16, 0.13), hollow(u, t, valley + 0.42, 0.3, 0.1));
      return { p, calm: tailAt(s, u, t, 0.1), paint: j < 1 || i === 0 ? 1 : shade(Math.min(under, folds)), skin: skin(u, t) };
    },
    back: {
      thickness: 0.0036, color: (i, j) => (gold(i, j) ? C.gold : C.lining), hem: C.gold,
      paint: (i, j) => {
        // Dark where little light comes in under the belt, and in the hollows behind the waves, which open toward the hem.
        // The outer panel on her right lies along the light, which would only graze it in rags: it is all in the shade.
        const t = ts[j]!;
        const u = across(i, t);
        return i === 0 ? 1 : shade(Math.min((t - 0.36) * 0.6, hollow(u, t, valley + 0.21, 0.2, 0.2), s > 0 ? hollow(u, t, valley - 0.19, 0.3, 0.11) : hollow(u, t, 0.04, 0, 0.6)));
      },
    },
  });
  // Both hang a little behind her, so that a bent knee stays clear of the cloth.
  return chains.map(({ bones, end }, k) => {
    const a = lerp(EDGE, SPLIT, CHAINS[k]!);
    return {
      bones, end, stiffness: 0.04, damping: 0.84, gravity: k === 0 ? 6.5 : 5.5, maxAngle: k === 0 ? 0.5 : 0.44, keep: { side: -1, slack: k === 0 ? -0.1 : -0.36 },
      wall: new Vector3(s * Math.sin(a), 0, Math.cos(a)), cover: k === 0 ? drape(chains[1]!.bones[0]!, s, apart) : undefined,
    };
  });
}

export const tails = (b: MeshBuilder, rig: Rig): ChainSpec[] => [...tail(b, rig, 1), ...tail(b, rig, -1)];
