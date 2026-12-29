/** How Nell's body is moved: low, light and on the balls of her feet, never along a straight line. */
import { clamp01, easeOutCubic, lerp, smoothstep } from '../../core/math';
import type { FighterAction } from '../../core/types';
import { B } from '../bones';
import type { FighterStyle, Overlay } from '../style';
import { NELL_CINE } from './cine';
import { NELL_MOVES } from './moves';
import { NELL_IDLE } from './standing';
import { FLOOR, NELL_STANCE as S, nellPose, TOE_ROOM } from './stance';
import { loose, NELL_STATES } from './states';
import { ELBOWS, THROWING } from './throwing';

const overlay: Overlay = { armL: 1, armR: 1, legs: 1 };
const carried: [number, number, number] = [0, 0, 0];

/** Seconds for the two puppets to have had their turns, and of one quick stride. */
const TURNS = 7.2;
const STRIDE = 0.38;
/** She breathes, seconds. */
const BREATH = 2.3;

/** Offsets of single components inside the pose array. */
const [HAND_L, HAND_R, FOOT_L, FOOT_R] = [12, 18, 24, 30];
const [FOOT_L_YAW, FOOT_L_PITCH, FOOT_R_YAW, FOOT_R_PITCH] = [36, 37, 38, 39];
const [FINGER_L, FINGER_R] = [40, 46];
const HEAD = 9;

/** How deep in the knee a landing still is. */
const sunkAt = (seconds: number): number => 1 - easeOutCubic(clamp01((seconds - 0.03) / 0.11));
const wave = (seconds: number, period: number): number => Math.sin((seconds / period) * Math.PI * 2);
/** 0..1..0: one turn in the middle of the idle, beginning `from` seconds into it and held for a while. */
const turnOf = (seconds: number, from: number): number => {
  const at = seconds % TURNS;
  return smoothstep(clamp01((at - from) / 0.35)) * (1 - smoothstep(clamp01((at - from - 1.9) / 0.35)));
};

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

/** One leg of the run: side on, one slipper crossing before the other. */
function stride(p: Float32Array, foot: number, yaw: number, pitch: number, side: number, turn: number): void {
  const swing = Math.sin(turn * Math.PI * 2);
  const reach = Math.cos(turn * Math.PI * 2);
  const lifted = Math.max(0, -swing);
  p[foot] = side * 0.085 - side * lifted * 0.03;
  p[foot + 1] = FLOOR + 0.04 + lifted * 0.14;
  p[foot + 2] = reach * 0.36;
  p[yaw] = 1.15;
  p[pitch] = 0.35 + lifted * 0.4;
}

function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  overlay.legs = overlay.armL = overlay.armR = 1;
  switch (action) {
    case 'idle': {
      const breath = wave(seconds, BREATH);
      p[HAND_R + 1] += breath * 0.018;
      p[HAND_R + 2] += wave(seconds, 0.9) * 0.012;
      p[HAND_L + 1] -= breath * 0.022;
      // Up on the ball of the slipper, not through the floor with it.
      p[FOOT_R + 1] += TOE_ROOM;
      // First the heron looks at her and she leans to whisper to it; then the dog looks round.
      const heron = turnOf(seconds, 1.4);
      const dog = turnOf(seconds, 4.6);
      toward(p, FINGER_L, -1, 0, 0.1, heron);
      toward(p, HAND_L, 0.22, 1.2, -0.04, heron);
      p[HEAD] += heron * 0.08 - dog * 0.05;
      p[HEAD + 1] += heron * 1.25 - dog * 0.12;
      p[HEAD + 2] -= heron * 0.26;
      toward(p, FINGER_R, 0.85, 0, -0.5, dog);
      toward(p, HAND_R, -0.28, 0.78, 0.36, dog);
      break;
    }
    case 'run': {
      const turn = seconds / STRIDE;
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 1, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -1, turn + 0.5);
      // The dog scents ahead, the heron rides at her shoulder, clear of the coat that flies behind.
      toward(p, HAND_R, -0.16, 0.76, 0.54, 1);
      toward(p, HAND_L, 0.34, 0.94, 0, 1);
      break;
    }
    case 'jump': {
      const up = easeOutCubic(clamp01(seconds / 0.14));
      toward(p, HAND_R, -0.4, 0.86, 0.28, up);
      // Out at once: from beside her face the heron would go through it.
      toward(p, HAND_L, 0.52, 1.02, 0.12, 1);
      toward(p, FOOT_L, 0.1, 0.52, 0.16, up);
      toward(p, FOOT_R, -0.08, 0.46, 0.26, up);
      p[FOOT_L_YAW] = p[FOOT_R_YAW] = 0.5;
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = 0.8 * up;
      break;
    }
    case 'fall': {
      // As if hung up on the heron: it goes to the top and she dangles under it.
      const k = smoothstep(clamp01((seconds - 0.03) / 0.26));
      toward(p, HAND_L, 0.14, 1.54, 0.06, k);
      toward(p, HAND_R, -0.54, 1.22, 0.14, k);
      toward(p, FOOT_L, 0.2, 0.16, -0.12, k);
      toward(p, FOOT_R, -0.18, 0.1, 0.08, k);
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = lerp(p[FOOT_R_PITCH]!, 1.0, k);
      break;
    }
    case 'land': {
      const sunk = sunkAt(seconds);
      toward(p, HAND_R, -0.46, 0.56, 0.36, sunk);
      toward(p, HAND_L, 0.46, 0.8, -0.16, sunk);
      toward(p, FOOT_L, 0.19, FLOOR, -0.22, sunk);
      toward(p, FOOT_R, -0.17, FLOOR, 0.24, sunk);
      p[FOOT_L_PITCH] = lerp(p[FOOT_L_PITCH]!, 0.3, sunk);
      p[FOOT_R_PITCH] = lerp(p[FOOT_R_PITCH]!, 0, sunk);
      // The nod that is her bow.
      p[HEAD] += 0.35 * sunk;
      break;
    }
    default:
      overlay.armL = overlay.armR = 0.3;
      overlay.legs = 0;
  }
  return overlay;
}

/** Hip height, lean and turn laid over the standing clip: the arch of the stance. */
function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  carried[0] = carried[1] = carried[2] = 0;
  if (action === 'idle') {
    const breath = wave(seconds, BREATH);
    const whisper = turnOf(seconds, 1.4);
    carried[0] = -0.19 + breath * 0.012;
    carried[1] = 0.36 + whisper * 0.06;
    carried[2] = 0.92 + wave(seconds, TURNS) * 0.05;
  } else if (action === 'run') {
    carried[0] = -0.25 + Math.abs(Math.sin((seconds / STRIDE) * Math.PI * 2)) * 0.035;
    carried[1] = 0.62;
    carried[2] = 1.25 + wave(seconds, STRIDE) * 0.08;
  } else if (action === 'jump') {
    carried[1] = 0.34;
    carried[2] = 0.5;
  } else if (action === 'fall') {
    carried[1] = -0.08;
    carried[2] = 0.3;
  } else if (action === 'land') {
    const sunk = sunkAt(seconds);
    carried[0] = -0.19 - 0.17 * sunk;
    carried[1] = 0.36 + 0.14 * sunk;
    carried[2] = lerp(0.92, 0.4, sunk);
  }
  return carried;
}

export const NELL_STYLE: FighterStyle = {
  stance: S,
  loose: nellPose({ hip: [0, -0.04, 0], hipRot: [0, 0.3, 0], spine: [0, 0, 0], head: [0, -0.3, 0] }, loose),
  // Run and landing are her own from the standing clip up; dash and knockdown are in `states`.
  clips: {
    idle: ['Idle_Loop', 0.6], run: ['Idle_Loop', 1], jump: ['Jump_Start', 1.4], fall: ['Jump_Loop', 0.8], land: ['Idle_Loop', 1],
    dash: ['Idle_Loop', 1], death: ['Death01', 1],
  },
  idle: NELL_IDLE,
  adjust,
  carriage,
  moves: NELL_MOVES,
  gaze: -0.04,
  flinch: { drop: [0.08, 0.16], blade: false, curl: 1 },
  // The case on her back, and the tips of both slippers, on which she stands more often than not.
  solids: [[B.spine2, 0, 1.02, -0.13, 0.05], [B.toeL, 0.087, 0.012, 0.143, 0.012], [B.toeR, -0.087, 0.012, 0.143, 0.012]],
  step: { handR: [-0.4, 0.7, 0.3], handL: [0.4, 1.1, -0.1] },
  throwing: ELBOWS,
  roll: { blend: 8, rise: 19 },
  states: { ...NELL_STATES, throwing: THROWING },
  cine: NELL_CINE,
};
