/** How Quill stands, and the hand shapes their poses are written with. */
import { LAYOUT, makePose } from '../poseParams';
import type { PoseSpec } from '../poseParams';

/** From the ankle to the sole under it, forward to the tip of the shoe and back to its heel, metres. */
const [SOLE, TIP, HEEL] = [0.085, 0.165, 0.062];
/** Tilted less than `FLAT` a foot on the floor lies flat; more, and it is up on its toes, by `RAISED` at least. The floor step presses down what is between. */
const [FLAT, RAISED] = [0.25, 0.55];

/** How high the ankle is over a foot that touches the floor with its tip or its heel. */
export const ankleOver = (pitch: number): number => SOLE * Math.cos(pitch) + (pitch > 0 ? TIP * Math.sin(pitch) : -HEEL * Math.sin(pitch));

/** Puts feet that are in the floor onto it: on the tip of the shoe, on the heel, or flat. */
function onFloor(p: Float32Array): Float32Array {
  for (const [foot, turn] of [[LAYOUT.footL[0], LAYOUT.footLRot[0]], [LAYOUT.footR[0], LAYOUT.footRRot[0]]] as const) {
    const pitch = p[turn + 1]!;
    if (p[foot + 1]! >= ankleOver(pitch)) continue;
    if (pitch > 0) p[turn + 1] = pitch < FLAT ? 0 : Math.max(RAISED, pitch);
    p[foot + 1] = ankleOver(p[turn + 1]!);
  }
  return p;
}

// Side on, the glove hand first: the weight rests over the back foot, the front one only touches with its toes.
// The hands go on from their forearms: a way of their own would hold through half of each blend, and fold the wrists.
export const QUILL_STANCE = onFloor(makePose(null, {
  hip: [0.02, -0.055, -0.06], hipRot: [-0.03, 1.0, 0.03], spine: [0, 0.18, 0], head: [-0.04, -1.05, 0],
  handR: [-0.13, 1.08, 0.42], elbowR: [-0.6, -1, 0], fingerR: [0, 0, 0], thumbR: [0, 1, -0.2], curlR: [0.65, 0.85, 0.7],
  handL: [0.36, 1.0, -0.26], elbowL: [0.6, -1, -0.2], fingerL: [0, 0, 0], thumbL: [0, 1, 0], curlL: [0.1, 0.05, 0.15],
  footL: [0.07, 0.085, -0.2], footLRot: [1.3, 0], footR: [-0.06, 0.165, 0.28], footRRot: [0.15, 0.98], weapon: [1],
}));

/** A hand that goes straight on from its forearm. */
export const FREE_L = { fingerL: [0, 0, 0], thumbL: [0, 0, 0] };
export const FREE_R = { fingerR: [0, 0, 0], thumbR: [0, 0, 0] };

/** A hand that leaves its place in the stance points where its forearm does, unless `spec` says where: not where it pointed there. */
export const quillPose = (spec: PoseSpec, base: Float32Array = QUILL_STANCE): Float32Array => onFloor(makePose(base,
  base === QUILL_STANCE ? { ...(spec.handL && FREE_L), ...(spec.handR && FREE_R), ...spec } : spec));

/** Fingers long and together, the thumb a little out: the bare hand that steers. */
export const OPEN_L = { curlL: [0.08, 0.05, 0.12] };
/** The glove holding a line: thumb and finger pinch it, the other three lie loosely round. */
export const REEL_R = { curlR: [0.65, 0.85, 0.7] };
/** Two fingers straight and side by side, the last two closed with the thumb across them. */
export const SIGN_L = { curlL: [1, 0, 1.25], middle: [1, 0] };
export const SIGN_R = { curlR: [1, 0, 0.9], middle: [0, 1] };
