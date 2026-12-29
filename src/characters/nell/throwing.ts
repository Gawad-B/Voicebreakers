/**
 * The throw: the rods hooked into both elbows from behind, the other made to take a bow, and a slipper in the small of
 * the back. Nobody is lifted.
 */
import { easeInCubic, easeOutCubic, easeOutExpo } from '../../core/math';
import { HOLD_DISTANCE, THROW_AT, THROW_TICKS } from '../../sim/constants';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { ThrowLook, VictimStep } from '../throwPoses';
import { FLOOR, NELL_STANCE as S, nellPose as P } from './stance';

/** Both rods out to the elbows, the hands closed on them. */
const hooking = P({ hip: [0, -0.04, 0.23], hipRot: [0.24, 0.05, 0], spine: [0.14, 0, 0], head: [-0.15, 0.1, -0.2], handL: [0.3, 1.06, 0.5],
  elbowL: [1, -0.6, -0.2], handR: [-0.3, 1.06, 0.5], elbowR: [-1, -0.6, -0.2], footR: [-0.16, FLOOR, 0.2], footRRot: [-0.2, 0],
  footL: [0.16, 0.14, -0.1], footLRot: [0.6, 0.6] });
// The puppeteer's side of a bow: hands down and forward with the elbows they hold.
const bowing = P({ hip: [0, -0.12, 0.2], hipRot: [0.4, 0.05, 0], spine: [0.26, 0, 0], head: [-0.5, 0.1, 0.1], handL: [0.3, 0.8, 0.56],
  handR: [-0.3, 0.8, 0.56] }, hooking);
// The slipper drawn back and then put where it is meant to go, her own weight hung back on the rods.
const drawn = P({ hip: [0.06, -0.12, 0.18], hipRot: [0.1, 0.05, 0.08], footR: [-0.1, 0.42, 0.0], footRRot: [-0.1, -0.2],
  footL: [0.14, FLOOR, -0.14] }, bowing);
const kick = P({ hip: [0.08, -0.14, -0.14], hipRot: [-0.34, 0.1, 0.08], spine: [-0.08, 0, 0], head: [0.05, 0.1, 0], footR: [-0.07, 0.66, 0.5],
  footRRot: [-0.15, -0.6], footL: [0.14, FLOOR, -0.12], handL: [0.36, 0.96, 0.46], handR: [-0.36, 0.96, 0.46] }, bowing);
const after = P({ hip: [0, -0.2, -0.04], hipRot: [0.1, 0.5, 0], head: [-0.25, -0.45, 0.2], handR: [-0.42, 0.9, 0.3], handL: [0.3, 1.18, 0],
  footR: [-0.12, 0.14, 0.3], footRRot: [0.1, 0.6], footL: [0.15, FLOOR, -0.24], footLRot: [1.0, 0] });

export const THROWING: Key[] = [key(0, hooking), key(7, hooking), key(13, bowing, easeOutCubic), key(17, drawn, easeOutCubic),
  key(THROW_AT, kick, easeInCubic), key(27, P({ footR: [-0.08, 0.6, 0.46] }, kick), easeOutExpo), key(33, after), key(THROW_TICKS, S)];

/** Their arms drawn back to where the rods have them. */
const ARMS = { handL: [0.3, 0.98, -0.1], elbowL: [0.4, 0, -1], handR: [-0.3, 0.98, -0.1], elbowR: [-0.4, 0, -1] } as const;
/** Turned far enough for their back to be to her, and no further: a broken throw turns them back in a few ticks. */
const ROUND = 2.6;
/** Turned round at `near` metres from Nell, bent `bow` forward. */
function held(t: number, near: number, yaw: number, bow: number): VictimStep {
  return {
    t, at: [0, 0, near - HOLD_DISTANCE], yaw,
    pose: { ...ARMS, hip: [0, -0.1 - 0.02 * bow, -0.14 * bow], hipRot: [0.5 * bow - 0.06, 0, 0], spine: [0.34 * bow - 0.08, 0, 0],
      head: [0.2 - 0.5 * bow, 0, 0], footL: [0.17, 0.09, 0], footR: [-0.15, 0.09, -0.06] },
  };
}

export const ELBOWS: ThrowLook = {
  grips: [{ side: 'L', bone: 'foreArmL', off: [0, 0, 0], until: 17 }, { side: 'R', bone: 'foreArmR', off: [0, 0, 0], until: 17 }],
  // Their arms are held behind them: there is nothing for their hands to take.
  clutch: [],
  victim: [
    held(0, HOLD_DISTANCE, 0, 0),
    held(4, 0.83, ROUND, 0),
    held(8, 0.72, ROUND, 0.05),
    held(13, 0.69, ROUND, 0.7),
    held(17, 0.69, ROUND, 0.75),
    { t: THROW_AT, at: [0, 0.06, 0.24], yaw: ROUND, pose: { ...ARMS, hipRot: [-0.1, 0, 0], spine: [-0.34, 0, 0], head: [-0.4, 0, 0],
      footL: [0.18, 0.2, -0.3], footR: [-0.15, 0.3, -0.4], footLRot: [0.3, 0.8], footRRot: [-0.3, 0.8] } },
  ],
};
