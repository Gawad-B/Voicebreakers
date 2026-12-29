/** The throw: by the hand and the hip, three turning steps as at a street dance, and a push with the belly. Nobody is lifted. */
import { easeInCubic, easeOutCubic } from '../../core/math';
import { HOLD_DISTANCE, THROW_AT, THROW_TICKS } from '../../sim/constants';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { ThrowLook, VictimStep } from '../throwPoses';
import { FLOOR, HOOKED, lean, ODALYS_STANCE as S, odalysPose as P, OPEN } from './stance';

/** Odalys while the other is at `bearing` (radians, to their left of ahead): turned after them, a hand on each side. */
const facing = (bearing: number, spec: Parameters<typeof P>[0]): Float32Array => {
  const round = (x: number, z: number): [number, number, number] =>
    [x * Math.cos(bearing) + z * Math.sin(bearing), 0, z * Math.cos(bearing) - x * Math.sin(bearing)];
  const at = (x: number, y: number, z: number): [number, number, number] => {
    const p = round(x, z);
    return [p[0], y, p[2]];
  };
  return P({ ...lean(0.2, bearing), spine: [0, 0, 0], head: [-0.15, 0, 0.12], handL: at(0.34, 1.16, 0.46), elbowL: round(1, -0.3),
    fingerL: [0, 0, 0], thumbL: [0, 0, 0], curlL: HOOKED, handR: at(-0.28, 0.92, 0.44), elbowR: round(-1, -0.4), fingerR: [0, 0, 0],
    thumbR: [0, 0, 0], curlR: HOOKED, ...spec });
};

const taken = facing(0, { hip: [0, -0.14, 0.12], footL: [0.28, FLOOR, 0.14], footR: [-0.28, FLOOR, -0.06] });
// Three steps round, one foot up on each.
const first = facing(-0.4, { hip: [-0.08, -0.1, 0.1], footL: [0.12, FLOOR, 0.28], footR: [-0.34, 0.24, -0.02], footLRot: [-0.4, 0],
  footRRot: [-0.9, 0.4] });
const second = facing(-0.8, { hip: [-0.06, -0.18, 0.08], footL: [-0.06, 0.26, 0.3], footR: [-0.3, FLOOR, -0.14], footLRot: [-1.0, 0.4],
  footRRot: [-1.4, 0] });
const third = facing(-0.2, { hip: [0, -0.2, 0.04], footL: [0.26, FLOOR, 0.14], footR: [-0.3, 0.22, -0.12], footLRot: [0, 0],
  footRRot: [-0.6, 0.4] });
// The belly goes out and they are gone: arms thrown open, back arched.
const push = facing(0, { hip: [0, -0.1, 0.34], ...lean(-0.3, 0), spine: [-0.2, 0, 0], head: [0.1, 0, 0], handL: [0.68, 1.2, 0.1],
  handR: [-0.68, 1.2, 0.1], elbowL: [1, -0.2, -0.5], elbowR: [-1, -0.2, -0.5], curlL: OPEN, curlR: OPEN, footL: [0.26, FLOOR, 0.36],
  footR: [-0.3, FLOOR, -0.16], footRRot: [-0.5, 0.3] });
const after = facing(0, { hip: [0, -0.18, 0.14], ...lean(0.2, 0), head: [0, 0, -0.14], handL: [0.6, 1.06, 0.24], handR: [-0.6, 1.06, 0.24],
  curlL: OPEN, curlR: OPEN, footL: [0.28, FLOOR, 0.26], footR: [-0.3, FLOOR, -0.14] });

export const THROWING: Key[] = [key(0, taken), key(6, taken), key(9, first, easeOutCubic), key(13, second), key(17, third),
  key(THROW_AT, push, easeInCubic), key(28, push), key(33, after, easeOutCubic), key(THROW_TICKS, S)];

/** Their arms as one dancing: a hand given, the other out to the shoulder. */
const ARMS = { handR: [-0.22, 1.14, 0.46], elbowR: [-1, -0.7, 0], handL: [0.2, 1.26, 0.44], elbowL: [1, -0.6, 0], fingerL: [0, 0, 1],
  fingerR: [0, 0, 1] } as const;

/** Where they are at `bearing` round Odalys, `near` from them and `up` off the floor, tipped back by `tip`. */
function held(t: number, bearing: number, near: number, up: number, tip: number, step: number): VictimStep {
  return {
    t, at: [Math.sin(bearing) * near, up, Math.cos(bearing) * near - HOLD_DISTANCE], yaw: bearing,
    pose: { ...ARMS, hipRot: [-tip, 0, step * 0.12], spine: [-tip * 0.4, 0, 0], head: [tip * 0.3 - 0.1, 0, step * 0.2],
      footL: [0.18, 0.095 + Math.max(0, step) * 0.22, tip * 0.4], footR: [-0.17, 0.095 + Math.max(0, -step) * 0.22, tip * 0.3 - 0.06],
      footLRot: [0.3, Math.max(0, step)], footRRot: [-0.3, Math.max(0, -step)] },
  };
}

export const DANCE: ThrowLook = {
  grips: [{ side: 'L', bone: 'handR', off: [0, 0, 0], until: 18 }, { side: 'R', bone: 'spine1', off: [-0.08, 0, 0.16], until: 18 }],
  clutch: [{ side: 'R', bone: 'handL', off: [0, 0, 0], until: 16 }, { side: 'L', bone: 'handR', off: [0, 0, 0], until: 16 }],
  victim: [
    held(0, 0, 0.82, 0, 0, 0),
    held(4, 0, 0.78, 0.02, 0.04, 0.3),
    held(9, -0.4, 0.78, 0.02, 0.06, 1),
    held(13, -0.8, 0.78, 0.02, 0.08, -1),
    held(17, -0.2, 0.8, 0.03, 0.12, 1),
    held(THROW_AT, 0, 1.06, 0.14, 0.5, 0.2),
  ],
};
