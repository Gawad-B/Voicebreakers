/**
 * The reach for a throw and the throw itself. The thrower's look says how the one held is moved and what the hands take
 * hold of, so that two bodies make one picture; a fighter without a look of its own gets the plain one.
 */
import type { BoneName } from '../core/contracts';
import { THROW_AT, THROW_TICKS } from '../sim/constants';
import { key, makePose } from './poseParams';
import type { Key, PoseSpec } from './poseParams';

/** The held one at one tick of the thrower's. */
export interface VictimStep {
  t: number;
  /** Metres from their simulated place, in the thrower's directions: to the thrower's left, up, away from them. */
  at: readonly [number, number, number];
  /** Turned this far from facing the thrower. */
  yaw: number;
  /** Laid over their open-handed stance. */
  pose: PoseSpec;
}

export interface Grip {
  side: 'L' | 'R';
  /** What is taken hold of on the other. */
  bone: BoneName;
  /** From that bone, in the holder's directions: to the left, up, back toward the holder. */
  off: readonly [number, number, number];
  /** The tick at which the hand begins to let go. */
  until: number;
}

export interface ThrowLook {
  victim: readonly VictimStep[];
  /** What the thrower's hands hold. */
  grips: readonly Grip[];
  /** What the held one's hands hold on to. */
  clutch: readonly Grip[];
}

/** Caught: up on the toes, head back, kicking a little. Both looks start with it. */
export const CAUGHT: readonly VictimStep[] = [
  { t: 0, at: [0, 0, 0], yaw: 0, pose: { hip: [0, 0, -0.02], hipRot: [-0.06, 0, 0], spine: [-0.1, 0, 0], head: [-0.25, 0, 0],
    footL: [0.17, 0.09, 0.05], footR: [-0.15, 0.09, -0.12], footLRot: [0.3, 0], footRRot: [-0.3, 0] } },
  { t: 3, at: [0, 0.04, -0.03], yaw: 0, pose: { hip: [0.02, 0.04, -0.04], hipRot: [-0.1, 0.12, 0.05], spine: [-0.18, 0.1, 0], head: [-0.4, -0.15, 0.1],
    footL: [0.18, 0.18, 0.04], footR: [-0.14, 0.14, -0.14], footLRot: [0.3, 0.8], footRRot: [-0.3, 0.8] } },
  { t: 7, at: [0, 0.07, -0.05], yaw: 0, pose: { hip: [-0.03, 0.04, -0.05], hipRot: [-0.12, -0.15, -0.06], spine: [-0.2, -0.12, 0], head: [-0.3, 0.2, -0.1],
    footL: [0.16, 0.14, -0.14], footR: [-0.17, 0.22, 0.1], footLRot: [0.3, 0.8], footRRot: [-0.3, 0.8] } },
];

const CLUTCH: readonly Grip[] = [
  { side: 'L', bone: 'handR', off: [0, 0.02, 0], until: 16 }, { side: 'R', bone: 'handL', off: [0, 0.02, 0], until: 16 },
];

/** Both hands take the front of the other; pulled in, lifted and thrown forward. */
export const PLAIN_THROW: ThrowLook = {
  grips: [{ side: 'L', bone: 'spine3', off: [0.11, -0.04, 0.14], until: 20 }, { side: 'R', bone: 'spine3', off: [-0.11, -0.04, 0.14], until: 20 }],
  clutch: CLUTCH,
  victim: [
    ...CAUGHT,
    { t: 14, at: [-0.1, 0.14, -0.08], yaw: -0.4, pose: { hipRot: [-0.4, 0, 0.35], spine: [-0.15, 0, 0.1], head: [-0.2, 0, 0.2],
      footL: [0.2, 0.3, 0.3], footR: [-0.14, 0.2, -0.1], footLRot: [0, 0.8], footRRot: [0, 0.8] } },
    { t: THROW_AT, at: [-0.1, 0.34, 0.14], yaw: -0.5, pose: { hipRot: [-0.9, 0, 0.3], spine: [-0.3, 0, 0], head: [-0.3, 0, 0],
      footL: [0.2, 0.6, 0.5], footR: [-0.14, 0.45, 0.35], footLRot: [0, 0.8], footRRot: [0, 0.8], kneeL: [0, 1, 0.4], kneeR: [0, 1, 0.4] } },
  ],
};

/** The stumble of a reach that found nothing, over the stance: weight too far forward, then slowly back. */
export function grabKeys(stance: Float32Array, reach: Float32Array, stumble: Float32Array): Key[] {
  const wind = makePose(stance, { hip: [0, stance[1]! - 0.08, stance[2]! - 0.1] });
  const teeter = makePose(stumble, { hip: [0, stumble[1]! + 0.1, stumble[2]! - 0.14], head: [0.1, 0, 0] });
  return [key(0, stance), key(3, wind), key(6, reach), key(9, reach), key(15, stumble), key(23, teeter), key(34, stance)];
}

/** The shared body of a throw for a fighter who has not authored one. */
export function plainThrowKeys(stance: Float32Array): Key[] {
  const grip = makePose(stance, { hip: [0, -0.16, 0.14], spine: [0.2, 0, 0], handL: [0.14, 1.18, 0.66], handR: [-0.14, 1.18, 0.66],
    footL: [0.2, 0.09, 0.2], footR: [-0.2, 0.09, -0.2] });
  const load = makePose(grip, { hip: [-0.06, -0.3, 0], hipRot: [0.2, -0.5, 0], spine: [0.15, -0.4, 0], head: [-0.2, 0.6, 0] });
  const fling = makePose(grip, { hip: [0, -0.2, 0.2], hipRot: [0.35, 0.3, 0], spine: [0.3, 0.3, 0], handL: [0.3, 0.8, 0.7], handR: [-0.1, 0.9, 0.8] });
  return [key(0, grip), key(9, grip), key(17, load), key(THROW_AT, fling), key(28, fling), key(THROW_TICKS, stance)];
}
