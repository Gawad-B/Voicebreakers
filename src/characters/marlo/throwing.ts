/** The throw: collar and belt, one heave over the hip, and straight down like a coil of wet rope. Short and ugly. */
import { easeInCubic, easeOutCubic } from '../../core/math';
import { THROW_AT, THROW_TICKS } from '../../sim/constants';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import { CAUGHT } from '../throwPoses';
import type { ThrowLook } from '../throwPoses';
import { FIST, FLOOR, MARLO_STANCE as S, marloPose as P } from './stance';

const seized = P({ hip: [0, -0.2, 0.06], hipRot: [0.24, -0.05, 0], spine: [0.16, 0, 0], head: [-0.15, 0.05, 0], handL: [0.14, 1.36, 0.7],
  elbowL: [1, -0.7, 0], handR: [-0.14, 0.98, 0.7], elbowR: [-1, -0.5, -0.2], fingerL: [0, 0.2, 1], fingerR: [0, 0.2, 1], thumbL: [0, 1, 0],
  thumbR: [0, 1, 0], curlL: FIST, curlR: FIST, footL: [0.26, FLOOR, 0.42], footR: [-0.24, FLOOR, -0.06] });
/** Hands that go where the forearms do, once the body turns under them. */
const FREE = { fingerL: [0, 0, 0], thumbL: [0, 0, 0], fingerR: [0, 0, 0], thumbR: [0, 0, 0] };
// The hip goes in under them.
const loaded = P({ hip: [-0.02, -0.36, 0.22], hipRot: [0.18, -0.5, 0], spine: [0.08, -0.3, 0], head: [0.05, 0.7, 0], footL: [0.3, FLOOR, 0.36],
  footR: [-0.32, FLOOR, -0.18], footRRot: [-1.0, 0], ...FREE }, seized);
const lifted = P({ hip: [-0.14, -0.16, 0.14], hipRot: [0.02, -0.75, 0.12], spine: [-0.12, -0.45, 0.14], head: [0, 1.0, 0], handL: [-0.2, 1.5, 0.5],
  handR: [-0.55, 1.15, 0.2] }, loaded);
const down = P({ hip: [-0.1, -0.42, 0.1], hipRot: [0.6, -0.7, 0], spine: [0.4, -0.35, 0], head: [-0.3, 0.8, 0], handL: [-0.38, 0.6, 0.45],
  handR: [-0.66, 0.5, 0.18], footL: [0.32, FLOOR, 0.34], footR: [-0.36, FLOOR, -0.2], footRRot: [-1.1, 0], ...FREE }, seized);
const spent = P({ hip: [-0.08, -0.34, 0.08], hipRot: [0.45, -0.6, 0], spine: [0.25, -0.25, 0], head: [-0.1, 0.7, 0], handL: [-0.2, 0.78, 0.5],
  handR: [-0.54, 0.8, 0.26], curlL: [0.4, 0.3, 0.3], curlR: [0.4, 0.3, 0.3] }, down);

export const THROWING: Key[] = [key(0, seized), key(7, seized), key(11, loaded, easeOutCubic), key(16, lifted), key(THROW_AT, down, easeInCubic),
  key(28, spent, easeOutCubic), key(31, spent), key(THROW_TICKS, S)];

export const COLLAR_AND_BELT: ThrowLook = {
  grips: [{ side: 'L', bone: 'spine3', off: [0.08, 0.1, 0.14], until: 21 }, { side: 'R', bone: 'hips', off: [-0.1, 0.05, 0.14], until: 20 }],
  clutch: [{ side: 'L', bone: 'handR', off: [0, 0.03, 0], until: 16 }, { side: 'R', bone: 'handL', off: [0, 0.03, 0], until: 16 }],
  victim: [
    ...CAUGHT,
    { t: 11, at: [0, 0.06, -0.14], yaw: 0, pose: { hipRot: [0.2, 0, 0], spine: [0.1, 0, 0], head: [-0.35, 0, 0], footL: [0.17, 0.18, -0.16],
      footR: [-0.15, 0.22, -0.22], footLRot: [0.3, 0.9], footRRot: [-0.3, 0.9] } },
    { t: 16, at: [-0.28, 0.16, -0.28], yaw: -0.6, pose: { hipRot: [-0.25, 0, 0.95], spine: [-0.1, 0, 0.2], head: [-0.2, 0, 0.2],
      footL: [0.6, 0.6, 0.05], footR: [0.36, 0.4, -0.12], footLRot: [0, 0.8], footRRot: [0, 0.8] } },
    { t: 19, at: [-0.4, 0.04, -0.34], yaw: -0.8, pose: { hip: [0, -0.2, 0], hipRot: [-0.5, 0, 1.3], spine: [-0.1, 0, 0.2], head: [-0.1, 0, 0.3],
      footL: [0.72, 0.7, 0.15], footR: [0.6, 0.45, -0.1], footLRot: [0, 0.8], footRRot: [0, 0.8], kneeL: [0, 1, 0.3], kneeR: [0, 0.4, 1] } },
    { t: THROW_AT, at: [-0.52, 0, -0.24], yaw: -0.7, pose: { hip: [0, -0.62, 0], hipRot: [-1.3, 0, 0.5], spine: [0.2, 0, 0.1], head: [0.3, 0, 0.2],
      footL: [0.5, 0.36, 0.5], footR: [0.18, 0.22, 0.45], footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0, 1, 0], kneeR: [0, 1, 0] } },
  ],
};
