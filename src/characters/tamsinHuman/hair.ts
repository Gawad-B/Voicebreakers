/** Her dark teal bob, parted on her right: broad locks with a root and a point, the loupe and the weighted long lock. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { chainSkin } from '../body';
import { hang } from '../human/skull';
import { panel } from '../human/tube';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { circleOutline, clump, extrude, loft, torus, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { TAMSIN_COLOURS as C } from '../tamsin';
import { HEAD as D } from './build';

const DARK = C.hair;
const LIGHT = 0x1d4650;
/** Metres of the head's side to a radian round it. */
const ROUND = 0.1;
const bone = rigid(B.head);

/** How low the hair grows, by the angle from the front. */
export function hairline(angle: number): number {
  const a = Math.abs(angle);
  const points = [[0, 0.83], [0.55, 0.81], [1.0, 0.7], [1.25, 0.5], [1.45, 0.24], [2.2, 0.17], [Math.PI, 0.14]] as const;
  let i = 0;
  while (i < points.length - 2 && points[i + 1]![0] < a) i++;
  const [from, to] = [points[i]!, points[i + 1]!];
  return lerp(from[1], to[1], clamp01((a - from[0]) / (to[0] - from[0])));
}

/** Toward the middle of the head, level below it. */
function inward(p: Vector3, _u: number, _v: number, out: Vector3): Vector3 {
  return out.set(0, Math.min(p.y, D.chinY + 0.5 * D.height), 0).sub(p).normalize();
}

/** Her parting: an angle on her right, from which the mass of the hair is combed over to her left. */
const PARTING = -0.66;

/** How high the hair stands over the crown: highest beside the parting on the side it is combed to, low in the parting. */
function volume(h: number, angle: number): number {
  const up = smoothstep(clamp01((h - 0.78) / 0.19));
  const groove = Math.exp(-(((angle - PARTING) / 0.2) ** 2));
  const mass = Math.exp(-(((angle - 0.35) / 1.3) ** 2));
  return up * (0.011 + 0.012 * mass) * (1 - 0.7 * groove);
}

/** A point `off` the skull. Over the crown it is lifted as well, without the step the skull's own point has there. */
function over(h: number, angle: number, off: number): Vector3 {
  const p = hang(D, h, angle, off);
  if (h > 0.9) p.y -= off;
  p.y += off * smoothstep(clamp01((h - 0.72) / 0.25));
  return p;
}

/** The closed base under the locks, so that no skin shows between them. */
function scalp(b: MeshBuilder): void {
  const n = 40;
  const steps = 10;
  const rows = Array.from({ length: steps + 1 }, (_, j) => Array.from({ length: n }, (_, i) => {
    const a = (Math.PI * 2 * i) / n;
    const signed = Math.atan2(Math.sin(a), Math.cos(a));
    const h = lerp(hairline(signed), 0.985, j / steps);
    return b.vertex(over(h, a, 0.01 + volume(h, signed)), DARK, bone, 0, { seam: 1 - j / steps });
  }));
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < n; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % n]!, rows[j + 1]![(i + 1) % n]!, rows[j + 1]![i]!);
  }
  const crown = b.vertex(v(0, D.chinY + D.height + 0.025, 0), DARK, bone, 0, { seam: 0 });
  for (let i = 0; i < n; i++) b.tri(crown, rows[steps]![i]!, rows[steps]![(i + 1) % n]!);
}

/** A lock from (angle, height) to (angle, height), `half` radians to each side, standing off the skull by `off`. */
interface Lock {
  from: readonly [number, number];
  to: readonly [number, number];
  half: number;
  off: readonly [number, number, number];
  color?: number;
  /** Bulge of the lock across. */
  ridge?: number;
  /** How late it turns from the angle of the root to that of the point. */
  sweep?: number;
  /** How late it comes down: over 1 it runs across the crown first. */
  drop?: number;
}

function lock(b: MeshBuilder, l: Lock): void {
  const ridge = l.ridge ?? 0.007;
  const angle = (t: number): number => lerp(l.from[0], l.to[0], t ** (l.sweep ?? 1.2));
  const height = (t: number): number => lerp(l.from[1], l.to[1], t ** (l.drop ?? 1));
  panel(b, {
    nu: 4, nv: 14, thickness: 0.0035, color: l.color ?? DARK, strand: true, inward,
    at: (u, t) => {
      // Narrow at the root, full in the middle, a point at the end.
      const wide = l.half * (t < 0.45 ? lerp(0.45, 1, t / 0.45) : Math.max(0.03, Math.cos(((t - 0.45) / 0.55) * (Math.PI / 2)) ** 0.8));
      // Its width is laid across its own way, so that a lock combed sideways keeps it.
      const [from, to] = [Math.max(0, t - 0.04), Math.min(1, t + 0.04)];
      const dx = (angle(to) - angle(from)) * ROUND;
      const dy = (height(to) - height(from)) * D.height;
      const share = ((u - 0.5) * 2 * wide * ROUND) / Math.max(1e-6, Math.hypot(dx, dy));
      const [root, mid, end] = l.off;
      const off = (1 - t) ** 2 * root + 2 * t * (1 - t) * (2 * mid - (root + end) / 2) + t * t * end;
      const h = Math.min(0.99, height(t) + (share * dx) / D.height);
      const p = over(h, angle(t) - (share * dy) / ROUND, off + ridge * Math.sin(Math.PI * u) * (0.35 + 0.65 * Math.sin(Math.PI * t)));
      return { p, skin: bone };
    },
  });
}

function bob(b: MeshBuilder): void {
  // The inner fall of the bob, behind everything: its lower edge stays above the points of the locks over it.
  panel(b, {
    nu: 26, nv: 12, thickness: 0.004, color: DARK, inward, strand: true,
    at: (u, t) => {
      const a = lerp(1.22, Math.PI * 2 - 1.22, u);
      const low = 0.14 + 0.06 * Math.sin(u * Math.PI) ** 4;
      return { p: hang(D, lerp(0.9, low, t), a, 0.013 + 0.008 * Math.sin(Math.PI * t * 0.9)), skin: bone };
    },
  });
  // Big locks over it, their points at different heights round the jaw, every other one standing further out.
  const ends = [-0.1, 0.07, -0.03, 0.15, 0.02, 0.11, -0.07, 0.09, -0.12];
  ends.forEach((end, i) => {
    const a = 1.5 + (i * (Math.PI * 2 - 3)) / 8;
    lock(b, {
      from: [a * 0.94 + 0.02, 0.9], to: [a + (i % 2 ? 0.1 : -0.04), end], half: 0.27,
      off: [0.01, 0.026 + (i % 2) * 0.01, 0.014 + (i % 3) * 0.006], color: i % 2 ? LIGHT : DARK,
    });
  });
}

/**
 * The crown: a few large locks rising from the parting and laid over one another at different heights, the first of
 * them the fringe, clear of both eyes.
 */
function crown(b: MeshBuilder): void {
  const locks: Lock[] = [
    // The fringe: two points on her forehead, at different heights.
    { from: [PARTING + 0.02, 0.93], to: [0.26, 0.655], half: 0.12, off: [0.006, 0.026, 0.012], sweep: 1 },
    { from: [PARTING, 0.945], to: [0.86, 0.565], half: 0.13, off: [0.007, 0.037, 0.016], drop: 1.4, color: LIGHT },
    // Over them and down past her left temple: the highest, its point standing clear.
    { from: [PARTING - 0.04, 0.96], to: [1.2, 0.42], half: 0.14, off: [0.009, 0.047, 0.03], drop: 1.7 },
    { from: [PARTING - 0.35, 0.975], to: [1.55, 0.13], half: 0.22, off: [0.01, 0.033, 0.02], drop: 3.2, color: LIGHT },
    { from: [PARTING - 1.1, 0.985], to: [1.95, 0.0], half: 0.26, off: [0.012, 0.04, 0.026], drop: 3.4 },
    // Back from the end of the parting.
    { from: [-2.3, 0.985], to: [2.55 - Math.PI * 2, 0.14], half: 0.42, off: [0.012, 0.03, 0.022], drop: 1.6 },
    { from: [-2.0, 0.975], to: [-2.9, 0.08], half: 0.42, off: [0.012, 0.038, 0.024], color: LIGHT },
    // Her right of the parting.
    { from: [PARTING - 0.06, 0.935], to: [-1.34, 0.46], half: 0.14, off: [0.006, 0.022, 0.01], drop: 1.3 },
    { from: [PARTING - 0.2, 0.96], to: [-1.74, 0.0], half: 0.2, off: [0.008, 0.033, 0.014], drop: 1.4 },
    { from: [PARTING - 0.9, 0.975], to: [-2.1, 0.1], half: 0.32, off: [0.01, 0.028, 0.02], color: LIGHT },
  ];
  for (const l of locks) lock(b, l);
  // The two falls that frame the face, to below the jaw and not to the same length.
  lock(b, { from: [1.0, 0.88], to: [1.22, -0.08], half: 0.17, off: [0.012, 0.03, 0.016] });
  lock(b, { from: [-1.3, 0.86], to: [-1.56, -0.15], half: 0.15, off: [0.012, 0.031, 0.02], color: LIGHT });
  // The short hair before her right ear.
  lock(b, { from: [-0.9, 0.87], to: [-1.16, 0.34], half: 0.16, off: [0.007, 0.017, 0.012] });
  // Loose strands that leave the outline.
  for (const l of [
    { from: [PARTING + 0.1, 0.955], to: [0.75, 0.6], off: [0.012, 0.05, 0.03] },
    { from: [1.7, 0.7], to: [1.55, -0.02], off: [0.022, 0.04, 0.05] },
    { from: [-1.8, 0.68], to: [-2.15, -0.04], off: [0.022, 0.038, 0.05] },
    { from: [2.8, 0.8], to: [2.55, 0.06], off: [0.022, 0.036, 0.046] },
  ] as const) lock(b, { ...l, half: 0.045, ridge: 0.002, color: LIGHT });
  // The tuft that will not lie down.
  clump(b, over(0.975, 2.7, 0.022), over(0.99, 3.1, 0.06), over(0.85, 3.5, 0.052), 0.02, 0.009, LIGHT, () => bone, v(1, 0, 0), 8, 9);
}

/** The brass loupe pushed up on the forehead. */
function loupe(b: MeshBuilder): void {
  b.line = 0.7;
  const centre = over(0.85, -0.4, 0.051);
  const u = v(0.93, 0, 0.37).normalize();
  const up = v(0.12, 0.84, -0.53).normalize();
  const out = u.clone().cross(up).normalize();
  torus(b, centre, u, up, 0.028, 0.0068, C.brass, bone, 24);
  extrude(b, circleOutline(0.0245, 20), centre, u, up, 0.007, 0xbfe4df, bone, 0.45);
  torus(b, centre.clone().addScaledVector(out, 0.007), u, up, 0.02, 0.003, C.copper, bone, 16);
  for (const s of [-1, 1]) {
    clump(b, centre.clone().addScaledVector(u, 0.027 * s), over(0.85, -0.4 + s * 0.8, 0.046),
      over(0.74, -0.4 + s * 1.75, 0.03), 0.0065, 0.0032, 0x4a2e2a, () => bone, v(0, 1, 0), 6, 9);
  }
  b.line = 1;
}

/** The long lock on her left and the brass weight on it, on a spring chain of its own. */
function longLock(b: MeshBuilder, rig: Rig): ChainSpec {
  const top = over(0.88, 0.66, 0.022);
  const tip = v(0.082, 1.43, 0.142);
  const end = v(0.094, 1.405, 0.14);
  const bones = addChain(rig, B.head, [top, v(0.108, 1.668, 0.082), v(0.11, 1.54, 0.11)]);
  const span = (top.y - end.y) / 3;
  clump(b, top, v(0.15, 1.6, 0.115), tip, 0.022, 0.01, DARK,
    (t) => chainSkin(t * span * 3, bones[0]!, [[bones[1]!, span], [bones[2]!, span * 2]], 0.04), v(1, 0, 0.2).normalize(), 10, 18);
  const last = rigid(bones[2]!);
  loft(b, [[0.012, 0.006], [-0.004, 0.01], [-0.019, 0.021], [-0.03, 0.019], [-0.064, 0.0025]]
    .map(([y, r]) => ({ p: v(tip.x, tip.y + y!, tip.z), rx: r!, rz: r!, color: C.brass, skin: last })), { segments: 14, capStart: true, spacing: 1 });
  return { bones, end, stiffness: 0.12, damping: 0.88, gravity: 7, maxAngle: 1.1, keep: { side: 1, slack: 0.05 } };
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec {
  b.line = 0.75;
  scalp(b);
  bob(b);
  crown(b);
  loupe(b);
  return longLock(b, rig);
}
