/** How Tavi's body is moved: late all their life and never once too late. Everything is a start or a stop. */
import { clamp01, easeOutCubic, lerp, smoothstep } from '../../core/math';
import type { FighterAction } from '../../core/types';
import { B } from '../bones';
import type { FighterStyle, Overlay } from '../style';
import { TAVI_CINE } from './cine';
import { taviGear } from './gear';
import { TAVI_MOVES } from './moves';
import { TAVI_STANCE as S, taviPose } from './stance';
import { TAVI_IDLE } from './standing';
import { loose, TAVI_STATES } from './states';
import { HOOK, THROWING } from './throwing';
import { WHEEL_RADIUS } from './wheels';

const overlay: Overlay = { armL: 1, armR: 1, legs: 1 };
const carried: [number, number, number] = [0, 0, 0];

/** Seconds of one bounce on the front foot, and of the round in which the watch is looked at once. */
const BOUNCE = 0.46;
const WATCH = 5.6;
/** Seconds of one stride of two quick steps. */
const STRIDE = 0.42;

/** Offsets of single components inside the pose array. */
const [HAND_L, HAND_R, FOOT_L, FOOT_R] = [12, 18, 24, 30];
const [ELBOW_L, ELBOW_R, FOOT_L_YAW, FOOT_L_PITCH, FOOT_R_YAW, FOOT_R_PITCH] = [15, 21, 36, 37, 38, 39];
const [FINGER_L, FINGER_R, CURL_L, CURL_R] = [40, 46, 52, 55];

const wave = (seconds: number, period: number): number => Math.sin((seconds / period) * Math.PI * 2);

/** How far the hands are up at the watch: there for a second, late in each round. */
function watching(seconds: number): number {
  const t = seconds % WATCH;
  return smoothstep(clamp01((t - 3.8) / 0.22)) * (1 - smoothstep(clamp01((t - 4.9) / 0.22)));
}

/** How deep in the knee a landing still is: the slide, and up again. */
const sunkAt = (seconds: number): number => 1 - easeOutCubic(clamp01((seconds - 0.06) / 0.1));

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

/** One leg of the run: a long reach, back along the floor, and the heel flicked high behind. */
function stride(p: Float32Array, foot: number, yaw: number, pitch: number, x: number, turn: number): void {
  const swing = Math.sin(turn * Math.PI * 2);
  const reach = Math.cos(turn * Math.PI * 2);
  p[foot] = x;
  p[foot + 1] = 0.1 + Math.max(0, -swing) * (0.34 + Math.max(0, -reach) * 0.16);
  p[foot + 2] = reach * 0.56 - 0.02;
  p[yaw] = 0;
  p[pitch] = Math.max(0, -swing) * 1.2 + Math.max(0, -reach) * 0.6 - Math.max(0, reach) * 0.2;
}

/** One arm of the run: bent square at the elbow, pumping close to the ribs. `ahead` is -1..1. */
function pump(p: Float32Array, hand: number, elbow: number, finger: number, curl: number, side: number, ahead: number): void {
  const k = (ahead + 1) / 2;
  toward(p, hand, side * lerp(0.23, 0.14, k), lerp(0.74, 0.95, k), lerp(-0.02, 0.5, k), 1);
  toward(p, elbow, side * 0.35, lerp(0.2, -0.6, k), -1, 1);
  toward(p, finger, 0, lerp(-0.25, 0.55, k), 1, 1);
  toward(p, curl, 0.8, 0.7, 0.55, 1);
}

function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  overlay.legs = 1;
  overlay.armL = overlay.armR = 1;
  switch (action) {
    case 'idle': {
      const hop = Math.abs(wave(seconds, BOUNCE * 2));
      const look = watching(seconds);
      // The back toes leave the floor a finger's width on each bounce; the hands ride it.
      p[FOOT_R + 1] += hop * 0.015;
      p[FOOT_R_PITCH] += hop * 0.1;
      p[HAND_R + 1] += hop * 0.035;
      p[HAND_L + 1] += hop * 0.025;
      // The hand from the floor comes up as the wrist is turned to be read.
      toward(p, HAND_L, 0.03, 0.98, 0.42, look);
      toward(p, FINGER_L, -1, 0, 0.1, look);
      toward(p, HAND_R, -0.2, 0.62, 0.3, look);
      break;
    }
    case 'run': {
      const turn = seconds / STRIDE;
      const swing = Math.cos(turn * Math.PI * 2);
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 0.09, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -0.09, turn + 0.5);
      pump(p, HAND_L, ELBOW_L, FINGER_L, CURL_L, 1, -swing);
      pump(p, HAND_R, ELBOW_R, FINGER_R, CURL_R, -1, swing);
      break;
    }
    case 'jump': {
      // A hurdle: the left leg out ahead, the right folded out to the side behind it.
      const up = easeOutCubic(clamp01(seconds / 0.14));
      toward(p, HAND_R, -0.12, 1.16, 0.56, up);
      toward(p, HAND_L, 0.3, 0.92, -0.08, up);
      toward(p, FOOT_L, 0.08, 0.62, 0.66, up);
      toward(p, FOOT_R, -0.42, 0.5, -0.28, up);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0, up);
      p[FOOT_L_PITCH] = lerp(p[FOOT_L_PITCH]!, -0.2, up);
      p[FOOT_R_YAW] = lerp(p[FOOT_R_YAW]!, -1.2, up);
      p[FOOT_R_PITCH] = lerp(p[FOOT_R_PITCH]!, 0.9, up);
      break;
    }
    case 'fall': {
      // The legs go on running.
      const turn = seconds / 0.5;
      const swing = Math.cos(turn * Math.PI * 2);
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 0.1, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -0.1, turn + 0.5);
      p[FOOT_L + 1] += 0.1;
      p[FOOT_R + 1] += 0.1;
      p[FOOT_L + 2] *= 0.7;
      p[FOOT_R + 2] *= 0.7;
      pump(p, HAND_L, ELBOW_L, FINGER_L, CURL_L, 1, -swing * 0.7);
      pump(p, HAND_R, ELBOW_R, FINGER_R, CURL_R, -1, swing * 0.7);
      p[HAND_L + 1] += 0.2;
      p[HAND_R + 1] += 0.2;
      break;
    }
    case 'land': {
      // A short slide on both heels, toes up, and out of it.
      const sunk = sunkAt(seconds);
      toward(p, HAND_L, 0.66, 0.86, 0.14, sunk);
      toward(p, ELBOW_L, 1, -0.3, -0.3, sunk);
      toward(p, FINGER_L, 1, -0.1, 0.3, sunk);
      toward(p, CURL_L, 0.05, 0, 0, sunk);
      toward(p, HAND_R, -0.66, 0.86, 0.14, sunk);
      toward(p, ELBOW_R, -1, -0.3, -0.3, sunk);
      toward(p, FINGER_R, -1, -0.1, 0.3, sunk);
      toward(p, CURL_R, 0.05, 0, 0, sunk);
      toward(p, FOOT_L, 0.13, 0.092, 0.36, sunk);
      toward(p, FOOT_R, -0.13, 0.092, 0.06, sunk);
      p[FOOT_L_PITCH] = lerp(p[FOOT_L_PITCH]!, -0.32, sunk);
      p[FOOT_R_PITCH] = lerp(p[FOOT_R_PITCH]!, -0.32, sunk);
      break;
    }
    default:
      overlay.armL = overlay.armR = 0.3;
      overlay.legs = 0;
  }
  return overlay;
}

/** Hips up or down, the lean of the chest, and the turn of the whole body, over the library's standing clip. */
function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  carried[0] = carried[1] = carried[2] = 0;
  if (action === 'idle') {
    const hop = Math.abs(wave(seconds, BOUNCE * 2));
    const look = watching(seconds);
    carried[0] = -0.29 + hop * 0.045 + look * 0.05;
    carried[1] = 0.82 - look * 0.2;
    carried[2] = 0.18;
  } else if (action === 'run') {
    const turn = seconds / STRIDE;
    carried[0] = -0.25 + Math.abs(Math.sin(turn * Math.PI * 2)) * 0.025;
    carried[1] = 0.85;
    carried[2] = -Math.cos(turn * Math.PI * 2) * 0.1;
  } else if (action === 'jump') {
    carried[1] = 0.3;
    carried[2] = 0.15;
  } else if (action === 'fall') {
    carried[0] = 0.02;
    carried[1] = 0.25;
  } else if (action === 'land') {
    const sunk = sunkAt(seconds);
    carried[0] = -0.29 + 0.04 * sunk;
    carried[1] = 0.82 - 0.85 * sunk;
    carried[2] = 0.18;
  }
  return carried;
}

export const TAVI_STYLE: FighterStyle = {
  stance: S,
  idle: TAVI_IDLE,
  loose: taviPose({ hip: [0, -0.04, 0], hipRot: [0.1, 0.2, 0], spine: [0.1, 0, 0], head: [-0.1, -0.2, 0] }, loose),
  // The legs and arms of the run are their own, so it is carried on the standing clip; dash and knockdown are in `states`.
  clips: {
    idle: ['Idle_Loop', 0.7], run: ['Idle_Loop', 1], jump: ['Jump_Start', 1.4], fall: ['Jump_Loop', 0.8], land: ['Jump_Land', 1.8],
    dash: ['Idle_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: TAVI_MOVES,
  gear: taviGear,
  aloft: ['heavy1', 'smash', 'hammer', 'dashHeavy'],
  gaze: -0.04,
  glance: (seconds) => watching(seconds) * 0.5,
  flinch: { drop: [0.08, 0.18], blade: false, curl: 0.5 },
  // The two heel wheels and the satchel.
  solids: [[B.footL, 0.112, 0.058, -0.145, WHEEL_RADIUS], [B.footR, -0.112, 0.058, -0.145, WHEEL_RADIUS], [B.spine2, 0, 1.09, -0.17, 0.07]],
  step: { hip: [0, -0.09, 0], hipRot: [0.08, 0.1, 0], spine: [0.05, 0, 0], head: [-0.1, -0.1, 0], handL: [0.2, 1.02, 0.34],
    handR: [-0.22, 0.98, 0.3], elbowL: [1, -0.4, -0.7], elbowR: [-1, -0.4, -0.7], fingerR: [0.1, 0.2, 1], curlR: [0.8, 0.7, 0.55] },
  throwing: HOOK,
  roll: { blend: 9, rise: 15 },
  states: { ...TAVI_STATES, throwing: THROWING },
  cine: TAVI_CINE,
};
