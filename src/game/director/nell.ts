/**
 * Maboroshi: a shadow play. A paper screen with a lamp behind it, and on it an act, the curtain, an act, the curtain,
 * each act larger than the last. At the end a pair of paper scissors as high as the screen rises and shuts, the paper is
 * cut from top to bottom, and behind it there is a stool, a lamp and a coat hook.
 */
import { clamp01 } from '../../core/math';
import { jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, Local, PlaceKey, ShotSpan, Timeline } from './types';

export const NELL_ROSE = 0xff5c7a;
const CARD_BROWN = 0x9a6b42;
const NELL_RED = 0xb51c34;
const LAND = 360;
/** How far the theatre's dark has come in the play: not all the way. */
const LIT = 0.88;

/* The screen, in the timeline's own measures: forward, right, up. It stands behind the two as the seats see them. */

export const PAPER_R = -1.4;
export const PAPER_FROM = 0;
export const PAPER_TO = 9;
export const PAPER_HIGH = 6;
/** Where the scissors shut, and so where the paper is cut. */
export const CUT_F = 5.2;
/** The screen comes down from the first of these to the second, and then the lamp behind it is lit. */
export const UNROLL: readonly [number, number] = [73, 86];
/** Each shutting of the curtain: it begins to close, is closed, begins to open, is open. */
export const CURTAINS: readonly (readonly [number, number, number, number])[] = [
  [176, 183, 183, 190], [230, 237, 237, 244], [286, 294, 326, 334],
];

/** How far the curtain is drawn at a tick: 0 open, 1 shut. */
export function curtainAt(tick: number): number {
  let drawn = 0;
  for (let k = 0; k < CURTAINS.length; k++) {
    const [a, b, c, d] = CURTAINS[k]!;
    drawn = Math.max(drawn, Math.min(clamp01((tick - a) / (b - a)), 1 - clamp01((tick - c) / (d - c))));
  }
  return drawn;
}

const PI = Math.PI;

const attackerPath: PlaceKey[] = [
  place(0, 0, 0, 0, 0), place(59, 0, 0, 0, 0),
  // Up for the cord, and down with it.
  place(66, 0, 0, 0.68, 0), place(70, 0, 0, 0.6, 0), place(77, 0, 0, 0, 0), place(129, 0, 0, 0, 0),
  // In low under the dog.
  place(139, 3.75, 0, 0, 0), place(166, 3.8, 0, 0, 0), place(178, 3.2, 0, 0, 0),
  // Behind the curtain she is gone: there is only the shadow.
  jump(184, 0, 0, -8, 0), jump(286, 4.2, 0, 0, 0),
  jump(326, 0.7, 0, 0, 0), place(395, 0.7, 0, 0, 0),
  jump(396, 0, 0, 0, 0),
];

const HOME = PI;
const victimPath: PlaceKey[] = [
  place(0, D, 0, 0, HOME), place(140, D, 0, 0, HOME),
  // Hopping on one leg.
  place(143, D + 0.12, 0, 0.22, HOME), place(148, D + 0.2, 0, 0, HOME), place(153, D + 0.14, 0, 0.14, HOME), place(158, D, 0, 0, HOME),
  place(160, D, 0, 0, HOME), place(166, D + 0.12, 0, 0, HOME), place(186, D, 0, 0, HOME),
  place(256, D, 0, 0, HOME),
  // Taken up and shaken left, right, left.
  place(259, D, 0, 0.28, HOME - 0.4), place(263, D - 0.6, 0, 0.36, HOME - 0.7), place(270, D + 0.4, 0, 0.36, HOME + 0.6),
  place(277, D - 0.55, 0, 0.36, HOME - 0.6), place(282, D - 0.1, 0, 1.15, HOME), place(290, D, 0, 0, HOME),
  // Out of her way while she is before the curtain.
  jump(300, D + 3, 0, 0, HOME),
  // Falling slowly between the open blades, then out past one of them before they shut.
  jump(326, CUT_F, 0, 2.95, HOME), place(340, CUT_F, 0, 2.65, HOME), place(348, CUT_F + 2.4, 0, 1.8, HOME),
  place(LAND, CUT_F + 2.4, 0, 1.4, HOME),
  // Through the cut, toward the seats.
  place(366, CUT_F, 0.3, 1.15, HOME), place(376, CUT_F + 0.3, 1.5, 1.2, HOME), place(388, CUT_F + 0.4, 2.7, 0, HOME),
  place(395, CUT_F + 0.4, 2.9, 0, HOME),
  jump(396, D, 0, 0, HOME),
];

const shot = (from: number, to: number, eye: Local, look: Local, fov: number, more: Partial<ShotSpan> = {}): ShotSpan =>
  ({ from, to, eye, look, fov, ...more });

export const PHANTOM_SHOTS: readonly ShotSpan[] = [
  // The two ears, the cards above them.
  shot(0, 24, [2.8, 0.95, 1.35], [0, 0, 1.52], 36, { eyeEnd: [2.65, 0.88, 1.35] }),
  // The flame, from the side.
  shot(24, 50, [1.0, 2.5, 1.15], [0.3, 0, 1.0], 38, { eyeEnd: [0.95, 2.3, 1.1] }),
  // From the seats, low: the screen.
  shot(50, 96, [3.4, 11.5, 0.8], [3.7, -1.4, 2.75], 36),
  // The foe alone on the paper.
  shot(96, 130, [5.7, 5.3, 1.15], [5.7, 0, 1.2], 40),
  // The first act, and its curtain.
  shot(130, 190, [4.7, 6.3, 1.1], [4.7, 0, 1.15], 38),
  // The second, wider, and its curtain.
  shot(190, 244, [6.2, 7.7, 1.0], [6.2, 0, 1.95], 34),
  // The third: the dog comes in, and then nearer for the jaws.
  shot(244, 254, [3.6, 10.5, 0.7], [4.0, -1, 2.5], 36),
  shot(254, 300, [5.3, 7.6, 0.8], [5.3, -0.5, 1.75], 36),
  // In front of the curtain: her face and the two fingers.
  shot(300, 326, [5.85, 0.8, 1.42], [4.2, 0, 1.3], 33, { eyeEnd: [5.7, 0.72, 1.42] }),
  // The scissors the height of the screen; no cut on the blow.
  shot(326, 363, [4.9, 9.6, 0.9], [5.0, -1.2, 2.3], 36),
  shot(363, 396, [4.6, 7.4, 0.75], [5.3, 0, 1.2], 40, { eyeEnd: [4.7, 7.7, 0.75] }),
  // Over the foe toward her.
  shot(396, 420, [11.6, 3.8, 1.36], [2.0, -1.75, 0.28], 21),
];

/** Teeth and beak: a small mark where they meet the outline. */
const nip = (at: number, pos: Local, sfx: 'hitLight' | 'hitHeavy' | 'cutLight' | 'cutHeavy', rate: number, shake: number): Beat =>
  ({ at, sfx, rate, fx: 'impactLight', pos, scale: 0.34, shake });

const beats: Beat[] = [
  { at: 2, sfx: 'swap', rate: 1.1 },
  { at: 30, sfx: 'jump', rate: 0.8 },
  { at: 43, sfx: 'sidestep', rate: 0.8, fx: 'steam', pos: [0.75, 0.1, 0.95], scale: 0.14 },
  // The cord, and the clatter of the screen.
  { at: 66, sfx: 'grab', rate: 0.9 },
  { at: 73, sfx: 'double', rate: 0.82 }, { at: 78, sfx: 'double', rate: 0.94 }, { at: 82, sfx: 'double', rate: 1.06 },
  { at: UNROLL[1], sfx: 'fall', rate: 0.85, shake: 0.2 },
  { at: 89, sfx: 'lens', rate: 0.9 },
  { at: 104, sfx: 'swap', rate: 0.85 },
  { at: 118, sfx: 'swap', rate: 0.95 },
  { at: 132, sfx: 'dash', rate: 0.9 },
  nip(140, [5.75, -0.3, 0.45], 'hitLight', 0.9, 0.4),
  nip(160, [6.0, -0.4, 1.5], 'cutHeavy', 1.05, 0.55),
  { at: 176, sfx: 'roll', rate: 0.85 },
  { at: 192, sfx: 'land', rate: 0.8, shake: 0.15 }, { at: 198, sfx: 'land', rate: 0.86, shake: 0.15 },
  nip(204, [5.9, -0.4, 1.4], 'cutLight', 1.0, 0.45),
  nip(211, [5.85, -0.4, 1.2], 'cutLight', 1.1, 0.45),
  nip(218, [5.9, -0.4, 1.3], 'cutLight', 1.2, 0.55),
  { at: 230, sfx: 'roll', rate: 0.8 },
  { at: 246, sfx: 'chase', rate: 0.8 },
  { at: 256, sfx: 'clash', rate: 0.82, fx: 'impactHeavy', pos: [D + 0.5, -0.8, 0.8], scale: 0.55, shake: 0.9 },
  { at: 256, sfx: 'hitHeavy', rate: 0.85 },
  nip(263, [D - 0.6, -0.2, 1.15], 'hitLight', 0.82, 0.45),
  nip(270, [D + 0.4, -0.2, 1.15], 'hitHeavy', 0.95, 0.5),
  nip(277, [D - 0.55, -0.2, 1.15], 'hitLight', 1.05, 0.55),
  { at: LAND - 70, sfx: 'ultRise' },
  { at: 286, sfx: 'roll', rate: 0.8 },
  // One cord creaks, and then nothing.
  { at: 298, sfx: 'root', rate: 1.15 },
  // Her two fingers shut.
  { at: 321, sfx: 'cutLight', rate: 1.2 },
  { at: 327, sfx: 'roll', rate: 0.95 },
  { at: 338, sfx: 'swap', rate: 0.8 },
  // Snip.
  { at: LAND, sfx: 'ultBoom' },
  { at: LAND, sfx: 'cutHeavy', rate: 0.85, shake: 1 },
  { at: LAND, sfx: 'hitLaunch', rate: 0.85, fx: 'impactHeavy', pos: [CUT_F, -1.0, 2.6], scale: 0.6 },
  { at: LAND + 1, sfx: 'doubleHit', rate: 0.8, fx: 'scraps', pos: [CUT_F, -1.0, 1.6], color: 0xf2e2b4, scale: 1 },
  { at: 388, sfx: 'fall', shake: 0.4 },
  { at: 404, sfx: 'sidestep', rate: 1.15 },
];
beats.sort((a, b) => a.at - b.at);

export const PHANTOM: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'theatre',
  blend: [{ at: 50, value: 0 }, { at: 58, value: LIT }, { at: 396, value: LIT }, { at: 412, value: 0 }],
  glow: [{ at: 24, value: 0 }, { at: 36, value: 0.5 }, { at: 44, value: 0 }],
  shots: PHANTOM_SHOTS,
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 50, 'charge', 0, 1),
    pose(50, 96, 'release', 0, 1),
    pose(96, 130, 'release', 1),
    pose(130, 141, 'strike', 0, 0.16), pose(141, 151, 'strike', 0.18, 0.32),
    pose(151, 161, 'strike', 0.32, 0.48), pose(161, 286, 'strike', 0.5, 0.64),
    pose(286, 300, 'sign', 0),
    pose(300, 326, 'sign', 0, 1),
    pose(326, 352, 'finish', 0.1, 0.62),
    pose(352, LAND, 'finish', 0.62, 0.74),
    pose(LAND, 396, 'finish', 0.74, 1),
    pose(396, 420, 'aftermath', 0.28, 1),
  ],
  victim: [
    // Looking about.
    pose(0, 96, 'victim', 0),
    pose(96, 114, 'victim', 0, 0.06), pose(114, 130, 'victim', 0.06, 0),
    pose(130, 140, 'victim', 0), pose(140, 160, 'victim', 0.08, 0.3), pose(160, 190, 'victim', 0.3, 0.1),
    // Small before the heron.
    pose(190, 204, 'victim', 0.06), pose(204, 230, 'victim', 0.3, 0.52),
    pose(230, 256, 'victim', 0.06, 0),
    pose(256, 282, 'victim', 0.3, 0.75), pose(282, 300, 'victimAir', 0.1, 0.02),
    pose(300, 326, 'victim', 0),
    pose(326, LAND, 'victimAir', 0.05, 0.5),
    pose(LAND, 386, 'victimAir', 0.5, 1),
    pose(386, 396, 'fall'),
    pose(396, 420, 'down'),
  ],
  attackerPath,
  victimPath,
  beats,
};

/* The short one: she shuts the double on herself like a lid, the foe strikes card, and the two animals find them. */

/** Where the double stands, and where the foe has come to who strikes it. */
export const WEAK_DOUBLE = 0.45;
export const WEAK_FOE = 1.55;
const GONE = -8;

export const WEAK_PHANTOM: Timeline = {
  duration: 150,
  cutIn: false,
  mood: 'dusk',
  blend: [{ at: 0, value: 0 }],
  glow: [{ at: 0, value: 0 }, { at: 24, value: 0.5 }, { at: 120, value: 0 }],
  shots: [
    shot(0, 22, [2.4, 0.85, 1.35], [0, 0, 1.45], 36),
    shot(22, 44, [1.0, 4.2, 1.2], [0.5, 0, 1.0], 40),
    shot(44, 84, [1.5, 5.4, 1.25], [1.5, 0, 0.95], 40),
    shot(84, 114, [1.9, 5.2, 1.0], [1.9, 0, 1.15], 42),
    shot(114, 150, [-2.8, 1.1, 0.75], [0.8, -0.1, 1.1], 45, { eyeEnd: [-2.5, 1, 0.75] }),
  ],
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 40, 'release', 0.5, 0.68),
    pose(40, 50, 'release', 1),
    pose(50, 60, 'strike', 0, 0.16), pose(60, 72, 'strike', 0.16, 0.48), pose(72, 90, 'strike', 0.48, 0.82),
    pose(90, 114, 'strike', 0.82, 1),
    pose(114, 150, 'aftermath', 0.3, 1),
  ],
  victim: [
    pose(0, 40, 'victim', 0),
    pose(40, 56, 'strike', 0, 0.3),
    pose(56, 60, 'victim', 0),
    pose(60, 72, 'victim', 0.08, 0.3), pose(72, 90, 'victim', 0.45, 0.8),
    pose(90, 108, 'victimAir', 0, 1),
    pose(108, 122, 'fall'),
    pose(122, 150, 'down'),
  ],
  attackerPath: [
    place(0, 0, 0, 0, 0), place(39, 0, 0, 0, 0), jump(40, 0, 0, GONE, 0),
    jump(80, WEAK_FOE + 1.35, 0, 0, PI), place(90, WEAK_FOE + 0.95, 0, 0, PI), place(113, WEAK_FOE + 0.95, 0, 0, PI),
    jump(114, 0, 0, 0, PI), place(132, 0, 0, 0, PI), place(146, 0, 0, 0, 0),
  ],
  victimPath: [
    place(0, D, 0, 0, PI), place(40, D, 0, 0, PI), place(50, WEAK_FOE, 0, 0, PI), place(90, WEAK_FOE, 0, 0, PI),
    place(98, WEAK_FOE - 0.2, 0, 0.9, PI), place(108, WEAK_FOE - 0.35, 0, 0, PI), place(122, WEAK_FOE - 0.35, 0, 0, PI),
    jump(128, D, 0, 0, PI),
  ],
  beats: [
    { at: 2, sfx: 'swap', rate: 1.1 },
    { at: 90 - 70, sfx: 'ultRise' },
    { at: 26, sfx: 'double', fx: 'scraps', pos: [WEAK_DOUBLE, 0, 0.2], color: CARD_BROWN, scale: 0.7 },
    { at: 50, sfx: 'doubleHit', fx: 'scraps', pos: [WEAK_DOUBLE + 0.3, -0.2, 1.1], color: CARD_BROWN, shake: 0.3 },
    { at: 60, sfx: 'cutLight', fx: 'impactLight', pos: [WEAK_FOE - 0.1, 0.2, 0.35], shake: 0.35 },
    { at: 72, sfx: 'cutHeavy', fx: 'impactLight', pos: [WEAK_FOE + 0.15, 0.2, 1.45], shake: 0.45 },
    { at: 90, sfx: 'ultBoom' },
    { at: 90, sfx: 'hitLaunch', fx: 'impactHeavy', pos: [WEAK_FOE + 0.2, -0.25, 1.15], scale: 1.1, shake: 1 },
    { at: 90, fx: 'perfect', pos: [WEAK_FOE, -0.4, 1.15], color: NELL_ROSE, scale: 0.35 },
    { at: 90, fx: 'scraps', pos: [WEAK_FOE, 0, 1.1], color: NELL_RED, scale: 1.2 },
    { at: 112, sfx: 'double', rate: 0.8 },
    { at: 122, sfx: 'fall', fx: 'dust', pos: [WEAK_FOE - 0.35, 0, 0.1], scale: 0.5 },
  ],
};
