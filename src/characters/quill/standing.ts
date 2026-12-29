/** How Quill waits: hung on the back leg, one hip up, a hand on the glove's line and the other picking at strings nobody sees. */
import { breathe, shiftWeight, sway } from '../idle';
import { LAYOUT } from '../poseParams';
import type { Idle } from '../style';
import { quillPose } from './stance';

const pose = quillPose({
  hip: [0.035, -0.055, -0.1], hipRot: [-0.02, 1.0, 0.13], spine: [-0.02, 0.2, -0.27],
  handR: [-0.27, 1.11, 0.36], elbowR: [-0.8, -0.7, -0.1], fingerR: [0.15, 0.5, 0.85], thumbR: [0, 0.85, -0.5], curlR: [0.6, 0.8, 0.65],
  handL: [0.39, 0.87, -0.02], elbowL: [0.8, -0.4, -0.6], fingerL: [0.55, -0.3, 0.7], thumbL: [0, 1, 0.2], curlL: [0.3, 0.05, 0.15],
  footR: [-0.08, 0.165, 0.245],
});

/** Plucks a second, and how far behind one hand the other is, in turns. */
const PLAY = 0.45;
const AFTER = 0.3;

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 0.33, 0.011);
  shiftWeight(p, seconds, 0.13, 0.012);
  // Their own: one wrist plays, then the other, the fingers running after it.
  for (let i = 0; i < 2; i++) {
    const turn = (seconds * PLAY - i * AFTER) * Math.PI * 2;
    const hand = LAYOUT[i ? 'handR' : 'handL'][0];
    const curl = LAYOUT[i ? 'curlR' : 'curlL'][0];
    const finger = LAYOUT[i ? 'fingerR' : 'fingerL'][0];
    p[hand + 1]! += Math.sin(turn) * 0.018;
    p[finger + 1]! += Math.sin(turn - 0.8) * 0.2;
    p[curl]! += Math.sin(turn - 1.6) * 0.2;
    p[curl + 1]! += Math.sin(turn - 2.6) * 0.18;
    p[curl + 2]! += Math.sin(turn - 3.4) * 0.1;
  }
  p[LAYOUT.hip[0]]! += sway(seconds, 0.17, 1.2) * 0.004;
}

export const QUILL_IDLE: Idle = { pose, alive, head: [-0.03, 0.08, 0.2] };
