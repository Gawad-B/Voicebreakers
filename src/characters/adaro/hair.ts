/** Her hair: a cap under it, the locks swept over from the parting, and the paper ribbon plaited through them. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { CENTRE, framesOf, widthAt } from '../voss/hairLocks';
import { C, HEAD } from './build';
import { capEdge, HANGING, LOCKS } from './hairLocks';
import type { Strand } from './hairLocks';
import { place, skull } from './headShape';
import { ribbon } from './ribbon';

const BONE = rigid(B.head);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);

/** How open a place on the outer side of a lock lies: its distance to the nearest border of painted shade. */
function shadeAt(lock: Strand, t: number, c: number): number {
  let open = 1;
  if (lock.shaded) open = Math.min(open, (t - lock.shaded * (1 - 0.55 * Math.abs(c - 0.25))) * 4);
  if (lock.side) open = Math.min(open, (lerp(lock.side[0], lock.side[1], t) - c) * 0.9);
  return clamp01(0.45 + open);
}

/** One lock: lens-shaped across, wrapped a little round what it lies on, pointed at the tip and closed at the root. */
export function strand(b: MeshBuilder, lock: Strand, number: number, skinAt: (t: number) => Skin): void {
  // Most of what goes round it lies on the outer side; the inner one is hardly ever seen.
  const outer = lock.thin || lock.plain ? 4 : 6;
  const round = outer + 2;
  const steps = lock.thin ? 8 : lock.plain ? 11 : 18;
  const frames = framesOf(lock, steps);
  const thick = lock.thick ?? (lock.thin ? 0.5 : 0.38);
  const p = new Vector3();
  b.line = lock.thin ? 0.42 : 0.8;
  const own = lock.round ?? 0.6;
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
      const under = lock.layer === 'under';
      const paint = up < 0 || under ? 0.2 : shadeAt(lock, t, c);
      return b.vertex(metres(p), under ? C.hairDeep : C.hair, skinAt(t), 0, { seam: t, along: lock.thin ? 0 : number + (lock.shine ?? 0), thin: c, paint });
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

/** Closed hair right on the skull, all in shade: what is seen through every gap. */
function cap(b: MeshBuilder): void {
  const [round, steps] = [40, 8];
  b.line = 0.4;
  const rows = Array.from({ length: steps }, (_, j) => Array.from({ length: round }, (_, i) => {
    const deg = -180 + (360 * i) / round;
    const on = j / (steps - 1);
    const p = skull(lerp(capEdge(deg), 0.97, on), (deg * Math.PI) / 180, lerp(0.008, 0.03, Math.min(1, on * 2)));
    return b.vertex(metres(p), C.hairDeep, BONE, 0, { paint: 0.2 });
  }));
  for (let j = 0; j + 1 < steps; j++) {
    for (let i = 0; i < round; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % round]!, rows[j + 1]![(i + 1) % round]!, rows[j + 1]![i]!);
  }
  const crown = b.vertex(place(0, 1.03, -0.03), C.hairDeep, BONE, 0, { paint: 0.2 });
  const inside = b.vertex(place(0, 0.55, -0.05), C.hairDeep, BONE, 0, { paint: 0.2 });
  for (let i = 0; i < round; i++) {
    b.tri(crown, rows[steps - 1]![i]!, rows[steps - 1]![(i + 1) % round]!);
    b.tri(inside, rows[0]![(i + 1) % round]!, rows[0]![i]!);
  }
  b.line = 1;
}

/** Held by the head as far as the temple, then handed from one bone to the next. */
function hung(bones: readonly number[], t: number): Skin {
  if (t < 0.4) return [B.head, bones[0]!, smoothstep(clamp01((t - 0.16) / 0.24))];
  return [bones[0]!, bones[1]!, smoothstep(clamp01((t - 0.5) / 0.28))];
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  cap(b);
  const bones = addChain(rig, B.head, [metres(HANGING[1]), metres(HANGING[3])]);
  const chains: ChainSpec[] = [{ bones, end: metres(HANGING[5]), stiffness: 0.18, damping: 0.86, gravity: 4, maxAngle: 0.3, keep: { side: 1, slack: 0.04 } }];
  for (const [i, lock] of LOCKS.entries()) strand(b, lock, i + 1, lock.hangs ? (t) => hung(bones, t) : () => BONE);
  chains.push(...ribbon(b, rig, LOCKS.length + 1));
  return chains;
}
