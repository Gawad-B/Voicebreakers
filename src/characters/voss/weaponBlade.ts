/**
 * The great crescent, drawn in the plane of the haft and the grip's +Y about the clock's middle. An angle is measured
 * from straight ahead toward +Y: the short toothed horn ends above, the long one sweeps back underneath.
 */
import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { C } from './build';
import { face } from './clockworkKit';

/** Metres from the grip: the middle of the clock, and the outermost edge of the blade. */
export const CLOCK_AT = 0.86;
export const REACH = 1.12;

type Curve = readonly (readonly [angle: number, value: number])[];

/** The cutting edge, curving away at the needle point of the long horn. */
const EDGE: Curve = [[-154, 0.306], [-138, 0.275], [-118, 0.254], [-95, 0.243], [-70, 0.241], [-45, 0.245], [-20, 0.254],
  [0, REACH - CLOCK_AT], [22, 0.253], [45, 0.236], [65, 0.218], [90, 0.204], [108, 0.19], [120, 0.176]];
/** How wide the crescent is: widest at the outer middle, thinning steadily into both points. The back follows from it. */
const WIDTH: Curve = [[-154, 0], [-138, 0.016], [-118, 0.036], [-95, 0.057], [-70, 0.078], [-45, 0.096], [-20, 0.109],
  [0, 0.112], [22, 0.103], [45, 0.087], [65, 0.072], [90, 0.056], [108, 0.034], [120, 0]];
/** Three gear teeth on the upper horn: where each begins and ends at its foot, degrees. */
const TEETH: readonly (readonly [number, number])[] = [[52, 66], [73, 87], [94, 107]];
const TOOTH = 0.024;
/** Two nicks in the edge: middle, half width, depth. */
const NICKS: readonly (readonly [number, number, number])[] = [[-32, 3, 0.007], [28, 3, 0.007]];
/** Where the pale facet of the body swells: from, widest, to, and how much of the width it takes there. */
const GLINTS: readonly (readonly [number, number, number, number])[] = [[-112, -96, -58, 0.2], [-54, -23, 0, 0.21], [0, 22, 56, 0.22]];

function sample(curve: Curve, a: number): number {
  let i = 0;
  while (i + 2 < curve.length && curve[i + 1]![0] < a) i++;
  const [a0, r0] = curve[i]!;
  const [a1, r1] = curve[i + 1]!;
  const slope = (j: number): number => (curve[j + 1]![1] - curve[j]![1]) / (curve[j + 1]![0] - curve[j]![0]);
  const m0 = i > 0 ? (slope(i - 1) + slope(i)) / 2 : slope(i);
  const m1 = i + 2 < curve.length ? (slope(i) + slope(i + 1)) / 2 : slope(i);
  const h = a1 - a0;
  const t = (a - a0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * r1 + (t3 - t2) * h * m1;
}

const nick = (a: number): number =>
  NICKS.reduce((sum, [at, half, depth]) => sum + depth * Math.max(0, 1 - Math.abs(a - at) / half), 0);

const glint = (a: number): number =>
  GLINTS.reduce((sum, [from, peak, to, share]) => sum + share * smoothstep(a < peak ? (a - from) / (peak - from) : (to - a) / (to - peak)), 0);

/** The crescent's back at an angle, where the claws from the clock meet it. */
export const backAt = (angle: number): number => sample(EDGE, angle) - Math.max(0, sample(WIDTH, angle));

/** One cut across the crescent: its angle and how far a tooth stands out there. */
interface Station { a: number; tooth: number }

function stations(): Station[] {
  const [from, to] = [EDGE[0]![0], EDGE[EDGE.length - 1]![0]];
  // What must have a cut of its own; the rest is spread between, finely enough that the back reads as one curve.
  const keep = [from, 0, to, ...TEETH.flatMap(([a, z]) => [a, a + 2.5, z - 2.5, z]),
    ...NICKS.flatMap(([at, half]) => [at - half, at, at + half]), ...GLINTS.map((g) => g[1])].sort((x, y) => x - y);
  const marks = [keep[0]!];
  for (let i = 1; i < keep.length; i++) {
    const last = marks[marks.length - 1]!;
    const gap = keep[i]! - last;
    const steps = Math.ceil(gap / 6.2);
    for (let k = 1; k <= steps; k++) marks.push(last + (gap * k) / steps);
  }
  return marks.map((a) => ({ a, tooth: TEETH.some(([s, e]) => a >= s + 2 && a <= e - 2) ? TOOTH : 0 }));
}

/** A corner of the cross-section: its radius, half its thickness, and what lies between it and the next one. */
type Corner = readonly [r: number, half: number, color: number, glow: number];

function section({ a, tooth }: Station): Corner[] {
  const back = backAt(a);
  const edge = sample(EDGE, a);
  const wide = Math.max(0, edge - back);
  // Toward a point the blade thins with its width.
  const k = Math.min(1, wide / 0.045);
  const at = (share: number): number => edge - wide * share;
  // A nick is in the edge only: the tones inside run past it in one curve.
  const out = edge + tooth - nick(a);
  // The honed band lies all but flat, so that it keeps one pale tone right into both points.
  return [
    [out, 0.0015 * k, C.blade, 1],
    [out - 0.0035 * k, 0.0046 * k, C.blade, 0],
    [at(0.3), 0.0052 * k, C.goldPale, 0],
    [at(0.36), 0.0125 * k, C.goldPale, 0],
    [at(0.36 + glint(a)), 0.012 * k, C.gold, 0],
    // The dark inside, with tongues of gold pointing into it where the glints swell.
    // A steep step: a slope here would flash white in patches and read as damage.
    [at(0.57 + glint(a) * 0.8), 0.012 * k, C.goldDeep, 0],
    [at(0.58 + glint(a) * 0.8), 0.0075 * k, C.haft, 0],
    [at(0.93), 0.0075 * k, C.goldPale, 0],
    [back, 0.011 * k, C.goldDeep, 0],
  ];
}

export function crescent(b: MeshBuilder): void {
  const skin = rigid(0);
  const cuts = stations().map((s) => {
    const corners = section(s);
    const place = (r: number, x: number): Vector3 => {
      const a = (s.a * Math.PI) / 180;
      return new Vector3(x, Math.sin(a) * r, CLOCK_AT + Math.cos(a) * r);
    };
    return { corners, right: corners.map(([r, t]) => place(r, t)), left: corners.map(([r, t]) => place(r, -t)) };
  });
  for (let i = 0; i + 1 < cuts.length; i++) {
    const p = cuts[i]!;
    const q = cuts[i + 1]!;
    const last = p.corners.length - 1;
    for (let k = 0; k < last; k++) {
      const [, , color, glow] = p.corners[k]!;
      face(b, p.right[k]!, p.right[k + 1]!, q.right[k + 1]!, q.right[k]!, color, skin, glow);
      face(b, p.left[k]!, q.left[k]!, q.left[k + 1]!, p.left[k + 1]!, color, skin, glow);
    }
    face(b, p.right[last]!, p.left[last]!, q.left[last]!, q.right[last]!, C.goldDeep, skin);
    face(b, p.right[0]!, q.right[0]!, q.left[0]!, p.left[0]!, C.blade, skin, 1);
  }
}
