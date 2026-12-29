/**
 * The knitted cap: a brim turned up over itself and a soft top that slumps to the back. Both are laid out in the cap's own
 * frame, which leans back and a little to his left on the skull. In shares of the head; angles run from his front to his left.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { smooth } from '../shapes';
import { C, HEAD } from './build';
import { place } from './headShape';

const BONE = rigid(B.head);
const [BACK, ASIDE] = [0.305, 0.045];
const MIDDLE = new Vector3(0, 0.535, -0.04);
/** Toward his left, up out of the cap, and to its front. */
const X = new Vector3(Math.cos(ASIDE), -Math.sin(ASIDE), 0);
const AHEAD = new Vector3(0, Math.sin(BACK), Math.cos(BACK));
const UP = new Vector3().crossVectors(AHEAD, X).normalize();

/** A point of the cap's frame in shares of the head. */
const inCap = (x: number, w: number, f: number): Vector3 => MIDDLE.clone().addScaledVector(X, x).addScaledVector(UP, w).addScaledVector(AHEAD, f);

/** Its ribs. Each is a column of the mesh between two grooves. */
const RIBS = 34;
const COLUMNS = RIBS * 2;

/** Round the brim's cross-section, outside from below upward and back down inside: height, how far off the skull, paint. */
const BRIM: readonly (readonly [number, number, number])[] = [
  [0, 0.004, 0.2], [-0.012, 0.024, 0.2], [-0.004, 0.05, 0.3], [0.024, 0.065, 1], [0.1, 0.071, 1], [0.172, 0.066, 1], [0.2, 0.048, 1], [0.198, 0.022, 0.2], [0.12, 0.004, 0.2],
];
/** Half its width and depth on the skull, and how far its middle lies ahead. */
const FIT = [0.324, 0.41, 0.011] as const;

/** A point `off` the skull at the brim, `w` up. */
export function onBrim(angle: number, w: number, off: number): Vector3 {
  // Wool gives: the edge is not ruled.
  const wave = 0.006 * Math.sin(angle * 2 + 0.8) + 0.004 * Math.sin(angle * 5);
  return inCap(Math.sin(angle) * (FIT[0] + off), w + wave, FIT[2] + Math.cos(angle) * (FIT[1] + off));
}

/** The light sees it as one round. */
function round(at: Vector3, out: Vector3): number {
  const p = at.clone();
  p.y -= HEAD.chinY;
  p.divideScalar(HEAD.height).sub(MIDDLE);
  out.copy(X).multiplyScalar(p.dot(X) / 0.4 ** 2).addScaledVector(UP, (p.dot(UP) - 0.12) / 0.5 ** 2).addScaledVector(AHEAD, (p.dot(AHEAD) + 0.03) / 0.46 ** 2).normalize();
  return 0.8;
}

const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);
const angleOf = (i: number): number => (Math.PI * 2 * i) / COLUMNS;

export function brim(b: MeshBuilder): void {
  b.line = 0.9;
  b.shaped(round, () => {
    const rows = BRIM.map(([w, off, paint]) => Array.from({ length: COLUMNS }, (_, i) => {
      const groove = i % 2 === 1 && paint === 1;
      return b.vertex(metres(onBrim(angleOf(i), w, off - (groove ? 0.013 : 0))), C.cap, BONE, 0, { paint: groove ? 0.33 : paint });
    }));
    for (let j = 0; j < rows.length; j++) {
      const [low, high] = [rows[j]!, rows[(j + 1) % rows.length]!];
      for (let i = 0; i < COLUMNS; i++) b.quad(low[i]!, low[(i + 1) % COLUMNS]!, high[(i + 1) % COLUMNS]!, high[i]!);
    }
  });
  b.line = 1;
}

/** The top from inside the brim to its end: height, half width, half depth, how far its middle lies ahead. */
const TOP: readonly (readonly [number, number, number, number])[] = [
  [0.15, 0.335, 0.42, 0.01], [0.215, 0.376, 0.452, 0], [0.29, 0.402, 0.462, -0.016], [0.37, 0.4, 0.45, -0.036], [0.445, 0.362, 0.41, -0.066],
  [0.502, 0.3, 0.342, -0.1], [0.542, 0.214, 0.248, -0.136], [0.564, 0.116, 0.136, -0.165], [0.571, 0.03, 0.036, -0.18],
];
const TOP_AT = TOP.map((_, i) => i / (TOP.length - 1));
const TOP_OF = [0, 1, 2, 3].map((k) => TOP.map((row) => row[k]!));
const STEPS = 15;

/** Where the wool folds over itself: the middle of the fold round the cap, half its length, its height there, its slant, its depth. */
const FOLDS: readonly (readonly [number, number, number, number, number])[] = [
  [2.5, 1.35, 0.42, 0.13, 0.05], [-2.25, 1.25, 0.52, -0.16, 0.045], [1.42, 0.95, 0.6, 0.14, 0.035],
];

/** What the folds do at a place: how far the wool goes in or out, and how open it lies. */
function folded(angle: number, t: number): [off: number, open: number] {
  let [off, open] = [0, 1];
  for (const [middle, half, height, slant, deep] of FOLDS) {
    const from = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle)) / half;
    if (Math.abs(from) >= 1) continue;
    const strong = Math.cos((from * Math.PI) / 2);
    const d = t - height - slant * from;
    off += strong * deep * (0.7 * Math.exp(-(((d - 0.16) / 0.11) ** 2)) - Math.exp(-((d / 0.09) ** 2)));
    // A long shape of shade, pointed at both ends, that lies under the roll of wool.
    open = Math.min(open, (Math.abs(d) - 0.075 * strong + 0.012) * 5.5);
  }
  return [off, open];
}

function onTop(angle: number, t: number, off: number): Vector3 {
  let i = 0;
  while (i < TOP_AT.length - 2 && TOP_AT[i + 1]! < t) i++;
  const [w, rx, rz, ahead] = TOP_OF.map((of) => smooth(of, TOP_AT, i, clamp01((t - TOP_AT[i]!) * (TOP_AT.length - 1)))) as [number, number, number, number];
  // It has slid back: behind, the wool hangs over the brim.
  const behind = smoothstep(clamp01(-Math.cos(angle) * 0.8 + 0.1)) * Math.sin(Math.PI * clamp01(t * 1.05));
  return inCap(Math.sin(angle) * (rx + off), w - 0.045 * behind, ahead + Math.cos(angle) * (rz + off + 0.035 * behind));
}

export function top(b: MeshBuilder): void {
  b.line = 0.9;
  b.shaped(round, () => {
    const rows = Array.from({ length: STEPS }, (_, j) => Array.from({ length: COLUMNS }, (_, i) => {
      const t = j / STEPS;
      const [off, open] = folded(angleOf(i), t);
      // Toward the end two ribs become one, and then the lines run out.
      const last = i % 4 === 1 ? 0.92 : 0.68;
      const groove = i % 2 === 1 ? clamp01((last - t) * 8) : 0;
      // The brim's shade on it.
      const under = t < 0.17 ? 0.2 : 1;
      const paint = Math.min(under, clamp01(0.45 + open), lerp(1, 0.35, groove));
      return b.vertex(metres(onTop(angleOf(i), t, off - 0.01 * groove)), C.cap, BONE, 0, { paint });
    }));
    for (let j = 0; j + 1 < STEPS; j++) {
      for (let i = 0; i < COLUMNS; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % COLUMNS]!, rows[j + 1]![(i + 1) % COLUMNS]!, rows[j + 1]![i]!);
    }
    const end = b.vertex(metres(onTop(0, 1, 0).lerp(onTop(Math.PI, 1, 0), 0.5)), C.cap, BONE);
    const inside = b.vertex(metres(inCap(0, 0.15, 0)), C.capDeep, BONE, 0, { paint: 0.2 });
    for (let i = 0; i < COLUMNS; i++) {
      b.tri(end, rows[STEPS - 1]![i]!, rows[STEPS - 1]![(i + 1) % COLUMNS]!);
      b.tri(inside, rows[0]![(i + 1) % COLUMNS]!, rows[0]![i]!);
    }
  });
  b.line = 1;
}

/** Which way is up along the brim, for what is pinned to it. */
export const brimUp = (): Vector3 => UP.clone();
