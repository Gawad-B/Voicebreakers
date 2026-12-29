/** His beard, moustache and brows, the closed mass under them, and the wreath he wears. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { smooth } from '../shapes';
import { framesOf, widthAt } from '../voss/hairLocks';
import { BEARD, FACE_HAIR } from './beardLocks';
import type { Strand } from './beardLocks';
import { C, HEAD } from './build';
import { place, skull } from './headShape';
import { ring } from './ring';

const BONE = rigid(B.head);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);
/** The middle the round of the beard is lit from. */
const MIDDLE = new Vector3(0, 0.02, 0.04);

/** The light sees the whole beard as one round. */
function outward(at: Vector3, out: Vector3): number {
  out.set(at.x, at.y - HEAD.chinY, at.z).divideScalar(HEAD.height).sub(MIDDLE);
  out.y *= 0.4;
  out.normalize();
  return 0.6;
}

/** How open a place on the outer side of a lock lies: its distance to the nearest border of painted shade. */
function shadeAt(lock: Strand, t: number, c: number): number {
  let open = 1;
  if (lock.shaded) open = Math.min(open, (t - lock.shaded * (1 - 0.55 * Math.abs(c - 0.25))) * 4);
  if (lock.side) open = Math.min(open, (lerp(lock.side[0], lock.side[1], t) - c) * 0.9);
  return clamp01(0.45 + open);
}

/** One lock: lens-shaped across, wrapped a little round what it lies on, pointed at the tip and closed at the root. */
export function strand(b: MeshBuilder, lock: Strand, number: number, skinAt: (at: Vector3) => Skin): void {
  const outer = lock.thin || lock.low || lock.facing ? 4 : 6;
  const round = outer + 2;
  const steps = lock.steps ?? 15;
  const frames = framesOf(lock, steps);
  const colour = lock.low ? C.beardDeep : C.beard;
  const thick = lock.thick ?? (lock.thin ? 0.5 : 0.42);
  const own = lock.round ?? 0.6;
  const p = new Vector3();
  b.line = lock.thin ? 0.4 : 0.8;
  const shape = (at: Vector3, out: Vector3): number => {
    outward(at, out);
    return own;
  };
  b.shaped(shape, () => {
    const vertex = (i: number, c: number, up: number): number => {
      const { t, at, out, across } = frames[i]!;
      const w = widthAt(lock, t);
      p.copy(at).addScaledVector(across, w * c)
        .addScaledVector(out, w * thick * (1 - c * c) * (up > 0 ? 1 : -0.5) - (lock.facing ? 0 : (w * c) ** 2 / 0.7));
      const paint = up < 0 ? 0.2 : shadeAt(lock, t, c);
      return b.vertex(metres(p), colour, skinAt(p), 0, { seam: t, along: lock.thin || lock.plain ? 0 : number + (lock.shine ?? 0), thin: c, paint });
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

/**
 * Degrees round his skull from the front; the beard's edge on the skin; how low the mass hangs; how full it is. Fullest at the
 * chin, which carries the beard forward to under the lips.
 */
const EDGE: readonly (readonly [number, number, number, number])[] = [
  [0, 0.036, -0.17, 0.085], [20, 0.04, -0.17, 0.08], [32, 0.068, -0.14, 0.062], [43, 0.118, -0.11, 0.05], [57, 0.196, -0.07, 0.044], [68, 0.29, -0.03, 0.04],
  [80, 0.42, 0.04, 0.024], [87, 0.52, 0.1, 0.015], [95, 0.53, 0.18, 0.013], [101, 0.46, 0.24, 0.012],
];
const EDGE_AT = EDGE.map((row) => row[0]);
const EDGE_OF = [1, 2, 3].map((k) => EDGE.map((row) => row[k]!));

function edgeAt(deg: number): [number, number, number] {
  let i = 0;
  while (i < EDGE.length - 2 && EDGE_AT[i + 1]! < deg) i++;
  const t = clamp01((deg - EDGE_AT[i]!) / (EDGE_AT[i + 1]! - EDGE_AT[i]!));
  return EDGE_OF.map((of) => smooth(of, EDGE_AT, i, t)) as [number, number, number];
}

/**
 * The hair right on the jaw. Along its upper edge it grows out of the skin, thin at first, white and lit: one soft uneven line,
 * and the roots of all the locks lie in it. Below that it is in their shade, and is what shows through every gap.
 */
export function mass(b: MeshBuilder): void {
  const steps = 58;
  const reach = EDGE_AT[EDGE_AT.length - 1]!;
  b.line = 0.5;
  const rows = b.shaped(outward, () => Array.from({ length: steps + 1 }, (_, i) => {
    const deg = lerp(-reach, reach, i / steps);
    const a = (deg * Math.PI) / 180;
    const [line, low, full] = edgeAt(Math.abs(deg));
    // Hair ends nowhere in a clean curve; before the chin it must stay out of the mouth.
    const top = line + (0.009 * Math.sin(deg * 0.31 + 1) + 0.009 * Math.sin(deg * 0.83)) * clamp01((Math.abs(deg) - 12) / 20);
    const on = (h: number, off: number, inner = 1): Vector3 => {
      // Under the chin the skull runs back to the throat; the beard hangs straight down from the jaw.
      const p = skull(Math.max(0.035, h), a, off);
      return new Vector3(p.x * inner, h, p.z * inner);
    };
    const row: readonly (readonly [Vector3, number, number])[] = [
      [on(top, -0.02), C.beard, 1], [on(top, 0.003), C.beard, 1], [on(top - 0.022, full * 0.5), C.beard, 1], [on(top - 0.055, full * 0.85), C.beard, 0.9],
      [on(top - 0.1, full), C.beardDeep, 0.35], [on(lerp(top - 0.1, low, 0.6), full), C.beardDeep, 0.2],
      [on(low, full, 0.9), C.beardDeep, 0.2], [on(low + 0.03, 0, 0.82), C.beardDeep, 0.2], [on(top - 0.05, 0, 0.6), C.beardDeep, 0.2],
    ];
    // Fine strands down it, a few to each three steps, as on a lock.
    const thin = 0.8 * (Math.abs(((i / 3) % 2) - 1) * 2 - 1);
    return row.map(([p, colour, paint], k) => b.vertex(metres(p), colour, BONE, 0, { paint, seam: Math.max(0, k - 1) * 0.16, along: 60, thin }));
  }));
  const n = rows[0]!.length;
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < n; k++) b.quad(rows[i]![k]!, rows[i]![(k + 1) % n]!, rows[i + 1]![(k + 1) % n]!, rows[i + 1]![k]!);
  }
  for (let k = 1; k + 1 < n; k++) {
    b.tri(rows[0]![0]!, rows[0]![k + 1]!, rows[0]![k]!);
    b.tri(rows[steps]![0]!, rows[steps]![k]!, rows[steps]![k + 1]!);
  }
  b.line = 1;
}

/** Where the two bones of the beard's front sit, and its end. */
const SWING = [new Vector3(0, -0.01, 0.31), new Vector3(0, -0.27, 0.41), new Vector3(0, -0.5, 0.52)] as const;

/** What hangs free below the chin goes with the two bones, less toward the sides, where it lies on the jaw. */
function hung([upper, lower]: readonly [number, number]): (at: Vector3) => Skin {
  return ({ x, y: h }) => {
    if (h > -0.24) return [B.head, upper, smoothstep(clamp01((0.0 - h) / 0.22)) * smoothstep(clamp01((0.44 - Math.abs(x)) / 0.2))];
    return [upper, lower, smoothstep(clamp01((-0.24 - h) / 0.18))];
  };
}

export function beard(b: MeshBuilder, rig: Rig): ChainSpec[] {
  mass(b);
  const [root, middle, end] = SWING.map(metres) as [Vector3, Vector3, Vector3];
  const bones = addChain(rig, B.head, [root, middle]) as [number, number];
  const hangs = hung(bones);
  BEARD.forEach((lock, i) => strand(b, lock, i + 1, hangs));
  FACE_HAIR.forEach((lock, i) => strand(b, lock, BEARD.length + i + 1, () => BONE));
  ring(b);
  // It hangs: when he bows his head it falls forward, off his chest, and it never swings back into his throat.
  return [{ bones, end, stiffness: 0.07, damping: 0.8, gravity: 62, maxAngle: 0.8, keep: { side: 1, slack: -0.3 } }];
}
