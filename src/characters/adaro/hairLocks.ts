/**
 * Every lock of her hair as a line through the air, in shares of the head like `headShape.ts`: x toward her left, h up
 * from the chin, z forward. All of them start at a parting low on her right and are thrown over to her left. The form of a
 * lock and the rings along it are those of Tamsin's hair.
 */
import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { px, py } from '../faceTexture';
import type { Point } from '../faceTexture';
import { CENTRE, framesOf, widthAt } from '../voss/hairLocks';
import type { Lock } from '../voss/hairLocks';

export interface Strand extends Omit<Lock, 'swing' | 'loose' | 'clear'> {
  /** The one that hangs from the spring chain. */
  hangs?: boolean;
  /** Hardly seen by itself: built of fewer corners. */
  plain?: boolean;
  /** Thickness in the middle, as a share of half its width. */
  thick?: number;
}

type Edge = readonly (readonly [number, number])[];

function edgeAt(edge: Edge, deg: number): number {
  let i = 0;
  while (i < edge.length - 2 && edge[i + 1]![0] < deg) i++;
  const [a, z] = [edge[i]!, edge[i + 1]!];
  return lerp(a[1], z[1], clamp01((deg - a[0]) / (z[0] - a[0])));
}

/** How low the long hair begins, by degrees from her front toward her left: the parting on her right, from there aslant to the nape. */
const CAP: Edge = [[-180, 0.09], [-174, 0.14], [-167, 0.3], [-158, 0.48], [-145, 0.64], [-126, 0.74], [-90, 0.79], [-62, 0.77], [-36, 0.71], [0, 0.71], [38, 0.7], [60, 0.64], [78, 0.54],
  [95, 0.43], [110, 0.34], [125, 0.21], [150, 0.12], [180, 0.09]];
export const capEdge = (deg: number): number => edgeAt(CAP, deg);

/** And how low the stubble on her right: back over the temple, a short pointed sideburn, round the ear, down to the nape. */
const SHAVED: Edge = [[-180, 0.09], [-155, 0.12], [-138, 0.18], [-128, 0.27], [-123, 0.36], [-119, 0.445], [-114, 0.477], [-108, 0.465], [-105, 0.41], [-102, 0.35], [-98, 0.315], [-94, 0.35],
  [-89, 0.415], [-83, 0.475], [-76, 0.53], [-69, 0.572], [-62, 0.605], [-54, 0.635], [-46, 0.665], [-36, 0.7]];
export const shavedEdge = (deg: number): number => edgeAt(SHAVED, deg);

const p = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);

/** The round of the combed hair: half its width, height above its middle and depth. */
const ROUND = new Vector3(0.335, 0.465, 0.405);

/** A point on that round, `lift` further out, `deg` from her front toward her left; below its middle it hangs straight. */
export function s(deg: number, h: number, lift = 0): Vector3 {
  const a = (deg * Math.PI) / 180;
  const up = h - CENTRE.y;
  const k = up > 0 ? Math.sqrt(Math.max(0, 1 - (up / (ROUND.y + lift)) ** 2)) : 1 - 0.1 * (up / 0.6) ** 2;
  return p((ROUND.x + lift) * k * Math.sin(a), h, CENTRE.z + (ROUND.z + lift) * k * Math.cos(a));
}

/** The same for a point seen from the front at `x`. */
function f(x: number, h: number, lift = 0): Vector3 {
  const up = h - CENTRE.y;
  const k = up > 0 ? Math.sqrt(Math.max(0, 1 - (up / (ROUND.y + lift)) ** 2)) : 1 - 0.1 * (up / 0.6) ** 2;
  const sin = Math.max(-1, Math.min(1, x / ((ROUND.x + lift) * k)));
  return p(x, h, CENTRE.z + (ROUND.z + lift) * k * Math.sqrt(1 - sin * sin));
}

/** And for one seen from above at `x` and `z`. */
export function t(x: number, z: number, lift = 0): Vector3 {
  const flat = (x / (ROUND.x + lift)) ** 2 + ((z - CENTRE.z) / (ROUND.z + lift)) ** 2;
  return p(x, CENTRE.y + (ROUND.y + lift) * Math.sqrt(Math.max(0, 1 - flat)), z);
}

/** The long one before her left ear, to the corner of the jaw: it swings, and ends where the last bone does. */
export const HANGING = [s(47, 0.77, 0.05), p(0.375, 0.62, 0.1), p(0.42, 0.48, 0.06), p(0.418, 0.34, 0.035), p(0.38, 0.215, 0.045), p(0.325, 0.11, 0.1)] as const;

const FRONT: readonly Strand[] = [
  // Nearest to the brow: over the forehead aslant and out past the temple.
  { path: [f(-0.235, 0.715, -0.01), f(-0.13, 0.785, 0.05), f(0.015, 0.75, 0.085), f(0.145, 0.65, 0.09), f(0.255, 0.54, 0.09), p(0.365, 0.44, 0.13), p(0.45, 0.4, 0.1)],
    half: 0.088, peak: 0.5, root: 0.35, side: [0.8, 0.35], front: true },
  { path: HANGING, half: 0.066, peak: 0.4, root: 0.4, facing: p(0.86, 0.05, 0.5), round: 0.6, side: [0.85, 0.2], shine: 0.36, hangs: true },
  // The great wave: up from the parting, over, and out again at the ear.
  { path: [f(-0.225, 0.78, -0.02), f(-0.19, 0.885, 0.07), f(-0.05, 0.93, 0.125), f(0.125, 0.86, 0.145), f(0.27, 0.72, 0.14), p(0.415, 0.57, 0.13), p(0.51, 0.45, 0.06), p(0.63, 0.42, 0.02)],
    half: 0.135, peak: 0.45, root: 0.5, side: [0.95, 0.5], shine: 0.42, front: true },
];

const SWEPT: readonly Strand[] = [
  // Over the crown to her left, each its own bow.
  { path: [t(-0.245, 0.06, -0.03), t(-0.225, 0.05, 0.07), t(-0.05, 0.05, 0.1), s(68, 0.9, 0.15), s(76, 0.68, 0.18), p(0.515, 0.47, -0.02), p(0.555, 0.33, -0.02), p(0.64, 0.25, 0.02)],
    half: 0.15, peak: 0.42, root: 0.6, side: [0.9, 0.35], shine: 0.4 },
  { path: [t(-0.265, -0.07, -0.03), t(-0.235, -0.09, 0.08), t(-0.04, -0.11, 0.102), s(100, 0.86, 0.17), s(100, 0.62, 0.2), s(104, 0.42, 0.18), p(0.47, 0.25, -0.16), p(0.55, 0.15, -0.16)],
    half: 0.155, peak: 0.42, root: 0.6, side: [0.85, 0.3], shine: 0.36 },
  { path: [s(-114, 0.8, -0.03), t(-0.225, -0.22, 0.07), t(-0.03, -0.27, 0.105), s(140, 0.84, 0.145), s(133, 0.6, 0.18), s(130, 0.38, 0.14), p(0.36, 0.2, -0.33), p(0.43, 0.09, -0.37)],
    half: 0.155, peak: 0.45, root: 0.6, side: [0.85, 0.35], shine: 0.38 },
  { path: [s(-141, 0.8, -0.03), s(-152, 0.86, 0.07), s(-178, 0.84, 0.115), s(166, 0.63, 0.155), s(160, 0.43, 0.13), s(158, 0.26, 0.085), p(0.17, 0.1, -0.41)],
    half: 0.15, peak: 0.45, root: 0.6, side: [0.85, 0.4], shine: 0.42 },
  // The edge of the long hair at the back, aslant over the shaved side.
  { path: [s(-138, 0.88, -0.03), s(-153, 0.77, 0.06), s(-166, 0.6, 0.095), s(-175, 0.41, 0.09), s(179, 0.25, 0.075), p(0.03, 0.09, -0.42)],
    half: 0.11, peak: 0.45, root: 0.5, side: [0.9, 0.4] },
];

/** Along the parting, thrown back over its edge: their points lie on the stubble, so that the long hair does not end as if ruled. */
const EDGE: readonly Strand[] = ([
  { path: [s(-26, 0.95, 0.05), s(-50, 0.905, 0.065), s(-69, 0.82, 0.05), s(-82, 0.7, 0.028)], half: 0.068 },
  { path: [s(-60, 0.95, 0.065), s(-84, 0.895, 0.075), s(-103, 0.8, 0.055), s(-115, 0.665, 0.03)], half: 0.078 },
  { path: [s(-95, 0.93, 0.07), s(-119, 0.86, 0.08), s(-137, 0.745, 0.06), s(-147, 0.59, 0.032)], half: 0.082 },
] as readonly Strand[]).map((lock) => ({ peak: 0.45, root: 0.15, plain: true, side: [0.6, 0.15] as const, ...lock }));

/** Between and below those: shorter, darker toward the root, their ends each their own way. */
const LOWER: readonly Strand[] = ([
  { path: [s(58, 0.72, 0.05), s(68, 0.56, 0.1), p(0.45, 0.4, 0.0), p(0.445, 0.26, -0.03), p(0.5, 0.15, 0.0)], half: 0.08, shaded: 0.25, side: [0.75, 0.2] },
  { path: [s(86, 0.6, 0.06), s(92, 0.4, 0.1), p(0.4, 0.23, -0.11), p(0.375, 0.09, -0.09)], half: 0.09, shaded: 0.4, side: [0.6, 0.15] },
  { path: [s(108, 0.58, 0.06), s(113, 0.36, 0.09), p(0.36, 0.18, -0.22), p(0.41, 0.05, -0.23)], half: 0.09, shaded: 0.4, side: [0.65, 0.2] },
  { path: [s(132, 0.5, 0.06), s(138, 0.3, 0.075), p(0.25, 0.13, -0.33), p(0.25, -0.01, -0.35)], half: 0.09, shaded: 0.4, side: [0.6, 0.2] },
  { path: [s(152, 0.45, 0.06), s(158, 0.27, 0.07), p(0.12, 0.11, -0.385), p(0.15, -0.03, -0.41)], half: 0.085, shaded: 0.45, side: [0.65, 0.2] },
  { path: [s(-174, 0.42, 0.05), s(-177, 0.25, 0.06), p(0.0, 0.1, -0.385), p(-0.03, -0.02, -0.4)], half: 0.075, shaded: 0.4, side: [0.6, 0.2] },
  { path: [s(-160, 0.6, 0.01), s(-166, 0.42, 0.05), s(-171, 0.25, 0.05), p(-0.075, 0.1, -0.39)], half: 0.06, shaded: 0.2, side: [0.8, 0.3] },
] as readonly Strand[]).map((lock) => ({ peak: 0.42, root: 0.4, plain: true, ...lock }));

const LOOSE: readonly Strand[] = ([
  // Two that have fallen over the brow.
  { path: [f(-0.165, 0.8, 0.05), f(-0.11, 0.735, 0.1), f(-0.08, 0.64, 0.095), f(-0.092, 0.56, 0.07), f(-0.135, 0.49, 0.06)], half: 0.021 },
  { path: [f(-0.08, 0.79, 0.07), f(-0.02, 0.705, 0.105), f(0.03, 0.62, 0.095), f(0.045, 0.54, 0.075)], half: 0.017 },
  { path: [s(80, 0.86, 0.16), p(0.5, 0.78, -0.02), p(0.585, 0.67, -0.02), p(0.61, 0.56, 0.0)], half: 0.018 },
  { path: [s(-140, 0.82, 0.05), s(-168, 0.95, 0.13), s(165, 0.9, 0.2), s(152, 0.76, 0.25)], half: 0.018 },
  { path: [s(122, 0.36, 0.12), p(0.41, 0.2, -0.3), p(0.48, 0.12, -0.33)], half: 0.017 },
] as readonly Strand[]).map((lock) => ({ peak: 0.35, root: 0.5, thin: true, ...lock }));

/** All in shade under them, from the left temple to the nape: it closes every gap. */
const UNDER: readonly Strand[] = [72, 90, 108, 126, 144, 162, 180].map((deg, i) => ({
  path: [s(deg, 0.82, 0.0), s(deg, 0.58, 0.035), s(deg, 0.34, 0.03), s(deg + (i % 2 ? 4 : -4), Math.max(0.12, 0.42 - deg * 0.0025), 0)],
  half: 0.12, peak: 0.45, root: 0.9, layer: 'under' as const, plain: true,
}));

export const LOCKS: readonly Strand[] = [...UNDER, ...LOWER, ...SWEPT, ...EDGE, ...FRONT, ...LOOSE];

/** The shade of the locks before her forehead, as they really hang: a little lower than they are. */
export function browShade(g: CanvasRenderingContext2D, colour: string): void {
  g.save();
  g.fillStyle = colour;
  for (const lock of LOCKS) {
    if (!lock.front) continue;
    const frames = framesOf(lock, 14).filter(({ at }) => at.z > 0.13);
    const edge = (side: 1 | -1): Point[] => frames.map(({ t: on, at, across }): Point => {
      // The shade runs out with the lock, or it would end in a blot under its tip.
      const rest = Math.min(1, (1 - on) * 2.5);
      const wide = (widthAt(lock, on) + 0.008 * rest) * side;
      return [px(at.x + across.x * wide + 0.004), py(at.y + across.y * wide - 0.014 * rest)];
    });
    g.beginPath();
    [...edge(1), ...edge(-1).reverse()].forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
    g.fill();
  }
  g.restore();
}
