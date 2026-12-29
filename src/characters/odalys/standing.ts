/** How Odalys waits: one hip far out, a hand resting on the bellows and the other held open, giving the beat. */
import type { Bone } from 'three';
import { breathe, Eased, shiftWeight } from '../idle';
import { LAYOUT } from '../poseParams';
import type { Gear, Idle } from '../style';
import { BELLOWS_BONE } from './organ';
import { odalysPose, OPEN } from './stance';

const pose = odalysPose({
  hip: [-0.14, -0.085, 0], hipRot: [0.02, -0.5, -0.14], spine: [0.02, -0.05, 0.22],
  handL: [0.29, 1.16, 0.05], elbowL: [1, 0.1, -0.1], fingerL: [0.2, -0.55, -0.8], thumbL: [-1, 0, 0.2], curlL: [0.65, 0.55, 0.35],
  handR: [-0.55, 1.13, 0.17], elbowR: [-0.7, -0.9, -0.2], fingerR: [-0.45, 0.25, 0.85], thumbR: [-0.9, 0.35, -0.2], curlR: OPEN,
});

/** Beats a second, half the fight's, and breaths of the bellows. */
const BEAT = 1.3;
const BELLOWS = 0.32;

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, BELLOWS, 0.012);
  shiftWeight(p, seconds, BEAT / 4, 0.012);
  // Their own: the open hand dips on each beat and the forefinger runs ahead of it.
  const beat = seconds * BEAT * Math.PI * 2;
  p[LAYOUT.handR[0] + 1]! += Math.sin(beat) * 0.022;
  p[LAYOUT.fingerR[0] + 1]! += Math.sin(beat - 0.6) * 0.14;
  p[LAYOUT.curlR[0] + 1]! += 0.25 - Math.cos(beat) * 0.25;
}

/** The bellows breathe with them. Anything but standing leaves them as built. */
export function odalysGear(bones: readonly Bone[]): Gear {
  const bellows = bones.find((bone) => bone.name === BELLOWS_BONE);
  // A body put together without its organ has nothing here to move.
  if (!bellows) return () => {};
  const breath = new Eased();
  return (action, _move, tick, seconds) => {
    bellows.scale.x = breath.toward(action === 'idle' ? 0.9 + 0.2 * Math.sin((tick / 60) * BELLOWS * Math.PI * 2) : 1, action, tick, seconds);
  };
}

export const ODALYS_IDLE: Idle = { pose, alive, head: [-0.03, 0.12, 0.17] };
