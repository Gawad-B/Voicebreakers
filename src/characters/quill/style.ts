/** How Quill's body is moved: on the balls of the feet, never quite still, the arms steering like a sail. */
import { clamp01, easeOutCubic, lerp } from '../../core/math';
import type { FighterAction } from '../../core/types';
import { B } from '../bones';
import type { FighterStyle, Overlay } from '../style';
import { QUILL_CINE } from './cine';
import { QUILL_MOVES } from './moves';
import { ankleOver, QUILL_STANCE as S, quillPose } from './stance';
import { QUILL_IDLE } from './standing';
import { loose, QUILL_STATES } from './states';
import { THROWING, WRIST } from './throwing';

const overlay: Overlay = { armL: 1, armR: 1, legs: 1 };
const carried: [number, number, number] = [0, 0, 0];

/** The wind nobody else feels: a long lean and a shorter gust across it, seconds each. */
const WIND = 3.4;
const GUST = 1.3;
/** Seconds of one stride of two springing steps. */
const STRIDE = 0.62;

/** Offsets of single components inside the pose array. */
const [HAND_L, HAND_R, FOOT_L, FOOT_R] = [12, 18, 24, 30];
/** Where the directions of fingers and thumb begin. */
const [AIMS_L, AIMS_R] = [[40, 43], [46, 49]] as const;
const [FOOT_L_YAW, FOOT_L_PITCH, FOOT_R_YAW, FOOT_R_PITCH] = [36, 37, 38, 39];

/** How deep in the knee a landing still is: all the way down while it lasts, rising after. */
const sunkAt = (seconds: number): number => 1 - easeOutCubic(clamp01((seconds - 0.06) / 0.3));

const wave = (seconds: number, period: number): number => Math.sin((seconds / period) * Math.PI * 2);

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

/** Lets a hand go on from its forearm, by the share `k`. */
function free(p: Float32Array, hand: 'L' | 'R', k = 1): void {
  for (const o of hand === 'L' ? AIMS_L : AIMS_R) for (let i = o; i < o + 3; i++) p[i]! *= 1 - k;
}

/** One leg of the run: back along the floor in the first half of its turn, high behind and through in the second. */
function stride(p: Float32Array, foot: number, yaw: number, pitch: number, x: number, turn: number): void {
  const swing = Math.sin(turn * Math.PI * 2);
  const reach = Math.cos(turn * Math.PI * 2);
  p[foot] = x;
  p[foot + 1] = 0.085 + Math.max(0, -swing) * 0.36 + reach * reach * 0.1;
  p[foot + 2] = reach * 0.46;
  p[yaw] = 0;
  p[pitch] = Math.max(0, -swing) * 1.1 + Math.max(0, -reach) * 0.5 - Math.max(0, reach) * 0.2;
  p[foot + 1] = Math.max(p[foot + 1]!, ankleOver(p[pitch]!));
}

function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  overlay.legs = 1;
  overlay.armL = overlay.armR = 1;
  switch (action) {
    case 'idle': {
      const lean = wave(seconds, WIND);
      const gust = wave(seconds, GUST);
      p[HAND_R + 1] += lean * 0.03 + gust * 0.012;
      p[HAND_R + 2] += lean * 0.05;
      p[HAND_L + 1] -= lean * 0.04 - gust * 0.015;
      p[HAND_L + 2] += lean * 0.05;
      break;
    }
    case 'run': {
      const turn = seconds / STRIDE;
      const swing = Math.cos(turn * Math.PI * 2);
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 0.09, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -0.09, turn + 0.5);
      // Loose at the sides, carried a little out and back, neither pumping nor trailed.
      toward(p, HAND_L, 0.37, 0.92 + swing * 0.05, -0.08 - swing * 0.2, 1);
      toward(p, HAND_R, -0.37, 0.92 - swing * 0.05, -0.08 + swing * 0.2, 1);
      free(p, 'L');
      free(p, 'R');
      break;
    }
    case 'jump': {
      // Straight up off one leg, as if pulled by the glove.
      const up = easeOutCubic(clamp01(seconds / 0.16));
      toward(p, HAND_R, -0.14, 1.82, 0.18, up);
      toward(p, HAND_L, 0.4, 0.8, -0.22, up);
      free(p, 'L', up);
      free(p, 'R', up);
      toward(p, FOOT_L, 0.09, 0.09, -0.08, up);
      toward(p, FOOT_R, -0.1, 0.46, 0.16, up);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0.5, up);
      p[FOOT_L_PITCH] = 1.25 * up;
      p[FOOT_R_YAW] = 0;
      break;
    }
    case 'fall': {
      const open = easeOutCubic(clamp01(seconds / 0.25));
      const sway = wave(seconds, GUST);
      toward(p, HAND_R, -0.66, 1.34 + sway * 0.05, 0.08, open);
      toward(p, HAND_L, 0.46, 1.02 - sway * 0.05, 0.34, open);
      free(p, 'L', open);
      free(p, 'R', open);
      toward(p, FOOT_L, 0.14, 0.2, -0.16, open);
      toward(p, FOOT_R, -0.13, 0.12, 0.1, open);
      p[FOOT_L_YAW] = 0.5;
      p[FOOT_R_YAW] = -0.1;
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = lerp(p[FOOT_R_PITCH]!, 1.15, open);
      break;
    }
    case 'land': {
      const sunk = sunkAt(seconds);
      // One knee deep and up again: the bare hand goes down beside the knee for the floor, the other wing up behind.
      toward(p, HAND_L, 0.44, 0.24, 0.16, sunk);
      toward(p, HAND_R, -0.6, 0.98, -0.14, sunk);
      free(p, 'L', sunk);
      free(p, 'R', sunk);
      toward(p, FOOT_L, 0.16, ankleOver(1.1), -0.34, sunk);
      toward(p, FOOT_R, -0.2, 0.085, 0.34, sunk);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0.2, sunk);
      p[FOOT_L_PITCH] = lerp(p[FOOT_L_PITCH]!, 1.1, sunk);
      p[FOOT_R_PITCH] = lerp(p[FOOT_R_PITCH]!, 0, sunk);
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
    const lean = wave(seconds, WIND);
    carried[0] = -0.05 + wave(seconds, GUST) * 0.012;
    carried[1] = -0.03 + lean * 0.07;
    carried[2] = 1.12 + lean * 0.07;
  } else if (action === 'run') {
    const turn = seconds / STRIDE;
    carried[0] = -0.06 + Math.abs(Math.sin(turn * Math.PI * 2)) * 0.09;
    carried[1] = 0.12;
    carried[2] = -Math.cos(turn * Math.PI * 2) * 0.14;
  } else if (action === 'jump') {
    carried[1] = -0.07;
    carried[2] = 0.7;
  } else if (action === 'fall') {
    carried[1] = 0.3;
    carried[2] = 0.4;
  } else if (action === 'land') {
    const sunk = sunkAt(seconds);
    carried[0] = -0.05 - 0.23 * sunk;
    carried[1] = -0.03 + 0.38 * sunk;
    carried[2] = lerp(1.12, -0.2, sunk);
  }
  return carried;
}

export const QUILL_STYLE: FighterStyle = {
  stance: S,
  idle: QUILL_IDLE,
  loose: quillPose({ hip: [0, -0.02, 0], hipRot: [0, 0.4, 0], spine: [0, 0.05, 0], head: [0, -0.4, 0] }, loose),
  // The legs and arms of the run are their own, so it is carried on the standing clip; dash and knockdown are in `states`.
  clips: {
    idle: ['Idle_Loop', 0.7], run: ['Idle_Loop', 1], jump: ['Jump_Start', 1.4], fall: ['Jump_Loop', 0.8], land: ['Jump_Land', 1.8],
    dash: ['Idle_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: QUILL_MOVES,
  aloft: ['light4', 'dashHeavy', 'intro'],
  gaze: -0.05,
  flinch: { drop: [0.07, 0.15], blade: false, curl: 0.35 },
  // The reel on the glove, and the tips of the shoes.
  solids: [[B.handR, -0.68, 1.27, 0, 0.04], [B.toeL, 0.097, 0.012, 0.15, 0.012], [B.toeR, -0.097, 0.012, 0.15, 0.012]],
  step: { handR: [-0.5, 1.2, 0.2], handL: [0.55, 1.15, -0.1], elbowR: [-0.5, -1, 0], elbowL: [0.5, -1, 0] },
  throwing: WRIST,
  roll: { blend: 12, rise: 19 },
  states: { ...QUILL_STATES, throwing: THROWING },
  cine: QUILL_CINE,
};
