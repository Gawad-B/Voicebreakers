/** How Sable waits: long and still, the weight on the umbrella's side, that arm straight and the other hand loose. */
import { breathe, shiftWeight, sway } from '../idle';
import { LAYOUT } from '../poseParams';
import type { Idle } from '../style';
import { LOOSE, LOW, SABLE_STANCE, sablePose } from './stance';

const pose = sablePose({
  hip: [-0.045, -0.03, 0.09], hipRot: [0, 0.42, -0.08], spine: [0.01, -0.06, 0.14], ...LOOSE, carry: LOW,
}, SABLE_STANCE);

/** Rocks a second of the umbrella about the hand that holds it. */
const ROCK = 0.16;

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 0.2, 0.008);
  shiftWeight(p, seconds, 0.06, 0.008);
  // Their own: the umbrella's point circles slowly over the floor, and nothing else of them does much.
  const turn = seconds * ROCK * Math.PI * 2;
  p[LAYOUT.thumbR[0]]! += Math.sin(turn) * 0.05;
  p[LAYOUT.thumbR[0] + 2]! += Math.cos(turn * 0.5) * 0.045;
  p[LAYOUT.curlL[0]]! += sway(seconds, 0.11, 2.1) * 0.06;
}

export const SABLE_IDLE: Idle = { pose, alive, head: [0.17, -0.05, -0.09] };
