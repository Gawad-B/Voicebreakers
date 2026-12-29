/** Maguma: the boiler closes, the pistons keep time and one uppercut blows the roof off. */
import { jump, place, pose, VICTIM_AT as D } from './build';
import type { Beat, PoseSpan, Timeline } from './types';

const PUNCHES_FROM = 130;
const PUNCHES_TO = 300;
const LAND = 360;
const HEAT = 0xff9a3c;
/** Where she plants her feet, a step short of the victim. */
const REACH = D - 1;

const punchPoses: PoseSpan[] = [];
const punchVictim: PoseSpan[] = [];
for (let at = PUNCHES_FROM; at < PUNCHES_TO; at += 20) {
  const to = Math.min(PUNCHES_TO, at + 20);
  punchPoses.push(pose(at, to, 'strike', 0, (to - at) / 20));
  punchVictim.push(pose(at, to, 'victim', 0.08, 0.08 + 0.9 * ((to - at) / 20)));
}

const punches: Beat[] = [];
for (let at = PUNCHES_FROM, k = 0; at < PUNCHES_TO; at += 10, k++) {
  const heavy = k % 4 === 3;
  const height = 1 + (k % 3) * 0.2;
  punches.push(
    { at, sfx: 'clash', fx: heavy ? 'impactHeavy' : 'impactLight', pos: [D - 0.35, ((k % 2) - 0.5) * 0.3, height], dir: [1, 0, 0.1], shake: heavy ? 0.7 : 0.25 },
    { at, fx: 'spark', pos: [D - 0.35, 0, height], dir: [1, (k % 2) - 0.5, 0.3] },
  );
}

/** Steam from the boiler on her back. */
const boiler = (from: number, to: number, every: number, f: number): Beat[] => {
  const out: Beat[] = [];
  for (let at = from; at < to; at += every) out.push({ at, fx: 'steam', pos: [f - 0.4, 0, 1.25], scale: 0.7 });
  return out;
};

const rising: Beat[] = [];
for (let at = 308; at < 354; at += 8) {
  rising.push({ at, fx: 'ember', pos: [REACH, 0.4, 0.4] }, { at, fx: 'steam', pos: [REACH - 0.3, -0.3, 0.2], scale: 0.8 });
}

export const STEAM: Timeline = {
  duration: 420,
  cutIn: true,
  mood: 'boiler',
  blend: [{ at: 50, value: 0 }, { at: 108, value: 1 }, { at: 368, value: 1 }, { at: 400, value: 0 }],
  glow: [{ at: 0, value: 0.2 }, { at: 50, value: 0.5 }, { at: 60, value: 1 }, { at: 396, value: 1 }, { at: 419, value: 0 }],
  shots: [
    { from: 0, to: 50, eye: [1.9, 0.4, 1.38], eyeEnd: [1.35, 0.25, 1.36], look: [0, 0, 1.26], fov: 36 },
    { from: 50, to: 110, eye: [3.6, 1.1, 0.55], look: [0, 0, 1.15], fov: 55 },
    { from: 110, to: PUNCHES_FROM, eye: [0.5, 4.2, 1], eyeEnd: [REACH, 4.2, 1], look: [0.5, 0, 1], lookEnd: [REACH, 0, 1], fov: 48 },
    { from: PUNCHES_FROM, to: 180, eye: [5.5, 2.5, 1.2], look: [5.5, 0, 1.05], fov: 42 },
    { from: 180, to: 230, eye: [7.6, 0.8, 0.9], look: [REACH, 0, 1.15], fov: 48 },
    { from: 230, to: PUNCHES_TO, eye: [0, 0, 1.6], look: [5.5, 0, 1], fov: 46, orbit: { radius: 4.8, from: 1, to: 2.4 } },
    { from: PUNCHES_TO, to: LAND, eye: [5.9, 1.5, 0.55], eyeEnd: [5.7, 1.25, 0.52], look: [REACH, 0.3, 0.75], fov: 45, roll: 0.12, rollEnd: 0.2 },
    { from: LAND, to: 396, eye: [3, 2.8, 0.6], look: [D, 0, 1.3], lookEnd: [D, 0, 6], fov: 55, fovEnd: 64 },
    { from: 396, to: 420, eye: [-2.8, 1.1, 0.65], eyeEnd: [-2.5, 1, 0.65], look: [0.8, -0.1, 1.15], fov: 46 },
  ],
  attacker: [
    pose(0, 24, 'sign', 0, 1),
    pose(24, 50, 'charge', 0, 1),
    pose(50, 110, 'release', 0, 1),
    pose(110, PUNCHES_FROM, 'strike', 0.1),
    ...punchPoses,
    pose(PUNCHES_TO, LAND, 'finish', 0, 0.35),
    pose(LAND, 370, 'finish', 0.35, 1),
    pose(370, 396, 'finish', 1),
    pose(396, 420, 'aftermath', 0.4, 1),
  ],
  victim: [
    pose(0, PUNCHES_FROM, 'victim', 0),
    ...punchVictim,
    pose(PUNCHES_TO, LAND, 'victim', 0.3),
    pose(LAND, 384, 'victimAir', 0, 1),
    pose(384, 400, 'fall'),
    pose(400, 420, 'down'),
  ],
  attackerPath: [
    place(0, 0, 0, 0, 0),
    place(110, 0, 0, 0, 0),
    place(PUNCHES_FROM, REACH, 0, 0, 0),
    jump(396, 0, 0, 0, Math.PI),
    place(405, 0, 0, 0, Math.PI),
    place(418, 0, 0, 0, 0),
  ],
  victimPath: [
    place(0, D, 0, 0, Math.PI),
    place(LAND, D, 0, 0, Math.PI),
    place(368, D, 0, 4.5, Math.PI),
    place(378, D, 0, 7, Math.PI),
    place(384, D, 0, 6.6, Math.PI),
    place(400, D, 0, 0, Math.PI),
  ],
  beats: [
    { at: 2, sfx: 'steamCharge' },
    ...boiler(4, 50, 10, 0),
    { at: 50, sfx: 'ultBoom', rate: 0.6, fx: 'ring', pos: [0, 0, 0.05], color: HEAT, scale: 1.6, shake: 0.6 },
    { at: 52, fx: 'steam', pos: [0, -0.9, 0.2], scale: 1.6 },
    { at: 52, fx: 'steam', pos: [0, 0.9, 0.2], scale: 1.6 },
    { at: 110, sfx: 'dash', fx: 'dust', pos: [0, 0, 0.1], scale: 1.4 },
    ...[113, 117, 121, 125, 129].map((at): Beat => ({ at, fx: 'steam', pos: [((at - 110) / 20) * REACH - 0.5, 0, 0.9], scale: 0.8 })),
    ...punches,
    { at: LAND - 70, sfx: 'ultRise' },
    { at: PUNCHES_TO, sfx: 'overheat' },
    ...rising,
    { at: LAND, sfx: 'ultBoom' },
    { at: LAND, sfx: 'whistle' },
    { at: LAND, fx: 'impactHeavy', pos: [D - 0.3, 0, 1.3], dir: [0.3, 0, 1], scale: 2.4, sfx: 'hitLaunch', shake: 1 },
    { at: LAND, fx: 'ring', pos: [D, 0, 0.05], color: HEAT, scale: 2.2 },
    { at: LAND + 2, fx: 'steam', pos: [D, 0, 0.2], scale: 2.2 },
    { at: LAND + 4, fx: 'spark', pos: [D, 0, 2.5], dir: [0, 0, 1], scale: 1.8, shake: 1 },
    { at: 400, fx: 'dust', pos: [D, 0, 0.1], scale: 1.8, sfx: 'bounce', shake: 0.5 },
  ],
};
