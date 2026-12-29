/**
 * The coat below the cord: gathered behind, it falls in deep folds to the knee and is open in front. It hangs from four spring
 * chains, one over each hip and one on either side of the middle of the back, and ends in gold braid and a row of short tassels.
 */
import { Vector3 } from 'three';
import { clamp, clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { squared } from '../kettle/figureForm';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { sheet } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { drape } from './figureDrape';
import type { Halves } from './figureDrape';
import { trunk, trunkSkin } from './figureForm';
import { tassel } from './figureKit';

const TOP = 0.932;
const HEM = 0.474;
const TURN = Math.PI * 2;

/** The calm round of the hanging cloth: height, half width, in front and behind. */
const ROUND = curves([
  [HEM, 0.16, 0.1, 0.133], [0.56, 0.159, 0.098, 0.133], [0.66, 0.158, 0.094, 0.133], [0.76, 0.152, 0.089, 0.127], [0.83, 0.143, 0.085, 0.118], [0.88, 0.128, 0.081, 0.099], [TOP, 0.1035, 0.0735, 0.0685],
]);
/** Its front edges, by the way down: open enough for a stride. */
const edgeAt = (t: number): number => lerp(0.76, 1.2, smoothstep(t * 1.15));

/** The valleys between the folds as angles from the middle of her back at the hem, none like the next, and how deep each is. */
const VALLEYS: readonly (readonly [at: number, deep: number])[] = [[-1.5, 0.55], [-1.0, 0.85], [-0.6, 1], [-0.2, 0.9], [0.24, 1], [0.62, 0.9], [1.08, 1], [1.54, 0.6]];
/** Gathered on the cord they begin closer together. */
const valleyAt = (k: number, t: number): number => Math.PI + VALLEYS[k]![0] * lerp(0.74, 1, smoothstep(t * 1.6));

/** Cells to a fold, to each side piece, and the front edge that is turned in. */
const FOLD = 7;
const PIECE = 5;
const COLS = 2 * (PIECE + 1) + (VALLEYS.length - 1) * FOLD;
const ROWS: readonly number[] = [0, 0.045, 0.1, 0.165, 0.235, 0.31, 0.39, 0.47, 0.5, 0.56, 0.64, 0.72, 0.8, 0.88, 0.95, 1];
const LAST = ROWS.length - 1;
/** Rows sewn to the coat under the cord: they turn with her waist, or a twist would push them over the cord. */
const SEWN = 2;

/** Where a column lies at a height, and how high the cloth stands there between valley (-1) and ridge (1). */
function column(i: number, t: number): { a: number; wave: number; near: number; deep: number } {
  const edge = edgeAt(t);
  const middle = PIECE + 1;
  const end = COLS - middle;
  if (i <= middle || i >= end) {
    const left = i <= middle;
    const k = left ? i : COLS - i;
    const v = valleyAt(left ? 0 : VALLEYS.length - 1, t);
    const own = left ? v : TURN - v;
    const share = k === 0 ? 0 : k === 1 ? 0.07 : (k - 1) / PIECE;
    const a = lerp(edge, own, share);
    return { a: left ? a : TURN - a, wave: 0.35 - 1.35 * smoothstep((share - 0.45) / 0.55), near: (1 - share) * (own - edge), deep: VALLEYS[left ? 0 : VALLEYS.length - 1]![1] };
  }
  const k = Math.min(VALLEYS.length - 2, Math.floor((i - middle) / FOLD));
  const f = (i - middle) / FOLD - k;
  const [v0, v1] = [valleyAt(k, t), valleyAt(k + 1, t)];
  // Round ridges with a narrow valley between each two, as a drawn curtain hangs.
  const wave = 2 * Math.sin(Math.PI * f) ** 0.75 - 1;
  return { a: lerp(v0, v1, f), wave, near: Math.min(f, 1 - f) * (v1 - v0) * (f < 0.5 ? 1 : 1.5), deep: lerp(VALLEYS[k]![1], VALLEYS[k + 1]![1], f) };
}

const least = new Vector3();

/** The cloth by angle and way down, `wave` metres out of its calm round. */
function hanging(a: number, t: number, wave: number): Vector3 {
  const y = lerp(TOP, HEM, t);
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const p = new Vector3(squared(s, 2.2) * (ROUND(y, 1) + wave), y, squared(c, 2.2) * ((c > 0 ? ROUND(y, 2) : ROUND(y, 3)) + wave));
  // Never into the seat it lies on.
  if (y > 0.76) {
    trunk(y, a, 0.0145 + 0.01 * smoothstep((TOP - 0.012 - y) / 0.04), least);
    const out = Math.max(1, Math.hypot(least.x, least.z) / Math.hypot(p.x, p.z));
    p.x *= out;
    p.z *= out;
  }
  return p;
}
const depthAt = (t: number): number => lerp(0.004, 0.032, smoothstep(t * 1.25));

/** The chains round her from the left hip to the right one, as angles from the front. */
const CHAINS = [1.42, 2.66, TURN - 2.66, TURN - 1.42] as const;
const JOINTS = [0.02, 0.5, 1] as const;

export function skirt(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const chains = CHAINS.map((a) => {
    const [p0, p1, end] = JOINTS.map((t) => hanging(a, t, 0)) as [Vector3, Vector3, Vector3];
    return { a, bones: addChain(rig, B.hips, [p0, p1]), end, middles: [p0.clone().add(p1), p1.clone().add(end)] };
  });
  // A point goes with one bone of each of the two chains beside it, both at the same height.
  const skin = (a: number, t: number): Skin => {
    const level = t < JOINTS[1] ? 0 : 1;
    let k = 0;
    while (k < CHAINS.length - 2 && a > CHAINS[k + 1]!) k++;
    const share = smoothstep((a - CHAINS[k]!) / (CHAINS[k + 1]! - CHAINS[k]!));
    return [chains[k]!.bones[level]!, chains[k + 1]!.bones[level]!, share];
  };
  const place = (i: number, t: number, share: number): { p: Vector3; a: number; near: number; deep: number } => {
    const { a, wave, near, deep } = column(i, t);
    // Folds stand out more than they cut in, or they would lie on the legs.
    return { p: hanging(a, t, (wave * 0.68 + 0.32) * depthAt(t) * deep * share), a, near, deep };
  };
  const edge = (i: number): boolean => i === 0 || i === COLS - 1;
  sheet(b, {
    nu: COLS, nv: LAST, loose: true, flip: true, color: (i, j) => (j === LAST - 1 ? C.gold : edge(i) ? C.redDeep : C.red),
    at: (i, j) => {
      const t = ROWS[j]!;
      const { p, a, near, deep } = place(i, t, 1);
      // The shade in a valley opens from the gather to the hem.
      const d = near * lerp(0.11, 0.16, t) - deep * lerp(0.004, 0.021, smoothstep(t * 1.2));
      return { p, calm: place(i, t, 0.12).p, paint: clamp(0.45 + Math.min(d, 0.905 - p.y) / 0.034, 0.2, 1), skin: j < SEWN ? trunkSkin(p.y) : skin(a, t) };
    },
    back: {
      thickness: 0.0055, color: C.lining, hem: C.redDeep,
      paint: (i, j) => clamp01(0.45 + (column(i, ROWS[j]!).near * 0.15 - 0.03 + (ROWS[j]! - 0.6) * 0.05) / 0.034),
    },
  });

  // Few and large, each hung on the braid.
  const count = 18;
  const hem = Array.from({ length: COLS + 1 }, (_, i) => place(i, 1, 0).p);
  const way = hem.map((_, i) => hem.slice(1, i + 1).reduce((sum, p, k) => sum + p.distanceTo(hem[k]!), 0));
  for (let k = 0; k < count; k++) {
    const goal = lerp(0.012, way[COLS]! - 0.012, k / (count - 1));
    const i = way.reduce((best, w, n) => (Math.abs(w - goal) < Math.abs(way[best]! - goal) ? n : best), 0);
    const t = 0.985;
    const { p, a } = place(i, t, 1);
    const down = p.clone().sub(place(i, 0.9, 1).p).normalize();
    const lean = down.setY(down.y * 1.5).normalize();
    tassel(b, p.addScaledVector(lean, -0.002), lean, 0.043, 0.0115, 6, skin(a, t));
  }

  const spec = (k: number): ChainSpec => {
    const { a, bones, end } = chains[k]!;
    const side = k === 0 || k === 3;
    return {
      bones, end, stiffness: 0.032, damping: 0.86, gravity: 9, maxAngle: side ? 0.7 : 0.6, keep: { side: -1, slack: side ? 0.06 : -0.12 }, wall: new Vector3(Math.sin(a), 0, Math.cos(a)),
    };
  };
  const halves: Halves = { L: [], R: [] };
  const covered = (outer: number, inner: number, side: Side): ChainSpec[] => {
    const across = chains[outer]!.middles.map((m, k) => chains[inner]!.middles[k]!.clone().sub(m));
    return [{ ...spec(outer), cover: drape(chains[inner]!.bones[0]!, side, across, halves) }, spec(inner)];
  };
  return [...covered(0, 1, 'L'), ...covered(3, 2, 'R')];
}
