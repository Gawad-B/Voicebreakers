/**
 * Arashi: a held breath. A drop in the hand and it pours; the hand closes and the rain stands still in the air for four
 * seconds while Sable walks through it, gathers, and thrusts once. The canopy opens and the whole sky comes down.
 */
import { jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, Local, PlaceKey, ShotSpan, Timeline } from './types';

export const SABLE_BLUE = 0xa9bcff;
const WATER = 0xcfe4ff;
const LAND = 360;
/** The rain begins, and the hand closes on it. */
export const POUR = 50;
export const HUSH = 78;
/** How far Sable has walked when the three steps are done, and from where the one thrust is made. */
export const STRIKE_AT = 3.3;
/** The one bead is moved aside from the first of these to the second. */
export const TOUCH: readonly [number, number] = [128, 139];
/** The foe looks up. */
export const EYES = 262;
/** A bead lets go, and meets the water. */
export const DRIP: readonly [number, number] = [300, 312];
/** The one thrust. */
export const THRUST: readonly [number, number] = [352, LAND];

const shot = (from: number, to: number, eye: Local, look: Local, fov: number, more: Partial<ShotSpan> = {}): ShotSpan =>
  ({ from, to, eye, look, fov, ...more });

export const ARASHI_SHOTS: readonly ShotSpan[] = [
  // Three fingers, the face beside them.
  shot(0, 24, [1.55, -0.6, 1.62], [0, -0.12, 1.55], 34, { eyeEnd: [1.42, -0.55, 1.62] }),
  // The palm, the face behind it.
  shot(24, 50, [1.3, -1.6, 1.68], [0.34, -0.14, 1.2], 33, { eyeEnd: [1.22, -1.45, 1.66] }),
  // The basin, and the pour. It goes on as everything stops.
  shot(50, 96, [2.0, 6.3, 1.9], [3.0, 0, 1.0], 48, { eyeEnd: [2.6, 6.0, 1.75] }),
  // From the side through the hanging rain, Sable large.
  shot(96, 142, [1.2, -3.3, 1.1], [0.8, 0, 1.2], 36, { eyeEnd: [2.3, -3.2, 1.2], lookEnd: [1.8, 0, 1.25] }),
  // Over the foe's shoulder, Sable coming.
  shot(142, 166, [7.65, 1.35, 1.95], [2.4, 0.15, 1.15], 30, { eyeEnd: [7.5, 1.35, 1.9] }),
  // The boot into the water, the face in the mirror of it.
  shot(166, 192, [3.5, -3.5, 0.6], [3.0, 0, 0.1], 27, { eyeEnd: [3.5, -3.3, 0.6] }),
  // The long gather, half round them. The only thing that moves.
  shot(192, EYES, [0, 0, 1.25], [4.3, 0, 1.05], 42, { orbit: { radius: 4.4, from: -2.35, to: -0.75 } }),
  // The foe's face.
  shot(EYES, 296, [4.2, -0.65, 1.26], [6, 0, 1.5], 40, { eyeEnd: [4.4, -0.6, 1.28] }),
  // The bead and its ring.
  shot(296, 320, [5.0, -2.5, 0.85], [4.3, 0, 0.55], 34),
  // Both from the side: the wait, the thrust and the opening, without a cut.
  shot(320, 363, [4.95, -4.7, 1.15], [4.95, 0, 1.2], 39),
  // The foe carried up the steps, and down along the water after them.
  shot(363, 396, [5.6, -6.4, 2.0], [6.2, 0, 1.75], 43, { eyeEnd: [8.4, -4.6, 1.1], lookEnd: [10.4, 0, 1.6] }),
  // Over the foe toward Sable under the canopy.
  shot(396, 420, [3.0, -6.4, 0.55], [3.0, 0, 1.05], 42),
];

const HOME = Math.PI;

const attackerPath: PlaceKey[] = [
  place(0, 0, 0, 0, 0), place(96, 0, 0, 0, 0),
  // Three slow steps, one in each third.
  place(118, 1.1, 0, 0, 0), place(130, 1.1, 0, 0, 0), place(154, 2.2, 0, 0, 0), place(167, 2.2, 0, 0, 0), place(184, STRIKE_AT, 0, 0, 0),
  place(395, STRIKE_AT, 0, 0, 0),
  jump(396, 0, 0, 0, 0),
];

const victimPath: PlaceKey[] = [
  place(0, D, 0, 0, HOME), place(LAND, D, 0, 0, HOME),
  // Taken by the water, up the steps.
  place(363, 7.1, 0, 0.45, HOME), place(367, 7.9, 0, 0.75, HOME), place(376, 9.6, 0, 1.15, HOME), place(388, 11.7, 0, 0.75, HOME), place(395, 11.8, 0, 0.75, HOME),
  jump(396, D, 0, 0, HOME),
];

const beats: Beat[] = [
  { at: 2, sfx: 'signOk' },
  { at: 15, sfx: 'tick', rate: 1.2 },
  { at: 36, sfx: 'tip', rate: 1.15, fx: 'splash', pos: [0.62, -0.2, 1.2], scale: 0.14 },
  { at: 40, sfx: 'tip', rate: 1.0, fx: 'splash', pos: [0.56, -0.28, 1.19], scale: 0.1 },
  // Far thunder.
  { at: 44, sfx: 'blast', rate: 0.8 },
  { at: POUR + 2, sfx: 'wave', rate: 0.85, shake: 0.3 },
  { at: 57, sfx: 'splat', rate: 0.85 },
  { at: 64, sfx: 'wave', rate: 1.05, shake: 0.2 },
  { at: 71, sfx: 'wave', rate: 1.2 },
  // From here to the bead only two small sounds.
  { at: TOUCH[0], sfx: 'tick', rate: 0.8 },
  { at: DRIP[1], sfx: 'tip', rate: 0.8 },
  // The umbrella opens, and the sky comes down.
  { at: LAND, sfx: 'ultBoom' },
  { at: LAND, sfx: 'wave', rate: 0.8, shake: 1 },
  { at: LAND, sfx: 'hitLaunch', rate: 0.9, fx: 'impactHeavy', pos: [6.8, 0.5, 1.5], dir: [1, 0, 0.5], scale: 0.7, color: WATER },
  { at: LAND + 2, sfx: 'splat', rate: 0.8 },
  { at: 368, sfx: 'wave', rate: 1.1, shake: 0.5 },
  { at: 388, sfx: 'fall', fx: 'splash', pos: [11.6, 0, 0.85], scale: 1.6, shake: 0.4 },
  { at: 406, sfx: 'tip', rate: 1.1 },
];

export const ARASHI: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'storm',
  blend: [{ at: POUR, value: 0 }, { at: 60, value: 1 }, { at: 396, value: 1 }, { at: 412, value: 0 }],
  glow: [{ at: 0, value: 0 }],
  shots: ARASHI_SHOTS,
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, POUR, 'charge', 0, 1),
    pose(POUR, HUSH, 'charge', 1),
    pose(HUSH, 96, 'release', 0, 1),
    pose(96, 116, 'strike', 0, 0.2), pose(116, TOUCH[0], 'strike', 0.2, 0.42), pose(TOUCH[0], TOUCH[1], 'strike', 0.42, 0.66),
    pose(TOUCH[1], 166, 'strike', 0.66, 0.8), pose(166, 190, 'strike', 0.8, 1),
    pose(190, 320, 'finish', 0, 0.5),
    pose(320, THRUST[0], 'finish', 0.5, 0.52),
    pose(THRUST[0], LAND, 'finish', 0.535, 0.63),
    pose(LAND, 396, 'finish', 0.665, 1),
    pose(396, 420, 'aftermath', 0.3, 1),
  ],
  victim: [
    // Caught in a half step, an arm over the head: the scenery lays both over this.
    pose(0, LAND, 'victim', 0),
    pose(LAND, 376, 'victimAir', 0, 0.6),
    pose(376, 386, 'victimAir', 0.6, 1),
    pose(386, 390, 'fall'),
    pose(390, 420, 'down'),
  ],
  attackerPath,
  victimPath,
  beats,
};

/* The short one: the wave past the feet, the shaft across the knees, and one thrust that opens the umbrella. */

const WEAK_AT = 3.45;

export const WEAK_ARASHI: Timeline = {
  duration: 150,
  cutIn: false,
  mood: 'dusk',
  blend: [{ at: 0, value: 0 }],
  glow: [{ at: 0, value: 0 }],
  shots: [
    shot(0, 24, [1.6, -0.6, 1.6], [0, -0.1, 1.5], 36),
    shot(24, 62, [1.5, -6.0, 1.0], [3.0, 0, 0.75], 48),
    shot(62, 84, [4.8, -3.8, 0.9], [5.1, 0, 0.9], 40),
    shot(84, 114, [4.6, -4.6, 1.15], [5.0, 0, 1.25], 42),
    shot(114, 150, [-2.8, 1.1, 0.75], [0.8, -0.1, 1.1], 45, { eyeEnd: [-2.5, 1, 0.75] }),
  ],
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 52, 'finish', 0.05, 0.4),
    pose(52, 64, 'finish', 0.4, 0.44),
    pose(64, 72, 'strike', 0.05, 0.3),
    pose(72, 84, 'finish', 0.3, 0.52),
    pose(84, 90, 'finish', 0.54, 0.66),
    pose(90, 114, 'finish', 0.67, 1),
    pose(114, 150, 'aftermath', 0.3, 1),
  ],
  victim: [
    pose(0, 60, 'victim', 0),
    pose(60, 72, 'victim', 0.08, 0.2),
    pose(72, 90, 'victim', 0.3, 0.5),
    pose(90, 108, 'victimAir', 0, 1),
    pose(108, 122, 'fall'),
    pose(122, 150, 'down'),
  ],
  attackerPath: [
    place(0, 0, 0, 0, 0), place(56, 0, 0, 0, 0), place(72, 4.6, -0.35, 0, 0), place(82, WEAK_AT, 0, 0, 0), place(113, WEAK_AT, 0, 0, 0),
    jump(114, 0, 0, 0, Math.PI), place(132, 0, 0, 0, Math.PI), place(146, 0, 0, 0, 0),
  ],
  victimPath: [
    place(0, D, 0, 0, HOME), place(60, D, 0, 0, HOME), place(65, D, 0, 0.3, HOME), place(70, D, 0, 0, HOME), place(90, D, 0, 0, HOME),
    place(99, D + 0.9, 0, 0.9, HOME), place(108, D + 1.5, 0, 0, HOME), place(122, D + 1.6, 0, 0, HOME),
    jump(128, D, 0, 0, HOME),
  ],
  beats: [
    { at: 2, sfx: 'signOk' },
    { at: 90 - 70, sfx: 'ultRise' },
    // The low wave running out, past the feet.
    { at: 44, sfx: 'wave', fx: 'splash', pos: [1.4, 0, 0.1], scale: 0.7 },
    { at: 48, fx: 'splash', pos: [2.6, 0, 0.1], scale: 0.9 },
    { at: 52, fx: 'splash', pos: [3.8, 0, 0.1], scale: 1.0 },
    { at: 56, fx: 'splash', pos: [5.0, 0, 0.1], scale: 1.1 },
    { at: 60, sfx: 'splat', rate: 1.1, fx: 'splash', pos: [D, 0, 0.3], scale: 1.4, shake: 0.35 },
    { at: 72, sfx: 'hitHeavy', fx: 'impactLight', pos: [D - 0.3, -0.25, 0.5], scale: 0.9, shake: 0.45 },
    { at: 90, sfx: 'ultBoom' },
    { at: 90, sfx: 'hitLaunch', fx: 'impactHeavy', pos: [D + 0.25, 0.2, 1.15], dir: [1, 0, 0.5], scale: 1.1, color: WATER, shake: 1 },
    { at: 90, sfx: 'wave', rate: 0.85, fx: 'perfect', pos: [D - 0.25, -0.3, 1.2], color: SABLE_BLUE, scale: 0.5 },
    { at: 90, fx: 'splash', pos: [D, 0, 0.9], dir: [1, 0, 0.5], scale: 2 },
    { at: 91, fx: 'splash', pos: [D + 0.3, 0, 0.5], dir: [1, 0, 1], scale: 1.6 },
    { at: 122, sfx: 'fall', fx: 'splash', pos: [D + 1.6, 0, 0.1], scale: 1.2 },
  ],
};
