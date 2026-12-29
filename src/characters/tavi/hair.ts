import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { headPoint, scalp } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { v } from '../shapes';
import type { ChainSpec } from '../springs';
import { HEAD as D } from './build';
import { capEdge } from './cap';
import { TAVI_COLOURS as C } from './colours';

const head = rigid(B.head);
const CENTRE = v(0, D.chinY + 0.55 * D.height, -0.005);

/** Where the close hair under everything ends: a high forehead, sideburns before the ears, the nape. */
function hairline(a: number): number {
  const t = Math.abs(a);
  if (t < 0.8) return 0.8;
  if (t < 1.35) return lerp(0.8, 0.42, smoothstep((t - 0.8) / 0.55));
  if (t < 1.9) return lerp(0.42, 0.52, smoothstep((t - 1.35) / 0.55));
  return lerp(0.52, 0.17, smoothstep(clamp01((t - 1.9) / 0.8)));
}

/** The lower edge of the loose mass of curls: under the cap across the forehead, clear of the ears, in lobes elsewhere. */
function fringeEdge(a: number): number {
  const t = Math.abs(a);
  const lobes = 0.045 * Math.abs(Math.sin(a * 5.2 + 0.6)) + 0.02 * Math.sin(a * 11 + 1);
  if (t < 0.85) return capEdge(a);
  if (t < 1.35) return lerp(capEdge(a), 0.59, smoothstep((t - 0.85) / 0.5)) - lobes * 0.7;
  if (t < 1.95) return 0.59 - lobes * 0.3;
  return lerp(0.57, 0.14, smoothstep(clamp01((t - 1.95) / 0.7))) - lobes;
}

/** Where the curls of the mass wind: spread unevenly over a ball, each one way or the other. */
const WHORLS = Array.from({ length: 92 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 92;
  const a = i * 2.39996 + 0.4 * Math.sin(i * 12.9);
  return { at: v(Math.sqrt(1 - y * y) * Math.cos(a), y, Math.sqrt(1 - y * y) * Math.sin(a)), spin: Math.sin(i * 7.7) > 0 ? 1 : -1, phase: i * 1.9 };
});

/** The curl that `d` lies in: how far out from its eye, 0..1, and where on its winding, -1 in the groove to 1 on the ridge. */
function whorl(d: Vector3): { out: number; wind: number } {
  let best = WHORLS[0]!;
  let near = Infinity;
  for (const w of WHORLS) {
    const gap = w.at.distanceToSquared(d);
    if (gap < near) { near = gap; best = w; }
  }
  const out = clamp01(Math.sqrt(near) / 0.29);
  const flat = d.clone().sub(best.at);
  const right = v(0, 1, 0).cross(best.at).normalize();
  const turn = Math.atan2(flat.dot(best.at.clone().cross(right)), flat.dot(right));
  return { out, wind: Math.cos(best.spin * turn + out * Math.PI * 2.4 + best.phase) };
}

/**
 * One soft mass of hair pushing out all round from under the cap, wound all over into short curls: ridges and grooves of
 * one surface, so that no curl stands alone like a stone.
 */
function mass(b: MeshBuilder): void {
  const around = 108;
  const down = 17;
  const rows = Array.from({ length: down + 1 }, (_, j) => Array.from({ length: around }, (_, i) => {
    const a = (Math.PI * 2 * i) / around - Math.PI;
    const t = j / down;
    const low = fringeEdge(a);
    const high = Math.max(low + 0.08, capEdge(a) + 0.04);
    const h = Math.min(0.9, lerp(low, high, t));
    const curl = whorl(headPoint(D, h, a).sub(CENTRE).normalize());
    // Nothing of it at the front, or its edge would roll out under the cap.
    const swell = Math.sin(Math.PI * clamp01(t * 0.88 + 0.07)) * smoothstep(clamp01((Math.abs(a) - 0.75) / 0.45));
    const full = 0.017 + 0.017 * smoothstep(clamp01((Math.abs(a) - 0.6) / 0.8));
    const relief = 0.017 * (1 - curl.out * curl.out - 0.55) + 0.005 * curl.wind * curl.out;
    const color = curl.out > 0.82 || curl.wind < -0.6 ? C.hairDeep : curl.wind > 0.55 && curl.out < 0.75 ? C.hairLight : C.hair;
    return b.vertex(headPoint(D, h, a, 0.002 + swell * (full + relief)), color, head, 0, { thin: 0.1 * (1 - t) });
  }));
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < around; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % around]!, rows[j + 1]![(i + 1) % around]!, rows[j + 1]![i]!);
  }
}

/** [angle, height] of the root, how far it falls and how far round it curls, its half width and lift, and its shade. */
type Lock = readonly [number, number, number, number, number, number, number];

/**
 * One short curl: a broad soft lock, its flat side to the head, that falls, swings round like a comma and lifts its
 * point.
 */
function curl(b: MeshBuilder, [a, h, drop, swing, width, lift, color]: Lock, skin: (t: number) => Skin): void {
  const steps = 14;
  const round = 10;
  // It falls, bends round and only turns its point up a little: full to the eye, never a ring.
  const point = (t: number): Vector3 => headPoint(D, h - drop * Math.sin(t * Math.PI * 0.68) * 1.18, a + swing * (0.35 * Math.sin(t * Math.PI) + t * t * t),
    lift * (0.5 + 0.5 * Math.sin(Math.PI * t * 0.75)) + 0.02 * t * t * t);
  const out = new Vector3();
  const along = new Vector3();
  const side = new Vector3();
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const p = point(t);
    along.copy(point(t + 0.02)).sub(point(t - 0.02)).normalize();
    out.copy(p).sub(CENTRE).normalize();
    side.crossVectors(out, along).normalize();
    out.crossVectors(along, side);
    const w = width * Math.max(0.06, Math.sin(Math.PI * (0.24 + 0.76 * t)) ** 0.8);
    return Array.from({ length: round }, (_, k) => {
      const turn = (Math.PI * 2 * k) / round;
      const high = Math.sin(turn);
      // Two soft grooves wind round it, so that it reads as strands twisted into a curl.
      const twist = Math.cos(turn * 2 + t * 7);
      const full = 1 + 0.12 * twist;
      return b.vertex(p.clone().addScaledVector(side, Math.cos(turn) * w * full).addScaledVector(out, high * w * full * (high > 0 ? 0.95 : 0.5)),
        twist < -0.55 ? C.hairDeep : twist > 0.7 ? C.hairLight : color, skin(t), 0, { thin: 0.2 * t });
    });
  });
  for (let j = 0; j < steps; j++) {
    for (let k = 0; k < round; k++) b.quad(rows[j]![k]!, rows[j]![(k + 1) % round]!, rows[j + 1]![(k + 1) % round]!, rows[j + 1]![k]!);
  }
  const root = b.vertex(point(-0.02), color, skin(0));
  const tip = b.vertex(point(1.03), color, skin(1), 0, { thin: 0.2 });
  for (let k = 0; k < round; k++) {
    b.tri(root, rows[0]![(k + 1) % round]!, rows[0]![k]!);
    b.tri(tip, rows[steps]![k]!, rows[steps]![(k + 1) % round]!);
  }
}

const H = C.hair;
const L = C.hairLight;

const CURLS: readonly Lock[] = [
  // Over the forehead, out from under the cap and parted off the middle on their left: all of different size and length.
  [0.52, 0.8, 0.08, 0.36, 0.015, 0.016, H], [0.82, 0.79, 0.15, 0.24, 0.012, 0.014, L],
  [0.16, 0.81, 0.2, -0.5, 0.019, 0.018, H], [-0.2, 0.8, 0.12, -0.4, 0.015, 0.022, L], [-0.52, 0.8, 0.18, -0.32, 0.017, 0.016, H], [-0.84, 0.77, 0.09, -0.24, 0.011, 0.015, H],
  // One loose curl at each temple.
  [1.04, 0.72, 0.13, 0.2, 0.013, 0.02, L], [-1.08, 0.72, 0.16, -0.18, 0.014, 0.02, H],
  // Behind the ears and along the neck.
  [2.15, 0.46, 0.17, -0.28, 0.018, 0.025, L], [-2.15, 0.46, 0.17, 0.28, 0.018, 0.025, L],
  [2.45, 0.32, 0.17, 0.3, 0.018, 0.024, H], [-2.45, 0.32, 0.17, -0.3, 0.018, 0.024, H], [2.75, 0.26, 0.17, -0.3, 0.018, 0.023, H], [-2.75, 0.26, 0.17, 0.3, 0.018, 0.023, H],
  [Math.PI, 0.26, 0.18, 0.3, 0.019, 0.024, H],
];

/** The loose curls that sway. */
const LOOSE: readonly Lock[] = [[1.24, 0.64, 0.13, -0.18, 0.01, 0.022, H], [-1.26, 0.64, 0.14, 0.18, 0.01, 0.022, H], [2.9, 0.24, 0.17, 0.34, 0.018, 0.022, H]];

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  b.line = 0.3;
  scalp(b, D, C.hair, 0.006, hairline);
  // Little line of its own: the ridges are one surface and must not be inked apart.
  b.line = 0.2;
  mass(b);
  b.line = 0.12;
  for (const lock of CURLS) curl(b, lock, () => head);
  const chains = LOOSE.map((lock): ChainSpec => {
    const [a, h, drop, , , lift] = lock;
    const root = headPoint(D, h, a, lift);
    const hang = headPoint(D, h - drop, a, lift + 0.008);
    const [bone] = addChain(rig, B.head, [b.place(root)]);
    curl(b, lock, (t) => [B.head, bone!, clamp01(t * 1.6)]);
    return { bones: [bone!], end: b.place(hang), stiffness: 0.11, damping: 0.89, gravity: 2.5, maxAngle: 0.35 };
  });
  b.line = 1;
  return chains;
}
