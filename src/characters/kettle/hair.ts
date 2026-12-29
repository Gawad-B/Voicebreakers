/** Her hair: a cap under it, the combed locks, the wound bun, the fringe over the band, and what she wears in it. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { CENTRE, widthAt } from '../voss/hairLocks';
import { C, HEAD } from './build';
import { band } from './hairBand';
import { BUN, BUN_TILT, LOCKS, ringsOf, SIDES } from './hairLocks';
import type { Strand } from './hairLocks';
import { whistle } from './hairWhistle';
import { place, skull } from './headShape';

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
  const steps = lock.thin ? 7 : lock.plain ? 12 : lock.bun ? 22 : lock.path.length > 4 ? 16 : 12;
  const frames = ringsOf(lock, steps);
  const thick = lock.thick ?? (lock.thin ? 0.5 : 0.34);
  const p = new Vector3();
  b.line = lock.thin ? 0.42 : 0.8;
  const own = lock.round ?? (lock.bun ? 0.45 : 0.62);
  const middle = lock.bun ? BUN.at : CENTRE;
  const shape = (at: Vector3, out: Vector3): number => {
    out.set(at.x, at.y - HEAD.chinY, at.z).divideScalar(HEAD.height).sub(middle);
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
        .addScaledVector(out, w * thick * lens * (up > 0 ? 1 : -0.5) - (lock.facing ? 0 : (w * c) ** 2 / (lock.bun ? 0.5 : 0.9)));
      const paint = up < 0 ? 0.2 : shadeAt(lock, t, c);
      // In overheat the bun glows from between its strands.
      const glow = lock.bun ? 0.45 * clamp01(1 - paint) : 0;
      return b.vertex(metres(p), C.hair, skinAt(t), glow, { seam: t, along: lock.thin ? 0 : number + (lock.shine ?? 0), thin: c, paint });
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

/** Degrees from her front, and how low the hair begins there: under the band in front, down before the ears, low at the nape. */
const HAIRLINE: readonly (readonly [number, number])[] = [[0, 0.71], [38, 0.7], [52, 0.65], [70, 0.6], [92, 0.54], [107, 0.46], [115, 0.28], [138, 0.14], [180, 0.08]];

function hairline(angle: number): number {
  const deg = (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) * 180) / Math.PI;
  let i = 0;
  while (i < HAIRLINE.length - 2 && HAIRLINE[i + 1]![0] < deg) i++;
  const [a, z] = [HAIRLINE[i]!, HAIRLINE[i + 1]!];
  return lerp(a[1], z[1], clamp01((deg - a[0]) / (z[0] - a[0])));
}

/** Closed hair right on the skull, all in shade: what is seen through every gap. */
function cap(b: MeshBuilder): void {
  const [round, steps] = [40, 9];
  b.line = 0.4;
  const rows = Array.from({ length: steps }, (_, j) => Array.from({ length: round }, (_, i) => {
    const a = (Math.PI * 2 * i) / round;
    const t = j / (steps - 1);
    // Thinner before the crown, where the combed locks lie flat and it would come through at the parting.
    const full = lerp(0.03, 0.014, clamp01(Math.cos(a) * 2 + 0.6));
    const p = skull(lerp(hairline(a), 0.94, t), a, lerp(0.006, full, Math.min(1, t * 2)));
    return b.vertex(metres(p), C.hairDeep, BONE, 0, { paint: 0.2 });
  }));
  for (let j = 0; j + 1 < steps; j++) {
    for (let i = 0; i < round; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % round]!, rows[j + 1]![(i + 1) % round]!, rows[j + 1]![i]!);
  }
  const crown = b.vertex(place(0, 0.98, -0.03), C.hairDeep, BONE, 0, { paint: 0.2 });
  const inside = b.vertex(place(0, 0.5, -0.05), C.hairDeep, BONE, 0, { paint: 0.2 });
  for (let i = 0; i < round; i++) {
    b.tri(crown, rows[steps - 1]![i]!, rows[steps - 1]![(i + 1) % round]!);
    b.tri(inside, rows[0]![(i + 1) % round]!, rows[0]![i]!);
  }
  b.line = 1;
}

/** The dark inside of the bun, down to the head: what is seen between its strands, and where it glows first. */
function core(b: MeshBuilder, skin: Skin): void {
  const [round, steps] = [14, 7];
  b.line = 0.4;
  const rows = Array.from({ length: steps + 1 }, (_, j) => Array.from({ length: round }, (_, i) => {
    const a = (Math.PI * 2 * i) / round;
    const up = lerp(-1.25, 1.35, j / steps);
    const r = BUN.radius * 0.88;
    const p = new Vector3(Math.cos(up) * Math.sin(a), Math.sin(up) * 0.92, Math.cos(up) * Math.cos(a)).multiplyScalar(r).applyQuaternion(BUN_TILT).add(BUN.at);
    return b.vertex(metres(p), C.hairDeep, skin, 0.9, { paint: 0.2 });
  }));
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < round; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % round]!, rows[j + 1]![(i + 1) % round]!, rows[j + 1]![i]!);
  }
  for (let i = 1; i + 1 < round; i++) {
    b.tri(rows[0]![0]!, rows[0]![i + 1]!, rows[0]![i]!);
    b.tri(rows[steps]![0]!, rows[steps]![i]!, rows[steps]![i + 1]!);
  }
  b.line = 1;
}

/** The two bones of a side lock: head to root, then over to the second one. */
function hung(bones: readonly number[], t: number): Skin {
  if (t < 0.38) return [B.head, bones[0]!, smoothstep(clamp01((t - 0.12) / 0.26))];
  return [bones[0]!, bones[1]!, smoothstep(clamp01((t - 0.48) / 0.28))];
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  cap(b);
  const [bun] = addChain(rig, B.head, [metres(BUN.root)]) as [number];
  const top = new Vector3(0, BUN.radius, 0).applyQuaternion(BUN_TILT).add(BUN.at);
  const chains: ChainSpec[] = [{ bones: [bun], end: metres(top), stiffness: 0.32, damping: 0.8, gravity: 2, maxAngle: 0.1 }];
  const sides = {} as Record<'right' | 'left', number[]>;
  for (const name of ['right', 'left'] as const) {
    const at = SIDES[name];
    sides[name] = addChain(rig, B.head, [metres(at[1]), metres(at[3])]);
    chains.push({ bones: sides[name], end: metres(at[5]), stiffness: 0.17, damping: 0.86, gravity: 5, maxAngle: 0.32, keep: { side: 1, slack: 0.05 } });
  }
  core(b, rigid(bun));
  for (const [i, lock] of LOCKS.entries()) {
    const { hangs } = lock;
    strand(b, lock, i + 1, hangs ? (t) => hung(sides[hangs], t) : lock.bun ? () => rigid(bun) : () => BONE);
  }
  chains.push(...band(b, rig));
  whistle(b);
  return chains;
}
