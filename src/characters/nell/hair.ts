import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { headPoint, scalp } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { sheet } from '../sheet';
import { v } from '../shapes';
import { HEAD as D } from './build';
import { NELL_COLOURS as C } from './colours';

const head = rigid(B.head);

/**
 * A place on or off the skull. Near the crown the lift eases upward, where `headPoint` would raise it all at once and
 * leave a step in the hair.
 */
export function onHead(h: number, a: number, grow: number): Vector3 {
  const p = headPoint(D, h, a, grow);
  p.y += grow * (smoothstep(clamp01((h - 0.72) / 0.28)) - (h > 0.9 ? 1 : 0));
  return p;
}

/**
 * Where the bob is cut, in head heights above the chin: longer on her left (a > 0), short at the nape and falling
 * toward the face, whose edge runs down in one slope.
 */
function cut(a: number): number {
  const round = Math.atan2(Math.sin(a), Math.cos(a));
  const t = Math.abs(round);
  const side = lerp(0.14, -0.13, smoothstep(clamp01(Math.sin(round) * 0.7 + 0.5)))
    + 0.2 * clamp01(-Math.cos(round)) ** 1.5 + 0.018 * Math.sin(a * 9);
  // A heavy fringe to just above the brows, its edge uneven and lower on her left.
  const brow = 0.665 - 0.03 * clamp01(0.5 + Math.sin(round) * 1.4) + 0.022 * Math.abs(Math.sin(round * 6.5 + 0.7)) - 0.008;
  // The sides fall from its corners, on her right a little later, so that more of that cheek shows.
  return lerp(brow, side, smoothstep(clamp01((t - (round < 0 ? 0.92 : 0.8)) / (round < 0 ? 0.8 : 0.72))));
}

/** A point of the bob's outer face, `u` from the cut (0) to the crown (1). */
function bob(a: number, u: number): Vector3 {
  const low = cut(a);
  const h = lerp(low, 1, u);
  const left = smoothstep(clamp01(Math.sin(a) + 0.4));
  const full = 0.02 + 0.006 * left;
  if (h >= 0.52) return onHead(h, a, full * (1 - 0.25 * smoothstep(clamp01((h - 0.8) / 0.2))));
  // Below the widest part it hangs, swinging out a touch and turning in at the ends.
  const down = clamp01((0.52 - h) / (0.52 - low));
  const p = onHead(0.52, a, full);
  const behind = clamp01(-Math.cos(a));
  const scale = 1 + 0.09 * Math.sin(Math.PI * 0.8 * down) - 0.05 * down * down - 0.26 * behind * down * down;
  p.x *= scale;
  p.z *= scale;
  p.y = D.chinY + h * D.height;
  // A few broad soft masses, seen only where it hangs.
  const mass = 1 + (0.09 * Math.abs(Math.sin(a * 3.5 + 0.4)) ** 0.5 - 0.055) * smoothstep(clamp01(down * 1.6));
  p.x *= mass;
  p.z *= mass;
  return p;
}

const CENTRE = v(0, D.chinY + 0.55 * D.height, 0);

/** The bob's face at angle `a` and height `h`, raised by `lift`. */
function on(a: number, h: number, lift: number): Vector3 {
  const low = cut(a);
  const p = bob(a, clamp01((h - low) / (1 - low)));
  return p.addScaledVector(p.clone().sub(CENTRE).normalize(), lift);
}

/**
 * The chalk rubbed into one broad lock of the fringe, which sweeps from the crown toward her left and ends in a
 * point below the rest: whole at the root, and toward the tip worn away in streaks through which the black shows.
 */
function chalk(b: MeshBuilder): void {
  const cols = 14;
  const rows = 24;
  // Columns run across the lock, rows from its tip (0) to its root on the crown.
  const point = (i: number, j: number): Vector3 => {
    const t = j / rows;
    const x = i / cols;
    const middle = lerp(0.36, -0.02, t) + 0.1 * Math.sin(Math.PI * t);
    const half = lerp(0.25, 0.32, Math.sin(Math.PI * clamp01(t * 1.2))) * lerp(1, 0.45, smoothstep(clamp01((t - 0.75) / 0.25)));
    const a = middle + (x - 0.5) * 2 * half * lerp(0.35, 1, smoothstep(clamp01(t / 0.3)));
    // The tip hangs a little past the fringe's edge, toward the outer side.
    const low = cut(a) - 0.035 * (1 - Math.abs(x - 0.6) / 0.6);
    const h = lerp(low, 0.95, t);
    return h < cut(a) ? on(a, cut(a), 0.006).add(v(0, (h - cut(a)) * D.height, 0)) : on(a, h, 0.006 + 0.003 * Math.sin(Math.PI * x));
  };
  const worn = (i: number, j: number): boolean => {
    const t = (j + 0.5) / rows;
    const streak = Math.sin(i * 1.7 + 1.3 * Math.sin(j * 0.3)) + 0.45 * Math.sin(i * 0.6 + j * 0.75);
    return streak > lerp(-0.15, 1.7, smoothstep(clamp01(t / 0.6)));
  };
  const corner = (i: number, j: number): number => b.vertex(point(i, j), C.chalk, head);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) if (!worn(i, j)) b.quad(corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1));
  }
}

/** The black bob, closed to the crown, with the chalked lock in its fringe. */
export function hair(b: MeshBuilder): void {
  b.line = 0.5;
  scalp(b, D, C.hair, 0.014, (a) => Math.max(0.2, cut(a) + 0.015));
  sheet(b, {
    cols: 64, rows: 16, color: C.hair, lining: C.hair, thickness: 0.009, skin: () => head,
    at: (s, t) => bob(s * Math.PI * 2, t),
  });
  b.line = 0.2;
  chalk(b);
  b.line = 1;
}
