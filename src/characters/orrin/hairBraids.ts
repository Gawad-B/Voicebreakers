/** One plait: strands that cross from the edges to the middle, each a small rounded leaf that dips under the one before it. */
import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';

export interface Plait {
  /** The middle line, in metres, at any steps. */
  path: readonly Vector3[];
  /** Away from what it lies on, `t` of the way along. */
  out(t: number, at: Vector3): Vector3;
  /** Half width and half height, in metres. */
  half(t: number): number;
  high(t: number): number;
  skin(t: number): Skin;
  /** Crossings along it. */
  weaves: number;
  /** It hangs free and is seen from behind too; the others lie on the head. */
  free?: boolean;
  /** Where along it light breaks on it, 0..1. */
  shine?: number;
  /** The share of its outline, where that is not the same all along. */
  line?(t: number): number;
  /** Of the darker hair of the layer beneath. */
  deep?: boolean;
}

/** A point of the middle line by its share of the length. */
export function along(path: readonly Vector3[]): (t: number, out: Vector3) => Vector3 {
  const far = [0];
  for (let i = 1; i < path.length; i++) far.push(far[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  const all = far[far.length - 1]!;
  const last = path.length - 1;
  return (t, out) => {
    const want = t * all;
    let i = 0;
    while (i < last - 1 && far[i + 1]! < want) i++;
    const on = (want - far[i]!) / (far[i + 1]! - far[i]!);
    // Bent through its points, or every step would be a corner.
    const a = path[Math.max(0, i - 1)]!;
    const b = path[i]!;
    const c = path[i + 1]!;
    const d = path[Math.min(last, i + 2)]!;
    const bend = (p: number, q: number, r: number, s: number): number =>
      q + 0.5 * on * (r - p + on * (2 * p - 5 * q + 4 * r - s + on * (3 * (q - r) + s - p)));
    return on < 0 || on > 1 ? out.lerpVectors(b, c, on) : out.set(bend(a.x, b.x, c.x, d.x), bend(a.y, b.y, c.y, d.y), bend(a.z, b.z, c.z, d.z));
  };
}

/** Across a strand from the middle of the plait to its edge: how far, how high, and how much later it gets there. */
const OVER: readonly (readonly [number, number, number])[] = [[-0.16, 0.78, 0.62], [0.52, 1, 0.3], [1, 0, 0]];
/** The same, and on round the back. */
const ROUND: readonly (readonly [number, number, number])[] = [...OVER, [0.52, -1, 0.3], [-0.16, -0.78, 0.62]];
/** Down a strand: how far in crossings, how high, how wide, and how open to the light. */
const DOWN: readonly (readonly [number, number, number, number])[] = [[0, 0.45, 0.76, 0.16], [0.5, 1, 1, 0.66], [1.16, 0.78, 0.9, 1]];

export function plait(b: MeshBuilder, spec: Plait): void {
  const at = along(spec.path);
  const across = spec.free ? ROUND : OVER;
  const [p, after, side] = [new Vector3(), new Vector3(), new Vector3()];
  // The line and the way it runs, at even steps: every point of a strand asks for both.
  const steps = 72;
  const marks = Array.from({ length: steps + 1 }, (_, i) => at(i / steps, new Vector3()));
  const ways = marks.map((_, i) => marks[Math.min(steps, i + 1)]!.clone().sub(marks[Math.max(0, i - 1)]!).normalize());
  const { weaves } = spec;
  const vertex = (t: number, c: number, up: number, open: number): number => {
    const i = Math.min(steps - 1, Math.floor(t * steps));
    after.lerpVectors(ways[i]!, ways[i + 1]!, t * steps - i);
    p.lerpVectors(marks[i]!, marks[i + 1]!, t * steps - i);
    if (spec.line) b.line = spec.line(t);
    const out = spec.out(t, p);
    side.crossVectors(out, after).normalize();
    out.crossVectors(after, side).normalize();
    p.addScaledVector(side, c * spec.half(t)).addScaledVector(out, up * spec.high(t));
    return b.vertex(p, spec.deep ? C.hairDeep : C.hair, spec.skin(t), 0, { seam: t, along: spec.shine ?? 0, thin: c * 0.6, paint: open });
  };
  const span = weaves + 1.3;
  for (let i = 0; i < weaves * 2; i++) {
    const way = i % 2 === 0 ? 1 : -1;
    const made = DOWN.map(([down, high, wide, open]) => across.map(([c, up, later]) => {
      const t = clamp01((i / 2 + down + later) / span);
      // On the head the edge dips into the skin, so that no gap shows under it.
      return vertex(t, way * c * wide, up === 0 ? (spec.free ? 0 : -0.35) : up * high, spec.free ? open : Math.min(open, up === 0 ? 0.22 : 1));
    }));
    for (let j = 0; j + 1 < made.length; j++) {
      for (let k = 0; k + 1 < across.length; k++) {
        const [q, r, s, u] = [made[j]![k]!, made[j]![k + 1]!, made[j + 1]![k + 1]!, made[j + 1]![k]!];
        if (way > 0) b.quad(q, u, s, r);
        else b.quad(q, r, s, u);
      }
    }
  }
  core(b, spec, at);
}

/** A dark round core, closed at both ends, that shuts the gaps between the strands. */
function core(b: MeshBuilder, spec: Plait, at: (t: number, out: Vector3) => Vector3): void {
  if (!spec.free) return;
  const [round, steps] = [5, 4];
  const line = b.line;
  b.line = 0.2;
  const [p, q, tangent, side] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const ringAt = (t: number): number[] => {
    at(clamp01(t + 0.02), tangent).sub(at(clamp01(t - 0.02), q)).normalize();
    at(t, p);
    const out = spec.out(t, p);
    side.crossVectors(out, tangent).normalize();
    out.crossVectors(tangent, side);
    return Array.from({ length: round }, (_, k) => {
      const a = (Math.PI * 2 * k) / round;
      q.copy(p).addScaledVector(side, Math.cos(a) * spec.half(t) * 0.6).addScaledVector(out, Math.sin(a) * spec.high(t) * 0.55);
      return b.vertex(q, C.hairDeep, spec.skin(t), 0, { paint: 0.2 });
    });
  };
  const rings = Array.from({ length: steps + 1 }, (_, j) => ringAt(lerp(0.01, 0.985, j / steps)));
  for (let j = 0; j < steps; j++) {
    for (let k = 0; k < round; k++) b.quad(rings[j]![k]!, rings[j]![(k + 1) % round]!, rings[j + 1]![(k + 1) % round]!, rings[j + 1]![k]!);
  }
  for (let k = 1; k + 1 < round; k++) {
    b.tri(rings[0]![0]!, rings[0]![k + 1]!, rings[0]![k]!);
    b.tri(rings[steps]![0]!, rings[steps]![k]!, rings[steps]![k + 1]!);
  }
  b.line = line;
}

/** The loose end of a plait: a small pointed brush. */
export function brush(b: MeshBuilder, from: Vector3, to: Vector3, half: number, skin: Skin, deep = false): void {
  const run = to.clone().sub(from);
  const side = new Vector3(0, 0, -1).cross(run).normalize();
  const out = new Vector3().crossVectors(run, side).normalize();
  const round = 6;
  const colour = deep ? C.hairDeep : C.hair;
  const rings = ([[0, 0.55, 0.2], [0.35, 1, 0.9], [0.72, 0.62, 1]] as const).map(([t, wide, paint]) => Array.from({ length: round }, (_, k) => {
    const a = (Math.PI * 2 * k) / round;
    const p = from.clone().addScaledVector(run, t).addScaledVector(side, Math.cos(a) * half * wide).addScaledVector(out, Math.sin(a) * half * 0.75 * wide);
    return b.vertex(p, colour, skin, 0, { paint });
  }));
  const tip = b.vertex(to, colour, skin);
  const root = b.vertex(from, colour, skin, 0, { paint: 0.2 });
  for (let k = 0; k < round; k++) {
    const n = (k + 1) % round;
    b.tri(root, rings[0]![n]!, rings[0]![k]!);
    for (let j = 0; j < 2; j++) b.quad(rings[j]![k]!, rings[j]![n]!, rings[j + 1]![n]!, rings[j + 1]![k]!);
    b.tri(rings[2]![k]!, rings[2]![n]!, tip);
  }
}
