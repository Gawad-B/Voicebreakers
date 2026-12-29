/** How Marlo waits: turned, settled over the leg under the lamp and leaning to it, a thumb in the strap and the other hand hanging open. */
import { Quaternion, Vector3 } from 'three';
import type { Bone } from 'three';
import { B, RIG_BONES } from '../bones';
import { breathe, shiftWeight, sway } from '../idle';
import { LAYOUT } from '../poseParams';
import type { Gear, Idle } from '../style';
import { JOINT, LAMP } from './lamp';
import { FLOOR, marloPose } from './stance';

const pose = marloPose({
  hip: [-0.11, -0.085, -0.03], hipRot: [0.03, 0.45, -0.11], spine: [0.04, -0.08, 0.27],
  handR: [-0.31, 1.215, 0.235], elbowR: [-1, -0.4, -0.2], fingerR: [0.8, 0.5, 0.3], thumbR: [-0.4, 0.85, -0.3], curlR: [0.55, 0.5, 1],
  handL: [0.37, 0.86, 0.0], elbowL: [0.8, -0.2, -0.6], fingerL: [0.3, -0.85, 0.45], thumbL: [-0.2, 0.2, 1], curlL: [0.2, 0.1, 0.1],
  footR: [-0.2, FLOOR, -0.07], footRRot: [0.05, 0], footL: [0.23, FLOOR, 0.19], footLRot: [1.0, 0],
});

/** Breaths a second, and how far behind them the lamp comes, in turns. */
const BREATH = 0.24;
const LATE = 0.28;

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, BREATH, 0.014);
  shiftWeight(p, seconds, 0.09, 0.015);
  // His own: the lamp swings on after each breath, turning him a little, and he sits back under it.
  const swing = Math.sin((seconds * BREATH - LATE) * Math.PI * 2);
  p[LAYOUT.spine[0] + 1]! += swing * 0.04;
  p[LAYOUT.spine[0] + 2]! += swing * 0.018;
  p[LAYOUT.hip[0] + 1]! -= Math.max(0, swing) * 0.008;
  p[LAYOUT.curlL[0]]! += sway(seconds, 0.2, 0.7) * 0.08;
}

const OVER = new Vector3(0, 0, 1);

/**
 * Standing, the arm is let down behind him: turned that way, the lamp would otherwise hang before his head for whoever
 * looks past his right shoulder. In the frame he is built in; the lamp itself stays upright.
 */
export const LAMP_DOWN = new Quaternion().setFromUnitVectors(LAMP.clone().sub(JOINT).normalize(), new Vector3(-0.2, -0.16, -0.39).normalize());

/**
 * The lamp itself swings on its iron arm after the same breath. Fighting, its props set both bones afresh every frame;
 * where there are none, anything but standing puts it back as built.
 */
export function marloGear(bones: readonly Bone[]): Gear {
  const chest = bones[B.spine3];
  const arm = bones.find((bone, i) => i >= RIG_BONES && bone.parent === chest);
  // A bare skeleton, without his body built on it, has no lamp.
  if (!chest || !arm) return () => {};
  const held = arm.children[0];
  const built = arm.quaternion.clone();
  const upright = held?.quaternion.clone();
  const level = LAMP_DOWN.clone().invert();
  const turn = new Quaternion();
  return (action, _move, _tick, seconds) => {
    arm.quaternion.copy(built);
    if (upright) held!.quaternion.copy(upright);
    if (action !== 'idle') return;
    arm.quaternion.multiply(LAMP_DOWN);
    held?.quaternion.premultiply(level);
    arm.quaternion.premultiply(turn.setFromAxisAngle(OVER, Math.sin((seconds * BREATH - LATE - 0.1) * Math.PI * 2) * 0.035));
  };
}

export const MARLO_IDLE: Idle = { pose, alive, head: [-0.02, -0.04, -0.11] };
