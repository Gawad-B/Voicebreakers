/** Her hair: a cap under it, the blunt locks of the bob in their layers, the crooked fringe, and her spectacles over it all. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { CENTRE, framesOf } from '../voss/hairLocks';
import { C, HEAD } from './build';
import { cutAt, LEFT, LOCKS, RIGHT, TUFT, widthAt } from './hairLocks';
import type { Strand, Swing } from './hairLocks';
import { place, skull } from './headShape';
import { spectacles } from './spectacles';

const BONE = rigid(B.head);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);

/** Where the spring bones sit, root first, the tip last, and from where along the lock it swings. */
const SWINGS: Record<Swing, { joints: readonly Vector3[]; loose: number; spec: Omit<ChainSpec, 'bones' | 'end'> }> = {
  left: { joints: [LEFT[3], LEFT[4], LEFT[5]], loose: 0.55, spec: { stiffness: 0.2, damping: 0.85, gravity: 4, maxAngle: 0.2, keep: { side: 1, slack: 0.03 } } },
  right: { joints: [RIGHT[3], RIGHT[5]], loose: 0.55, spec: { stiffness: 0.24, damping: 0.85, gravity: 4, maxAngle: 0.18, keep: { side: 1, slack: 0.03 } } },
  tuft: { joints: [TUFT[0], TUFT[4]], loose: 0.1, spec: { stiffness: 0.24, damping: 0.84, gravity: 2, maxAngle: 0.35 } },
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
function shadeAt(lock: Strand, t: number, c: number): number {
  let open = 1;
  if (lock.shaded) open = Math.min(open, (t - lock.shaded * (1 - 0.55 * Math.abs(c - 0.25))) * 4);
  if (lock.side) open = Math.min(open, (lerp(lock.side[0], lock.side[1], t) - c) * 0.9);
  return clamp01(0.45 + open);
}

/** One lock: lens-shaped across, wrapped a little round the head, closed at the root and cut off at the end. */
export function strand(b: MeshBuilder, lock: Strand, number: number, skinAt: (t: number) => Skin): void {
  // Most of what goes round it lies on the outer side; the inner one is hardly ever seen.
  const outer = lock.thin || lock.plain ? 4 : 6;
  const round = outer + 2;
  const steps = lock.thin ? 7 : lock.plain ? 9 : 16;
  const frames = framesOf(lock, steps);
  const thick = lock.thin ? 0.5 : 0.36;
  const under = lock.layer === 'under';
  const colour = lock.chalk ? C.chalk : under ? C.hairDeep : C.hair;
  const p = new Vector3();
  b.line = lock.thin ? 0.42 : 0.8;
  const own = lock.round ?? 0.62;
  const shape = (at: Vector3, out: Vector3): number => {
    out.set(at.x, at.y - HEAD.chinY, at.z).divideScalar(HEAD.height).sub(CENTRE);
    if (out.y < 0) out.y *= 0.4;
    out.normalize();
    return own;
  };
  b.shaped(shape, () => {
    const vertex = (i: number, c: number, up: number, cut = false): number => {
      const { t, at, along, out, across } = frames[i]!;
      const w = widthAt(lock, t);
      const lens = 1 - c * c;
      p.copy(at).addScaledVector(across, w * c).addScaledVector(along, cutAt(lock, t, c))
        .addScaledVector(out, w * thick * lens * (up > 0 ? 1 : -0.5) - (lock.facing ? 0 : (w * c) ** 2 / 0.9));
      const paint = up < 0 || under || cut ? 0.2 : shadeAt(lock, t, c);
      return b.vertex(metres(p), colour, skinAt(t), 0, { seam: t, along: lock.thin || under || cut ? 0 : number + (lock.shine ?? 0), thin: cut ? 0 : c, paint });
    };
    const ring = (i: number, cut = false): number[] => Array.from({ length: round }, (_, k) => (k > outer ? vertex(i, 0, -1, cut) : vertex(i, 1 - (2 * k) / outer, 1, cut)));
    const rows = Array.from({ length: steps + 1 }, (_, i) => ring(i));
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < round; k++) b.quad(rows[i]![k]!, rows[i]![(k + 1) % round]!, rows[i + 1]![(k + 1) % round]!, rows[i + 1]![k]!);
    }
    const root = vertex(0, 0, 1);
    // The cut has corners of its own, so that its edge stays sharp.
    const end = ring(steps, true);
    for (let k = 0; k < round; k++) b.tri(root, rows[0]![(k + 1) % round]!, rows[0]![k]!);
    for (let k = 0; k + 1 < outer + 1; k++) b.tri(end[outer + 1]!, end[k]!, end[k + 1]!);
  });
  b.line = 1;
}

/** Degrees from her front toward her left, and how low the hair begins there: over the forehead, before the ears, behind them, at the nape. */
const HAIRLINE: readonly (readonly [number, number])[] = [
  [-180, 0.09], [-140, 0.14], [-118, 0.27], [-106, 0.42], [-90, 0.5], [-68, 0.55], [-55, 0.6], [-35, 0.68], [0, 0.69], [35, 0.68], [55, 0.6], [68, 0.55], [90, 0.5], [106, 0.42], [118, 0.24], [140, 0.12], [180, 0.09],
];

function hairline(deg: number): number {
  let i = 0;
  while (i < HAIRLINE.length - 2 && HAIRLINE[i + 1]![0] < deg) i++;
  const [a, z] = [HAIRLINE[i]!, HAIRLINE[i + 1]!];
  return lerp(a[1], z[1], clamp01((deg - a[0]) / (z[0] - a[0])));
}

/** Closed hair right on the skull, all in shade: what is seen through every gap. */
function cap(b: MeshBuilder): void {
  const [round, steps] = [40, 8];
  b.line = 0.4;
  const rows = Array.from({ length: steps }, (_, j) => Array.from({ length: round }, (_, i) => {
    const deg = -180 + (360 * i) / round;
    const t = j / (steps - 1);
    const p = skull(lerp(hairline(deg), 0.97, t), (deg * Math.PI) / 180, lerp(0.008, 0.024, Math.min(1, t * 2)));
    return b.vertex(metres(p), C.hairDeep, BONE, 0, { paint: 0.2 });
  }));
  for (let j = 0; j + 1 < steps; j++) {
    for (let i = 0; i < round; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % round]!, rows[j + 1]![(i + 1) % round]!, rows[j + 1]![i]!);
  }
  const crown = b.vertex(place(0, 1.02, -0.03), C.hairDeep, BONE, 0, { paint: 0.2 });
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
    bones[name] = addChain(rig, B.head, points.slice(0, -1));
    chains.push({ ...spec, bones: bones[name], end: points[points.length - 1]! });
  }
  for (const [i, lock] of LOCKS.entries()) {
    const { swing } = lock;
    strand(b, lock, i + 1, swing ? (t) => hung(bones[swing], t, SWINGS[swing].loose) : () => BONE);
  }
  spectacles(b);
  return chains;
}
