/** How Tavi waits: still low for the start, over the front foot, a fist on the bag's strap and the other hand trailing. */
import { breathe, shiftWeight, sway } from '../idle';
import { LAYOUT } from '../poseParams';
import type { Idle } from '../style';
import { FLAT_R, taviPose } from './stance';

const pose = taviPose({
  hip: [0.08, -0.21, 0.13], hipRot: [0.3, -0.5, 0.13], spine: [0.2, -0.05, -0.2],
  handL: [-0.07, 0.9, 0.34], elbowL: [1, -0.5, -0.1], fingerL: [-0.9, -0.2, -0.3], thumbL: [0, 1, 0],
  handR: [-0.47, 0.68, -0.18], elbowR: [-0.8, 0.5, -0.5], fingerR: [-0.45, -0.5, -0.75], thumbR: [0, 0.2, 1], ...FLAT_R,
});

/** Heel ticks a second. */
export const TICK = 1.2;

/** How far the back heel comes down on a tick, radians, and where the tip of the shoe is from the ankle when it is flat. */
const DROP = 0.24;
const [AHEAD, BELOW] = [0.145, 0.092];
const [UP, YAW] = [pose[LAYOUT.footRRot[0] + 1]!, pose[LAYOUT.footRRot[0]]!];

/** The back heel's tick: a short knock once in each beat, 0 the rest of it. */
const knock = (seconds: number): number => Math.max(0, Math.sin(seconds * TICK * Math.PI * 2)) ** 6;

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 0.5, 0.01);
  shiftWeight(p, seconds, TICK / 4, 0.01);
  // Their own: the back heel ticks like a watch, and the hand behind feels for the count.
  const tap = knock(seconds);
  const pitch = UP - tap * DROP;
  p[LAYOUT.footRRot[0] + 1] = pitch;
  // About the tip of the shoe, which stays on its spot.
  const ahead = BELOW * (Math.sin(pitch) - Math.sin(UP)) - AHEAD * (Math.cos(pitch) - Math.cos(UP));
  p[LAYOUT.footR[0]]! += ahead * Math.sin(YAW);
  p[LAYOUT.footR[0] + 1]! += BELOW * (Math.cos(pitch) - Math.cos(UP)) + AHEAD * (Math.sin(pitch) - Math.sin(UP));
  p[LAYOUT.footR[0] + 2]! += ahead * Math.cos(YAW);
  p[LAYOUT.hip[0] + 1]! += tap * 0.008;
  p[LAYOUT.curlR[0]]! += sway(seconds, 0.4, 0.9) * 0.1 + 0.1;
}

export const TAVI_IDLE: Idle = { pose, alive, head: [-0.06, 0.1, 0.22] };
