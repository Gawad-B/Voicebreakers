/** Her hair: a cap under it, the locks in their layers, the loose tuft at the back, and the clock and clip worn in it. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { C, HEAD } from './build';
import { CENTRE, framesOf, LOCKS, widthAt } from './hairLocks';
import type { Lock, Swing } from './hairLocks';
import { worn } from './hairWorn';
import { place, skull } from './headShape';

const BONE = rigid(B.head);
const v = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);

/** Where the spring bones sit, root first, the tip last. */
const SWINGS: Record<Swing, { joints: readonly Vector3[]; spec: Omit<ChainSpec, 'bones' | 'end'> }> = {
  right: { joints: [v(-0.349, 0.47, -0.03), v(-0.335, 0.28, -0.08), v(-0.29, 0.06, -0.065), v(-0.225, -0.145, 0.01)],
    spec: { stiffness: 0.16, damping: 0.86, gravity: 5, maxAngle: 0.3, keep: { side: 1, slack: 0.05 } } },
  left: { joints: [v(0.385, 0.42, -0.09), v(0.405, 0.27, -0.2), v(0.418, 0.12, -0.22), v(0.57, -0.085, -0.08)],
    spec: { stiffness: 0.18, damping: 0.86, gravity: 5, maxAngle: 0.3, keep: { side: 1, slack: 0.05 } } },
  tuft: { joints: [v(-0.15, 1.02, -0.16), v(-0.215, 1.12, -0.17), v(-0.235, 1.21, -0.17), v(-0.1, 1.33, -0.15)],
    spec: { stiffness: 0.24, damping: 0.84, gravity: 2, maxAngle: 0.35 } },
};

/** The bones of a place `t` along a lock that swings from `loose` on: each joint is shared by the bones on both sides of it. */
function hung(bones: readonly number[], t: number, loose: number): Skin {
  const at = ((t - loose) / (1 - loose)) * bones.length + 0.5;
  if (at <= 0) return BONE;
  const k = Math.min(bones.length, Math.floor(at));
  if (k >= bones.length) return rigid(bones[bones.length - 1]!);
  return [k === 0 ? B.head : bones[k - 1]!, bones[k]!, smoothstep(at - k)];
}

/** How open a place on the outer side of a lock lies: its distance to the nearest border of painted shade. */
function shadeAt(lock: Lock, t: number, c: number): number {
  let open = 1;
  if (lock.shaded) open = Math.min(open, (t - lock.shaded * (1 - 0.55 * Math.abs(c - 0.25))) * 4);
  if (lock.side) open = Math.min(open, (lerp(lock.side[0], lock.side[1], t) - c) * 0.9);
  return clamp01(0.45 + open);
}

/** One lock: lens-shaped across, wrapped a little round the head, pointed at the tip and closed at the root. */
export function strand(b: MeshBuilder, lock: Lock, number: number, skinAt: (t: number) => Skin): void {
  // Most of what goes round it lies on the outer side; the inner one is hardly ever seen.
  const outer = lock.thin || lock.layer === 'under' ? 4 : 6;
  const round = outer + 2;
  const steps = lock.thin || lock.layer === 'under' ? 7 : lock.path.length > 4 ? 22 : 15;
  const frames = framesOf(lock, steps);
  const colour = lock.layer ? C.hairDeep : C.hair;
  const thick = lock.thin ? 0.5 : 0.34;
  const p = new Vector3();
  b.line = lock.thin ? 0.42 : lock.layer === 'under' ? 0.6 : 0.8;
  const own = lock.round ?? 0.66;
  const shape = (at: Vector3, out: Vector3): number => {
    out.set(at.x, at.y - HEAD.chinY, at.z).divideScalar(HEAD.height).sub(CENTRE);
    if (out.y < 0) out.y *= 0.4;
    out.normalize();
    return own;
  };
  b.shaped(shape, () => {
    const vertex = (i: number, c: number, up: number): number => {
      const { t, at, out, across } = frames[i]!;
      const w = widthAt(lock, t);
      const lens = 1 - c * c;
      p.copy(at).addScaledVector(across, w * c)
        .addScaledVector(out, w * thick * lens * (up > 0 ? 1 : -0.5) - (lock.facing ? 0 : (w * c) ** 2 / 0.9));
      const paint = lock.layer === 'under' || up < 0 ? 0.2 : shadeAt(lock, t, c);
      return b.vertex(metres(p), colour, skinAt(t), 0, { seam: t, along: lock.thin || lock.layer === 'under' ? 0 : number + (lock.shine ?? 0), thin: c, paint });
    };
    const rows = Array.from({ length: steps }, (_, i) => Array.from({ length: round }, (_, k) => {
      if (k > outer) return vertex(i, 0, -1);
      return vertex(i, 1 - (2 * k) / outer, 1);
    }));
    for (let i = 0; i + 1 < steps; i++) {
      for (let k = 0; k < round; k++) b.quad(rows[i]![k]!, rows[i]![(k + 1) % round]!, rows[i + 1]![(k + 1) % round]!, rows[i + 1]![k]!);
    }
    const root = vertex(0, 0, 1);
    const tip = vertex(steps, 0, 1);
    for (let k = 0; k < round; k++) {
      b.tri(root, rows[0]![(k + 1) % round]!, rows[0]![k]!);
      b.tri(tip, rows[steps - 1]![k]!, rows[steps - 1]![(k + 1) % round]!);
    }
  });
  b.line = 1;
}

/** Degrees from her front, and how low the hair begins there: high over the forehead, down before the ears, low at the nape. */
const HAIRLINE: readonly (readonly [number, number])[] = [[0, 0.695], [35, 0.685], [55, 0.6], [68, 0.56], [90, 0.5], [106, 0.42], [118, 0.24], [140, 0.12], [180, 0.08]];

function hairline(angle: number): number {
  const deg = (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) * 180) / Math.PI;
  let i = 0;
  while (i < HAIRLINE.length - 2 && HAIRLINE[i + 1]![0] < deg) i++;
  const [a, z] = [HAIRLINE[i]!, HAIRLINE[i + 1]!];
  // Its own small points show where the fringe leaves a gap.
  const jag = deg < 60 ? 0.035 * Math.abs(((angle * 3.4 + 0.2) % 1 + 1) % 1 - 0.5) * 2 : 0;
  return lerp(a[1], z[1], clamp01((deg - a[0]) / (z[0] - a[0]))) + jag;
}

/** Closed hair right on the skull, all in shade: what is seen through every gap. */
function cap(b: MeshBuilder): void {
  const [round, steps] = [40, 9];
  b.line = 0.4;
  const rows = Array.from({ length: steps }, (_, j) => Array.from({ length: round }, (_, i) => {
    const a = (Math.PI * 2 * i) / round;
    const t = j / (steps - 1);
    // Close to the temples, or it comes through the locks that hang before them.
    const p = skull(lerp(hairline(a), 0.985, t), a, lerp(0.008, Math.cos(a) > -0.2 ? 0.026 : 0.06, Math.min(1, t * 2.5)));
    return b.vertex(metres(p), C.hairDeep, BONE, 0, { paint: 0.2 });
  }));
  for (let j = 0; j + 1 < steps; j++) {
    for (let i = 0; i < round; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % round]!, rows[j + 1]![(i + 1) % round]!, rows[j + 1]![i]!);
  }
  const crown = b.vertex(place(0, 1.06, -0.03), C.hairDeep, BONE, 0, { paint: 0.2 });
  const inside = b.vertex(place(0, 0.5, -0.05), C.hairDeep, BONE, 0, { paint: 0.2 });
  for (let i = 0; i < round; i++) {
    b.tri(crown, rows[steps - 1]![i]!, rows[steps - 1]![(i + 1) % round]!);
    b.tri(inside, rows[0]![(i + 1) % round]!, rows[0]![i]!);
  }
  b.line = 1;
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  cap(b);
  const bones = {} as Record<Swing, number[]>;
  const chains: ChainSpec[] = [];
  for (const name of Object.keys(SWINGS) as Swing[]) {
    const { joints, spec } = SWINGS[name];
    const points = joints.map(metres);
    bones[name] = addChain(rig, B.head, points.slice(0, 3));
    chains.push({ ...spec, bones: bones[name], end: points[3]! });
  }
  for (const [i, lock] of LOCKS.entries()) {
    const { swing } = lock;
    strand(b, lock, i + 1, swing ? (t) => hung(bones[swing], t, lock.loose ?? 0) : () => BONE);
  }
  worn(b);
  return chains;
}
