/** The throw: their arm hooked in full run, a turn round them as round a post, and let go when they face away. */
import { easeInOutCubic, easeOutCubic } from '../../core/math';
import { THROW_AT, THROW_TICKS } from '../../sim/constants';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { ThrowLook, VictimStep } from '../throwPoses';
import { HOLD_L, placed, POINT_L, TAVI_STANCE as S, taviPose as P } from './stance';

const hooked = P({ ...HOLD_L, hip: [0, -0.1, 0.46], hipRot: [0.2, 0.4, 0], spine: [0.15, 0, 0], head: [-0.45, -0.2, 0],
  handR: [-0.2, 1.14, 0.78], elbowR: [-1, -0.2, 0], fingerR: [0.8, 0, 0.6], thumbR: [0, 1, 0], curlR: [0.7, 0.6, 0.4],
  handL: [0.3, 0.9, -0.05], elbowL: [1, 0, -0.8], footL: [0.13, 0.092, 0.66], footR: [-0.13, 0.17, 0.14], footRRot: [0, 0.9] });
// Running past their side, leaned into the turn on the arm.
const passing = P({ hip: [0, -0.3, 0.06], hipRot: [0.4, 0, -0.22], spine: [0.15, 0.2, -0.1], handL: [0.36, 0.95, -0.2],
  footL: [0.12, 0.092, 0.34], footR: [-0.12, 0.34, -0.3], footRRot: [0, 1.2] }, hooked);
const swinging = P({ hip: [0, -0.34, 0], hipRot: [0.2, 0, -0.32], spine: [0.1, 0.25, -0.12], handL: [0.5, 1.02, -0.1],
  footL: [0.2, 0.092, 0.2], footLRot: [0.3, -0.3], footR: [-0.14, 0.092, -0.26], footRRot: [-0.4, -0.3] }, hooked);
// Stopped dead, the other arm already sending them on their way.
const sent = P({ ...POINT_L, hip: [0, -0.18, -0.04], hipRot: [-0.1, -0.5, 0], spine: [0, -0.2, 0], head: [-0.05, -0.55, 0],
  handL: [0.18, 1.28, 0.6], elbowL: [1, -0.6, 0], fingerL: [-0.1, 0, 1], handR: [-0.26, 0.9, -0.2], elbowR: [-1, 0, -0.6],
  fingerR: [0, -1, -0.2], footL: [0.15, 0.092, 0.24], footLRot: [-0.2, -0.3], footR: [-0.15, 0.092, -0.2], footRRot: [-0.8, 0] });

export const THROWING: Key[] = [
  key(0, hooked), key(6, hooked),
  key(10, placed(passing, -0.34, 0.06, 0.4), easeInOutCubic),
  key(15, placed(swinging, -0.56, 0.32, 1.1)),
  key(THROW_AT, placed(sent, -0.5, 0.42, 1.4), easeOutCubic),
  key(29, placed(sent, -0.4, 0.32, 1.1)),
  key(34, placed(passing, -0.2, 0.2, 0.2), easeInOutCubic),
  key(THROW_TICKS, S, easeOutCubic),
];

/** The arm hooked, and the other one snatching after whoever has it. */
const ARMS = { handL: [0.16, 1.12, 0.46], elbowL: [1, -0.6, 0], fingerL: [0, 0, 1], handR: [-0.1, 1.16, 0.4], elbowR: [-1, -0.7, 0] } as const;

/** Turned on the spot by `yaw`, leaning `lean` out of the turn, the feet hopping to keep up. */
function held(t: number, yaw: number, lean: number, kick: number): VictimStep {
  return {
    t, at: [0, kick * 0.2, 0], yaw,
    pose: { ...ARMS, hipRot: [lean * 0.5, 0, lean], spine: [lean * 0.3, 0, lean * 0.3], head: [-0.15, 0, -lean * 0.5],
      footL: [0.18, 0.09 + kick, 0.06], footR: [-0.16, 0.09, -0.1], footLRot: [0.3, kick * 3], footRRot: [-0.3, 0] },
  };
}

export const HOOK: ThrowLook = {
  grips: [{ side: 'R', bone: 'foreArmL', off: [0, 0, 0], until: 12 }],
  clutch: [{ side: 'R', bone: 'handR', off: [0, 0, 0], until: 14 }],
  victim: [
    held(0, 0, 0, 0),
    held(6, 0, 0.04, 0.02),
    held(10, -0.55, 0.12, 0.14),
    held(15, -1.5, 0.22, 0.02),
    held(18, -2.3, 0.18, 0.12),
    held(THROW_AT, -3, 0.1, 0.08),
  ],
};
