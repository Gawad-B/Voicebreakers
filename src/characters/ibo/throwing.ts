/** The throw: both arms round them, up off the floor to his chest, half a turn, and planted like a sapling. */
import { easeInCubic, easeOutCubic } from '../../core/math';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import { THROW_AT, THROW_TICKS } from '../../sim/constants';
import type { ThrowLook } from '../throwPoses';
import { IBO_STANCE as S, iboPose as P } from './stance';

/** How far round he has turned when he puts them down, radians to his right. */
const ROUND = -1.15;

// The hands themselves are put where they hold; these give the body and the elbows.
const clasp = P({ hip: [0, -0.3, 0.2], hipRot: [0.24, 0, 0], spine: [0.18, 0, 0], head: [-0.3, -0.5, 0],
  handL: [0.3, 1.1, 0.95], elbowL: [1, -0.1, -0.2], handR: [-0.3, 1.1, 0.95], elbowR: [-1, -0.1, -0.2],
  fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0], thumbR: [0, 0, 0], curlL: [0.7, 0.6, 0.4], curlR: [0.7, 0.6, 0.4],
  footL: [0.34, 0.1, 0.34], footR: [-0.34, 0.1, -0.14] });
const load = P({ hip: [0, -0.42, 0.14], hipRot: [0.18, 0, 0], spine: [0.06, 0, 0], head: [-0.45, -0.55, 0] }, clasp);
const aloft = P({ hip: [0, -0.1, 0.08], hipRot: [-0.06, 0, 0], spine: [-0.1, 0, 0], head: [-0.25, -0.65, 0],
  handL: [0.3, 1.5, 0.7], handR: [-0.3, 1.5, 0.7] }, clasp);
// He turns with his feet and hips: the hands hold places of the other, which a spin of the whole pose would leave.
const turning = P({ hip: [-0.04, -0.14, 0.02], hipRot: [-0.04, ROUND * 0.45, 0], spine: [-0.08, ROUND * 0.2, 0], head: [-0.2, -0.45, 0],
  handL: [-0.15, 1.45, 0.75], handR: [-0.68, 1.45, 0.25], footL: [0.1, 0.2, 0.42], footLRot: [-0.2, 0], footR: [-0.36, 0.1, -0.12], footRRot: [-0.9, 0] }, aloft);
const down = P({ hip: [-0.06, -0.33, 0.1], hipRot: [0.2, ROUND * 0.6, 0], spine: [0.54, ROUND * 0.35, 0], head: [-0.55, -0.3, 0],
  elbowL: [1, 0.3, 0], elbowR: [-1, 0.3, 0],
  handL: [-0.25, 0.9, 0.85], handR: [-0.85, 0.9, 0.25], footL: [0.02, 0.1, 0.5], footLRot: [-0.6, 0], footR: [-0.42, 0.1, -0.1], footRRot: [-1.4, 0] }, clasp);
const patted = P({ hip: [-0.06, -0.31, 0.08], handL: [-0.22, 0.72, 0.72], handR: [-0.78, 0.72, 0.18], fingerL: [-0.2, -0.6, 0.8],
  fingerR: [0.2, -0.6, 0.8], curlL: [0.2, 0.1, 0.2], curlR: [0.2, 0.1, 0.2] }, down);

export const THROWING: Key[] = [key(0, clasp), key(6, clasp), key(9, load, easeOutCubic), key(14, aloft), key(17, turning),
  key(THROW_AT, down, easeInCubic), key(27, patted, easeOutCubic), key(31, patted), key(THROW_TICKS, S)];

/** Hanging in his arms, feet well off the floor. */
const hang = (kick: number): Record<string, readonly number[]> => ({
  hipRot: [-0.1, 0, 0], spine: [-0.14, 0, 0], head: [-0.3, 0, 0.1], footL: [0.18, 0.1 + kick, 0.02], footR: [-0.16, 0.2 - kick, -0.06],
  footLRot: [0.3, 0.9], footRRot: [-0.3, 0.9],
});
/** Where they are while he has turned `spin` and holds them `near` from his middle, `up` off the floor. */
const held = (t: number, spin: number, near: number, up: number, kick: number) => ({
  t, at: [Math.sin(spin) * near, up, Math.cos(spin) * near - 0.9] as const, yaw: spin, pose: hang(kick),
});

export const PLANTING: ThrowLook = {
  grips: [{ side: 'L', bone: 'spine1', off: [0.22, 0.08, 0.02], until: 23 }, { side: 'R', bone: 'spine1', off: [-0.18, 0.08, 0.045], until: 23 }],
  clutch: [{ side: 'L', bone: 'handR', off: [0, 0, 0], until: 16 }, { side: 'R', bone: 'handL', off: [0, 0, 0], until: 16 }],
  victim: [
    held(0, 0, 0.9, 0, 0),
    held(4, 0, 0.86, 0.03, 0),
    held(9, 0, 0.66, 0.06, 0.05),
    held(14, 0, 0.58, 0.36, 0.14),
    held(17, ROUND * 0.6, 0.56, 0.4, -0.02),
    held(THROW_AT, ROUND, 0.72, 0.03, 0.04),
  ],
};
