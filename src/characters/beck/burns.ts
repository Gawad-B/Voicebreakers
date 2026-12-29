/** His sideburns, the short hair at his nape and his brows, and the closed hair on the skin the sideburns grow from. */
import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { framesOf, widthAt } from '../voss/hairLocks';
import { C, HEAD } from './build';
import { BROWS, BURNS, NAPE } from './burnsLocks';
import type { Strand } from './burnsLocks';
import { place, skull } from './headShape';

const BONE = rigid(B.head);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);

/** The light sees each side as one round. */
function outward(at: Vector3, out: Vector3): number {
  out.set(at.x, (at.y - HEAD.chinY - 0.25 * HEAD.height) * 0.4, at.z).normalize();
  return 0.6;
}

/** How open a place on the outer side of a lock lies: its distance to the nearest border of painted shade. */
function shadeAt(lock: Strand, t: number, c: number): number {
  let open = 1;
  if (lock.shaded) open = Math.min(open, (t - lock.shaded * (1 - 0.55 * Math.abs(c - 0.25))) * 4);
  if (lock.side) open = Math.min(open, (lerp(lock.side[0], lock.side[1], t) - c) * 0.9);
  return clamp01(0.45 + open);
}

/** One lock: lens-shaped across, wrapped a little round what it lies on, closed at the root and at the tip. */
export function strand(b: MeshBuilder, lock: Strand, number: number): void {
  const outer = lock.thin || lock.plain || lock.low ? 4 : 6;
  const round = outer + 2;
  const { steps } = lock;
  const frames = framesOf(lock, steps);
  const colour = lock.grey ? C.grey : lock.low ? C.hairDeep : C.hair;
  const thick = lock.thick ?? 0.45;
  const own = lock.round ?? 0.6;
  const p = new Vector3();
  b.line = lock.thin ? 0.35 : 0.8;
  const shape = (at: Vector3, out: Vector3): number => {
    outward(at, out);
    return own;
  };
  b.shaped(shape, () => {
    const vertex = (i: number, c: number, up: number): number => {
      const { t, at, out, across } = frames[i]!;
      const w = widthAt(lock, t * (lock.cut ?? 1));
      p.copy(at).addScaledVector(across, w * c)
        .addScaledVector(out, w * thick * (1 - c * c) * (up > 0 ? 1 : -0.5) - (lock.facing ? 0 : (w * c) ** 2 / 0.7));
      // What is cut is cut aslant.
      if (lock.cut && i === steps) p.addScaledVector(frames[i]!.along, 0.018);
      return b.vertex(metres(p), colour, BONE, 0, {
        seam: t, along: lock.thin || lock.plain ? 0 : number + (lock.shine ?? 0), thin: c, paint: up < 0 ? 0.2 : shadeAt(lock, t, c),
      });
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

/** Height, and the degrees from his front between which hair grows on the cheek there. */
const GROWN: readonly (readonly [number, number, number])[] = [
  [0.6, 80, 99], [0.52, 82, 99], [0.45, 83, 98], [0.38, 79, 97], [0.31, 71, 96], [0.25, 63, 94], [0.19, 62, 91], [0.13, 74, 86],
];

/** The hair right on the cheek, thin at its edge and in the shade of the locks: no root and no skin shows between them. */
export function mass(b: MeshBuilder, side: 1 | -1): void {
  const across = 6;
  b.line = 0.4;
  b.shaped(outward, () => {
    const layer = (inside: boolean): number[][] => GROWN.map(([h, front, back], j) => Array.from({ length: across + 1 }, (_, k) => {
      const t = k / across;
      const edge = Math.min(1, Math.sin(Math.PI * t) * 1.6) * (j === GROWN.length - 1 ? 0 : 1);
      const a = ((lerp(front + 2.2 * Math.sin(j * 2.1), back, t) * Math.PI) / 180) * side;
      const p = skull(h, a, inside ? -0.03 : lerp(-0.006, 0.026, edge));
      return b.vertex(metres(p), C.hairDeep, BONE, 0, { paint: !inside && k < 2 ? 0.8 : 0.2, seam: 0, along: 0 });
    }));
    const [skin, top] = [layer(true), layer(false)];
    const quad = (p: number, q: number, r: number, s: number): void => { if (side > 0) b.quad(p, q, r, s); else b.quad(p, s, r, q); };
    const last = GROWN.length - 1;
    for (let j = 0; j < last; j++) {
      for (let k = 0; k < across; k++) {
        // The rows run down.
        quad(top[j]![k]!, top[j + 1]![k]!, top[j + 1]![k + 1]!, top[j]![k + 1]!);
        quad(skin[j]![k]!, skin[j]![k + 1]!, skin[j + 1]![k + 1]!, skin[j + 1]![k]!);
      }
      quad(top[j]![0]!, skin[j]![0]!, skin[j + 1]![0]!, top[j + 1]![0]!);
      quad(top[j]![across]!, top[j + 1]![across]!, skin[j + 1]![across]!, skin[j]![across]!);
    }
    for (let k = 0; k < across; k++) {
      quad(top[0]![k]!, top[0]![k + 1]!, skin[0]![k + 1]!, skin[0]![k]!);
      quad(top[last]![k]!, skin[last]![k]!, skin[last]![k + 1]!, top[last]![k + 1]!);
    }
  });
  b.line = 1;
}

export function burns(b: MeshBuilder): void {
  mass(b, 1);
  mass(b, -1);
  [...BURNS, ...NAPE, ...BROWS].forEach((lock, i) => strand(b, lock, i + 1));
}
