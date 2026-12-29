import { easeInCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../core/math';
import type { FighterAction } from '../core/types';
import { B } from './bones';
import { JUNO_MOVES, JUNO_STANCE, junoPose as J } from './junoMoves';
import { breathe, shiftWeight } from './idle';
import { key, LAYOUT } from './poseParams';
import type { FighterStyle, Overlay } from './style';
import { CAUGHT, grabKeys } from './throwPoses';
import type { ThrowLook } from './throwPoses';

const overlay: Overlay = { armL: 1, armR: 1, legs: 0 };
const set = (armL: number, armR: number, legs: number): Overlay => {
  overlay.armL = armL;
  overlay.armR = armR;
  overlay.legs = legs;
  return overlay;
};
const carried: [number, number, number] = [0, 0, 0];
/** Bounces per second of the idle shuffle. */
const BOUNCE = 1.9;

/** Offsets of single components inside the pose array. */
const HAND_L_X = 12;
const HAND_L_Y = 13;
const HAND_L_Z = 14;
const HAND_R_X = 18;
const HAND_R_Y = 19;
const HAND_R_Z = 20;

/** Low and bouncing: fists stay up through everything. */
function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  switch (action) {
    case 'idle': {
      const pump = Math.sin(seconds * Math.PI * 2 * BOUNCE - 0.9) * 0.022;
      p[HAND_R_Y] += pump;
      p[HAND_L_Y] -= pump;
      return set(1, 1, 1);
    }
    case 'run': {
      const drive = Math.sin(seconds * 12) * 0.1;
      p[HAND_R_X] -= 0.04;
      p[HAND_R_Z] += drive;
      p[HAND_L_Z] -= drive;
      // Clear of her ribs as she turns with each stride.
      p[HAND_L_X] += 0.08;
      p[HAND_R_Y] -= 0.1;
      p[HAND_L_Y] -= 0.1;
      return set(0.85, 0.85, 0);
    }
    case 'jump':
    case 'fall':
      p[HAND_R_Y] += action === 'jump' ? 0.05 : 0.22;
      p[HAND_L_Y] += action === 'jump' ? 0.05 : 0.22;
      return set(0.75, 0.75, 0);
    case 'land':
      return set(0.8, 0.8, 0.6);
    default:
      return set(0.3, 0.3, 0);
  }
}

function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  const hop = Math.abs(Math.sin(seconds * Math.PI * BOUNCE));
  carried[0] = action === 'idle' ? hop * 0.05 - 0.14 : action === 'run' ? hop * 0.03 - 0.06 : 0;
  // Any further forward in the run, and her neck, bent back against it, lays the headband's knot in the boiler.
  carried[1] = action === 'idle' ? 0.16 : action === 'run' ? 0.11 : 0;
  carried[2] = action === 'idle' ? 0.3 : 0;
  return carried;
}

const S = JUNO_STANCE;
const guard = J({ hip: [0, -0.2, -0.02], hipRot: [0.2, 0.12, 0], spine: [0.2, 0, 0], head: [-0.15, -0.12, 0], handR: [-0.13, 1.03, 0.35], elbowR: [-0.5, -1, 0],
  fingerR: [0.08, 1, 0.1], thumbR: [0.9, 0, -0.42], handL: [0.17, 1.02, 0.35], elbowL: [0.5, -1, 0], fingerL: [-0.08, 1, 0.1], thumbL: [-0.9, 0, -0.42] });
const recoil = J({ hip: [0, -0.3, -0.17], hipRot: [0.12, 0.12, 0], spine: [0.06, 0, 0], head: [0.2, -0.12, 0], handR: [-0.13, 0.95, 0.27], handL: [0.16, 0.94, 0.27], footL: [0.26, 0.09, -0.32] }, guard);
const loose = J({ curlL: [0.5, 0.5, 0.5], curlR: [0.5, 0.5, 0.5], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0], thumbR: [0, 0, 0] });
const reel = J({ hip: [0, -0.18, -0.2], hipRot: [-0.22, 0.1, -0.12], spine: [-0.35, 0.25, -0.15], head: [0.4, -0.2, -0.2], handR: [-0.55, 0.9, 0], handL: [0.55, 1.12, -0.06],
  elbowL: [1, -0.5, -0.4], footL: [0.24, 0.09, -0.32], footR: [-0.2, 0.12, 0.1] }, loose);
const sway = J({ hip: [-0.07, -0.24, -0.12], hipRot: [0.25, 0.1, 0.16], spine: [0.35, -0.2, 0.2], head: [0.2, 0.15, 0.25], handR: [-0.42, 0.55, 0.22], handL: [0.42, 0.62, 0.18] }, reel);
// Guard broken: knees soft, the gauntlets too heavy to hold up.
const open = J({ hip: [0, -0.16, -0.14], hipRot: [-0.16, 0.15, -0.08], spine: [-0.3, 0.15, -0.1], head: [-0.4, -0.2, -0.2], handR: [-0.6, 0.82, 0], handL: [0.6, 0.9, 0.02],
  elbowL: [1, -0.5, -0.4], footL: [0.28, 0.09, -0.24], footR: [-0.26, 0.09, 0.14] }, loose);
const hangL = J({ hip: [0.1, -0.22, -0.02], hipRot: [0.16, 0.15, -0.18], spine: [0.24, 0.1, -0.24], head: [0.25, -0.2, -0.4], handR: [-0.35, 0.52, 0.2], handL: [0.54, 0.5, 0.1] }, open);
const hangR = J({ hip: [-0.1, -0.2, -0.06], hipRot: [-0.04, 0.15, 0.18], spine: [-0.12, -0.1, 0.26], head: [-0.2, 0.1, 0.4], handR: [-0.52, 0.55, 0.08], handL: [0.28, 0.52, 0.24] }, open);
// Guard broken in the air: the boiler pulls her over backwards, gauntlets flung up, then she sinks toward the floor.
const dropped = J({ hip: [0, 0.02, -0.04], hipRot: [-0.6, 0.15, -0.14], spine: [-0.3, 0.15, -0.1], head: [-0.05, -0.2, -0.2], handR: [-0.62, 1.34, 0.02], handL: [0.64, 1.2, 0.06],
  footL: [0.26, 0.34, 0.14], footR: [-0.24, 0.54, 0.34], footLRot: [0.3, 0.9], footRRot: [-0.3, 0.6], kneeL: [0.3, 0.5, 1], kneeR: [-0.3, 0.5, 1] }, open);
const sinking = J({ hip: [0, 0.02, 0], hipRot: [-0.1, 0.15, -0.1], spine: [0.15, 0.1, -0.12], head: [0.3, -0.1, -0.25], handR: [-0.6, 1.1, 0.08], handL: [0.6, 0.98, 0.1],
  footL: [0.24, 0.42, -0.14], footR: [-0.22, 0.28, 0.16], footLRot: [0.3, 1.2], footRRot: [-0.3, 0.7] }, dropped);
const vent = J({ hip: [0, -0.16, 0.03], hipRot: [-0.08, 0, 0], spine: [-0.32, 0, 0], head: [-0.05, 0, 0], handR: [-0.66, 1.06, -0.12], elbowR: [-0.2, -1, -0.2],
  fingerR: [-1, 0.2, -0.2], thumbR: [0, 1, 0], handL: [0.66, 1.06, -0.12], elbowL: [0.2, -1, -0.2], fingerL: [1, 0.2, -0.2], thumbL: [0, 1, 0],
  footL: [0.28, 0.09, -0.04], footR: [-0.28, 0.09, 0.08] });
const square = { hipRot: [0.05, 0, 0], head: [-0.05, 0, 0], footL: [0.22, 0.09, 0], footR: [-0.22, 0.09, 0], footLRot: [0.25, 0], footRRot: [-0.25, 0] };
const apart = J({ ...square, hip: [0, -0.08, 0], spine: [-0.1, 0, 0], handR: [-0.55, 1.0, 0.22], fingerR: [1, 0, 0.2], thumbR: [0, 1, 0],
  handL: [0.55, 1.0, 0.22], fingerL: [-1, 0, 0.2], thumbL: [0, 1, 0] });
// The knuckles meet: a gauntlet is 21 cm from the wrist to there.
const clash = J({ hip: [0, -0.14, 0.02], spine: [0.14, 0, 0], head: [-0.1, 0, 0], handR: [-0.21, 0.98, 0.38], elbowR: [-1, -0.3, 0], handL: [0.21, 0.98, 0.38], elbowL: [1, -0.3, 0] }, apart);
// On the way back into the stance, one fist past the other.
const parting = J({ hip: [0, -0.15, 0.02], handR: [-0.3, 0.95, 0.36], handL: [0.3, 0.97, 0.34] }, clash);
const raised = J({ ...square, hip: [0.03, -0.02, 0], hipRot: [-0.06, -0.15, -0.05], spine: [-0.15, 0, -0.08], head: [-0.15, 0.15, 0.1],
  handR: [-0.3, 1.6, 0.06], elbowR: [-1, -0.2, 0], fingerR: [0, 1, 0], thumbR: [1, 0, 0], handL: [0.44, 0.74, 0.02], elbowL: [1, 0.1, -0.4], fingerL: [-0.4, -0.9, 0], thumbL: [0, 0, 1] });
// On her knees, the insteps flat on the floor behind her.
const slumped = J({ hip: [0, -0.54, 0.04], hipRot: [0.1, 0.1, 0], spine: [0.42, 0, 0.1], head: [0.45, 0, 0.2], handR: [-0.3, 0.14, 0.32], fingerR: [0, -0.2, 1], thumbR: [1, 0, 0],
  handL: [0.34, 0.16, 0.24], fingerL: [0, -0.2, 1], thumbL: [-1, 0, 0], footL: [0.2, 0.1, -0.46], footR: [-0.2, 0.105, -0.44], footLRot: [0.1, 2.61], footRRot: [-0.1, 2.55] });

// One fist raised in front of her, the other gauntlet drawn back at her hip.
const fistUp = J({ hip: [0, -0.16, 0], hipRot: [0.05, 0, 0], spine: [0, 0, 0], head: [0, 0, 0],
  handR: [-0.27, 1.1, 0.44], elbowR: [-0.6, -1, 0], fingerR: [0, 1, 0.1], thumbR: [1, 0, 0],
  handL: [0.38, 0.9, -0.02], elbowL: [0.7, 0, -1], fingerL: [0, 0, 1], thumbL: [-1, 0, 0],
  footL: [0.27, 0.09, -0.04], footR: [-0.27, 0.09, 0.06], footLRot: [0.4, 0], footRRot: [-0.4, 0] });
const coil = J({ hip: [0, -0.34, -0.06], hipRot: [0.3, 0, 0], spine: [0.3, 0, 0], head: [-0.35, 0, 0], handR: [-0.42, 0.72, -0.08], elbowR: [-0.7, 0.1, -1],
  handL: [0.42, 0.72, -0.08], elbowL: [0.7, 0.1, -1], fingerR: [0, 0.1, 1], fingerL: [0, 0.1, 1], footL: [0.3, 0.09, -0.08], footR: [-0.3, 0.09, 0.12] });
const punchR = J({ hip: [0, -0.2, 0.22], hipRot: [0.3, 0.7, 0], spine: [0.15, 0.6, 0], head: [-0.35, -1.2, 0], handR: [0.02, 1.02, 1.3], fingerR: [0, 0, 1], thumbR: [1, 0, 0],
  elbowR: [-1, -0.3, 0], handL: [0.34, 0.92, -0.22], elbowL: [0.7, 0, -1], footR: [-0.2, 0.09, 0.48], footL: [0.24, 0.11, -0.3] });
const punchL = J({ hipRot: [0.3, -0.6, 0], spine: [0.15, -0.65, 0], head: [-0.35, 1.15, 0], handL: [-0.02, 1.02, 1.3], fingerL: [0, 0, 1], thumbL: [-1, 0, 0],
  elbowL: [1, -0.3, 0], handR: [-0.34, 0.92, -0.22], elbowR: [-0.7, 0, -1], fingerR: [0, 0.2, 1] }, punchR);
// From one punch to the next: both fists pass outside her ribs.
const between = J({ hipRot: [0.3, 0.05, 0], spine: [0.15, -0.02, 0], head: [-0.35, -0.02, 0], handR: [-0.45, 0.98, 0.45], elbowR: [-1, 0, -0.3], fingerR: [0, 0.1, 1],
  handL: [0.45, 0.98, 0.45], elbowL: [1, 0, -0.3], fingerL: [0, 0, 1], thumbL: [-1, 0, 0] }, punchR);
const dig = J({ hip: [0, -0.4, 0], hipRot: [0.35, -0.3, 0], spine: [0.35, -0.4, 0], head: [-0.45, 0.6, 0], handR: [-0.4, 0.45, 0.02], elbowR: [-0.7, 0, -1],
  fingerR: [0, -0.5, 0.9], thumbR: [1, 0, 0] }, coil);
const gathered = J({ hip: [0, -0.3, 0.11], hipRot: [0.32, -0.45, 0], spine: [0.25, -0.52, 0], head: [-0.4, 0.88, 0], handR: [-0.5, 0.8, 0.1], elbowR: [-1, 0, -0.4],
  handL: [0.45, 0.9, 0.4], elbowL: [1, 0, -0.3], footR: [-0.25, 0.09, 0.3], footL: [0.27, 0.1, -0.19] }, punchL);
const uppercut = J({ ...square, hip: [0, 0.14, 0.12], hipRot: [-0.15, 0.55, 0], spine: [-0.3, 0.3, 0], head: [-0.4, -0.5, 0], handR: [-0.1, 1.82, 0.24], elbowR: [-1, -0.4, 0.2],
  fingerR: [0, 1, 0.1], thumbR: [1, 0, 0], handL: [0.4, 0.8, -0.1], elbowL: [1, 0, -0.5], footR: [-0.16, 0.14, 0.2], footL: [0.22, 0.24, -0.16], footRRot: [0, 0.8], footLRot: [0, 0.9] });
const lowered = J({ ...square, hip: [0.02, 0.06, 0.06], hipRot: [-0.1, 0.2, -0.02], spine: [-0.22, 0.15, -0.04], head: [-0.28, -0.18, 0.05], handR: [-0.2, 1.71, 0.15],
  handL: [0.5, 0.78, 0.05], elbowL: [1, 0, -0.4], footR: [-0.19, 0.11, 0.1], footL: [0.22, 0.16, -0.08], footRRot: [-0.12, 0.4], footLRot: [0.12, 0.45] }, uppercut);
const struck = J({ hip: [0, -0.14, -0.16], hipRot: [-0.28, 0.2, -0.1], spine: [-0.35, -0.2, -0.1], head: [0.4, 0.2, -0.2], handR: [-0.58, 1.02, 0.04],
  handL: [0.52, 1.18, 0.1], footL: [0.24, 0.09, -0.3] }, loose);
const struck2 = J({ hip: [0.05, -0.24, -0.08], hipRot: [0.25, -0.35, 0.12], spine: [0.3, 0.25, 0.1], head: [-0.2, 0.5, 0.2], handR: [-0.38, 0.7, 0.28], handL: [0.36, 0.78, 0.26] }, struck);
const airborne = J({ hip: [0, 0.1, 0], hipRot: [-1.3, 0.1, 0], spine: [-0.3, 0, 0], head: [-0.2, 0, 0], handR: [-0.62, 0.78, -0.1], handL: [0.62, 0.84, -0.06],
  footL: [0.3, 0.86, 0.5], footR: [-0.24, 0.66, 0.58], footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

// Flung against the wall: the boiler and head on it, arms and legs thrown wide, then sliding.
const pinned = J({ hip: [0, -0.02, -0.02], hipRot: [-0.04, 0, 0], spine: [-0.16, 0, 0], head: [-0.25, -0.15, -0.2], handL: [0.66, 1.4, -0.32], elbowL: [1, -0.4, 0.2],
  fingerL: [0.6, 0.8, 0], handR: [-0.68, 1.3, -0.32], elbowR: [-1, -0.4, 0.2], fingerR: [-0.6, 0.8, 0], footL: [0.44, 0.2, -0.2], footR: [-0.46, 0.12, -0.18],
  footLRot: [0.6, 0.5], footRRot: [-0.6, 0.5], kneeL: [0.6, 0, 1], kneeR: [-0.6, 0, 1] }, loose);
const rebound = J({ hip: [0, -0.04, 0.05], spine: [0.04, 0, 0], head: [0.1, -0.1, -0.15], handL: [0.62, 1.3, -0.2], handR: [-0.64, 1.2, -0.2] }, pinned);
const slid = J({ hip: [-0.04, -0.26, 0.02], hipRot: [0.04, -0.1, -0.06], spine: [0.26, 0, -0.12], head: [0.65, -0.1, -0.35], handL: [0.52, 0.62, -0.2], fingerL: [0, -1, 0],
  handR: [-0.54, 0.6, -0.2], fingerR: [0, -1, 0], footL: [0.3, 0.1, 0.14], footR: [-0.34, 0.1, 0.08], kneeL: [0.3, 0, 1], kneeR: [-0.3, 0, 1],
  footLRot: [0.4, 0.2], footRRot: [-0.4, 0.2] }, pinned);
// Back out of nowhere: low, one gauntlet on the stone, eyes up.
const surfaced = J({ hip: [0.06, -0.45, -0.02], hipRot: [0.6, 0.3, 0], spine: [0.3, 0, 0], head: [-0.9, -0.25, 0], handL: [0.3, 0.1, 0.42], elbowL: [1, 0.3, -0.3],
  fingerL: [0, -0.5, 0.85], handR: [-0.48, 0.62, -0.12], elbowR: [-0.7, 0.3, -0.7], fingerR: [0, 0.2, 1], footL: [0.34, 0.24, -0.34], footR: [-0.26, 0.09, 0.26],
  footLRot: [0.6, 1.04] });
const rising = J({ hip: [0.02, -0.22, 0], hipRot: [0.3, 0.3, 0], spine: [0.18, 0, 0], head: [-0.4, -0.3, 0], handL: [0.26, 0.7, 0.2], handR: [-0.24, 0.9, 0.24] }, surfaced);
// Up after someone on a burst of steam: fists driven down beside her hips, chin up.
const pushOff = J({ hip: [0, -0.26, 0], hipRot: [0.45, 0.15, 0], spine: [0.15, 0, 0], head: [-0.7, -0.15, 0], handR: [-0.36, 0.9, 0.06], elbowR: [-1, 0, -0.5],
  handL: [0.36, 0.9, 0.06], elbowL: [1, 0, -0.5], fingerR: [0, -1, 0.2], fingerL: [0, -1, 0.2], thumbR: [0, 0, 1], thumbL: [0, 0, 1], footL: [0.2, 0.1, -0.18], footR: [-0.18, 0.12, 0.08] });
const soar = J({ hip: [0, 0.1, 0.06], hipRot: [0.36, 0.1, 0], spine: [-0.34, 0, 0], head: [-0.8, -0.1, 0], handR: [-0.46, 0.64, -0.22], elbowR: [-1, 0.2, -0.4],
  handL: [0.46, 0.64, -0.22], elbowL: [1, 0.2, -0.4], footL: [0.15, 0.18, -0.4], footR: [-0.12, 0.44, 0.1], footLRot: [0.2, 1.2], footRRot: [-0.1, 0.9], kneeR: [0, 0.3, 1] }, pushOff);

/** Low steam slide: torso well forward, one leg trailing, fists drawn in. */
const slide = J({ hip: [0, -0.3, 0.06], hipRot: [0.6, 0.15, 0], spine: [0.2, 0, 0], head: [-0.6, -0.15, 0], handR: [-0.13, 0.68, 0.4], elbowR: [-1, 0, -0.5],
  handL: [0.17, 0.68, 0.36], elbowL: [1, 0, -0.5], footR: [-0.18, 0.09, 0.34], footL: [0.19, 0.23, -0.55], footLRot: [0.1, 1.0] });
/** Knocked down on her right side: shoulder, hip, boiler and right gauntlet on the floor, the left one across her. */
const onSide = J({ hip: [-0.24, -0.68, -0.08], hipRot: [-0.11, 0, 1.4], spine: [-0.25, 0, 0.05], head: [-0.05, 0.03, 0.51], handR: [-0.37, 0.1, 0.39], elbowR: [-0.47, -0.09, -0.6],
  handL: [-0.12, 0.24, 0.4], elbowL: [0.3, 1, 0], footR: [0.76, 0.1, -0.05], footL: [0.55, 0.16, 0.25], kneeR: [0, 0.13, 1], kneeL: [0, 0.6, 1],
  footLRot: [0.3, 0.4], footRRot: [0.3, 0.04] }, loose);
const propped = J({ hip: [0, -0.45, -0.05], hipRot: [0.35, 0.3, 0.35], spine: [0.25, 0, 0.1], head: [-0.4, -0.2, -0.2], handR: [-0.38, 0.14, 0.34],
  handL: [0.2, 0.6, 0.3], footL: [0.28, 0.1, -0.3], footR: [-0.22, 0.09, 0.2] });

// Halfway there: the left boot goes over the right one.
const untangled = J({ hip: [-0.12, -0.56, -0.06], hipRot: [0.12, 0.15, 0.88], spine: [0, 0, 0.08], head: [-0.22, -0.08, 0.16], handR: [-0.38, 0.12, 0.36],
  handL: [0.04, 0.42, 0.35], footL: [0.42, 0.24, -0.08], footR: [0.26, 0.08, 0] }, onSide);

// The reach: both gauntlets out for the clothes, and what becomes of her when they close on nothing.
const gather = J({ hip: [0, -0.26, -0.12], hipRot: [0.2, 0.05, 0], spine: [0.2, 0, 0], head: [-0.3, -0.05, 0], handR: [-0.42, 0.95, 0.02], elbowR: [-1, -0.3, -0.6],
  handL: [0.42, 0.95, 0.02], elbowL: [1, -0.3, -0.6], fingerR: [0, 0.3, 1], fingerL: [0, 0.3, 1], curlL: [0.2, 0.1, 0.2], curlR: [0.2, 0.1, 0.2] });
const lunge = J({ hip: [0, -0.22, 0.26], hipRot: [0.3, 0, 0], spine: [0.22, 0, 0], head: [-0.45, 0, 0], handR: [-0.15, 1.18, 0.95], elbowR: [-1, -0.5, 0],
  handL: [0.15, 1.18, 0.95], elbowL: [1, -0.5, 0], fingerR: [0.2, 0.1, 1], fingerL: [-0.2, 0.1, 1], thumbR: [0, 1, 0], thumbL: [0, 1, 0],
  curlL: [0.15, 0.1, 0.2], curlR: [0.15, 0.1, 0.2], footL: [0.24, 0.09, 0.42], footR: [-0.2, 0.17, -0.22], footRRot: [-0.1, 0.7] });
const stumble = J({ hip: [0.04, -0.34, 0.32], hipRot: [0.55, 0.1, 0.06], spine: [0.35, 0.1, 0], head: [-0.3, 0, 0.1], handR: [-0.22, 0.56, 0.78], elbowR: [-1, 0, 0],
  handL: [0.34, 0.62, 0.7], elbowL: [1, 0, 0], fingerR: [0, -0.5, 1], fingerL: [0, -0.5, 1], thumbR: [1, 0, 0], thumbL: [-1, 0, 0],
  curlL: [0.3, 0.3, 0.3], curlR: [0.3, 0.3, 0.3], footL: [0.24, 0.09, 0.46], footR: [-0.22, 0.18, -0.14], footRRot: [-0.1, 0.8] });

// The throw: fists in their clothes, one foot planted, over the hip.
const seized = J({ hip: [0, -0.22, 0.27], hipRot: [0.3, 0.05, 0], spine: [0.26, 0, 0], head: [-0.35, -0.05, 0], handR: [-0.14, 1.16, 0.66], elbowR: [-1, -0.7, 0],
  handL: [0.14, 1.16, 0.66], elbowL: [1, -0.7, 0], fingerR: [0, 0.3, 1], fingerL: [0, 0.3, 1], thumbR: [0, 1, 0], thumbL: [0, 1, 0],
  footL: [0.24, 0.09, 0.4], footR: [-0.2, 0.09, -0.08] });
const planted = J({ hip: [-0.04, -0.24, 0.2], hipRot: [0.2, -0.35, 0], spine: [0.1, -0.25, 0], head: [-0.2, 0.4, 0], footL: [0.3, 0.09, 0.34], footR: [-0.34, 0.09, -0.18],
  footRRot: [-0.9, 0] }, seized);
const heave = J({ hip: [-0.22, -0.24, 0.18], hipRot: [0.3, -1.0, 0.1], spine: [0.12, -0.55, 0.15], head: [-0.2, 0.9, 0], handR: [-0.56, 1.17, 0.32], elbowR: [-0.76, -0.52, -0.32],
  handL: [-0.04, 1.26, 0.55], elbowL: [0.36, -0.26, 0.16], footL: [0.3, 0.09, 0.36], footR: [-0.38, 0.09, -0.2], footRRot: [-1.2, 0] }, seized);
const flung = J({ hip: [0, -0.3, 0.3], hipRot: [0.5, 0.45, 0], spine: [0.4, 0.45, 0], head: [-0.55, -0.6, 0], handR: [-0.18, 1.02, 0.88], elbowR: [-0.96, 0.2, 0.04],
  handL: [0.45, 0.82, 0.34], elbowL: [1, 0, -0.5], fingerR: [0, -0.3, 1], fingerL: [0, -0.4, 1], curlL: [0.2, 0.2, 0.3], curlR: [0.2, 0.2, 0.3],
  footL: [0.28, 0.09, 0.5], footR: [-0.3, 0.18, -0.26], footRRot: [-0.4, 0.8] }, seized);
const spent = J({ hip: [0, -0.38, 0.26], hipRot: [0.6, 0.5, 0], spine: [0.42, 0.4, 0], handR: [0.1, 0.6, 0.72], handL: [0.55, 0.7, 0.15] }, flung);

/** Short and brutal: in against her, round over the hip, and away. */
const heaved: ThrowLook = {
  grips: [{ side: 'L', bone: 'spine1', off: [0.12, 0.06, 0.15], until: 21 }, { side: 'R', bone: 'spine1', off: [-0.11, 0, 0.14], until: 21 }],
  clutch: [{ side: 'L', bone: 'handR', off: [0, 0.03, 0], until: 16 }, { side: 'R', bone: 'handL', off: [0, 0.03, 0], until: 16 }],
  victim: [
    ...CAUGHT,
    { t: 10, at: [0, 0.04, -0.16], yaw: 0, pose: { hipRot: [0.12, 0, 0], spine: [0.06, 0, 0], head: [-0.35, 0, 0], footL: [0.17, 0.16, -0.14], footR: [-0.15, 0.2, -0.2],
      footLRot: [0.3, 0.9], footRRot: [-0.3, 0.9] } },
    { t: 15, at: [-0.38, 0.14, -0.21], yaw: -0.06, pose: { hipRot: [0.36, 0.15, 0.72], spine: [-0.1, 0, 0.23], head: [-0.2, 0, 0.25], footL: [0.28, 0.38, 0.03], footR: [0.16, 0.28, -0.1],
      footLRot: [0, 0.8], footRRot: [0, 0.8], kneeL: [0.39, 0, 0.18], kneeR: [0.09, -0.27, 0.33] } },
    { t: 19, at: [-0.43, 0.07, -0.37], yaw: -0.09, pose: { hipRot: [0.2, -0.23, 1.06], spine: [-0.03, 0.06, 0.31], head: [-0.2, 0, 0.3], footL: [0.53, 0.88, 0.08], footR: [0.56, 0.66, -0.2],
      footLRot: [0, 0.8], footRRot: [0, 0.8], kneeL: [0, 1, 0.24], kneeR: [0.21, 0.68, 0.49] } },
    { t: 22, at: [-0.45, 0.48, -0.14], yaw: 0.2, pose: { hipRot: [-2.21, 0.42, 0.82], spine: [-0.21, -0.03, 0], head: [-0.35, 0, 0], footL: [0.36, 0.84, 0.55], footR: [0.49, 0.75, 0.3],
      footLRot: [0, 0.8], footRRot: [0, 0.8], kneeL: [0, 1, 0], kneeR: [-0.42, 1.16, -0.06] } },
  ],
};

/** The guard under the weight of her gauntlets: back on the left leg, shoulders forward, chin behind the lower lead fist. */
const waiting = J({ hip: [0.09, -0.13, -0.06], hipRot: [0.1, 0.55, 0.08], spine: [0.24, 0.1, -0.17],
  handR: [-0.19, 0.85, 0.37], elbowR: [-0.9, -0.7, -0.2], fingerR: [0.25, 0.35, 0.9], thumbR: [0.8, 0.5, -0.35],
  handL: [0.25, 0.95, 0.2], elbowL: [0.9, -0.6, -0.3], fingerL: [-0.3, 0.85, 0.45], thumbL: [-0.9, 0.2, 0.35],
  footL: [0.24, 0.09, -0.16], footR: [-0.21, 0.09, 0.22], footLRot: [0.75, 0], footRRot: [-0.05, 0] });

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 0.32, 0.013);
  shiftWeight(p, seconds, 0.16, 0.018);
  // Her own: the gauntlets bounce, one after the other, and the boiler nods on her back with the breath.
  const beat = seconds * Math.PI * 2 * 1.15;
  p[LAYOUT.handR[0] + 1]! += Math.sin(beat) * 0.014;
  p[LAYOUT.handL[0] + 1]! += Math.sin(beat - 1.3) * 0.009;
  p[LAYOUT.spine[0]]! += Math.sin(seconds * Math.PI * 2 * 0.32 - 0.9) * 0.02;
}

export const JUNO_STYLE: FighterStyle = {
  stance: S,
  idle: { pose: waiting, alive, head: [0.13, 0, -0.07] },
  loose: J({ elbowR: [-1, 0, -0.5], elbowL: [1, 0, -0.5] }, loose),
  // Her dash and knockdown are authored in `states`, so those clip entries go unplayed.
  clips: {
    idle: ['Idle_Loop', 1.3], run: ['Jog_Fwd_Loop', 1.25], jump: ['Jump_Start', 1.6], fall: ['Jump_Loop', 1.3], land: ['Jump_Land', 2.2],
    dash: ['Jog_Fwd_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: JUNO_MOVES,
  gaze: -0.02,
  flinch: { drop: [0.09, 0.17], blade: false, curl: 0.45 },
  press: 6,
  // The boiler, its chimneys and the fists.
  solids: [
    [B.spine2, 0.05, 0.99, -0.235, 0.1], [B.spine2, -0.05, 0.99, -0.235, 0.1], [B.spine2, 0.06, 1.09, -0.235, 0.1], [B.spine2, -0.06, 1.09, -0.235, 0.1],
    [B.spine2, 0, 1.07, -0.265, 0.1], [B.spine3, 0.05, 1.2, -0.235, 0.1], [B.spine3, -0.05, 1.2, -0.235, 0.1],
    [B.spine3, 0.172, 1.44, -0.355, 0.035], [B.spine3, -0.172, 1.44, -0.355, 0.035], [B.handL, 0.725, 1.265, 0, 0.062], [B.handR, -0.725, 1.265, 0, 0.062],
  ],
  throwing: heaved,
  states: {
    grab: grabKeys(S, lunge, stumble).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k.t === 6 ? key(6, lunge, (x) => x) : k)),
    throwing: [key(0, seized), key(8, seized), key(12, planted, easeOutCubic), key(18, heave), key(22, flung, easeInCubic), key(26, spent, easeOutCubic),
      key(30, spent), key(40, S)],
    chase: [key(0, pushOff), key(3, soar, easeOutExpo), key(12, soar)],
    splat: [key(0, pinned), key(4, rebound, easeOutCubic), key(9, pinned), key(14, pinned), key(34, slid, easeInCubic)],
    slip: [key(0, surfaced), key(4, surfaced), key(8, rising), key(12, S)],
    dash: [key(0, S), key(3, slide, easeOutExpo), key(11, slide), key(14, S)],
    down: [key(0, onSide)],
    getup: [key(0, onSide), key(4, untangled), key(8, propped), key(15, coil), key(22, S)],
    guard: [key(0, S), key(4, guard, easeOutExpo)],
    guardHit: [key(0, recoil), key(4, recoil), key(14, guard)],
    stagger: [key(0, guard), key(5, open, easeOutExpo), key(17, hangL), key(30, hangR), key(43, hangL), key(56, hangR), key(70, hangL)],
    dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
    perfectGuard: [key(0, guard), key(5, vent, easeOutExpo), key(22, vent), key(34, S)],
    intro: [key(0, apart), key(20, apart), key(28, clash, easeInCubic), key(40, apart, easeOutCubic), key(48, clash, easeInCubic), key(66, clash), key(74, parting), key(88, S)],
    win: [key(0, S), key(14, coil, easeOutCubic), key(30, raised, easeOutBack), key(200, raised)],
    lose: [key(0, reel), key(24, sway), key(50, slumped, easeInCubic), key(200, slumped)],
  },
  cine: {
    sign: [key(0, apart), key(0.3, fistUp, easeOutBack), key(1, J({ hip: [0, -0.19, 0], head: [-0.08, 0, 0] }, fistUp))],
    charge: [key(0, S), key(0.1, apart), key(0.2, clash, easeInCubic), key(0.45, clash), key(1, coil, easeOutCubic)],
    release: [key(0, coil), key(0.25, vent, easeOutExpo), key(1, J({ hip: [0, -0.1, 0.03], spine: [-0.4, 0, 0] }, vent))],
    strike: [key(0, coil), key(0.1, punchR, easeOutExpo), ...[punchL, punchR, punchL, punchR].flatMap((punch, i) => {
      const from = 0.22 + i * 0.2;
      return [key(from, i % 2 === 0 ? punchR : punchL), key(from + 0.025, between, (x) => x), key(from + 0.08, punch, easeOutExpo)];
    }), key(1, punchR)],
    finish: [key(0, punchL), key(0.1, gathered, (x) => x), key(0.25, dig, easeOutCubic), key(0.45, dig), key(0.55, uppercut, easeInCubic), key(1, J({ hip: [0, 0.18, 0.12], handR: [-0.08, 1.88, 0.2] }, uppercut))],
    victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
    victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, J({ hipRot: [-1.55, 0.1, 0] }, airborne))],
    aftermath: [key(0, uppercut), key(0.2, lowered), key(0.4, raised), key(1, J({ head: [-0.05, 0.1, 0.05] }, raised))],
  },
};
