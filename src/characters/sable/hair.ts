import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin } from '../body';
import { B } from '../bones';
import { headPoint, scalp } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { torus, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { braid } from './braid';
import { HEAD as D } from './build';
import { SABLE_COLOURS as C } from './colours';

const head = rigid(B.head);

/** Where each braid leaves the skin: a soft curve, a little lower in the middle and at the temples. */
function hairline(a: number): number {
  const t = Math.abs(a);
  if (t < 0.4) return lerp(0.628, 0.662, smoothstep(t / 0.4));
  if (t < 0.65) return lerp(0.662, 0.65, (t - 0.4) / 0.25);
  if (t < 0.95) return lerp(0.65, 0.605, smoothstep((t - 0.65) / 0.3));
  if (t < 1.4) return lerp(0.605, 0.48, smoothstep((t - 0.95) / 0.45));
  if (t < 2.1) return lerp(0.48, 0.27, (t - 1.4) / 0.7);
  return lerp(0.27, 0.14, clamp01((t - 2.1) / 1.04));
}

/** A place on or off the skull, without the step `headPoint` makes near the crown. */
function onHead(h: number, a: number, grow: number): Vector3 {
  const p = headPoint(D, h, a, grow);
  p.y += grow * (smoothstep(clamp01((h - 0.72) / 0.28)) - (h > 0.9 ? 1 : 0));
  return p;
}

/** A direction from the middle of the skull for a height and angle, and back: so a path may cross the crown. */
const aim = (h: number, a: number): Vector3 => {
  const e = h >= 0.55 ? ((h - 0.55) / 0.45) * (Math.PI / 2) : ((h - 0.55) / 0.55) * (Math.PI / 2);
  return v(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
};
function lie(dir: Vector3, grow: number): Vector3 {
  const e = Math.asin(Math.max(-1, Math.min(1, dir.y)));
  const h = 0.55 + (e / (Math.PI / 2)) * (e >= 0 ? 0.45 : 0.55);
  return onHead(h, Math.atan2(dir.x, dir.z), grow);
}

const CENTRE = v(0, D.chinY + 0.55 * D.height, -0.008);
const GATHER_H = 0.16;

/**
 * One group of braids on the head: from the hairline at `a0`, through (h, a) on the way, down to the ring at the nape.
 */
function row(b: MeshBuilder, a0: number, h: number, a: number, a1: number, width: number): void {
  const from = aim(hairline(a0), a0);
  const via = aim(h, a);
  const to = aim(GATHER_H, a1);
  // The curve goes through the middle place, not only near it.
  via.multiplyScalar(2).addScaledVector(from, -0.5).addScaledVector(to, -0.5);
  const path = (t: number): Vector3 => {
    const dir = from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(to, t * t).normalize();
    return lie(dir, 0.004 + 0.005 * Math.sin(Math.PI * clamp01(t * 1.1)) + 0.012 * smoothstep(clamp01((t - 0.8) / 0.2)));
  };
  const fit = (t: number): number => lerp(0.28, 1, smoothstep(clamp01(t / 0.2))) * lerp(1, 0.6, smoothstep(clamp01((t - 0.66) / 0.34)));
  braid(b, {
    path, out: (t) => path(t).sub(CENTRE).normalize(), wide: (t) => width * fit(t), high: (t) => 0.0056 * fit(t), skin: () => head,
    weaves: path(0).distanceTo(path(0.5)) * 2 / 0.027,
    root: 0.1,
    round: 6,
  });
}

/** Each row of one side: where it starts, a place on the way (height and angle) and how far short of the middle it ends. */
const ROWS: readonly (readonly [number, number, number, number])[] = [
  [0.17, 0.995, 0.5, 0.06], [0.34, 0.97, 0.9, 0.12], [0.51, 0.935, 1.15, 0.18], [0.68, 0.88, 1.35, 0.24], [0.84, 0.82, 1.55, 0.31],
  [1.0, 0.75, 1.72, 0.38], [1.16, 0.66, 1.9, 0.44], [1.34, 0.57, 2.05, 0.5], [1.66, 0.43, 2.25, 0.46], [2.08, 0.27, 2.52, 0.38],
];

/** The braids drawn back over the head with a thin line of dark skin between them. Returns the place of the iron ring. */
export function headHair(b: MeshBuilder): Vector3 {
  b.line = 0.3;
  // The dark skin begins a little above the braids' own starts, so that the edge of the hair is a row of small arches.
  scalp(b, D, C.scalp, 0.0032, (a) => hairline(a) + 0.028);
  row(b, 0, 1, 0, Math.PI, 0.0079);
  for (const s of [1, -1]) {
    for (const [from, high, way, short] of ROWS) row(b, s * from, high, s * way, s * (Math.PI - short), 0.0079);
  }
  b.line = 1;
  return b.place(onHead(GATHER_H, Math.PI, 0.02));
}

/** The iron ring at the nape and the four groups that hang from it to the shoulder blades and sway. */
export function hangingBraids(b: MeshBuilder, rig: Rig, ring: Vector3): ChainSpec[] {
  torus(b, ring, v(1, 0, 0), v(0, 0.35, 0.94).normalize(), 0.03, 0.0095, C.iron, head, 20);
  torus(b, ring.clone().add(v(0, -0.012, -0.004)), v(1, 0, 0), v(0, 0.35, 0.94).normalize(), 0.03, 0.0035, C.ironDeep, head, 20);
  b.line = 0.4;
  const chains = [-0.072, -0.026, 0.024, 0.07].map((x, i): ChainSpec => {
    const outer = i === 0 || i === 3;
    const top = ring.clone().add(v(x * 0.25, 0, -0.002));
    const via = v(x * 0.85, ring.y - 0.085, -0.2 - (outer ? 0 : 0.012));
    const end = v(x * 1.3, outer ? 1.22 : 1.185 - 0.012 * (i % 2), outer ? -0.186 : -0.198);
    const bend = via.clone().multiplyScalar(2).addScaledVector(top, -0.5).addScaledVector(end, -0.5);
    const path = (t: number): Vector3 =>
      top.clone().multiplyScalar((1 - t) ** 2).addScaledVector(bend, 2 * t * (1 - t)).addScaledVector(end, t * t);
    // On the chest's bone, so that they lie on the cape whichever way the head is turned.
    const bones = addChain(rig, B.spine3, [path(0.25), path(0.62)]);
    const length = top.distanceTo(via) + via.distanceTo(end);
    const size = (t: number): number => lerp(0.019, 0.0135, t) * lerp(0.7, 1, smoothstep(clamp01(t / 0.12)));
    braid(b, {
      path, out: () => v(0, 0.2, -1).normalize(), wide: size, high: (t) => size(t) * 0.75, weaves: 7,
      skin: (t) => (t < 0.3 ? [B.head, bones[0]!, smoothstep(t / 0.3)] : chainSkin(t * length, bones[0]!, [[bones[1]!, length * 0.62]], 0.05)),
    });
    // A thin iron band near the end, then a short tuft.
    const last = rigid(bones[1]!);
    const band = path(0.95);
    torus(b, band, v(1, 0, 0), v(0, 0, 1), 0.0125, 0.0045, C.iron, last, 12);
    braid(b, {
      path: (t) => end.clone().add(v(x * 0.12 * t, -0.04 * t, 0)), out: () => v(0, 0, -1), skin: () => last, weaves: 1.5,
      wide: (t) => lerp(0.012, 0.002, t), high: (t) => lerp(0.009, 0.002, t),
    });
    return { bones, end: end.clone().add(v(0, -0.04, 0)), stiffness: outer ? 0.06 : 0.085, damping: 0.9, gravity: 3, maxAngle: 0.7, keep: { side: -1, slack: 0.1 } };
  });
  b.line = 1;
  return chains;
}
