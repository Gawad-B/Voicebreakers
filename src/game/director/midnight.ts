/** Mayonaka: eleven cuts in a stopped second, all landing on the tick. */
import { around, jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, PlaceKey, PoseSpan, ShotSpan, Timeline } from './types';

const CUTS = 11;
const CUTS_FROM = 170;
const CUT_TICKS = 14;
const LAND = 360;
const CYAN = 0x9ff4ee;
const BRASS = 0xe0b04a;
const CUT_POSES = [0.18, 0.5, 0.84] as const;

/** Side, low front, high above and over the shoulder: three cuts each, nudged so every cut is a cut. */
const VIEWS: readonly Omit<ShotSpan, 'from' | 'to'>[] = [
  { eye: [D, 4.4, 1.3], look: [D, 0, 1.1], fov: 45 },
  { eye: [2.2, 1.6, 0.55], look: [D, 0, 1.2], fov: 46 },
  { eye: [3.8, 1.8, 5.2], look: [D, 0, 0.6], fov: 45 },
  { eye: [8.8, -1.5, 1.8], look: [D, 0, 1], fov: 48 },
];

const cutShots: ShotSpan[] = [];
const cutPoses: PoseSpan[] = [];
const cutPlaces: PlaceKey[] = [];
const cutBeats: Beat[] = [];
const landings: Beat[] = [];
for (let k = 0; k < CUTS; k++) {
  const at = CUTS_FROM + k * CUT_TICKS;
  const angle = 0.6 + k * 2.5;
  const view = VIEWS[Math.floor(k / 3)]!;
  cutShots.push({ ...view, from: at, to: at + CUT_TICKS, fov: view.fov - (k % 3) * 3 });
  cutPoses.push(pose(at, at + CUT_TICKS, 'strike', CUT_POSES[k % 3]!));
  cutPlaces.push(around(at, angle, 1.5));
  cutBeats.push({
    at, sfx: 'swingHeavy', rate: 0.8 + k * 0.05, fx: 'slash', pos: [D, 0, 0.8 + (k % 3) * 0.3],
    dir: [Math.cos(angle * 1.7), Math.sin(angle * 1.7), Math.sin(k * 2.2) * 0.8], scale: 1.6, color: CYAN,
  });
  const hit = LAND + k * 2;
  const height = 0.7 + (k % 4) * 0.25;
  landings.push(
    { at: hit, fx: 'impactHeavy', pos: [D, Math.sin(angle) * 0.3, height], dir: [1, Math.sin(angle), 0.2], sfx: k ? 'cutHeavy' : 'hitLaunch', shake: 1 },
    { at: hit, fx: k % 2 ? 'gears' : 'spark', pos: [D, 0, height], dir: [Math.cos(angle), Math.sin(angle), 0.4], scale: 1.3 },
  );
}

/** The rise begins between two cuts, and beats go in order of time. */
const cutsAndRise: Beat[] = [...cutBeats, { at: LAND - 70, sfx: 'ultRise' } as const].sort((a, b) => a.at - b.at);

export const MIDNIGHT: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'midnight',
  blend: [{ at: 50, value: 0 }, { at: 108, value: 1 }, { at: 388, value: 1 }, { at: 412, value: 0 }],
  glow: [{ at: 24, value: 0 }, { at: 60, value: 0.7 }, { at: 388, value: 0.7 }, { at: 412, value: 0 }],
  shots: [
    { from: 0, to: 50, eye: [2.3, 0.5, 1.5], eyeEnd: [1.75, 0.35, 1.5], look: [0, 0, 1.68], fov: 42 },
    { from: 50, to: 110, eye: [8.8, 1.3, 0.55], eyeEnd: [8.3, 1.15, 0.6], look: [0, 0, 1.3], fov: 45 },
    { from: 110, to: CUTS_FROM, eye: [7.7, 0.75, 0.75], look: [3, 0, 1.4], lookEnd: [-3, 0, 11], fov: 58, roll: 0, rollEnd: 0.14 },
    ...cutShots,
    { from: 324, to: LAND, eye: [7.25, 4.6, 1.25], look: [7.25, 0, 1.05], fov: 40 },
    { from: LAND, to: 384, eye: [6.8, 3.9, 1.2], look: [6.8, 0, 1.15], fov: 44 },
    { from: 384, to: 420, eye: [-2.8, 1.1, 0.65], eyeEnd: [-2.5, 1, 0.65], look: [0.8, -0.1, 1.15], fov: 45 },
  ],
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 50, 'charge', 0, 1),
    pose(50, 110, 'release', 0, 1),
    pose(110, CUTS_FROM, 'release', 1),
    ...cutPoses,
    pose(324, LAND, 'finish', 0, 0.5),
    pose(LAND, 384, 'finish', 0.5, 1),
    pose(384, 420, 'aftermath', 0, 1),
  ],
  victim: [
    pose(0, 110, 'victim', 0),
    pose(110, CUTS_FROM, 'victim', 0, 0.05),
    pose(CUTS_FROM, LAND, 'victim', 0.05),
    pose(LAND, 372, 'victim', 0.05, 1),
    pose(372, 386, 'victimAir', 0, 0.6),
    pose(386, 400, 'fall'),
    pose(400, 420, 'down'),
  ],
  attackerPath: [
    place(0, 0, 0, 0, 0),
    ...cutPlaces,
    jump(324, D + 2.5, 0, 0, Math.PI),
    // Her back is to the fallen until she turns to face it again.
    jump(384, 0, 0, 0, Math.PI),
    place(404, 0, 0, 0, Math.PI),
    place(418, 0, 0, 0, 0),
  ],
  victimPath: [place(0, D, 0, 0, Math.PI), place(372, D, 0, 0, Math.PI), place(386, D, 0, 1.2, Math.PI), place(400, D, 0, 0, Math.PI)],
  beats: [
    { at: 1, sfx: 'bell' },
    { at: 50, sfx: 'ultBoom', rate: 0.6, fx: 'ring', pos: [0, 0, 0.05], color: BRASS, scale: 1.6, shake: 0.6 },
    { at: 52, fx: 'gears', pos: [0, 0, 0.3], scale: 1.4 },
    ...[110, 120, 130, 137, 144, 151, 156, 161, 166].map((at): Beat => ({ at, sfx: 'tick' })),
    ...cutsAndRise,
    { at: 352, sfx: 'tick' },
    { at: LAND, sfx: 'ultBoom' },
    { at: LAND, sfx: 'bell' },
    ...landings,
    { at: 400, fx: 'dust', pos: [D, 0, 0.1], scale: 1.4, sfx: 'fall' },
  ],
};
