/** How Marlo's body is moved: upright under the load, boots flat, nothing for show. */
import { clamp01, easeOutCubic, lerp, smoothstep } from '../../core/math';
import type { FighterAction } from '../../core/types';
import { B } from '../bones';
import { LAYOUT } from '../poseParams';
import type { FighterStyle, Overlay } from '../style';
import { MARLO_CINE } from './cine';
import { MARLO_MOVES } from './moves';
import { ankleOver, FLOOR, MARLO_STANCE as S, marloPose } from './stance';
import { loose, MARLO_STATES } from './states';
import { COLLAR_AND_BELT, THROWING } from './throwing';
import { MARLO_IDLE, marloGear } from './standing';

const overlay: Overlay = { armL: 1, armR: 1, legs: 1 };
const carried: [number, number, number] = [0, 0, 0];

/** Seconds between one shift of the lamp's weight and the next, and how long the roll of the shoulders takes. */
const SHIFT_EVERY = 5.2;
const SHIFT = 1.1;
/** The deck under him, seconds. */
const SWELL = 3.6;
/** Seconds of one stride of two short steps. */
const STRIDE = 0.46;

/** Offsets of single components inside the pose array. */
const [HAND_L, HAND_R, FOOT_L, FOOT_R] = [12, 18, 24, 30];
const [FOOT_L_YAW, FOOT_L_PITCH, FOOT_R_YAW, FOOT_R_PITCH] = [36, 37, 38, 39];

/** Both hands go on from their forearms, wherever these swing. */
const freeHands = (p: Float32Array): Float32Array => p.fill(0, LAYOUT.fingerL[0], LAYOUT.curlL[0]);

const wave = (seconds: number, period: number): number => Math.sin((seconds / period) * Math.PI * 2);
/** How far round the roll of the shoulders is, -1..1..-1; 0 the rest of the time. */
const shift = (seconds: number): number => {
  const k = ((seconds + SHIFT_EVERY * 0.5) % SHIFT_EVERY) / SHIFT;
  return k < 1 ? Math.sin(k * Math.PI * 2) * Math.sin(k * Math.PI) : 0;
};
/** How deep in the knee a landing still is: all the way down while it lasts, rising after. */
const sunkAt = (seconds: number): number => 1 - easeOutCubic(clamp01((seconds - 0.07) / 0.28));

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

/** One leg of the run: flat along the floor in the first half of its turn, barely lifted coming through in the second. */
function stride(p: Float32Array, foot: number, yaw: number, pitch: number, x: number, turn: number): void {
  const swing = Math.sin(turn * Math.PI * 2);
  const reach = Math.cos(turn * Math.PI * 2);
  p[foot] = x;
  p[foot + 2] = reach * 0.3;
  p[yaw] = 0;
  p[pitch] = Math.max(0, -swing) * 0.5 + Math.max(0, -reach) * 0.3;
  p[foot + 1] = Math.max(FLOOR + Math.max(0, -swing) * 0.17, ankleOver(p[pitch]!));
}

function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  overlay.legs = overlay.armL = overlay.armR = 1;
  switch (action) {
    case 'idle': {
      const roll = shift(seconds);
      const swell = wave(seconds, SWELL);
      p[HAND_L + 1] += roll * 0.09 + swell * 0.012;
      p[HAND_L + 2] -= roll * 0.08;
      p[HAND_R + 1] -= roll * 0.07 - swell * 0.012;
      p[HAND_R + 2] += roll * 0.08;
      break;
    }
    case 'run': {
      freeHands(p);
      const turn = seconds / STRIDE;
      const swing = Math.cos(turn * Math.PI * 2);
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 0.16, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -0.16, turn + 0.5);
      // Elbows close, the gloves beside the ribs and not before belt and gauge.
      toward(p, HAND_L, 0.35, 1.13 - swing * 0.07, 0.17 - swing * 0.2, 1);
      toward(p, HAND_R, -0.35, 1.13 + swing * 0.07, 0.17 + swing * 0.2, 1);
      toward(p, HAND_L + 3, 0.5, -0.4, -1, 1);
      toward(p, HAND_R + 3, -0.5, -0.4, -1, 1);
      break;
    }
    case 'jump': {
      freeHands(p);
      // Both boots together, the arms pushing the floor away.
      const up = easeOutCubic(clamp01(seconds / 0.15));
      toward(p, HAND_L, 0.4, 0.8, 0.06, up);
      toward(p, HAND_R, -0.4, 0.8, 0.06, up);
      toward(p, FOOT_L, 0.16, 0.2, -0.04, up);
      toward(p, FOOT_R, -0.16, 0.24, -0.08, up);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0.1, up);
      p[FOOT_R_YAW] = lerp(p[FOOT_R_YAW]!, -0.1, up);
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = 0.8 * up;
      break;
    }
    case 'fall': {
      // One hand holds the cap on, the other is out for balance.
      // Late, so that a short hop never gets the hand up to the cap and back.
      const k = smoothstep(clamp01((seconds - 0.06) / 0.32));
      toward(p, HAND_L, 0.2, 1.75, 0.13, k);
      toward(p, HAND_R, -0.56, 1.12, 0.2, k);
      toward(p, FOOT_L, 0.2, 0.3, 0.14, k);
      toward(p, FOOT_R, -0.2, 0.14, -0.08, k);
      p[HAND_L + 3] = 1;
      p[HAND_L + 4] = -0.2;
      p[HAND_L + 5] = -0.3;
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = 0.4 * k;
      break;
    }
    case 'land': {
      freeHands(p);
      const sunk = sunkAt(seconds);
      // Both boots flat, knees deep, the gloves out to steady the load on his back.
      toward(p, HAND_R, -0.52, 0.62, 0.22, sunk * clamp01(seconds * 14));
      toward(p, HAND_L, 0.52, 0.6, 0.24, sunk * clamp01(seconds * 14));
      toward(p, FOOT_L, 0.3, FLOOR, 0.14, sunk);
      toward(p, FOOT_R, -0.3, FLOOR, -0.18, sunk);
      p[FOOT_L_PITCH] = lerp(p[FOOT_L_PITCH]!, 0, sunk);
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
    const roll = shift(seconds);
    carried[0] = -0.08 + wave(seconds, SWELL) * 0.012 - Math.abs(roll) * 0.015;
    carried[1] = 0.02 - roll * 0.07;
    carried[2] = -0.25 + roll * 0.16;
  } else if (action === 'run') {
    const turn = seconds / STRIDE;
    carried[0] = -0.09 + Math.abs(Math.sin(turn * Math.PI * 2)) * 0.035;
    carried[1] = 0.06;
    carried[2] = -Math.cos(turn * Math.PI * 2) * 0.07;
  } else if (action === 'jump') {
    carried[1] = 0.04;
  } else if (action === 'land') {
    const sunk = sunkAt(seconds);
    carried[0] = -0.08 - 0.26 * sunk;
    carried[1] = 0.38 * sunk;
    carried[2] = lerp(-0.25, 0, sunk);
  }
  return carried;
}

export const MARLO_STYLE: FighterStyle = {
  stance: S,
  idle: MARLO_IDLE,
  gear: marloGear,
  loose: marloPose({ hip: [0, -0.04, 0], hipRot: [0, -0.15, 0], spine: [0, 0, 0], head: [0, 0.15, 0] }, loose),
  // Run and landing are his own from the standing clip up; dash and knockdown are in `states`.
  clips: {
    idle: ['Idle_Loop', 0.6], run: ['Idle_Loop', 1], jump: ['Jump_Start', 1.4], fall: ['Jump_Loop', 0.8], land: ['Idle_Loop', 1],
    dash: ['Idle_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: MARLO_MOVES,
  // The chin on the chest, so that he looks out from under the cap.
  gaze: 0.12,
  flinch: { drop: [0.06, 0.13], blade: false, curl: 0.45 },
  // The gloves.
  solids: [[B.handL, 0.97, 1.45, -0.02, 0.07], [B.handR, -0.97, 1.45, -0.02, 0.07]],
  throwing: COLLAR_AND_BELT,
  roll: { blend: 11, rise: 12 },
  states: { ...MARLO_STATES, throwing: THROWING },
  cine: MARLO_CINE,
};
