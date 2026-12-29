/**
 * The throw: the umbrella goes behind their knees and the flat hand to their chest. They sit down on it, and are tipped
 * off it to the floor behind.
 */
import { easeInCubic, easeInOutCubic, easeOutCubic } from '../../core/math';
import { THROW_AT, THROW_TICKS } from '../../sim/constants';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import { CAUGHT } from '../throwPoses';
import type { ThrowLook } from '../throwPoses';
import { hold, lean, SABLE_STANCE as S, sablePose as P, LOOSE } from './stance';

const FLAT = { fingerL: [0, 0.45, 0.9], thumbL: [-1, 0, 0], curlL: [0.05, 0, 0.1], elbowL: [1, -0.6, 0] };
const FEET = { footR: [-0.16, 0.085, 0.52], footRRot: [0, 0], footL: [0.19, 0.085, -0.16], footLRot: [1.0, 0] };
/** The shaft lies across behind their knees, the point past the far one. */
const ACROSS = [0.97, 0, 0.24] as const;

const taken = P({ hip: [0, -0.34, 0.34], ...lean(0.42, -0.1), ...hold([-0.33, 0.66, 0.84], ACROSS), handL: [0.1, 1.2, 0.84], ...FLAT, ...FEET,
  look: [0.05, 0, 0] });
// Pressed back at the chest while the shaft holds the knees.
const seated = P({ hip: [0, -0.4, 0.34], ...lean(0.46, -0.3), ...hold([-0.32, 0.55, 0.8], ACROSS), handL: [0.08, 1.02, 0.9], look: [0.15, 0, 0] },
  taken);
// The knees lifted away: over they go.
const tipped = P({ hip: [0, -0.2, 0.3], ...lean(0.1, -0.2), ...hold([-0.3, 0.98, 0.78], [0.88, 0.42, 0.22]), handL: [0.14, 0.84, 0.82],
  look: [0.4, 0, 0] }, taken);
const watched = P({ hip: [0, -0.04, 0.12], ...lean(0.02, 0.8), ...hold([-0.14, 0.95, 0.52], [0, -0.82, 0.57]), ...LOOSE,
  footR: [-0.08, 0.085, 0.34], footL: [0.09, 0.085, -0.18], look: [0.35, 0, 0] });

export const THROWING: Key[] = [key(0, taken), key(8, taken), key(16, seated, easeInOutCubic), key(THROW_AT, tipped, easeInCubic),
  key(30, watched, easeOutCubic), key(34, watched), key(THROW_TICKS, S)];

export const SEAT: ThrowLook = {
  grips: [{ side: 'L', bone: 'spine3', off: [0.04, -0.06, 0.13], until: 18 }, { side: 'R', bone: 'shinL', off: [-0.2, 0.02, -0.09], until: 19 }],
  // Both of theirs go to the wrist that presses them back.
  clutch: [{ side: 'L', bone: 'handL', off: [-0.01, 0.02, 0], until: 16 }, { side: 'R', bone: 'handL', off: [0.01, 0, 0], until: 16 }],
  victim: [
    ...CAUGHT,
    { t: 10, at: [0, 0, 0], yaw: 0, pose: { hip: [0, -0.12, -0.02], hipRot: [-0.08, 0, 0], spine: [-0.08, 0, 0], head: [-0.2, 0, 0],
      footL: [0.17, 0.09, 0.14], footR: [-0.15, 0.09, 0.08], footLRot: [0.3, 0], footRRot: [-0.3, 0] } },
    { t: 16, at: [0, 0, 0.04], yaw: 0, pose: { hip: [0, -0.34, -0.1], hipRot: [-0.2, 0, 0], spine: [-0.06, 0, 0], head: [0.1, 0, 0],
      footL: [0.18, 0.13, 0.24], footR: [-0.16, 0.2, 0.28], footLRot: [0.3, 0.4], footRRot: [-0.3, 0.4] } },
    { t: 19, at: [0, 0.08, 0.14], yaw: 0, pose: { hip: [0, -0.3, -0.12], hipRot: [-0.75, 0, 0], spine: [-0.12, 0, 0], head: [0.2, 0, 0],
      footL: [0.19, 0.5, 0.4], footR: [-0.16, 0.56, 0.36], footLRot: [0.2, 0.6], footRRot: [-0.2, 0.6], kneeL: [0, 1, 0.3], kneeR: [0, 1, 0.3] } },
    { t: THROW_AT, at: [0, 0.14, 0.3], yaw: 0, pose: { hip: [0, -0.28, -0.1], hipRot: [-1.4, 0, 0], spine: [-0.12, 0, 0], head: [0.3, 0, 0],
      footL: [0.2, 0.86, 0.36], footR: [-0.17, 0.94, 0.28], footLRot: [0.2, 0.6], footRRot: [-0.2, 0.6], kneeL: [0, 1, 0.3], kneeR: [0, 1, 0.3] } },
  ],
};
