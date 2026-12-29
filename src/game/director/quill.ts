/**
 * Hanabi: the sky fills with kites, their lines hang the foe in a net, Quill runs up from kite to kite and comes down
 * with all of them, and every kite bursts. The pulse is a run up a staircase, then nothing, then one long fall.
 */
import { clamp01, lerp } from '../../core/math';
import { jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, Local, PlaceKey, PoseSpan, ShotSpan, Timeline } from './types';

const LAND = 360;
/** How high the net holds the foe's feet. */
export const HANG = 1.5;
/** From the feet to the middle of one who hangs upright. */
const MIDDLE = 0.95;

/** Teal, coral, saffron, violet and paper white. */
export const PAPERS = [0x10a8bc, 0xff6552, 0xffb414, 0x9a72f0, 0xfff2d8] as const;

/** When Quill springs, ever sooner after the last. The last is the highest kite, where they stay. */
export const SPRINGS = [130, 154, 174, 192, 208, 222, 234, 244, 252, 258, 262] as const;
/** Where their feet are then. The staircase keeps behind the foe as the low cameras see them. */
export const STAIR: readonly Local[] = [
  [1.8, -2.0, 0.9], [8.6, -2.4, 1.8], [3.6, -3.2, 2.6], [8.4, -1.8, 3.4], [3.8, -1.6, 4.0], [8.2, -2.8, 4.6],
  [4.4, -2.4, 5.2], [7.8, -1.4, 5.7], [5.0, -2.0, 6.2], [7.2, -1.6, 6.7], [6.0, -1.0, 14],
];
/** When the kite of each spring but the last strikes. */
export const STRIKES = [144, 168, 188, 204, 220, 232, 243, 251, 257, 261] as const;

/** Where kite number `i` of them all stands against the sky: all round, the greater part beyond the foe. */
export function skySpot(i: number): Local {
  const way = (((i * 0.618) % 1) - 0.5) * 4.4;
  const out = 8 + ((i * 7) % 11);
  return [D + Math.cos(way) * out, Math.sin(way) * out, 4 + ((i * 5) % 12) * 0.95];
}

/** One firework each: where, when, which paper and how large. From the lowest up into the whole sky. */
export const BURSTS = ([
  [10, -4, 4.5, LAND, 2, 1.7], [2.5, -4, 5.5, 363, 1, 1.6], [13, -7, 6.5, 366, 0, 2.2], [6, -8, 7.5, 369, 3, 2], [-1, -7, 8.5, 372, 2, 2.2],
  [11, -10, 9, 375, 4, 2.4], [3, -11, 10.5, 378, 1, 2.2], [15, -5, 10.5, 381, 0, 2.4], [7, -4, 12, 384, 3, 2.3], [0, -9, 13, 387, 0, 2.5],
  [12, -12, 13.5, 390, 2, 2.6], [5, -12, 15, 394, 1, 2.6],
] as const).map(([f, r, u, at, paper, scale]) => ({ pos: [f, r, u] as Local, at, color: PAPERS[paper]!, scale }));

/** The nearest turn to `from` that faces as `to` does, so that nothing spins the long way round. */
const near = (from: number, to: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** A yaw that faces along (f, r). */
const facing = (f: number, r: number): number => Math.atan2(-r, f);

/** Where Quill is over the last of the way down, from the lean at the top to the heel on the foe. */
function falling(tick: number): Local {
  const s = clamp01((tick - 312) / (LAND - 312));
  // Slowly off the kite, then ever faster.
  return [lerp(6, 5.8, s), lerp(-0.4, 0, s), lerp(13.4, 3.05, s ** 1.8)];
}

const path: PlaceKey[] = [place(0, 0, 0, 0, 0), place(120, 0, 0, 0, 0)];
let turned = 0;
SPRINGS.forEach((at, k) => {
  const [f, r, u] = STAIR[k]!;
  const [bf, br, bu] = k ? STAIR[k - 1]! : [0, 0, 0];
  const before = k ? SPRINGS[k - 1]! : 120;
  turned = near(turned, k === 10 ? facing(0, 1) : facing(f - bf, r - br));
  // Over the top of the leap between two springs.
  path.push(place((before + at) / 2, (bf + f) / 2, (br + r) / 2, (bu + u) / 2 + (k === 10 ? 1 : 0.9), turned));
  path.push(place(at, f, r, u, turned));
});
const home = near(turned, facing(0, 1));
path.push(place(303, 6, -1, 14, home), place(312, 6, -0.4, 13.4, home));
const down = near(home, facing(0.5, 1));
for (let at = 316; at <= LAND; at += 4) path.push(place(at, ...falling(at), lerp(home, down, clamp01((at - 312) / 40))));
path.push(
  place(365, 5.8, 0, 3.05, down), place(375, 4.4, 0, 3.2, near(down, 0)), place(386, 3.2, 0, 0, near(down, 0)),
  jump(396, 0, 0, 0, 0),
);

const shot = (from: number, to: number, eye: Local, look: Local, fov: number, more: Partial<ShotSpan> = {}): ShotSpan =>
  ({ from, to, eye, look, fov, ...more });

/** High behind and above Quill on the way down, so that the foe far below is in the same picture. */
const above = (tick: number): { eye: Local; look: Local } => {
  const [f, r, u] = falling(tick);
  // Nearly straight down: between the two of them as the eye sees it.
  return { eye: [f - 1.3, r + 1.7, u + 5.6], look: [lerp(f, D, 0.5), lerp(r, 0, 0.5) + 0.2, u - 2.2] };
};

const shots: ShotSpan[] = [
  // The sign beside a grin.
  shot(0, 24, [2.15, 0.4, 1.95], [0, 0.05, 1.4], 36, { eyeEnd: [1.85, 0.3, 1.88] }),
  // From the floor up along the lines.
  shot(24, 50, [3.2, 1.6, 0.5], [0, 0, 1.4], 50, { eyeEnd: [2.9, 1.45, 0.5], lookEnd: [0, 0, 2.3] }),
  // Quill from behind, the sky the greater part.
  shot(50, 90, [-4.1, 1.5, 0.55], [6, 0, 3.1], 52, { eyeEnd: [-4.5, 1.7, 0.55], lookEnd: [6, 0, 4.4], fovEnd: 56 }),
  // The net, from the side.
  shot(90, 130, [6, 7.8, 1.3], [6, 0, 1.6], 42, { eyeEnd: [6, 6.8, 1.5], lookEnd: [6, 0, 2.5] }),
  // Up the stair: from below against the sky, from above with the floor deep down.
  shot(130, 172, [4.1, 5.1, 0.6], [6, -0.4, 2.8], 41, { eyeEnd: [4.5, 4.8, 0.6] }),
  shot(172, 184, [2.4, -6.4, 7.6], [5.4, -0.8, 2.4], 44, { eyeEnd: [2.8, -6.2, 7.4] }),
  shot(184, 206, [10.1, 3.7, 0.7], [6, -0.4, 3], 41, { eyeEnd: [9.7, 3.9, 0.7] }),
  shot(206, 216, [10.6, -5, 9.2], [5.4, -0.8, 2.8], 44),
  shot(216, 246, [3.3, 4.8, 0.7], [6, -0.4, 3.5], 43, { eyeEnd: [3.8, 4.6, 0.8] }),
  shot(246, 262, [8.3, 4.5, 1.3], [6, -0.2, 2.8], 40),
  // Tiny, before the moon.
  shot(262, 292, [6, 13, 1.2], [6, -0.8, 12.8], 34, { eyeEnd: [6, 12.3, 1.2] }),
  // The face: they look down, lean and go.
  shot(292, 312, [7.2, 3.2, 13.9], [6, -0.95, 15.15], 25, { eyeEnd: [7.1, 2.9, 13.5], lookEnd: [6, -0.6, 14.75] }),
  ...[312, 320, 328, 336].map((from, i): ShotSpan => shot(from, from + 8, above(from).eye, above(from).look, 46,
    { eyeEnd: above(from + 8).eye, lookEnd: above(from + 8).look, ...(i === 0 ? { fov: 50 } : {}) })),
  // From beside the foe, up into the lights.
  shot(344, LAND, [4.3, 3.3, 0.7], [5.9, 0, 4.1], 58, { lookEnd: [5.9, 0, 3.1], fovEnd: 54 }),
  // Heel meets foe.
  shot(LAND, 372, [5.6, 5.7, 1.1], [5.85, 0, 3.35], 38, { lookEnd: [5.5, 0, 3.15], fovEnd: 42 }),
  shot(372, 396, [1, 14, 1], [6, 0, 5.4], 54, { eyeEnd: [0.4, 15.2, 1], lookEnd: [6, 0, 6.6] }),
  // Over the foe toward Quill.
  shot(396, 420, [5.6, 5.6, 1.1], [3.2, 0, 0.85], 49, { eyeEnd: [5.2, 6, 1.2], lookEnd: [3, 0, 1] }),
];

const eyeAt = (tick: number): Local => {
  const s = shots.find((one) => tick < one.to)!;
  const t = clamp01((tick - s.from) / (s.to - 1 - s.from));
  const b = s.eyeEnd ?? s.eye;
  return [lerp(s.eye[0], b[0], t), lerp(s.eye[1], b[1], t), lerp(s.eye[2], b[2], t)];
};

/** The place `by` metres behind `p` as the camera of that tick sees it, so that a burst does not cover the body. */
function behind(tick: number, p: Local, by: number): Local {
  const eye = eyeAt(tick);
  const d = Math.hypot(p[0] - eye[0], p[1] - eye[1]) || 1;
  return [p[0] + ((p[0] - eye[0]) / d) * by, p[1] + ((p[1] - eye[1]) / d) * by, p[2]];
}

/** The way, along the floor, from the foe to the kite of spring `k`: the side its blow comes from. */
export function sideOf(k: number): readonly [number, number] {
  const f = STAIR[k]![0] - D;
  const r = STAIR[k]![1];
  const d = Math.hypot(f, r) || 1;
  return [f / d, r / d];
}

const victimPath: PlaceKey[] = [place(0, D, 0, 0, Math.PI), place(104, D, 0, 0, Math.PI), place(128, D, 0, HANG, Math.PI)];
let yaw = Math.PI;
let free = 128;
STRIKES.forEach((at, k) => {
  const [f, r] = sideOf(k);
  const eye = eyeAt(at);
  const sight = Math.hypot(eye[0] - D, eye[1]);
  // Turned to the blow, and half to the camera, so that head, arms and legs show.
  const next = near(yaw, facing(f * 0.8 + (eye[0] - D) / sight, r * 0.8 + eye[1] / sight));
  victimPath.push(place(Math.max(free, at - 6), D, 0, HANG, yaw), place(at, D, 0, HANG, next));
  const room = (STRIKES[k + 1] ?? 280) - at;
  if (room >= 8) victimPath.push(place(at + 3, D - f * 0.16, -r * 0.16, HANG, next), place(at + 6, D, 0, HANG, next));
  free = at + (room >= 8 ? 6 : 0);
  yaw = next;
});
const shown = near(yaw, facing(-0.5, 1));
victimPath.push(
  place(290, D, 0, HANG, yaw), place(330, D, 0, HANG, shown), place(LAND, D, 0, HANG, shown),
  place(369, D, 0, HANG, shown), place(373, D, 0, HANG - 0.35, shown), place(382, D, 0, 0, near(shown, Math.PI)),
);

/** One blow of their own at each spring, then stretched out in the leap. */
const SWINGS = [0.2, 0.55, 0.88] as const;
const stair: PoseSpan[] = SPRINGS.slice(0, -1).flatMap((at, k): PoseSpan[] => {
  const next = SPRINGS[k + 1]!;
  const swing = SWINGS[k % 3]!;
  if (next - at <= 8) return [pose(at, next, 'strike', swing)];
  return [pose(at, at + 6, 'strike', swing), pose(at + 6, next, 'finish', 0.18, 0.45)];
});

const jolts: PoseSpan[] = [];
let held = 104;
STRIKES.forEach((at, k) => {
  const next = STRIKES[k + 1] ?? 290;
  jolts.push(pose(held, at, 'victimAir', 0.02, 0));
  held = Math.min(at + 8, next);
  jolts.push(pose(at, held, 'victimAir', 0.13, 0.03));
});
jolts.push(pose(held, 290, 'victimAir', 0.02));

const beats: Beat[] = [
  { at: 1, sfx: 'kite', rate: 1.15 },
  { at: 24, sfx: 'hover', rate: 1.1, fx: 'ring', pos: [0, 0, 0.05], color: PAPERS[2], scale: 0.6 },
  { at: 36, sfx: 'hover', rate: 1.2 },
  { at: 50, sfx: 'ultBoom', rate: 0.75, fx: 'ring', pos: [0, 0, 0.05], color: PAPERS[2], scale: 1.6, shake: 0.5 },
  { at: 52, fx: 'scraps', pos: [0, 0, 0.6], color: PAPERS[2], scale: 1.3 },
  { at: 56, sfx: 'kite', rate: 0.85 },
  { at: 66, sfx: 'kite', rate: 1 },
  { at: 76, sfx: 'kite', rate: 1.18 },
  { at: 92, sfx: 'tip', rate: 1.2 },
  { at: 99, sfx: 'tip', rate: 1 },
  { at: 108, sfx: 'hold', rate: 1.1, fx: 'ring', pos: [D, 0, 0.06], color: PAPERS[2], scale: 0.9, shake: 0.35 },
  { at: 112, sfx: 'airJump', rate: 0.8 },
  ...SPRINGS.slice(0, -1).map((at, k): Beat => ({ at, sfx: 'airJump', rate: 0.86 + k * 0.035 })),
  // The last leap, to the top.
  { at: 259, sfx: 'airJump', rate: 1.2 },
  ...STRIKES.map((at, k): Beat => {
    const [f, r] = sideOf(k);
    return {
      at, sfx: k < 6 ? 'hitLight' : 'hitHeavy', rate: 0.84 + k * 0.035, fx: 'impactLight',
      pos: behind(at, [D + f * 0.3, r * 0.3, HANG + MIDDLE + (k % 3 - 1) * 0.3], 0.3), dir: [-f, -r, 0.1],
      scale: 0.7 + k * 0.07, shake: 0.2 + k * 0.03,
    };
  }),
  // The one hum of the wait.
  { at: 266, sfx: 'hover', rate: 0.8 },
  { at: LAND - 70, sfx: 'ultRise' },
  { at: 312, sfx: 'dash', rate: 0.85 },
  { at: 330, sfx: 'kite', rate: 0.8 },
  { at: 344, sfx: 'kite', rate: 0.95, shake: 0.2 },
  { at: LAND, sfx: 'ultBoom' },
  { at: LAND, sfx: 'hitLaunch', fx: 'impactHeavy', pos: behind(LAND, [D - 0.1, 0, 3.15], 0.5), dir: [0.2, 0, -1], scale: 1.9, shake: 1 },
  { at: LAND, fx: 'ring', pos: [D, 0, 0.06], color: PAPERS[2], scale: 1.8 },
  ...BURSTS.map((burst, k): Beat => ({
    at: burst.at, sfx: k % 2 ? 'blast' : 'bounce', rate: [1.2, 1.35, 1.05, 1.5][k % 4]!, fx: 'firework', pos: burst.pos,
    color: burst.color, scale: burst.scale, shake: k % 3 === 0 ? 0.3 : 0,
  })),
  { at: 383, sfx: 'fall', fx: 'dust', pos: [D + 0.4, 0, 0.1], scale: 0.8, shake: 0.3 },
  // A flake of paper past the foe, and one late rocket, small and crooked.
  { at: 397, fx: 'scraps', pos: [6.6, 0.5, 2.5], color: PAPERS[4], scale: 0.5 },
  { at: 399, sfx: 'kite', rate: 1.2, fx: 'spark', pos: [3, -2.4, 0.9], dir: [0.2, -0.1, 1], color: PAPERS[2], scale: 0.7 },
  { at: 402, fx: 'spark', pos: [3.25, -2.7, 1.7], dir: [-0.5, 0.2, 1], color: PAPERS[2], scale: 0.6 },
  { at: 405, fx: 'spark', pos: [2.9, -2.45, 2.4], dir: [0.5, 0.1, 1], color: PAPERS[2], scale: 0.5 },
  { at: 409, sfx: 'kiteBack', rate: 0.9, fx: 'firework', pos: [3.1, -2.6, 3], color: PAPERS[0], scale: 0.4 },
];
beats.sort((a, b) => a.at - b.at);

export const HANABI: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'festival',
  blend: [{ at: 50, value: 0 }, { at: 88, value: 1 }, { at: 396, value: 1 }, { at: 412, value: 0 }],
  glow: [{ at: 24, value: 0 }, { at: 60, value: 0.4 }, { at: 396, value: 0.4 }, { at: 412, value: 0 }],
  shots,
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 50, 'charge', 0, 1),
    pose(50, 90, 'release', 0, 1),
    pose(90, 120, 'release', 1),
    pose(120, 130, 'finish', 0.1, 0.35),
    ...stair,
    // On one foot on the highest kite.
    pose(262, 292, 'finish', 0.8),
    // Head down, and over.
    pose(292, 303, 'finish', 0.8, 1),
    pose(303, 312, 'finish', 1),
    pose(312, 344, 'finish', 1, 0.8),
    pose(344, LAND, 'finish', 0.8),
    pose(LAND, 368, 'finish', 0.8, 1),
    pose(368, 386, 'finish', 0.25, 0.45),
    pose(386, 396, 'charge', 0.22),
    pose(396, 420, 'aftermath', 0.35, 1),
  ],
  victim: [
    pose(0, 104, 'victim', 0),
    ...jolts,
    pose(290, LAND, 'victimAir', 0.02),
    pose(LAND, 372, 'victimAir', 0.15, 0.8),
    pose(372, 384, 'fall'),
    pose(384, 420, 'down'),
  ],
  attackerPath: path,
  victimPath,
  beats,
};

/** The short one: the tick each thing happens. */
export const DIVES = [60, 72] as const;
const HEEL = 90;

/** The tick of the short one by the pose Quill is in. */
export function weakTick(name: string, t: number): number {
  if (name === 'sign') return t * 29;
  if (name === 'release') return 30 + (t / 0.6) * 25;
  if (name === 'finish') return t <= 0.45 ? 56 + ((t - 0.2) / 0.25) * 23 : t <= 0.8 ? 80 + ((t - 0.62) / 0.18) * 10 : 90 + ((t - 0.8) / 0.2) * 23;
  return 150;
}

export const KITE_DIVE: Timeline = {
  duration: 150,
  cutIn: false,
  mood: 'dusk',
  blend: [{ at: 0, value: 0 }],
  glow: [{ at: 0, value: 0 }, { at: 24, value: 0.35 }, { at: 120, value: 0 }],
  shots: [
    { from: 0, to: 30, eye: [2.3, 0.5, 1.75], eyeEnd: [2, 0.4, 1.7], look: [0, 0.05, 1.38], fov: 38 },
    // Both kites go up.
    { from: 30, to: 50, eye: [3.4, 3.6, 0.6], look: [0.6, 0, 2.4], lookEnd: [1.6, 0, 3.4], fov: 52 },
    // One after the other past the foe.
    { from: 50, to: 80, eye: [5.4, 5.8, 1.1], look: [5.7, 0, 1.55], fov: 44 },
    { from: 80, to: 106, eye: [5.3, 5.6, 0.9], look: [6.2, 0, 1.7], fov: 48 },
    { from: 106, to: 150, eye: [-2.9, 1.3, 0.7], eyeEnd: [-2.6, 1.2, 0.7], look: [1, -0.1, 1.2], fov: 46 },
  ],
  attacker: [
    pose(0, 30, 'sign', 0, 1),
    pose(30, 56, 'release', 0, 0.6),
    pose(56, 80, 'finish', 0.2, 0.45),
    pose(80, HEEL, 'finish', 0.62, 0.8),
    pose(HEEL, 114, 'finish', 0.8, 1),
    pose(114, 150, 'aftermath', 0.4, 1),
  ],
  victim: [
    pose(0, DIVES[0], 'victim', 0),
    pose(DIVES[0], DIVES[1], 'victim', 0.08, 0.3),
    pose(DIVES[1], HEEL, 'victim', 0.52, 0.7),
    pose(HEEL, 108, 'victimAir', 0.05, 0.8),
    pose(108, 122, 'fall'),
    pose(122, 150, 'down'),
  ],
  attackerPath: [
    place(0, 0, 0, 0, 0), place(56, 0, 0, 0, 0), place(69, 3, 0, 3.4, 0), place(80, 6.5, 0, 3.6, Math.PI),
    // Heel first from behind them.
    place(HEEL, 6.4, 0, 1.6, Math.PI), place(99, 7.3, 0, 0.8, Math.PI), place(105, 7.7, 0, 0, Math.PI),
    jump(114, 0, 0, 0, Math.PI), place(132, 0, 0, 0, Math.PI), place(146, 0, 0, 0, 0),
  ],
  victimPath: [
    place(0, D, 0, 0, Math.PI), place(HEEL, D, 0, 0, Math.PI), place(97, D - 0.5, 0, 0.9, Math.PI),
    place(112, D - 0.7, 0, 0, Math.PI), place(114, D, 0, 0, Math.PI),
  ],
  beats: [
    { at: 2, sfx: 'kite', rate: 1.15 },
    { at: HEEL - 70, sfx: 'ultRise' },
    { at: 31, sfx: 'kite', rate: 0.9, fx: 'ring', pos: [0, 0, 0.05], color: PAPERS[2], scale: 0.6 },
    { at: DIVES[0], sfx: 'hitLight', fx: 'impactLight', pos: [D + 0.1, -0.4, 1.5], dir: [1, -0.4, -0.5], shake: 0.3 },
    { at: DIVES[1], sfx: 'hitHeavy', fx: 'impactLight', pos: [D + 0.1, -0.4, 1.1], dir: [1, 0.4, -0.5], scale: 1.2, shake: 0.45 },
    { at: 76, sfx: 'airJump' },
    { at: HEEL, sfx: 'ultBoom' },
    { at: HEEL, sfx: 'hitLaunch', fx: 'impactHeavy', pos: [D + 0.1, -0.5, 1.75], dir: [-0.5, 0, -1], scale: 1.5, shake: 1 },
    // In the two colours of the kites.
    { at: HEEL, fx: 'firework', pos: [D - 0.5, -1, 2.7], color: PAPERS[0], scale: 0.75 },
    { at: HEEL + 2, sfx: 'blast', rate: 1.3, fx: 'firework', pos: [D + 0.6, -1.2, 2.2], color: PAPERS[1], scale: 0.6 },
    { at: 112, sfx: 'fall', fx: 'dust', pos: [D - 0.6, 0, 0.1], scale: 1.2 },
  ],
};
