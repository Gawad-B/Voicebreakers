/** How Tavi stands, the hand shapes their poses are written with, and a way to set a whole pose down somewhere else. */
import { makePose } from '../poseParams';
import type { PoseSpec } from '../poseParams';

// Small hands: a fist that holds or guards keeps the index curled.
export const HOLD_L = { curlL: [0.8, 0.7, 0.55] };
export const HOLD_R = { curlR: [0.8, 0.7, 0.55] };
export const FLAT_L = { curlL: [0.05, 0, 0.1] };
export const FLAT_R = { curlR: [0.05, 0, 0.1] };
export const POINT_L = { curlL: [1, 0, 0.9] };
export const POINT_R = { curlR: [1, 0, 0.9] };

// A start, not a guard: the back foot far off on its toes, the chest over the front knee, one hand just off the floor
// and the other at the strap of the satchel.
export const TAVI_STANCE = makePose(null, {
  hip: [0, -0.29, 0.02], hipRot: [0.55, 0.2, 0], spine: [0.36, -0.08, 0], head: [-0.75, -0.18, 0],
  handR: [-0.2, 0.43, 0.38], elbowR: [-0.7, 0.3, -1], fingerR: [0.1, -1, 0.3], thumbR: [0.3, 0, 1], curlR: [0.4, 0.35, 0.3],
  handL: [0.04, 0.82, 0.34], elbowL: [1, -0.3, -0.5], fingerL: [-1, 0.2, 0.15], thumbL: [0, 1, 0], ...HOLD_L,
  footL: [0.13, 0.092, 0.24], footLRot: [0.12, 0], footR: [-0.12, 0.17, -0.5], footRRot: [-0.1, 0.9], weapon: [1],
});

export const taviPose = (spec: PoseSpec, base: Float32Array = TAVI_STANCE): Float32Array => makePose(base, spec);

/** Offsets in the pose array: places, directions and yaws. */
const PLACES = [12, 18, 24, 30];
const AIMS = [15, 21, 27, 33, 40, 43, 46, 49];
const YAWS = [4, 36, 38];
/** The hips are written from where they stand at rest, which is a little behind the middle. */
const HIP_Z = -0.048;

/** The whole pose turned by `yaw` about its own middle and set down `x` to the left and `z` ahead. */
export function placed(pose: Float32Array, x: number, z: number, yaw = 0): Float32Array {
  const out = pose.slice();
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const turn = (o: number): void => {
    const [a, b] = [out[o]!, out[o + 2]!];
    out[o] = a * cos + b * sin;
    out[o + 2] = b * cos - a * sin;
  };
  for (const o of AIMS) turn(o);
  for (const o of PLACES) {
    turn(o);
    out[o] = out[o]! + x;
    out[o + 2] = out[o + 2]! + z;
  }
  out[2] = out[2]! + HIP_Z;
  turn(0);
  out[0] = out[0]! + x;
  out[2] = out[2]! + z - HIP_Z;
  for (const o of YAWS) out[o] = out[o]! + yaw;
  return out;
}
