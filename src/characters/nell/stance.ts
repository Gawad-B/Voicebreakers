/** How Nell stands, and the hand shapes her poses are written with. */
import { LAYOUT, makePose } from '../poseParams';
import type { PoseSpec } from '../poseParams';

/** The height of her ankle when the slipper is flat on the floor. */
export const FLOOR = 0.085;
/** How much higher her front ankle is while she waits, so that the toes under it are on the floor and not in it. */
export const TOE_ROOM = 0.008;

export const FIST = [1, 1, 1];
/** From the ankle to the sole under it, forward to the tip of the slipper and back to its heel, metres. */
const [SOLE, TIP, HEEL] = [0.082, 0.163, 0.06];
/** Tilted less than `FLAT` a foot on the floor lies flat; more, and it is up on its toes, by `RAISED` at least. The floor step presses down what is between. */
const [FLAT, RAISED] = [0.25, 0.6];

/** How high the ankle is over a foot that touches the floor with its tip or its heel. */
export const ankleOver = (pitch: number): number => SOLE * Math.cos(pitch) + (pitch > 0 ? TIP * Math.sin(pitch) : -HEEL * Math.sin(pitch));

/** Puts feet that are in the floor onto it: on the tip of the slipper, on the heel, or flat. */
function onFloor(p: Float32Array): Float32Array {
  for (const [foot, turn] of [[LAYOUT.footL[0], LAYOUT.footLRot[0]], [LAYOUT.footR[0], LAYOUT.footRRot[0]]] as const) {
    const pitch = p[turn + 1]!;
    if (p[foot + 1]! >= ankleOver(pitch)) continue;
    if (pitch > 0) p[turn + 1] = pitch < FLAT ? 0 : Math.max(RAISED, pitch);
    p[foot + 1] = Math.max(FLOOR, ankleOver(p[turn + 1]!));
  }
  return p;
}

/**
 * A fist round a rod, thumb up: the card stands above it and its animal looks where the hand goes on from the forearm.
 * A direction of its own is given to a hand only where a blow needs it: it would hold through half of each blend and fold the wrist.
 */
export const DOG = { fingerR: [0, 0, 0], thumbR: [0, 1, 0], curlR: FIST };
export const HERON = { fingerL: [0, 0, 0], thumbL: [0, 1, 0], curlL: FIST };

// Side on and crooked, the hip out over the back foot and the front heel up: the dog low in front, sniffing at the other, the heron
// up beside her ear and looking past her. The feet stay close, so that the coat hangs.
export const NELL_STANCE = onFloor(makePose(null, {
  hip: [0.04, -0.13, -0.05], hipRot: [0.14, 0.75, 0.08], spine: [0.2, 0.14, -0.14], head: [-0.2, -0.8, 0.12],
  ...DOG, handR: [-0.26, 0.72, 0.4], elbowR: [-1, -0.5, -0.4],
  ...HERON, handL: [0.36, 1.02, 0.08], elbowL: [1, -0.6, -0.7],
  footR: [-0.09, 0.14, 0.21], footRRot: [0.15, 0.6], footL: [0.1, FLOOR, -0.15], footLRot: [1.05, 0], weapon: [1],
}));

export const nellPose = (spec: PoseSpec, base: Float32Array = NELL_STANCE): Float32Array => onFloor(makePose(base, spec));
