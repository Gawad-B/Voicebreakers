/** The throw: the other taken by one wrist, run round, turned off their feet on the pull and let go. Nobody is lifted. */
import { easeInCubic, easeOutCubic } from '../../core/math';
import { HOLD_DISTANCE, THROW_AT, THROW_TICKS } from '../../sim/constants';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { ThrowLook, VictimStep } from '../throwPoses';
import { OPEN_L, QUILL_STANCE as S, quillPose as P } from './stance';

/** Quill stands this far round from the other, the glove side toward them, radians. */
const SIDE_ON = 1.0;

/** Quill while the other is at `bearing` (radians, to Quill's left of ahead): turned after them, the glove arm to them. */
const facing = (bearing: number, spec: Parameters<typeof P>[0]): Float32Array => P({ ...OPEN_L, hipRot: [0.02, bearing + SIDE_ON, 0],
  spine: [0, 0.12, 0], head: [-0.1, -1.05, 0], handR: [Math.sin(bearing) * 0.4, 1.12, Math.cos(bearing) * 0.4],
  elbowR: [-Math.cos(bearing + 0.6), -0.7, Math.sin(bearing + 0.6)], curlR: [0.65, 0.85, 0.7], fingerR: [0, 0, 0], thumbR: [0, 0, 0],
  handL: [-Math.sin(bearing) * 0.55, 1.2, -Math.cos(bearing) * 0.55], elbowL: [1, -0.4, -0.3], fingerL: [0, 0, 0], ...spec });

const caught = facing(0, { hip: [0, -0.1, 0.1], footR: [-0.08, 0.085, 0.36], footRRot: [0.1, 0], footL: [0.09, 0.085, -0.16],
  footLRot: [1.2, 0] });
// Round them on the outside, two quick steps on the balls of the feet.
const running = facing(-0.55, { hip: [-0.08, -0.12, 0.14], hipRot: [0.2, -0.55 + SIDE_ON, 0.08], handR: [-0.34, 1.14, 0.5], footR: [-0.3, 0.09, 0.34],
  footRRot: [-0.6, 0.3], footL: [0.02, 0.28, 0.06], footLRot: [0.6, 0.9] });
const round = facing(-1.2, { hip: [-0.1, -0.17, 0.04], footR: [-0.34, 0.085, 0.02], footRRot: [-1.2, 0], footL: [-0.06, 0.09, 0.3],
  footLRot: [0.1, 0.2] });
// The pull: weight hung back off the line and the whole of them turning.
const hauling = facing(0, { hip: [0.02, -0.2, -0.04], hipRot: [-0.22, SIDE_ON, -0.05], footR: [-0.16, 0.085, 0.22], footRRot: [-0.2, 0],
  footL: [0.18, 0.09, -0.3], footLRot: [1.3, 0], handL: [0.3, 1.3, -0.4] });
const loosed = facing(1.0, { hip: [0.06, -0.1, 0.02], hipRot: [-0.16, 1.0 + SIDE_ON, 0], spine: [-0.1, 0.2, 0], footR: [0.02, 0.2, -0.22],
  footRRot: [1.2, 0.9], footL: [0.12, 0.085, 0.14], footLRot: [2.0, 0], handR: [0.5, 1.34, 0.22], handL: [-0.3, 0.9, -0.36] });
const after = facing(0.45, { hip: [0.02, -0.08, -0.02], handR: [-0.02, 1.2, 0.42], curlR: [0.3, 0.2, 0.2], footR: [-0.1, 0.11, 0.24],
  footRRot: [0.3, 0.6], footL: [0.09, 0.085, -0.18], footLRot: [1.5, 0] });

export const THROWING: Key[] = [key(0, caught), key(6, caught), key(9, running, easeOutCubic), key(12, round), key(17, hauling),
  key(THROW_AT, loosed, easeInCubic), key(29, after, easeOutCubic), key(32, after), key(THROW_TICKS, S)];

/** The arm Quill has, held out toward them, and the other one snatching at the glove. */
const ARMS = { handL: [0.08, 1.14, 0.52], elbowL: [1, -0.6, 0], fingerL: [0, 0, 1], handR: [-0.02, 1.1, 0.4], elbowR: [-1, -0.7, 0] } as const;
/** Where they are at `bearing` round Quill, `near` from them and `up` off the floor, tipped away by `lean`. */
function held(t: number, bearing: number, near: number, up: number, lean: number, kick: number): VictimStep {
  return {
    t, at: [Math.sin(bearing) * near, up, Math.cos(bearing) * near - HOLD_DISTANCE], yaw: bearing,
    pose: { ...ARMS, hipRot: [-lean, 0, 0], spine: [-lean * 0.3, 0, 0], head: [lean * 0.4 - 0.15, 0, lean * 0.2],
      footL: [0.18, 0.09 + kick, lean * 0.45], footR: [-0.16, 0.09 + Math.max(0, lean * 0.5 - kick), lean * 0.2 - 0.06],
      footLRot: [0.3, lean], footRRot: [-0.3, lean] },
  };
}

export const WRIST: ThrowLook = {
  grips: [{ side: 'R', bone: 'handL', off: [0, 0, 0], until: 22 }],
  clutch: [{ side: 'R', bone: 'handR', off: [0, 0, 0], until: 16 }],
  victim: [
    held(0, 0, 0.9, 0, 0, 0),
    held(4, 0, 0.88, 0, 0.04, 0.04),
    held(9, -0.55, 0.86, 0.02, 0.1, 0.14),
    held(12, -1.2, 0.84, 0.02, 0.16, 0.02),
    held(15, -0.7, 0.86, 0.06, 0.34, 0.2),
    held(18, 0.2, 0.84, 0.14, 0.52, 0.1),
    held(THROW_AT, 1.05, 0.84, 0.22, 0.6, 0.16),
  ],
};
