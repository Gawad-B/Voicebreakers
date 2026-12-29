/** The forearm: a dark core, and thick roots that begin as ragged tongues on the skin, wind once round it and end over the wrist. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import type { MeshBuilder } from '../meshBuilder';
import { tube } from '../kettle/gauntletsForm';
import { shade, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C, PROPORTIONS } from './build';
import { sewn } from './figureFittings';
import { arm, armSkin, SHOULDER } from './figureForm';

/** From the shoulder joint to the wrist. */
export const WRIST = PROPORTIONS.hand[0] - PROPORTIONS.upperArm[0];

/** The core's radius by the metres from the shoulder: broadest a hand's breadth before the wrist, then drawn in round it. */
const GIRTH = curves([[0.36, 0.061], [0.4, 0.0615], [0.44, 0.0635], [0.49, 0.069], [0.54, 0.0745], [0.575, 0.0755], [0.605, 0.071], [0.628, 0.0645], [0.65, 0.0575], [0.68, 0.055]]);

const round = new Vector3();

/** The core at a place along and an angle from the front (0) toward the top (90 degrees): on the skin first, then a round of its own. */
export function core(along: number, angle: number, off = 0): Vector3 {
  const p = arm(Math.min(along, 0.39), angle, off);
  p.x = SHOULDER.x + along;
  const r = GIRTH(along, 1) + off;
  round.set(p.x, SHOULDER.y + Math.sin(angle) * r, SHOULDER.z + Math.cos(angle) * r);
  return p.lerp(round, smoothstep((along - 0.375) / 0.07));
}

interface Root {
  /** Where round the arm it begins and how far it winds, radians; from where to where it runs, metres from the shoulder. */
  from: number; winds: number; start: number; end: number;
  half: number; high: number;
  /** How far it strays from its way, and where in that it begins. */
  stray: number; phase: number;
  color: number;
}

const MAIN = 1.75;
const ROOTS: readonly Root[] = [
  { from: 0.1, winds: MAIN, start: 0.322, end: 0.68, half: 0.036, high: 0.0145, stray: 0.16, phase: 0.4, color: C.bark },
  { from: 1.25, winds: MAIN + 0.15, start: 0.344, end: 0.664, half: 0.028, high: 0.012, stray: 0.2, phase: 2.2, color: C.barkPale },
  { from: 2.2, winds: MAIN - 0.1, start: 0.316, end: 0.684, half: 0.038, high: 0.0155, stray: 0.14, phase: 3.9, color: C.bark },
  { from: 3.3, winds: MAIN + 0.1, start: 0.34, end: 0.67, half: 0.031, high: 0.0125, stray: 0.2, phase: 5.3, color: C.barkPale },
  { from: 4.3, winds: MAIN - 0.15, start: 0.326, end: 0.682, half: 0.034, high: 0.014, stray: 0.17, phase: 1.3, color: C.bark },
  { from: 5.3, winds: MAIN, start: 0.346, end: 0.67, half: 0.028, high: 0.0115, stray: 0.18, phase: 3.1, color: C.barkPale },
  // Short flat ones fill the gaps where the skin ends.
  ...[0.68, 1.72, 2.78, 3.84, 4.82, 5.85].map((from, k): Root => ({
    from, winds: 0.45, start: 0.342 + 0.011 * (k % 3), end: 0.47 + 0.012 * ((k * 2) % 3), half: 0.017, high: 0.0062, stray: 0.05, phase: k, color: k % 2 ? C.barkPale : C.bark,
  })),
  // A thin one goes all the way round, over the others.
  { from: 0.75, winds: 5.4, start: 0.35, end: 0.655, half: 0.015, high: 0.0215, stray: 0.1, phase: 0, color: C.barkPale },
];

/** Where round the arm a root lies: straight at both ends, it winds between them. */
const angleOf = (r: Root, t: number): number => r.from + r.winds * lerp(t, smoothstep(t), 0.55) + r.stray * Math.sin(t * 7.5 + r.phase) * Math.min(1, t * 4);

/** How broad it is, as a share: a tongue that comes to a point on the skin, a blunt end. */
const breadth = (r: Root, t: number): number => Math.min(1, (t / 0.27) ** 0.9) * (1 + 0.22 * smoothstep(t * 1.6)) * (1 - 0.62 * smoothstep((t - 0.76) / 0.24)) * (1 + 0.13 * Math.sin(t * 11 + r.phase * 2));

/** A root's surface: its share of the way, then across it from -1 to 1. */
const surfaceOf = (r: Root): Surface => (t, v, off = 0) => {
  const along = lerp(r.start, r.end, t);
  const rise = smoothstep(t / 0.28) * (1 - 0.45 * smoothstep((t - 0.8) / 0.2));
  const over = Math.sqrt(Math.max(0, 1 - v * v * 0.98));
  const up = lerp(0.0014, -0.002, smoothstep(t / 0.2)) + (0.0022 + (r.high - 0.0022) * rise) * over;
  return core(along, angleOf(r, t) + (v * r.half * breadth(r, t)) / GIRTH(along, 1), up + off);
};



function root(b: MeshBuilder, r: Root): void {
  const on = surfaceOf(r);
  const thin = r.half < 0.02;
  const last = thin && r.winds < 1 ? 7 : 19;
  const cols = thin ? 4 : 6;
  const skin = (t: number) => armSkin('L', lerp(r.start, r.end, t));
  sheet(b, {
    nu: cols, nv: last, flip: true, color: r.color,
    at: (i, j) => {
      const t = j / last;
      // Closer together at the sides, where it is steep.
      const v = Math.sin(((i / cols) * 2 - 1) * Math.PI * 0.5);
      const p = j === last ? on(1, 0, -0.007) : on(t, v);
      // One flank of every root lies in shade, a long clean shape that swells and narrows.
      const flank = (v + 0.42 + 0.2 * Math.sin(t * 9 + r.phase)) * r.half;
      return { p, paint: j === last ? 0.2 : shade(flank), skin: skin(t) };
    },
  });
  if (thin) return;
  // Its end has an underside, which shows when the hand bends far back.
  sheet(b, {
    nu: 2, nv: 5, color: r.color,
    at: (i, j) => {
      const t = (last - 5 + j) / last;
      return { p: j === 5 ? on(1, 0, -0.007) : on(t, i - 1, i === 1 ? -0.9 * r.high : 0), paint: 0.2, skin: skin(t) };
    },
  });
  // Bark is drawn with two or three long lines.
  const line = (v0: number, v1: number, from: number, to: number, width: number): void => sewn(b, on,
    Array.from({ length: 9 }, (_, k) => [lerp(from, to, k / 8), lerp(v0, v1, k / 8) + 0.08 * Math.sin(k * 0.9 + r.phase)] as const), width, (_, t) => skin(t), 0.0012, C.barkDeep);
  line(0.16, 0.3, 0.16, 0.62, 0.0026);
  line(0.5, 0.1, 0.52, 0.93, 0.0024);
}

/** Thin root ends that stand off: where along and round, which way on, how far they reach and rise. */
const LOOSE: readonly (readonly [along: number, angle: number, turn: number, reach: number, rise: number])[] = [
  [0.46, 1.9, 0.5, 0.075, 0.03], [0.53, 4.0, 0.45, 0.07, 0.034], [0.5, 0.2, -0.4, 0.06, 0.026], [0.575, 2.9, 0.35, 0.055, 0.03],
];

export function forearm(b: MeshBuilder): void {
  const cols = 24;
  // It begins under the tongues and is closed at the wrist.
  const rows = [0.386, 0.391, 0.42, 0.46, 0.5, 0.54, 0.58, 0.61, 0.628, 0.638, 0.634, 0.632];
  sheet(b, {
    nu: cols, nv: rows.length - 1, closed: true, flip: true, color: (_, j) => (j < 3 || j > 6 ? C.bark : C.barkDeep),
    at: (i, j) => {
      const a = (i * Math.PI * 2) / cols;
      const along = rows[j]!;
      const p = core(along, a, j < 2 ? 0.003 : 0);
      if (j > 9) p.lerp(round.set(p.x, SHOULDER.y, SHOULDER.z), j === 10 ? 0.45 : 1);
      return { p, paint: 0.2 + 0.3 * bell(along - 0.4, 0.02), skin: armSkin('L', along) };
    },
  });
  for (const r of ROOTS) root(b, r);
  for (const [along, angle, turn, reach, rise] of LOOSE) {
    const path = [0, 0.25, 0.5, 0.75, 1].map((t) => core(along + reach * t, angle + turn * t, 0.007 + rise * t ** 1.6 + 0.004 * Math.sin(t * 5)));
    tube(b, path, [0.0085, 0.008, 0.0065, 0.0045, 0], { sides: 5, color: C.barkPale, skin: armSkin('L', along), paint: (i) => (clamp01(i / 4) > 0.5 ? 0.2 : 1) });
  }
}
