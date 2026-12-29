/** How Odalys's body is moved: heavy, round and never still, the hips marking the beat. */
import { clamp01, easeOutCubic, lerp } from '../../core/math';
import type { FighterAction } from '../../core/types';
import { B } from '../bones';
import type { FighterStyle, Overlay, Solid } from '../style';
import { ODALYS_CINE } from './cine';
import { ODALYS_MOVES } from './moves';
import { FLOOR, ODALYS_STANCE as S, odalysPose } from './stance';
import { ODALYS_IDLE, odalysGear } from './standing';
import { loose, ODALYS_STATES } from './states';
import { DANCE, THROWING } from './throwing';

const overlay: Overlay = { armL: 1, armR: 1, legs: 1 };
const carried: [number, number, number] = [0, 0, 0];

/** Seconds of one sway of the hips: 46 ticks, every second beat of the fight. */
const SWAY = 46 / 60;
/** Seconds of one stride of two trotting steps. */
const STRIDE = 0.56;

/** Offsets of single components inside the pose array. */
const [HAND_L, HAND_R, FOOT_L, FOOT_R] = [12, 18, 24, 30];
const [FOOT_L_YAW, FOOT_L_PITCH, FOOT_R_YAW, FOOT_R_PITCH] = [36, 37, 38, 39];

const wave = (seconds: number, period: number): number => Math.sin((seconds / period) * Math.PI * 2);
/** How deep in the knee a landing still is: a stamp, and up again in eight ticks. */
const sunkAt = (seconds: number): number => 1 - easeOutCubic(clamp01((seconds - 0.04) / 0.1));

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

/** One leg of the trot: back along the floor in the first half of its turn, the knee brought up and through in the second. */
function stride(p: Float32Array, foot: number, yaw: number, pitch: number, x: number, turn: number): void {
  const swing = Math.sin(turn * Math.PI * 2);
  const reach = Math.cos(turn * Math.PI * 2);
  p[foot] = x;
  p[foot + 1] = FLOOR + Math.max(0, -swing) * 0.32;
  p[foot + 2] = reach * 0.36 + Math.max(0, -swing) * 0.08;
  p[yaw] = x > 0 ? 0.25 : -0.25;
  p[pitch] = Math.max(0, -swing) * 0.7 + Math.max(0, -reach) * 0.3;
}

function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  overlay.legs = overlay.armL = overlay.armR = 1;
  switch (action) {
    case 'idle': {
      const sway = wave(seconds, SWAY);
      // The heel that keeps time goes up between the beats and taps down on them.
      const tap = Math.max(0, wave(seconds, SWAY / 2));
      p[HAND_L] += sway * 0.05;
      p[HAND_L + 1] += tap * 0.02;
      p[HAND_R] += sway * 0.05;
      p[HAND_R + 1] -= sway * 0.04;
      p[FOOT_R + 1] += tap * 0.066;
      p[FOOT_R_PITCH] += tap * 0.45;
      break;
    }
    case 'run': {
      const turn = seconds / STRIDE;
      const swing = Math.cos(turn * Math.PI * 2);
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 0.2, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -0.2, turn + 0.5);
      // Elbows wide and level, the hands rolling before the ribs.
      toward(p, HAND_L, 0.54, 1.2 - swing * 0.04, 0.1 - swing * 0.24, 1);
      toward(p, HAND_R, -0.54, 1.2 + swing * 0.04, 0.1 + swing * 0.24, 1);
      p[HAND_L + 3] = 1;
      p[HAND_L + 4] = 0.3;
      p[HAND_L + 5] = -0.7;
      p[HAND_R + 3] = -1;
      p[HAND_R + 4] = 0.3;
      p[HAND_R + 5] = -0.7;
      break;
    }
    case 'jump': {
      // Both knees up and apart, the elbows lifted like wings.
      const up = easeOutCubic(clamp01(seconds / 0.14));
      toward(p, HAND_L, 0.62, 1.36, 0.14, up);
      toward(p, HAND_R, -0.62, 1.36, 0.14, up);
      toward(p, FOOT_L, 0.27, 0.5, 0.06, up);
      toward(p, FOOT_R, -0.27, 0.46, -0.02, up);
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = 0.6 * up;
      break;
    }
    case 'fall': {
      // Sat in the air, hands on nothing to either side.
      const k = easeOutCubic(clamp01(seconds / 0.24));
      toward(p, HAND_L, 0.6, 0.98, 0.04, k);
      toward(p, HAND_R, -0.6, 0.98, 0.04, k);
      toward(p, FOOT_L, 0.24, 0.36, 0.48, k);
      toward(p, FOOT_R, -0.24, 0.3, 0.42, k);
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = -0.2 * k;
      break;
    }
    case 'land': {
      // A stamp with both feet, knees wide.
      const sunk = sunkAt(seconds);
      toward(p, HAND_L, 0.56, 1.02, 0.28, sunk);
      toward(p, HAND_R, -0.56, 1.02, 0.28, sunk);
      toward(p, FOOT_L, 0.4, FLOOR, 0.08, sunk);
      toward(p, FOOT_R, -0.4, FLOOR, -0.04, sunk);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0.7, sunk);
      p[FOOT_R_YAW] = lerp(p[FOOT_R_YAW]!, -0.7, sunk);
      break;
    }
    default:
      overlay.armL = overlay.armR = 0.3;
      overlay.legs = 0;
  }
  return overlay;
}

function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  carried[0] = carried[1] = carried[2] = 0;
  if (action === 'idle') {
    const sway = wave(seconds, SWAY);
    carried[0] = -0.1 - Math.abs(sway) * 0.03;
    carried[1] = 0.2;
    carried[2] = -0.2 + sway * 0.17;
  } else if (action === 'run') {
    const turn = seconds / STRIDE;
    carried[0] = -0.12 + Math.abs(Math.sin(turn * Math.PI * 2)) * 0.07;
    carried[1] = 0.24;
    carried[2] = -Math.cos(turn * Math.PI * 2) * 0.24;
  } else if (action === 'jump') {
    carried[1] = 0.22;
  } else if (action === 'fall') {
    carried[0] = -0.04;
    carried[1] = 0.06;
  } else if (action === 'land') {
    const sunk = sunkAt(seconds);
    carried[0] = -0.1 - 0.2 * sunk;
    carried[1] = 0.2 + 0.06 * sunk;
    carried[2] = lerp(-0.2, 0, sunk);
  }
  return carried;
}

/** The organ, which may not sink into the floor: the tall pipes low enough that a roll is not thrown up by them, the two outer ones, the bellows, the keys. */
const ORGAN: readonly Solid[] = [
  [B.spine3, 0, 1.68, -0.35, 0.04], [B.spine3, -0.26, 1.47, -0.47, 0.03], [B.spine3, 0.26, 1.55, -0.45, 0.03],
  [B.spine3, 0.31, 1.07, -0.23, 0.08], [B.spine3, 0, 0.99, -0.27, 0.05], [B.spine1, -0.31, 0.96, 0.1, 0.04],
];

export const ODALYS_STYLE: FighterStyle = {
  stance: S,
  idle: ODALYS_IDLE,
  gear: odalysGear,
  loose: odalysPose({ hip: [0, -0.04, 0], hipRot: [0, -0.15, 0], spine: [0, 0, 0], head: [0, 0.15, 0] }, loose),
  // The legs and arms of idle, run, jump, fall and landing are their own; dash and knockdown are in `states`.
  clips: {
    idle: ['Idle_Loop', 0.6], run: ['Idle_Loop', 1], jump: ['Jump_Start', 1.4], fall: ['Jump_Loop', 0.8], land: ['Idle_Loop', 1],
    dash: ['Idle_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: ODALYS_MOVES,
  // The full chord jumps.
  aloft: ['blast'],
  gaze: -0.06,
  flinch: { drop: [0.06, 0.13], blade: false, curl: 0.25 },
  solids: ORGAN,
  step: { handL: [0.12, 1.3, 0.34], handR: [-0.28, 1.2, 0.26] },
  throwing: DANCE,
  roll: { blend: 11, rise: 19 },
  states: { ...ODALYS_STATES, throwing: THROWING },
  cine: ODALYS_CINE,
};
