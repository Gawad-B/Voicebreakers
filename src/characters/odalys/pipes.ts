import { Quaternion, Vector3 } from 'three';
import { lerp } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { loft, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { ODALYS_COLOURS as C } from './colours';

/**
 * One bone per pipe, shortest pipe first, its Y along the pipe and its origin at the mouth. On it rides a lamp that lies
 * hidden inside the pipe: scaling the bone by about 1.2 in X and Z brings it out, and that pipe alone is lit.
 */
export const PIPE_BONES = [0, 1, 2, 3, 4, 5, 6].map((i) => `odalysPipe${i}`);

/** The height of each pipe's top, from their right to their left. */
const TOPS = [1.47, 1.63, 1.8, 2.0, 1.89, 1.71, 1.55] as const;
const FOOT_Y = 1.222;
const CONE = 0.088;
const LEAN = 0.2;

const radiusFor = (top: number): number => lerp(0.022, 0.03, (top - 1.47) / 0.53);

const skin = rigid(B.spine3);

/** A patch wrapped round a pipe: angles about the way out, heights from `foot` along the pipe. */
function patch(b: MeshBuilder, foot: Vector3, axis: Vector3, out: Vector3, radius: number, color: number,
  low: (u: number) => number, high: (u: number) => number): void {
  const side = axis.clone().cross(out);
  const steps = 8;
  const rows = [low, high].map((h) => Array.from({ length: steps + 1 }, (_, i) => {
    const u = (i / steps) * 2 - 1;
    const a = u * 0.72;
    return b.vertex(foot.clone().addScaledVector(axis, h(u)).addScaledVector(out, Math.cos(a) * radius).addScaledVector(side, Math.sin(a) * radius), color, skin);
  }));
  for (let i = 0; i < steps; i++) b.quad(rows[0]![i]!, rows[0]![i + 1]!, rows[1]![i + 1]!, rows[1]![i]!);
}

/**
 * Where a pipe's axis passes height `y`. The feet stand on a shallow arc in depth, the tallest pipe nearest the back and
 * each pair further out, so that from the side the rank is four steps and never one bundle. The pipes rest tipped a
 * little back, which stands them upright when the body leans into a fight.
 */
export function pipeAt(k: number, y: number): Vector3 {
  const top = TOPS[k + 3]!;
  const t = (y - FOOT_Y) / (top - FOOT_Y);
  return v(lerp(k * 0.05, k * 0.087, t), y, -0.242 - Math.abs(k) * 0.056 + k * 0.004 - LEAN * (y - FOOT_Y));
}

/** Wall radius of each pipe, shortest first, as in `PIPE_BONES`. */
export const PIPE_RADII = [...TOPS].sort((a, c) => a - c).map(radiusFor);

function pipe(b: MeshBuilder, rig: Rig, k: number, rank: number): void {
  const top = TOPS[k + 3]!;
  const foot = pipeAt(k, FOOT_Y);
  const end = pipeAt(k, top);
  const axis = end.clone().sub(foot).normalize();
  const length = end.distanceTo(foot);
  const r = radiusFor(top);
  const at = (h: number, radius: number, color: number): Ring => ({ p: foot.clone().addScaledVector(axis, h), rx: radius, rz: radius, color, skin });
  b.line = 0.55;
  // The pointed foot, the collar at the mouth and the polished body above it.
  loft(b, [at(-0.012, 0.007, C.tinDeep), at(0, 0.009, C.tinDeep), at(CONE - 0.014, r, C.tin)], { segments: 12, capStart: true, spacing: 1 });
  loft(b, [at(CONE - 0.018, r * 0.98, C.brass), at(CONE - 0.012, r * 1.13, C.brass), at(CONE - 0.004, r * 1.0, C.brass)], { segments: 12, spacing: 1 });
  loft(b, [at(CONE - 0.006, r, C.tin), at(length, r, C.tin)], { segments: 14, spacing: 1 });
  const flat = axis.clone().cross(v(1, 0, 0)).cross(axis).normalize();
  const across = axis.clone().cross(flat);
  torus(b, end, across, flat, r, 0.0048, C.brass, skin, 14);
  loft(b, [at(length - 0.022, r * 0.8, C.slot), at(length - 0.003, r * 0.93, C.slot)], { segments: 12, capStart: true, capEnd: true, spacing: 1 });

  // A mouth toward the back and one toward the outer side (the middle pipe has both sides): a tall dark opening with a
  // brass lip over and under it.
  b.line = 0;
  const mouth = CONE + 0.038;
  const ways = [v(0, 0, -1), ...(k === 0 ? [v(1, 0, 0), v(-1, 0, 0)] : [v(Math.sign(k), 0, 0)])];
  for (const way of ways) {
    const out = way.addScaledVector(axis, -way.dot(axis)).normalize();
    patch(b, foot, axis, out, r + 0.0018, C.slot, () => mouth - 0.024, (u) => mouth + 0.018 + 0.012 * (1 - u * u));
    patch(b, foot, axis, out, r + 0.0036, C.brass, (u) => mouth + 0.017 + 0.012 * (1 - u * u), (u) => mouth + 0.028 + 0.03 * (1 - Math.abs(u)) ** 1.2);
    patch(b, foot, axis, out, r + 0.0036, C.brass, (u) => mouth - 0.033 - 0.012 * (1 - Math.abs(u)), () => mouth - 0.023);
  }

  const centre = foot.clone().addScaledVector(axis, mouth);
  const [lamp] = addChain(rig, B.spine3, [centre]);
  const bone = rig.skinBones[lamp!]!;
  bone.name = PIPE_BONES[rank]!;
  bone.quaternion.multiply(new Quaternion().setFromUnitVectors(v(0, 1, 0), axis));
  const lit: Skin = rigid(lamp!);
  const band = (from: number, to: number): void => {
    loft(b, [from, to].map((h) => ({ ...at(h, r * 0.9, C.lamp), skin: lit })), { segments: 10, spacing: 1 });
  };
  band(mouth - 0.022, mouth + 0.022);
  band(length - 0.085, length - 0.04);
  b.line = 1;
}

/** Seven pipes in a fan, each a different length. */
export function pipes(b: MeshBuilder, rig: Rig): void {
  const order = [-3, -2, -1, 0, 1, 2, 3].sort((a, c) => TOPS[a + 3]! - TOPS[c + 3]!);
  order.forEach((k, rank) => pipe(b, rig, k, rank));
}

