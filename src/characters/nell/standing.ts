/** How Nell waits: hip out over the back leg, the heron up before her shoulder, clear of her face, and the dog held low and turned away. */
import { breathe, shiftWeight, sway } from '../idle';
import { LAYOUT } from '../poseParams';
import type { Idle } from '../style';
import { ankleOver, nellPose, TOE_ROOM } from './stance';

const pose = nellPose({
  hip: [0.08, -0.095, -0.07], hipRot: [0.06, 0.72, 0.13], spine: [0.07, 0.12, -0.24],
  handR: [-0.32, 0.68, 0.34], elbowR: [-1, -0.5, -0.4], handL: [0.44, 1.03, 0.1], elbowL: [1, -0.6, -0.7],
  footR: [-0.08, ankleOver(0.6) + TOE_ROOM, 0.2],
});

/** Seconds from one exchange of nods to the next, how long a nod takes, and how much later the dog answers. */
const EVERY = 4.8;
const NOD = 0.6;
const ANSWER = 0.75;

/** 0..1..0 over one nod that begins at `from` in the exchange. */
function nod(seconds: number, from: number): number {
  const at = (seconds % EVERY) - from;
  if (at <= 0 || at >= NOD) return 0;
  const s = Math.sin((at / NOD) * Math.PI);
  return s * s;
}

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 0.3, 0.01);
  shiftWeight(p, seconds, 0.11, 0.014);
  // Their own: the heron bows, and a moment later the dog answers. Fist down and on, the wrist straight.
  for (let i = 0; i < 2; i++) {
    const bow = nod(seconds, 0.8 + i * ANSWER);
    const hand = LAYOUT[i ? 'handR' : 'handL'][0];
    p[hand + 1]! -= bow * 0.085;
    p[hand + 2]! += bow * 0.05;
  }
  p[LAYOUT.handL[0]]! += sway(seconds, 0.13, 0.4) * 0.012;
  p[LAYOUT.handR[0]]! += sway(seconds, 0.16, 2.1) * 0.012;
}

export const NELL_IDLE: Idle = { pose, alive, head: [0.04, -0.1, 0.17] };
