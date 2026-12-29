/** How Ibo's body is moved: slow, heavy, from the belly. */
import { easeInOutCubic, easeOutCubic, lerp } from '../../core/math';
import type { FighterAction } from '../../core/types';
import { B } from '../bones';
import { breathe, shiftWeight } from '../idle';
import { LAYOUT } from '../poseParams';
import type { FighterStyle, Overlay } from '../style';
import { IBO_CINE } from './cine';
import { IBO_MOVES } from './moves';
import { IBO_STANCE as S, iboPose } from './stance';
import { IBO_STATES, loose } from './states';
import { PLANTING, THROWING } from './throwing';

const overlay: Overlay = { armL: 1, armR: 1, legs: 0 };
const set = (armL: number, armR: number, legs: number): Overlay => {
  overlay.armL = armL;
  overlay.armR = armR;
  overlay.legs = legs;
  return overlay;
};
const carried: [number, number, number] = [0, 0, 0];

/** A slow deep breath, a long sway and, now and then, a head that drops off to sleep and comes up again, seconds each. */
const BREATH = 4.2;
const SWAY = 6.4;
const DOZE = 9;
/** Seconds of one stride of two steps at the rate the run clip is played. */
const RUN_RATE = 0.95;
const STRIDE = 0.917 / RUN_RATE;
const GAZE = 0.06;
/** How far the head has dropped, set with the carriage or the pose and taken by the look that follows. */
let nod = 0;

/** Down over two thirds of the time it takes to notice, up quickly. */
function dozeAt(seconds: number): number {
  const doze = (seconds % DOZE) / DOZE;
  return doze < 0.6 ? 0 : doze < 0.88 ? ((doze - 0.6) / 0.28) ** 2 * 0.42 : (1 - (doze - 0.88) / 0.12) ** 2 * 0.42;
}

/** Offsets of single components inside the pose array. */
const [HAND_L_X, HAND_L_Y, HAND_L_Z] = [12, 13, 14];
const [HAND_R_X, HAND_R_Y, HAND_R_Z] = [18, 19, 20];
const [FOOT_L_X, FOOT_R_X] = [24, 30];
const FINGER_L_Y = 41;
const FINGER_R_Y = 47;

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

const wave = (seconds: number, period: number): number => Math.sin((seconds / period) * Math.PI * 2);

/** Wide in the arms and low in the knees, whatever the clip under it does. */
function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  switch (action) {
    case 'idle': {
      const breath = wave(seconds, BREATH);
      const sway = wave(seconds, SWAY);
      p[HAND_L_Y] += breath * 0.022 - sway * 0.015;
      p[HAND_R_Y] += breath * 0.022 + sway * 0.015;
      p[HAND_L_X] += breath * 0.012 + sway * 0.028;
      p[HAND_R_X] += -breath * 0.012 + sway * 0.028;
      return set(1, 1, 1);
    }
    case 'run': {
      const drive = wave(seconds, STRIDE);
      p[HAND_L_X] += 0.18;
      p[HAND_R_X] -= 0.18;
      p[HAND_L_Z] += -drive * 0.34 - 0.2;
      p[HAND_R_Z] += drive * 0.34 - 0.1;
      p[HAND_L_Y] += 0.02 + Math.max(0, -drive) * 0.14;
      p[HAND_R_Y] += 0.02 + Math.max(0, drive) * 0.14;
      return set(1, 1, 0);
    }
    case 'jump':
    case 'fall': {
      // Thrown up for help, and still up there, wider, on the way down.
      const falling = action === 'fall';
      const up = falling ? 1 : easeInOutCubic(Math.min(1, seconds / 0.2));
      toward(p, HAND_L_X, falling ? 0.95 : 0.66, falling ? 1.72 : 1.98, 0.15, up);
      toward(p, HAND_R_X, falling ? -0.95 : -0.66, falling ? 1.62 : 1.9, 0.1, up);
      p[FINGER_L_Y] = p[FINGER_R_Y] = lerp(-1, 0.6, up);
      toward(p, FOOT_L_X, 0.36, falling ? 0.16 : 0.28, 0.1, up);
      toward(p, FOOT_R_X, -0.36, falling ? 0.2 : 0.22, -0.08, up);
      return set(1, 1, 1);
    }
    case 'land': {
      const sunk = 1 - easeOutCubic(Math.min(1, seconds / 0.45));
      p[HAND_L_X] += 0.28 * sunk;
      p[HAND_R_X] -= 0.28 * sunk;
      p[HAND_L_Y] -= 0.14 * sunk;
      p[HAND_R_Y] -= 0.14 * sunk;
      p[FOOT_L_X] = 0.42;
      p[FOOT_R_X] = -0.42;
      return set(1, 1, 1);
    }
    default:
      return set(0.4, 0.4, 0);
  }
}

function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  carried[0] = carried[1] = carried[2] = 0;
  nod = 0;
  if (action === 'idle') {
    const breath = wave(seconds, BREATH);
    carried[0] = -0.11 + breath * 0.016;
    carried[1] = 0.3 - breath * 0.045;
    carried[2] = 0.06 + wave(seconds, SWAY) * 0.11;
    nod = dozeAt(seconds);
  } else if (action === 'run') {
    // Each step sinks under him.
    carried[0] = -0.02 - 0.07 * Math.abs(Math.cos((seconds / STRIDE) * Math.PI * 2));
    carried[1] = 0.36;
    carried[2] = wave(seconds, STRIDE) * 0.1;
  } else if (action === 'land') {
    const sunk = 1 - easeOutCubic(Math.min(1, seconds / 0.45));
    // The clip squats on its heels: his belly and his apron let him sink only so far.
    carried[0] = 0.2 * Math.min(1, seconds / 0.07);
    carried[1] = 0.14 + 0.36 * sunk;
  } else if (action === 'jump' || action === 'fall') carried[1] = action === 'jump' ? -0.08 : 0.1;
  return carried;
}

/**
 * A deep hunch on his left leg: the shoulders rolled over the apron and the head low before them, the left arm hanging
 * toward the floor, the right hand resting on the cord the apples hang from.
 */
const waiting = iboPose({ hip: [0.11, -0.15, -0.03], hipRot: [0.28, -0.42, 0.09], spine: [0.56, -0.08, -0.18],
  handL: [0.47, 0.62, 0.46], elbowL: [1, 0.1, -0.5], fingerL: [0.05, -1, 0.12], thumbL: [-0.5, 0, 0.85], curlL: [0.3, 0.15, 0.45],
  handR: [-0.47, 1.04, 0.03], elbowR: [-1, 0.1, -0.7], fingerR: [0.45, -0.8, 0.35], thumbR: [0.4, 0.2, 0.9], curlR: [0.55, 0.3, 0.5],
  footLRot: [0.2, 0], footRRot: [-0.8, 0], kneeR: [-0.75, 0, 0.65] });

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 1 / BREATH, 0.018);
  shiftWeight(p, seconds, 1 / (SWAY * 1.6), 0.022);
  // His own: the shoulders roll, one forward and up after the other, and the hanging arm goes with its one.
  const roll = (seconds / SWAY) * Math.PI * 2;
  p[LAYOUT.spine[0] + 1]! += Math.cos(roll) * 0.07;
  p[LAYOUT.spine[0] + 2]! += Math.sin(roll) * 0.055;
  p[HAND_L_Y]! += Math.sin(roll) * 0.022;
  p[HAND_L_Z]! += Math.cos(roll) * 0.02;
  // He still drops off now and then.
  nod = dozeAt(seconds);
}

export const IBO_STYLE: FighterStyle = {
  stance: S,
  idle: { pose: waiting, alive, head: [0.16, 0.08, 0.13] },
  // Thrown about from a straight hip: the held are placed by the one who holds them.
  loose: iboPose({ hip: [0, -0.04, 0] }, loose),
  // His dash and knockdown are authored in `states`, so those clip entries go unplayed.
  clips: {
    idle: ['Idle_Loop', 0.6], run: ['Jog_Fwd_Loop', RUN_RATE], jump: ['Jump_Start', 1.3], fall: ['Jump_Loop', 0.9], land: ['Jump_Land', 1.6],
    dash: ['Jog_Fwd_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: IBO_MOVES,
  get gaze(): number {
    const pitch = GAZE + nod;
    nod = 0;
    return pitch;
  },
  flinch: { drop: [0.07, 0.14], blade: false, curl: 0.4 },
  // His belly, his back and the two heavy hands.
  solids: [[B.spine1, 0, 1.09, 0.03, 0.26], [B.spine3, 0, 1.44, -0.09, 0.17], [B.handL, 1.08, 1.52, 0, 0.107], [B.handR, -1.08, 1.52, 0, 0.09]],
  // His long heavy arms need longer to fold into the roll and to hang again after it.
  roll: { blend: 12, rise: 19 },
  throwing: PLANTING,
  states: { ...IBO_STATES, throwing: THROWING },
  cine: IBO_CINE,
};
