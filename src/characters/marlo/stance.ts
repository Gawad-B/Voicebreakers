/** How Marlo stands, and the hand shapes his poses are written with. */
import { LAYOUT, makePose } from '../poseParams';
import type { PoseSpec } from '../poseParams';

/** The height of his ankle when the boot is flat on the floor. */
export const FLOOR = 0.105;
/** From the ankle to the tip of the boot and to the back of its heel. */
const [TIP, HEEL] = [0.2, 0.09];
/** His boots stay flat: a heel turned up by less, over a boot lifted by less, is put down. The floor step would do the same, but lay the tip into the floor. */
const [FLAT, LOW] = [0.41, 0.07];

/** How high the ankle is over a boot that touches the floor with its tip or its heel. */
export const ankleOver = (pitch: number): number => FLOOR * Math.cos(pitch) + (pitch > 0 ? TIP * Math.sin(pitch) : -HEEL * Math.sin(pitch));

/** Puts boots that are in the floor onto it: on the tip, on the heel, or flat. */
function onFloor(p: Float32Array): Float32Array {
  for (const [foot, turn] of [[LAYOUT.footL[0], LAYOUT.footLRot[0]], [LAYOUT.footR[0], LAYOUT.footRRot[0]]] as const) {
    const pitch = p[turn + 1]!;
    if (pitch > 0 && pitch < FLAT && p[foot + 1]! < FLOOR + LOW) p[turn + 1] = 0;
    if (p[foot + 1]! >= ankleOver(p[turn + 1]!) - 0.001) continue;
    p[foot + 1] = ankleOver(p[turn + 1]!);
  }
  return p;
}

// Square on a rolling deck: left a little ahead, knees soft, gloves low and half open, eyes up from under the cap.
export const MARLO_STANCE = makePose(null, {
  hip: [0, -0.085, 0], hipRot: [0.04, -0.25, 0], spine: [0.02, -0.04, 0], head: [0.18, 0.28, 0],
  handL: [0.27, 1.02, 0.32], elbowL: [1, -0.7, -0.4], fingerL: [-0.15, -0.25, 1], thumbL: [-0.3, 1, 0], curlL: [0.55, 0.5, 0.35],
  handR: [-0.29, 0.97, 0.14], elbowR: [-1, -0.5, -0.6], fingerR: [0.15, -0.3, 1], thumbR: [0.3, 1, 0], curlR: [0.55, 0.5, 0.35],
  footL: [0.24, FLOOR, 0.17], footLRot: [0.12, 0], footR: [-0.24, FLOOR, -0.15], footRRot: [-0.45, 0], weapon: [1],
});

const FREE_L = { fingerL: [0, 0, 0], thumbL: [0, 0, 0] };
const FREE_R = { fingerR: [0, 0, 0], thumbR: [0, 0, 0] };

/** A hand that leaves its place in the stance goes straight on from its forearm, unless `spec` says where: not where it pointed there. */
export const marloPose = (spec: PoseSpec, base: Float32Array = MARLO_STANCE): Float32Array => onFloor(makePose(base,
  base === MARLO_STANCE ? { ...(spec.handL && FREE_L), ...(spec.handR && FREE_R), ...spec } : spec));

/** Closed, the thumb across the front of the fingers. */
export const FIST = [1, 1, -1];
/** A straight fist pointing ahead, thumb turned in. */
export const JAB_L = { fingerL: [0, 0, 1], thumbL: [-1, 0.25, 0], curlL: FIST };
export const JAB_R = { fingerR: [0, 0, 1], thumbR: [1, 0.25, 0], curlR: FIST };
/** The same at the end of a straight arm that comes from far behind: the fist goes on from it all the way. */
export const LONG_R = { thumbR: [1, 0.25, 0], curlR: FIST };
/** The work glove held open and flat. */
export const FLAT_L = { curlL: [0.08, 0.05, 0.15] };
export const FLAT_R = { curlR: [0.08, 0.05, 0.15] };
