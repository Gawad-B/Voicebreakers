/** Her headband: a folded red cloth round her hair, knotted at the back with two loose ends. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { C } from './build';
import { place, skull } from './headShape';

const BONE = rigid(B.head);
/** Half its width, in shares of the head: 3 cm whole. */
const HALF = 0.066;

/** Its middle line falls from the forehead to under the bun. `across` runs from its lower edge, -1, to its upper one, `off` stands off it. */
export function bandAt(angle: number, across: number, off = 0): Vector3 {
  const back = (1 - Math.cos(angle)) / 2;
  // A little lower on her left, as it slips when she fights.
  const h = 0.725 - 0.185 * smoothstep(back) - 0.018 * Math.sin(angle) + across * HALF;
  // Over the forehead it lies on skin, further back on hair.
  const lift = lerp(0.022, 0.098, smoothstep(clamp01((back - 0.03) / 0.33))) - 0.03 * smoothstep(clamp01((back - 0.6) / 0.4)) + off;
  // It is one flat band: both edges lie on the round of its middle, only leaning in a little above.
  const at = skull(h - across * HALF * 0.6, angle, lift - 0.012 * across);
  at.y = h;
  return at;
}

/** Across from the lower edge, how far it stands off, and its shade: two layers, the upper folded over the lower. */
const SECTION: readonly (readonly [number, number, number])[] = [
  [-1, 0.004, 0.25], [-0.97, 0.024, 1], [-0.5, 0.032, 1], [-0.02, 0.03, 0.9], [0.05, 0.03, 0.2], [0.16, 0.044, 1], [0.6, 0.046, 1], [0.96, 0.034, 1], [1, 0.004, 0.3], [0, -0.012, 0.2],
];

function loop(b: MeshBuilder): void {
  const around = 40;
  b.line = 0.8;
  const rows = Array.from({ length: around }, (_, i) => {
    const a = (Math.PI * 2 * i) / around;
    // The fold wanders a little, as in cloth that is tied and not sewn.
    const drift = 0.13 * Math.sin(a * 2 + 0.7) + 0.08 * Math.sin(a * 5);
    return SECTION.map(([across, off, paint], k) => {
      const at = bandAt(a, k > 2 && k < 6 ? across + drift : across, off);
      return b.vertex(place(at.x, at.y, at.z), C.red, BONE, 0, { paint });
    });
  });
  const n = SECTION.length;
  for (let i = 0; i < around; i++) {
    const [here, next] = [rows[i]!, rows[(i + 1) % around]!];
    for (let k = 0; k < n; k++) b.quad(here[k]!, next[k]!, next[(k + 1) % n]!, here[(k + 1) % n]!);
  }
  b.line = 1;
}

interface Ribbon {
  /** Its line in shares of the head, half its width and the way its flat side looks, at the root and at the end. */
  path: readonly Vector3[];
  half: readonly [number, number];
  look: readonly [Vector3, Vector3];
  /** Its end is cut slanting: how much further its one edge reaches. */
  slant: number;
  color: number;
}

/** A flat strip of cloth with a soft fold along it. */
function ribbon(b: MeshBuilder, r: Ribbon, steps: number, skinAt: (t: number) => Skin): void {
  const line = curve(r.path);
  const thick = 0.012;
  b.line = 0.75;
  const across = new Vector3();
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = line(t);
    const along = line(Math.min(1, t + 0.02)).sub(line(Math.max(0, t - 0.02))).normalize();
    const out = r.look[0].clone().lerp(r.look[1], t);
    out.addScaledVector(along, -out.dot(along)).normalize();
    across.crossVectors(out, along);
    const half = lerp(r.half[0], r.half[1], smoothstep(clamp01(t * 2.2)));
    const spot = (c: number, off: number, paint: number): number => {
      const p = at.clone().addScaledVector(across, c * half).addScaledVector(out, off).addScaledVector(along, c * r.slant * smoothstep(clamp01(t * 3 - 2)));
      return b.vertex(place(p.x, p.y, p.z), r.color, skinAt(t), 0, { paint });
    };
    // One long fold runs down from the knot and opens toward the end.
    const fold = 1 - smoothstep(clamp01(t * 1.5));
    return [spot(1, 0, 1), spot(0.35, thick, 1), spot(-0.15, thick * (1 - 1.6 * fold), 1 - 0.85 * fold), spot(-0.55, thick, 1), spot(-1, 0, 1), spot(0, -thick, 0.2)];
  });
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

/** A smooth line through points, by share of their count. */
function curve(points: readonly Vector3[]): (t: number) => Vector3 {
  const last = points.length - 1;
  const at = (i: number): Vector3 => points[Math.max(0, Math.min(last, i))]!;
  return (t) => {
    const i = Math.min(last - 1, Math.floor(t * last));
    const u = t * last - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const out = new Vector3();
    for (const k of ['x', 'y', 'z'] as const) {
      out[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3);
    }
    return out;
  };
}

const v = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);

/**
 * The two ends, 18 and 16 cm: root, where the second bone sits, tip. They come round the hair and hang beside the neck, clear of
 * the boiler even with her head thrown back.
 */
const ENDS = [
  { path: [v(-0.03, 0.54, -0.565), v(-0.18, 0.54, -0.57), v(-0.36, 0.49, -0.46), v(-0.49, 0.36, -0.33), v(-0.58, 0.22, -0.22)], slant: 0.05, color: C.red },
  { path: [v(0.03, 0.54, -0.565), v(0.17, 0.53, -0.57), v(0.33, 0.48, -0.47), v(0.45, 0.36, -0.35), v(0.52, 0.24, -0.25)], slant: -0.045, color: C.red },
] as const;

/** The knot: one turn of cloth over the other. */
function knot(b: MeshBuilder): void {
  const middle = bandAt(Math.PI, 0, 0.05);
  const turn = (path: readonly Vector3[], half: number, color: number): void =>
    ribbon(b, { path: path.map((q) => q.clone().add(middle)), half: [half, half], look: [v(0, 0.1, -1), v(0, 0.1, -1)], slant: 0, color }, 8, () => BONE);
  turn([v(-0.115, 0.03, 0.03), v(-0.05, 0.015, -0.03), v(0.05, -0.015, -0.03), v(0.115, -0.03, 0.03)], 0.058, C.red);
  turn([v(0.03, 0.085, 0.02), v(0.024, 0.045, -0.055), v(-0.012, -0.035, -0.06), v(-0.028, -0.085, 0.015)], 0.046, C.red);
}

export function band(b: MeshBuilder, rig: Rig): ChainSpec[] {
  loop(b);
  const chains = ENDS.map(({ path, slant, color }): ChainSpec => {
    const [root, , mid, , tip] = path.map((q) => place(q.x, q.y, q.z)) as [Vector3, Vector3, Vector3, Vector3, Vector3];
    const bones = addChain(rig, B.head, [root, mid]);
    const skinAt = (t: number): Skin => t < 0.14 ? [B.head, bones[0]!, smoothstep(t / 0.14)] : [bones[0]!, bones[1]!, smoothstep(clamp01((t - 0.34) / 0.32))];
    ribbon(b, { path, half: [0.034, 0.06], look: [v(0, 0.25, -1), v(path[4].x * 2.2, 0.3, -1)], slant, color }, 13, skinAt);
    return { bones, end: tip, stiffness: 0.4, damping: 0.7, gravity: 1, maxAngle: 0.12, keep: { side: -1, slack: 0 } };
  });
  knot(b);
  return chains;
}
