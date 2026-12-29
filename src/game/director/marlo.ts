/**
 * Akari: night, fog and one lamp that turns on top of a tower. Each time its light comes round Marlo is somewhere else
 * and strikes, then it is dark again. The last turn stops on the foe, he comes out of it and hits once more.
 * The pulse is a lighthouse: a long calm, one short bright blow, a long calm.
 */
import { clamp01, lerp, smoothstep } from '../../core/math';
import { jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, Local, PlaceKey, ShotSpan, Timeline } from './types';

const LAND = 360;
export const LAMP_YELLOW = 0xffe9a8;
const DUSTY = 0x9fb4cc;

/** The tower behind him: its foot, and how high the lamp turns on it. */
export const TOWER_F = -4.8;
export const TOWER_TOP = 5.4;
/** The lamp leaves his back, is up there, comes down again and is in his hand. */
export const LIFT = 56;
export const UP = 84;
export const DOWN = 300;
export const HELD = 318;
/** Where the raised hand holds it, from where he stands: forward, right, up. */
export const ALOFT: Local = [0, 0.38, 1.72];
/** Where he stands while it comes down to him. */
export const STAND = 2.6;
export const STOP = 262;

/** Where the light is on the foe: once before anyone is there, then once for each coming of his. */
export const PASSES = [112, 142, 182, 222] as const;

/**
 * Which way the light goes from the tower, radians from forward toward his right. Nought is on the foe.
 * A turn takes 40 ticks; the fifth comes early, and slows to a stop.
 */
export function beamYaw(tick: number): number {
  const turn = Math.PI * 2;
  if (tick >= STOP) return 0;
  if (tick >= 246) return -0.34 * (1 - smoothstep((tick - 246) / (STOP - 246)));
  if (tick >= 232) return lerp(turn * ((232 - 222) / 40), turn - 0.34, (tick - 232) / 14);
  if (tick >= PASSES[1]) return (turn * (tick - PASSES[1])) / 40;
  if (tick >= PASSES[0]) return (turn * (tick - PASSES[0])) / (PASSES[1] - PASSES[0]);
  return (turn * (tick - PASSES[0])) / 30;
}

/** Ticks before and after which a pass is over, how dark it is without it, and the dark it falls back to. */
const RISE = 7;
const HOLD = 6;
const FALL = 8;

/** How much of the light on the foe's side there is at a tick: 1 as the lamp points there. */
export function litAt(tick: number): number {
  if (tick >= 246 && tick < STOP) return clamp01((tick - 246) / 4);
  if (tick >= STOP && tick < STOP + 10) return 1 - (tick - STOP) / 10;
  let lit = 0;
  for (let k = 0; k < PASSES.length; k++) {
    const since = tick - PASSES[k]!;
    lit = Math.max(lit, since < 0 ? clamp01(1 + (since + 2) / RISE) : clamp01(1 - (since - HOLD) / FALL));
  }
  return lit;
}

/** Between two passes: dark, but whoever waits there still shows on a pale laptop screen. */
const DARK = 0.42;

/** What is left of the picture's own light: 1 all of it, near 0 only black shapes. */
export function dimAt(tick: number): number {
  // The blow: two black shapes before fog that is lit up.
  if (tick >= LAND && tick < LAND + 3) return 0.05;
  if (tick >= LAND + 3 && tick < 396) return 0.8;
  // He has blown the flame out: dark for two ticks, and then the ordinary evening.
  if (tick >= 408 && tick < 410) return 0.2;
  if (tick >= 396) return 1;
  if (tick < LIFT) return 1;
  if (tick < 96) return lerp(1, 0.55, clamp01((tick - LIFT) / 20));
  if (tick < STOP) return lerp(DARK, 1, litAt(tick));
  if (tick < DOWN) return lerp(lerp(DARK, 1, litAt(tick)), 0.22, clamp01((tick - STOP) / 10));
  return lerp(0.22, 0.85, clamp01((tick - DOWN) / 16));
}

const PI = Math.PI;
/** Out of the light: inside the tower, where nothing of him is seen. */
const inside = (at: number): PlaceKey => jump(at, TOWER_F, 0, 0, 0);

const attackerPath: PlaceKey[] = [
  place(0, 0, 0, 0, 0), place(62, 0, 0, 0, 0),
  // Back out of the lamp's light, toward the tower, and gone.
  place(82, -1.4, 0, 0, 0), inside(90),
  // The hook, beside them.
  jump(136, 5.12, 0.1, 0, 0), place(141, 5.16, 0.1, 0, 0), inside(154),
  // The uppercut, from the other side.
  jump(176, 6.86, -0.05, 0, PI), place(182, 6.82, -0.05, 0, PI), inside(194),
  // The straight, from behind.
  jump(216, 7.05, -0.3, 0, PI), place(222, 6.85, -0.25, 0, PI), place(230, 6.3, -0.25, 0, PI), inside(234),
  // Three in one sweep, each from another side.
  jump(246, 5.15, 0, 0, 0), jump(251, 6.05, 0.86, 0, PI / 2), jump(256, 6.8, -0.2, 0, PI),
  inside(262),
  // Heavy steps out of the light.
  jump(268, -3.2, 0, 0, 0), place(298, STAND, 0, 0, 0), place(344, STAND, 0, 0, 0),
  place(358, 4.42, 0, 0, 0), place(394, 4.42, 0, 0, 0),
  jump(396, 0, 0, 0, 0),
];

const HOME = PI;
const victimPath: PlaceKey[] = [
  place(0, D, 0, 0, HOME), place(132, D, 0, 0, HOME),
  // Turned half to whoever strikes and half to the camera.
  place(141, D, 0, 0, HOME + 0.6), place(146, D + 0.45, 0, 0, HOME + 0.4), place(160, D + 0.1, 0, 0, HOME),
  // Off the floor and down again.
  place(181, D, 0, 0, HOME - 0.5), place(189, D - 0.15, 0, 0.8, HOME - 0.5), place(194, D - 0.2, 0, 0.85, HOME - 0.4),
  place(204, D, 0, 0, HOME), place(221, D, 0, 0, HOME),
  // Struck in the back, toward the camera.
  place(230, D - 0.9, 0.05, 0, HOME), place(240, D - 0.9, 0.05, 0, HOME), place(246, D, 0, 0, HOME),
  place(249, D + 0.18, 0, 0, HOME - 0.3), place(254, D, -0.2, 0, HOME + 0.3), place(259, D - 0.18, 0, 0, HOME),
  place(262, D, 0, 0, HOME), place(LAND, D, 0, 0, HOME),
  // Through the hole in the fog.
  place(366, D + 1.2, 0, 1.25, HOME), place(376, D + 2.9, 0, 1.45, HOME), place(388, D + 4.3, 0, 0, HOME),
  place(395, D + 4.7, 0, 0, HOME),
  jump(396, D, 0, 0, HOME),
];

/** The middle of the foe, a little beyond them as the camera of that blow looks. */
const beyond = (f: number, r: number, u: number): Local => [f, r, u];

const hitAt = (at: number, pos: Local, sfx: 'hitHeavy' | 'hitLaunch', rate: number, scale: number, shake: number): Beat[] => [
  { at, sfx: 'clash', rate: rate * 0.95, fx: 'impactHeavy', pos, scale, shake },
  { at, sfx, rate, fx: 'ring', pos: [pos[0], pos[1], 0.05], color: DUSTY, scale: scale * 0.7 },
];

const beats: Beat[] = [
  { at: 2, sfx: 'lens', rate: 1.1 },
  // Three slow turns of the crank.
  { at: 27, sfx: 'lens', rate: 0.82 }, { at: 35, sfx: 'lens', rate: 0.94 }, { at: 43, sfx: 'lens', rate: 1.08 },
  { at: 50, sfx: 'ultBoom', rate: 0.55, fx: 'ring', pos: [0, 0, 0.05], color: LAMP_YELLOW, scale: 1.7, shake: 0.4 },
  { at: LIFT, sfx: 'rush', rate: 0.8 },
  { at: UP, sfx: 'beam', rate: 0.8 },
  { at: PASSES[0], sfx: 'lens', rate: 0.8 },
  ...hitAt(142, beyond(5.95, 0.6, 1.55), 'hitHeavy', 0.95, 0.95, 0.7),
  ...hitAt(182, beyond(6.05, -0.7, 1.35), 'hitLaunch', 1.05, 0.95, 0.8),
  ...hitAt(222, beyond(6.55, -0.55, 1.35), 'hitHeavy', 0.82, 0.9, 0.85),
  { at: 244, sfx: 'rush', rate: 1.15 },
  { at: 248, sfx: 'hitHeavy', rate: 1.05, fx: 'impactHeavy', pos: [5.85, -0.3, 0.85], scale: 0.5, shake: 0.5 },
  { at: 253, sfx: 'hitLight', rate: 1.12, fx: 'impactHeavy', pos: [5.8, -0.5, 1], scale: 0.55, shake: 0.55 },
  { at: 258, sfx: 'hitHeavy', rate: 1.2, fx: 'impactHeavy', pos: [5.75, -0.4, 0.9], scale: 0.6, shake: 0.6 },
  { at: STOP, sfx: 'beam', rate: 0.82 },
  // His boots on the iron.
  { at: 272, sfx: 'fall', rate: 0.8, shake: 0.18 }, { at: 282, sfx: 'land', rate: 0.82, shake: 0.2 },
  { at: LAND - 70, sfx: 'ultRise' },
  { at: 292, sfx: 'fall', rate: 0.86, fx: 'dust', pos: [STAND - 0.6, 0, 0.05], color: DUSTY, scale: 0.5, shake: 0.22 },
  { at: DOWN + 2, sfx: 'rush', rate: 0.85 },
  { at: HELD, sfx: 'lens', rate: 0.9, shake: 0.25 },
  { at: LAND, sfx: 'ultBoom' },
  { at: LAND, sfx: 'hitLaunch', rate: 0.8, fx: 'impactHeavy', pos: [D + 0.35, 0.25, 1.35], dir: [1, 0, 0.1], scale: 1.6, shake: 1 },
  { at: LAND, sfx: 'beam', rate: 1.1, fx: 'ring', pos: [D, 0, 0.06], color: LAMP_YELLOW, scale: 1.8 },
  { at: 388, sfx: 'fall', fx: 'dust', pos: [D + 4.5, 0, 0.1], color: DUSTY, scale: 1.3, shake: 0.45 },
  { at: 408, sfx: 'lens', rate: 0.8, fx: 'steam', pos: [0, 0, 1.75], scale: 0.18 },
];
beats.sort((a, b) => a.at - b.at);

const shot = (from: number, to: number, eye: Local, look: Local, fov: number, more: Partial<ShotSpan> = {}): ShotSpan =>
  ({ from, to, eye, look, fov, ...more });

export const LAMPLIGHT_SHOTS: readonly ShotSpan[] = [
  // Thumb and eyes, from a little below.
  shot(0, 24, [2.1, -0.55, 1.36], [0, -0.1, 1.6], 34, { eyeEnd: [1.8, -0.45, 1.36] }),
  // The crank, from the side.
  shot(24, 50, [1.0, 2.5, 1.2], [0.2, 0, 1.15], 40, { eyeEnd: [1.2, 2.2, 1.15] }),
  // The gallery, wide and low: the lamp climbs and the light goes over it all.
  shot(50, 96, [7.4, 5.6, 0.7], [-1.2, 0, 2.6], 58, { eyeEnd: [8.0, 5.0, 0.7], lookEnd: [-1.6, 0, 3.1] }),
  // The foe alone.
  shot(96, 136, [3.2, 1.7, 1.45], [6, 0, 1.2], 42, { eyeEnd: [3.5, 1.5, 1.45] }),
  // The hook, side on.
  shot(136, 164, [5.45, -3.7, 1.15], [5.65, 0, 1.15], 40, { eyeEnd: [5.6, -3.5, 1.15] }),
  // The other side, and lower.
  shot(164, 206, [6.2, 3.9, 0.6], [6.3, 0, 1.3], 44, { eyeEnd: [6.3, 3.7, 0.6], lookEnd: [6.2, 0, 1.45] }),
  // From the front: both faces.
  shot(206, 244, [2.7, 1.15, 1.35], [6.4, -0.15, 1.3], 36, { eyeEnd: [2.5, 1.1, 1.35], lookEnd: [5.8, -0.1, 1.3] }),
  // From above, the light a line through the picture.
  shot(244, STOP, [7.1, 1.9, 4.5], [5.75, 0, 0.6], 40),
  // From behind the foe into the light.
  shot(STOP, DOWN, [9.3, 1.5, 1.9], [0, 0.1, 2.1], 42, { eyeEnd: [8.9, 1.4, 1.75], lookEnd: [0, 0.1, 1.7] }),
  // Close: the lamp comes down, and his face.
  shot(DOWN, 326, [STAND + 2.2, -0.6, 1.4], [STAND, 0.15, 1.82], 36, { eyeEnd: [STAND + 1.9, -0.5, 1.4] }),
  // His full height, the lamp high.
  shot(326, 344, [STAND + 3, -1.3, 0.6], [STAND, 0.1, 1.35], 46),
  // The fist and the beam with it, side on; no cut on the blow.
  shot(344, LAND + 3, [4.1, -5.1, 1.3], [4.2, 0, 1.25], 38, { eyeEnd: [5.2, -4.6, 1.3], lookEnd: [5.3, 0, 1.25] }),
  shot(LAND + 3, 396, [6.6, -8.6, 1.9], [8.2, 0, 1.15], 44, { lookEnd: [9.4, 0, 0.8] }),
  // Over the foe toward him.
  shot(396, 420, [11.2, 1.8, 2.1], [4.6, 0, 0.35], 38, { eyeEnd: [10.9, 1.75, 2.05] }),
];

export const LAMPLIGHT: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'beacon',
  blend: [{ at: 50, value: 0 }, { at: 92, value: 1 }, { at: 396, value: 1 }, { at: 412, value: 0 }],
  glow: [{ at: 24, value: 0 }, { at: 50, value: 0.8 }, { at: 52, value: 0.25 }, { at: 300, value: 0.25 }, { at: 318, value: 0.7 },
    { at: 396, value: 0.4 }, { at: 408, value: 0 }],
  shots: LAMPLIGHT_SHOTS,
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 50, 'charge', 0, 1),
    pose(50, 96, 'release', 0, 1),
    pose(96, 136, 'release', 1),
    pose(136, 143, 'strike', 0.08, 0.18), pose(143, 176, 'strike', 0.2, 0.3),
    pose(176, 183, 'strike', 0.36, 0.5), pose(183, 216, 'strike', 0.52, 0.64),
    pose(216, 223, 'strike', 0.68, 0.86), pose(223, 246, 'strike', 0.88, 1),
    pose(246, 251, 'strike', 0.18), pose(251, 256, 'strike', 0.5), pose(256, 262, 'strike', 0.86),
    // Standing as he does, while he walks out of the light.
    pose(262, DOWN, 'sign', 0),
    pose(DOWN, HELD, 'finish', 0.12, 0.26),
    pose(HELD, 344, 'finish', 0.3, 0.56),
    pose(344, LAND, 'finish', 0.58, 0.74),
    pose(LAND, 396, 'finish', 0.74, 1),
    pose(396, 420, 'aftermath', 0.32, 1),
  ],
  victim: [
    pose(0, 96, 'victim', 0),
    pose(96, 141, 'victim', 0, 0.04),
    pose(141, 160, 'victim', 0.08, 0.3), pose(160, 181, 'victim', 0),
    pose(181, 204, 'victimAir', 0.12, 0.3), pose(204, 221, 'victim', 0.3, 0.04),
    pose(221, 246, 'victim', 0.08, 0.3),
    pose(246, STOP, 'victim', 0.45, 0.82),
    // Blinded by the light.
    pose(STOP, 344, 'victim', 0.52),
    pose(344, LAND, 'victim', 0.04, 0),
    pose(LAND, 363, 'victim', 0.08),
    pose(363, 386, 'victimAir', 0.25, 1),
    pose(386, 396, 'fall'),
    pose(396, 420, 'down'),
  ],
  attackerPath,
  victimPath,
  beats,
};

/** The short one: he winds once, the lamp flashes over his shoulder, and he is beside them while they cover their eyes. */
const FLASH_AT = 60;
const HOOK = 72;
const STRAIGHT = 90;

export const DAZZLE: Timeline = {
  duration: 150,
  cutIn: false,
  mood: 'dusk',
  blend: [{ at: 0, value: 0 }],
  glow: [{ at: 0, value: 0 }, { at: 24, value: 0.2 }, { at: FLASH_AT, value: 1 }, { at: 70, value: 0.35 }, { at: 120, value: 0 }],
  shots: [
    shot(0, 24, [2.1, -0.55, 1.36], [0, -0.1, 1.6], 34),
    shot(24, 56, [1.1, 2.5, 1.2], [0.2, 0, 1.15], 40),
    // The flash, seen from beside the foe.
    shot(56, 66, [8.6, 1.9, 1.75], [2, 0, 1.3], 34),
    shot(66, 82, [5.45, -3.7, 1.15], [5.65, 0, 1.15], 40),
    shot(82, 104, [6.3, -4.6, 1.15], [6.2, 0, 1.2], 44),
    shot(104, 150, [-2.8, 1.1, 0.75], [0.8, -0.1, 1.15], 45, { eyeEnd: [-2.5, 1, 0.75] }),
  ],
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 56, 'charge', 0, 0.5),
    pose(56, 66, 'strike', 0),
    pose(66, 73, 'strike', 0.08, 0.18), pose(73, 84, 'strike', 0.2, 0.3),
    pose(84, STRAIGHT, 'strike', 0.72, 0.86), pose(STRAIGHT, 114, 'strike', 0.88, 1),
    pose(114, 150, 'aftermath', 0.32, 1),
  ],
  victim: [
    pose(0, FLASH_AT, 'victim', 0),
    pose(FLASH_AT, HOOK, 'victim', 0.45, 0.52),
    pose(HOOK, STRAIGHT, 'victim', 0.08, 0.3),
    pose(STRAIGHT, 108, 'victimAir', 0, 1),
    pose(108, 122, 'fall'),
    pose(122, 150, 'down'),
  ],
  attackerPath: [
    place(0, 0, 0, 0, 0), jump(66, 5.12, 0.1, 0, 0), place(84, 5.16, 0.1, 0, 0), place(STRAIGHT, 5.0, 0, 0, 0),
    place(100, 5.0, 0, 0, 0), jump(114, 0, 0, 0, PI), place(132, 0, 0, 0, PI), place(146, 0, 0, 0, 0),
  ],
  victimPath: [
    place(0, D, 0, 0, PI), place(HOOK, D, 0, 0, PI + 0.6), place(78, D + 0.4, 0, 0, PI + 0.3), place(STRAIGHT, D + 0.3, 0, 0, PI),
    place(98, D + 1.3, 0, 0.9, PI), place(108, D + 1.6, 0, 0, PI), place(122, D + 1.6, 0, 0, PI), place(128, D, 0, 0, PI),
  ],
  beats: [
    { at: 2, sfx: 'lens', rate: 1.1 },
    { at: STRAIGHT - 70, sfx: 'ultRise' },
    { at: 34, sfx: 'lens', rate: 0.85 },
    { at: FLASH_AT, sfx: 'perfectGuard', rate: 0.9, fx: 'perfect', pos: [0, 0.45, 1.85], color: LAMP_YELLOW, scale: 0.7 },
    { at: HOOK, sfx: 'hitHeavy', fx: 'impactHeavy', pos: [D - 0.05, 0.3, 1.5], shake: 0.6 },
    { at: STRAIGHT, sfx: 'ultBoom' },
    { at: STRAIGHT, sfx: 'hitLaunch', fx: 'impactHeavy', pos: [D + 0.35, 0.25, 1.3], dir: [1, 0, 0.2], scale: 1.15, shake: 1 },
    { at: STRAIGHT, fx: 'perfect', pos: [D + 0.7, 0.5, 1.35], color: LAMP_YELLOW, scale: 0.6 },
    { at: 122, sfx: 'fall', fx: 'dust', pos: [D + 1.6, 0, 0.1], scale: 1.2 },
  ],
};
