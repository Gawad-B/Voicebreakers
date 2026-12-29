/** How Sable's body is moved: upright, level and in no hurry. The coat moves more than they do. */
import { clamp01, easeOutCubic, lerp, smoothstep } from '../../core/math';
import type { FighterAction, MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import type { CinematicPose } from '../../core/contracts';
import { LAYOUT } from '../poseParams';
import type { FighterStyle, Overlay } from '../style';
import { SABLE_CINE } from './cine';
import { SABLE_MOVES } from './moves';
import { hold, LOW, SABLE_STANCE as S, sablePose } from './stance';
import { SABLE_IDLE } from './standing';
import { loose, SABLE_STATES } from './states';
import { SEAT, THROWING } from './throwing';

const overlay: Overlay = { armL: 1, armR: 1, legs: 1 };
const carried: [number, number, number] = [0, 0, 0];

/** Seconds of the wait at the end of which a drop is shaken off the tip, and of one long stride. */
const WAIT = 7;
const STRIDE = 0.66;

/** Offsets of single components inside the pose array. */
const [HAND_L, HAND_R, FOOT_L, FOOT_R] = [LAYOUT.handL[0], LAYOUT.handR[0], LAYOUT.footL[0], LAYOUT.footR[0]];
const [FOOT_L_YAW, FOOT_L_PITCH] = LAYOUT.footLRot.map((_, i) => LAYOUT.footLRot[0] + i) as [number, number];
const [FOOT_R_YAW, FOOT_R_PITCH] = LAYOUT.footRRot.map((_, i) => LAYOUT.footRRot[0] + i) as [number, number];
const [FINGER_L, THUMB_L, THUMB_R, FINGER_R] = [LAYOUT.fingerL[0], LAYOUT.thumbL[0], LAYOUT.thumbR[0], LAYOUT.fingerR[0]];
const [ELBOW_L, ELBOW_R] = [LAYOUT.elbowL[0], LAYOUT.elbowR[0]];

/** The arm as it holds the umbrella over the fight's own clips: the hand is sent beyond its reach, so that the arm is straight in every tick. */
const armFor = (at: readonly [number, number, number], along: readonly [number, number, number]): Float32Array =>
  sablePose(hold(at, along));
const HUNG = armFor([-0.5, 0.2, 0.2], LOW);
const PLUMB = armFor([-0.45, 0.1, 0.1], [-0.12, -0.55, 0.83]);
/** Running, the point trails: that way round the elbow has to lie in toward the body. */
const TRAILING = [-0.16, -0.06, -0.98] as const;

/** Moves the point that begins at offset `at` the share `k` of the way to `x, y, z`. */
function toward(p: Float32Array, at: number, x: number, y: number, z: number, k: number): void {
  p[at] = lerp(p[at]!, x, k);
  p[at + 1] = lerp(p[at + 1]!, y, k);
  p[at + 2] = lerp(p[at + 2]!, z, k);
}

/** The umbrella arm of `from`, the share `k` of the way. */
function carry(p: Float32Array, from: Float32Array, k: number): void {
  for (const at of [HAND_R, THUMB_R, FINGER_R]) toward(p, at, from[at]!, from[at + 1]!, from[at + 2]!, k);
}

/** One leg of the run: long and level, the foot barely off the floor. */
function stride(p: Float32Array, foot: number, yaw: number, pitch: number, x: number, turn: number): void {
  const swing = Math.sin(turn * Math.PI * 2);
  const reach = Math.cos(turn * Math.PI * 2);
  const lifted = Math.max(0, -swing);
  p[foot] = x;
  p[foot + 1] = 0.085 + lifted * 0.26 + reach * reach * 0.05 + Math.max(0, -reach) * 0.05;
  // Coming forward the heel stays behind the knee.
  p[foot + 2] = reach * 0.48 - lifted * 0.24;
  p[yaw] = 0;
  p[pitch] = lifted * 1.0 + Math.max(0, -reach) * 0.6 - Math.max(0, reach) * 0.2;
}

function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  overlay.legs = overlay.armL = overlay.armR = 1;
  switch (action) {
    case 'idle': {
      // Nothing for a long while, then a flick of the wrist, twice.
      const at = (seconds % WAIT) - (WAIT - 0.5);
      if (at > 0) {
        const shake = Math.sin(at * Math.PI * 8) * (1 - at * 2);
        p[HAND_R + 1] += shake * 0.035;
        p[THUMB_R + 1] += shake * 0.14;
      }
      break;
    }
    case 'run': {
      const turn = seconds / STRIDE;
      const swing = Math.cos(turn * Math.PI * 2);
      stride(p, FOOT_L, FOOT_L_YAW, FOOT_L_PITCH, 0.09, turn);
      stride(p, FOOT_R, FOOT_R_YAW, FOOT_R_PITCH, -0.09, turn + 0.5);
      toward(p, HAND_R, -0.5, 0.2, -0.45 + swing * 0.12, 1);
      toward(p, THUMB_R, ...TRAILING, 1);
      toward(p, FINGER_R, 0, 0, 0, 1);
      toward(p, ELBOW_R, 0.99, 0, -0.12, 1);
      toward(p, HAND_L, 0.27, 0.97 + Math.abs(swing) * 0.03, 0.02 - swing * 0.27, 1);
      toward(p, ELBOW_L, 0.35, -0.2, -1, 1);
      toward(p, FINGER_L, 0, 0, 0, 1);
      toward(p, THUMB_L, 0, 1, 0.3, 1);
      break;
    }
    case 'jump': {
      const up = easeOutCubic(clamp01(seconds / 0.14));
      carry(p, HUNG, up);
      toward(p, HAND_L, 0.24, 0.94, -0.02, up);
      toward(p, FINGER_L, 0, -1, 0.05, up);
      toward(p, FOOT_L, 0.075, 0.3, -0.06, up);
      toward(p, FOOT_R, -0.075, 0.3, 0.04, up);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0.1, up);
      p[FOOT_R_YAW] = lerp(p[FOOT_R_YAW]!, -0.1, up);
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = 0.75 * up;
      break;
    }
    case 'fall': {
      // Straight as a plumb line, toes and point together toward the floor.
      const k = smoothstep(clamp01(seconds / 0.2));
      carry(p, PLUMB, k);
      toward(p, HAND_L, 0.23, 0.86, -0.02, k);
      toward(p, FINGER_L, 0, -1, 0, k);
      toward(p, FOOT_L, 0.06, 0.085, -0.02, k);
      toward(p, FOOT_R, -0.06, 0.085, 0.02, k);
      p[FOOT_L_YAW] = lerp(p[FOOT_L_YAW]!, 0.1, k);
      p[FOOT_R_YAW] = lerp(p[FOOT_R_YAW]!, -0.1, k);
      p[FOOT_L_PITCH] = p[FOOT_R_PITCH] = 1.05 * k;
      break;
    }
    case 'land': {
      const sunk = 1 - easeOutCubic(clamp01((seconds - 0.02) / 0.12));
      carry(p, HUNG, sunk * 0.6);
      toward(p, HAND_L, 0.3, 0.92, -0.02, sunk);
      toward(p, FOOT_L, 0.12, 0.085, -0.16, sunk);
      toward(p, FOOT_R, -0.11, 0.085, 0.18, sunk);
      break;
    }
    default:
      overlay.armL = overlay.armR = 0.3;
      overlay.legs = 0;
  }
  return overlay;
}

/** Hip height, lean and turn laid over the standing clip. The head of a runner stays where it is. */
function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  carried[0] = carried[1] = carried[2] = 0;
  if (action === 'idle') {
    carried[0] = -0.025;
    carried[2] = 0.5;
  } else if (action === 'run') {
    carried[0] = -0.08;
    carried[1] = 0.2;
    carried[2] = Math.cos((seconds / STRIDE) * Math.PI * 2) * 0.09;
  } else if (action === 'jump') {
    carried[2] = 0.4;
  } else if (action === 'fall') {
    carried[1] = -0.05;
    carried[2] = 0.4;
  } else if (action === 'land') {
    const sunk = 1 - easeOutCubic(clamp01((seconds - 0.02) / 0.12));
    carried[0] = -0.025 - 0.09 * sunk;
    carried[1] = 0.05 * sunk;
    carried[2] = 0.5;
  }
  return carried;
}

/** Ticks before its end at which the canopy of the last blow of the light string is shut again. */
const SHUT = 6;

/** Open for the guard, in the face of the other, at the end of the great thrust, and after a win. */
function open(action: FighterAction | CinematicPose, move: MoveSlot | null, tick: number): boolean {
  switch (action) {
    case 'guard':
    case 'guardHit':
    case 'perfectGuard':
    case 'aftermath':
      return true;
    case 'attack': {
      if (move !== 'light4') return false;
      const { startup, active, recovery } = FIGHTERS.sable.moves.light4!;
      return tick >= startup && tick < startup + active + recovery - SHUT;
    }
    case 'finish':
      return tick >= 0.66;
    case 'win':
      return tick >= 14;
    // They come in under it, and close it.
    case 'intro':
      return tick < 17;
    default:
      return false;
  }
}

/** The canopy goes round once as it throws the blow off, and the water with it. */
function spin(action: FighterAction | CinematicPose, tick: number): number {
  return action === 'perfectGuard' ? Math.PI * 2 * smoothstep(clamp01((tick - 2) / 16)) : 0;
}

/** Now and then, waiting, they look up at the sky a moment and back. */
function glance(seconds: number): number {
  const at = (seconds % 11) - 4;
  return at > 0 && at < 1.8 ? -0.5 * smoothstep(clamp01(Math.min(at, 1.8 - at) / 0.45)) : 0;
}

export const SABLE_STYLE: FighterStyle = {
  stance: S,
  idle: SABLE_IDLE,
  loose: sablePose({ hip: [0, -0.02, 0], hipRot: [0, 0.4, 0], spine: [0, 0, 0] }, loose),
  // Every one of these is their own from the standing clip up; dash and knockdown are in `states`.
  clips: {
    idle: ['Idle_Loop', 0.4], run: ['Idle_Loop', 0.5], jump: ['Jump_Start', 1.4], fall: ['Jump_Loop', 0.6], land: ['Idle_Loop', 1],
    dash: ['Idle_Loop', 1], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: SABLE_MOVES,
  open,
  spin,
  glance,
  gaze: -0.05,
  flinch: { drop: [0.06, 0.13], blade: true, square: true, curl: 0.35 },
  solids: [],
  step: { handR: [-0.32, 0.9, 0.3], handL: [0.32, 0.92, 0.04], twoHand: [0, 0] },
  rollAim: [0, 0.15, -1],
  roll: { rise: 13 },
  throwing: SEAT,
  states: { ...SABLE_STATES, throwing: THROWING },
  cine: SABLE_CINE,
};
