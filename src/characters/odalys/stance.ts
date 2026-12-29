/** How Odalys stands, and what their poses are written with. */
import { makePose } from '../poseParams';
import type { PoseSpec } from '../poseParams';

/** The height of their ankle when the buckled shoe is flat on the floor. */
export const FLOOR = 0.095;

/** The hand open and flat, the hand slack with the thumb hooked, and the fingers closed on something. */
export const OPEN = [0.04, 0, 0.05];
export const HOOKED = [0.25, 0.2, 0.7];
export const HOLD = [0.85, 0.8, 0.6];

// Square to the other on wide soft legs, leaning in: the left thumb in the waistcoat with its elbow jutting out in front,
// the right hand on the crank at the hip.
export const ODALYS_STANCE = makePose(null, {
  hip: [0, -0.1, 0], hipRot: [0.07, -0.2, 0], spine: [0.13, 0, 0], head: [-0.14, 0.18, 0.06],
  handL: [0.14, 1.14, 0.28], elbowL: [1, -0.1, 0.7], fingerL: [-0.85, -0.45, 0], thumbL: [0, 1, 0.2], curlL: HOOKED,
  handR: [-0.44, 0.94, 0.06], elbowR: [-1, 0.2, -0.45], fingerR: [0.15, -0.55, 1], thumbR: [0.4, 1, 0], curlR: [0.6, 0.5, 0.4],
  footL: [0.29, FLOOR, 0.1], footLRot: [0.4, 0], footR: [-0.3, FLOOR, -0.08], footRRot: [-0.45, 0], weapon: [1],
});

export const odalysPose = (spec: PoseSpec, base: Float32Array = ODALYS_STANCE): Float32Array => makePose(base, spec);

/** The hips turned `yaw` and the trunk tipped `by` toward the other, however far round they are turned. */
export const lean = (by: number, yaw: number): PoseSpec => ({ hipRot: [by * Math.cos(yaw), yaw, by * Math.sin(yaw)] });
