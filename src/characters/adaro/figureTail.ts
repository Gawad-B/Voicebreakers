/**
 * The one long tail of her jacket: from under the hem on the left of her back to mid thigh, cut like the end of a kite, with a
 * white notch painted along the cut and a teal lining. It hangs from two spring chains, one along either edge.
 */
import { Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { sheet } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { drape } from './figureDrape';
import { trunk } from './figureForm';

const COLS = 14;
const TOP = 1.037;
/** Its outer edge at the hem, as an angle from the front, and the one beside the spine. */
const EDGE = 1.78;
const SPINE = 2.86;
/** The cut from the outer point (0) over the notch to the point beside the spine (1): out to the side, height, forward. */
const CUT = curves([[0, 0.212, 0.636, -0.13], [0.25, 0.176, 0.69, -0.163], [0.5, 0.13, 0.744, -0.186], [0.75, 0.076, 0.672, -0.203], [1, 0.02, 0.6, -0.212]]);
/** Where along the way across the two chains hang, and where along the way down their joints lie. */
const CHAINS = [0.12, 0.88] as const;
const JOINTS = [0.04, 0.5, 1] as const;
/** Rows from the hem of the jacket to the cut, the painted notch among them. */
const DOWN = [0, 0.05, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.745, 0.8, 0.86, 0.92, 0.972, 1] as const;
const NOTCH = [0.745, 0.86] as const;
const ACROSS = [0, 0.032, 0.1, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.968, 1] as const;

/** About how wide it is, to measure its folds in metres. */
const WIDE = 0.19;
const shade = (d: number): number => clamp(0.45 + d / 0.05, 0.2, 1);

const start = new Vector3();
const lead = new Vector3();
const goal = new Vector3();
const arrive = new Vector3();
const body = new Vector3();

/** Its cloth: `u` from the outer edge to the spine, `t` from the hem to the cut; `wave` is the share of its two soft folds. */
function tailAt(u: number, t: number, wave: number): Vector3 {
  const a = lerp(EDGE, SPINE, u);
  trunk(TOP, a, 0.0125, start);
  trunk(TOP - 0.04, a, 0.0185, lead).sub(start).multiplyScalar(6);
  goal.set(CUT(u, 1), CUT(u, 2), CUT(u, 3));
  arrive.copy(goal).sub(start);
  arrive.set(arrive.x * 1.3, arrive.y * 0.9, arrive.z * 0.7);
  const t2 = t * t;
  const t3 = t2 * t;
  const end = 3 * t2 - 2 * t3;
  const p = start.clone().multiplyScalar(1 - end).addScaledVector(goal, end).addScaledVector(lead, t3 - 2 * t2 + t).addScaledVector(arrive, t3 - t2);
  p.z -= wave * 0.013 * t * Math.cos((u - 0.3) * Math.PI * 2 * 1.45);
  // Never into the sash and the seat it lies on.
  if (p.y > 0.8) {
    trunk(p.y, a, lerp(0.0125, 0.029, smoothstep((1.03 - p.y) / 0.075)), body);
    const out = Math.max(1, Math.hypot(body.x, body.z) / Math.hypot(p.x, p.z));
    p.x *= out;
    p.z *= out;
  }
  return p;
}

/** Metres from the shade in a hollow of the cloth that opens from `from` down to `wide` at the cut. */
const hollow = (u: number, t: number, middle: number, from: number, wide: number): number => (Math.abs(u - middle) - (wide / 2) * ((t - from) / (1 - from))) * WIDE;

export function tail(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const chains = CHAINS.map((u) => {
    const [p0, p1, end] = JOINTS.map((t) => tailAt(u, t, 0)) as [Vector3, Vector3, Vector3];
    return { u, bones: addChain(rig, B.spine1, [p0, p1]), end, middles: [p0.clone().add(p1), p1.clone().add(end)] };
  });
  const [outer, inner] = chains as [(typeof chains)[number], (typeof chains)[number]];
  // A point goes with one bone of each chain, both at the same height.
  const skin = (u: number, t: number): Skin => {
    const share = smoothstep((u - 0.12) / 0.76);
    const level = t < JOINTS[1] ? 0 : 1;
    return [outer.bones[level]!, inner.bones[level]!, share];
  };
  const rows = DOWN.length - 1;
  const bound = (i: number, j: number): boolean => i === 0 || i === COLS - 1 || j === rows - 1;
  const painted = (j: number): boolean => DOWN[j]! >= NOTCH[0] && DOWN[j]! < NOTCH[1];
  sheet(b, {
    nu: COLS, nv: rows, loose: true, flip: true,
    color: (i, j) => (bound(i, j) ? C.saffronDeep : painted(j) ? C.white : C.saffron),
    at: (i, j) => {
      const [u, t] = [ACROSS[i]!, DOWN[j]!];
      const p = tailAt(u, t, 1);
      const folds = Math.min(hollow(u, t, 0.36, 0.12, 0.17), hollow(u, t, 0.94, 0.4, 0.14));
      return { p, calm: tailAt(u, t, 0.15), paint: shade(Math.min(1.012 - p.y, folds)), skin: skin(u, t) };
    },
    back: { thickness: 0.0034, color: C.teal, hem: C.saffronDeep, paint: (i, j) => shade(Math.min((DOWN[j]! - 0.4) * 0.3, hollow(ACROSS[i]!, DOWN[j]!, 0.62, 0.3, 0.2))) },
  });
  const across = outer.middles.map((m, k) => inner.middles[k]!.clone().sub(m));
  return chains.map(({ u, bones, end }, k) => {
    const a = lerp(EDGE, SPINE, u);
    return {
      bones, end, stiffness: 0.045, damping: 0.85, gravity: 5, maxAngle: k === 0 ? 0.75 : 0.65, keep: { side: -1, slack: -0.12 },
      wall: new Vector3(Math.sin(a), 0, Math.cos(a)), cover: k === 0 ? drape(inner.bones[0]!, across) : undefined,
    };
  });
}
