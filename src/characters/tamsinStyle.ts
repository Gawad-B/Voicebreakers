import { easeInCubic, easeOutBack, easeOutCubic } from '../core/math';
import type { FighterAction } from '../core/types';
import { breathe, shiftWeight, sway as wave } from './idle';
import { key, LAYOUT } from './poseParams';
import type { FighterStyle, Overlay } from './style';
import { CAUGHT, grabKeys } from './throwPoses';
import type { ThrowLook } from './throwPoses';
import { TAMSIN_MOVES, TAMSIN_STANCE, tamsinEase, tamsinPose as T } from './tamsinMoves';

const overlay: Overlay = { armL: 1, armR: 1, legs: 0 };
const set = (armL: number, armR: number, legs: number): Overlay => {
  overlay.armL = armL;
  overlay.armR = armR;
  overlay.legs = legs;
  return overlay;
};
const carried: [number, number, number] = [0, 0, 0];

function write(p: Float32Array, field: keyof typeof LAYOUT, x: number, y: number, z: number): void {
  const o = LAYOUT[field][0];
  p[o] = x;
  p[o + 1] = y;
  p[o + 2] = z;
}

/**
 * Upright and light: the weapon arm hangs straight, the blade trails from it. Where a clip moves the shoulder the hand is
 * sent to a place beyond its reach, so that the arm is as straight in every tick of it.
 */
function adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay {
  switch (action) {
    case 'idle': {
      write(p, 'thumbR', -0.2, -0.12, 0.97);
      p[LAYOUT.handR[0] + 1]! += Math.sin(seconds * 2.4) * 0.012;
      return set(1, 1, 1);
    }
    case 'run':
      write(p, 'handR', -0.47, -0.16, 0.02 + Math.sin(seconds * 14) * 0.06);
      write(p, 'thumbR', -0.45, -0.01, -0.89);
      write(p, 'elbowR', 0.99, 0, -0.12);
      return set(0, 1, 0);
    case 'dash':
      write(p, 'handR', -0.43, -0.29, -0.06);
      write(p, 'thumbR', -0.43, 0.07, -0.9);
      write(p, 'elbowR', 0.99, 0, -0.1);
      write(p, 'footL', 0.11, 0.3, -0.55);
      write(p, 'footR', -0.08, 0.13, 0.3);
      return set(0, 1, 0.85);
    case 'jump':
    case 'fall':
      write(p, 'handR', -1.08, 0.2, -0.53);
      write(p, 'thumbR', -0.48, 0.28, -0.83);
      write(p, 'elbowR', 0.95, -0.3, -0.15);
      write(p, 'handL', 0.4, 1.1, 0.12);
      return set(0.7, 1, 0);
    case 'land':
      write(p, 'handR', -0.66, -0.3, -0.36);
      write(p, 'thumbR', -0.48, 0.28, -0.83);
      write(p, 'elbowR', 0.98, -0.1, -0.1);
      return set(0.7, 1, 0.5);
    default:
      return set(0, 0.45, 0);
  }
}

function carriage(action: FighterAction, seconds: number): readonly [number, number, number] {
  carried[0] = action === 'idle' ? Math.sin(seconds * 2.4) * 0.008 : 0;
  carried[1] = action === 'dash' ? 0.35 : action === 'run' ? -0.06 : 0;
  carried[2] = action === 'idle' ? 0.45 : action === 'land' ? 0.25 : 0;
  return carried;
}

const S = TAMSIN_STANCE;
const guard = T({ hip: [0, -0.12, -0.04], hipRot: [0, 0.2, 0], spine: [0.05, -0.05, 0], head: [0.05, -0.2, 0], handR: [-0.07, 0.93, 0.2],
  elbowR: [-0.03, -0.97, 0.25], thumbR: [-0.2, 0.71, 0.68], twoHand: [1, 0.22], elbowL: [0.96, -0.18, -0.23], fingerL: [-0.13, -0.45, 0.88],
  handL: [-0.09, 0.26, 1.19] });
const recoil = T({ hip: [0, -0.26, -0.18], hipRot: [0.1, 0.2, 0], spine: [-0.06, -0.05, 0], head: [0.3, -0.2, 0], handR: [-0.14, 1.04, 0.24],
  footL: [0.18, 0.09, -0.36], elbowR: [-1, -0.7, 0], thumbR: [0.3, 0.95, 0.1], handL: [0.32, 1, 0.2], elbowL: [0.16, -0.93, -0.33], fingerL: [-0.32, 0.55, 0.77],
  twoHand: [1, 0.22] }, guard);
const loose = T({ curlL: [0.2, 0.2, 0.2] });
const reel = T({ hip: [0, -0.14, -0.2], hipRot: [-0.2, 0.2, 0.12], spine: [-0.35, -0.3, 0.15], head: [0.45, 0.2, 0.2], handR: [-0.6, 1.04, -0.03],
  thumbR: [-0.47, -0.67, -0.57], handL: [0.5, 1.3, 0.1], elbowL: [-0.6, -0.14, -0.79], footL: [0.18, 0.09, -0.36], footR: [-0.1, 0.12, 0.14],
  elbowR: [0.41, 0.68, -0.61], thumbL: [-0.72, 0.52, 0.45] }, loose);
const sway = T({ hip: [0.06, -0.2, -0.12], hipRot: [0.2, 0.2, -0.14], spine: [0.3, 0.2, -0.2], head: [0.25, -0.1, -0.25], handR: [-0.33, 1.07, 0.19],
  handL: [0.3, 0.85, 0.15], elbowR: [0.83, 0.38, -0.41], thumbR: [0.31, -0.91, -0.27], thumbL: [0, 0, 0], elbowL: [1, -0.5, -0.5] }, reel);
// Guard broken: knees soft, everything hanging open.
const open = T({ hip: [0, -0.14, -0.16], hipRot: [-0.18, 0.2, 0.08], spine: [-0.32, -0.2, 0.1], head: [-0.4, 0.2, 0.2], handR: [-0.4, 0.9, -0.15],
  thumbR: [-0.51, 0.44, 0.74], handL: [0.46, 1.15, 0.07], elbowL: [1, -0.5, -0.4], footL: [0.22, 0.09, -0.3], footR: [-0.2, 0.09, 0.18],
  elbowR: [-0.65, -0.69, -0.31], fingerL: [0.15, -0.59, 0.79], thumbL: [-0.52, 0.26, 0.81] }, loose);
const hangL = T({ hip: [0.1, -0.2, -0.04], hipRot: [0.14, 0.2, -0.16], spine: [0.22, 0.1, -0.24], head: [0.25, -0.2, -0.4], handR: [-0.25, 0.81, 0.05],
  thumbR: [-0.35, -0.23, 0.91], handL: [0.51, 0.71, 0.08], elbowR: [-0.59, -0.79, -0.14], elbowL: [0.44, -0.68, -0.58], fingerL: [0, 0, 0],
  thumbL: [-0.84, 0.51, -0.2] }, open);
const hangR = T({ hip: [-0.1, -0.18, -0.08], hipRot: [-0.04, 0.2, 0.16], spine: [-0.14, -0.1, 0.26], head: [-0.2, 0.1, 0.4], handR: [-0.54, 0.66, -0.04],
  thumbR: [-0.86, -0.03, 0.51], handL: [0.18, 0.87, 0.14], elbowR: [0.19, -0.91, 0.36], elbowL: [-0.28, 0.84, -0.46], fingerL: [0, 0, 0],
  thumbL: [-0.94, -0.27, -0.19] }, open);
// Guard broken in the air: thrown back off her line, arms wide and nothing under her feet, then sinking toward the floor.
const dropped = T({ hip: [0, 0.02, -0.06], hipRot: [-0.55, 0.25, 0.14], spine: [-0.32, -0.2, 0.1], head: [-0.1, 0.2, 0.2], handR: [-0.47, 1.14, -0.01],
  thumbR: [-0.32, 0.84, 0.44], handL: [0.42, 1.41, 0.06], footL: [0.2, 0.52, 0.34], footR: [-0.17, 0.3, 0.12], footLRot: [0.3, 0.6], footRRot: [-0.1, 0.9],
  kneeL: [0.2, 0.5, 1], kneeR: [-0.2, 0.5, 1], elbowR: [-0.64, -0.42, -0.64], fingerL: [0.1, -0.48, 0.87], thumbL: [-0.44, 0.56, 0.7], elbowL: [0.6, -0.04, -0.8] }, open);
const sinking = T({ hip: [0, 0.02, -0.02], hipRot: [-0.12, 0.2, 0.1], spine: [0.12, -0.1, 0.12], head: [0.3, 0.1, 0.25], handR: [-0.69, 1.16, 0.06],
  thumbR: [-0.55, -0.11, -0.83], handL: [0.56, 1.36, 0.06], footL: [0.18, 0.28, 0.16], footR: [-0.15, 0.4, -0.16], footLRot: [0.3, 0.7], footRRot: [-0.1, 1.2],
  elbowR: [-0.03, -0.99, 0.16], fingerL: [0.94, -0.3, 0.18], thumbL: [0, 0, 0], elbowL: [1, -0.5, -0.4] }, dropped);
const rewind = T({ hip: [0, 0, 0], hipRot: [-0.04, 0.15, 0], spine: [-0.15, 0.2, 0], head: [-0.05, -0.15, 0], handR: [-0.36, 1.36, 0.21],
  elbowR: [-0.93, -0.32, -0.16], thumbR: [0.03, 0.96, 0.29], handL: [0.22, 1.22, 0.45], elbowL: [1, -0.6, 0], fingerL: [0, 0, 0], curlL: [0.1, 0, 0.1],
  thumbL: [-0.38, 0.5, 0.78] }, loose);
const salute = T({ hip: [0, 0.015, 0], hipRot: [0, 0.3, 0], spine: [-0.05, 0, 0], head: [-0.05, -0.3, 0], handR: [-0.13, 1.27, 0.35], elbowR: [-0.8, 0, -0.6],
  thumbR: [-0.01, 1, 0.05], footL: [0.1, 0.09, -0.04], footR: [-0.09, 0.09, 0.08], footLRot: [0.7, 0], handL: [0.31, 1.03, 0.18], elbowL: [0.82, -0.41, -0.41],
  thumbL: [-0.88, 0.45, 0.12] });
const loupe = T({ handL: [0.1, 1.66, 0.17], elbowL: [0.35, 0.25, 0.9], fingerL: [0, 0, 0], curlL: [0.7, 0.1, 0.3], head: [0.08, -0.25, -0.08],
  handR: [-0.31, 0.99, 0.03], thumbR: [0.3, -0.36, 0.88], elbowR: [-1, -0.8, 0], thumbL: [0.02, 0.83, -0.56] }, salute);
const shouldered = T({ hip: [0.02, 0.01, 0], hipRot: [0, -0.5, 0.05], spine: [-0.08, -0.1, -0.05], head: [-0.08, 0.55, 0.08], handR: [-0.2, 1.4, 0.2],
  elbowR: [-1, -0.9, 0.2], thumbR: [-0.05, 0.55, -0.83], handL: [0.27, 1.05, 0.1], elbowL: [0.41, 0.4, -0.82], fingerL: [0, 0, 0],
  footL: [0.11, 0.09, -0.02], footR: [-0.1, 0.09, 0.12], footLRot: [0.6, 0], footRRot: [-0.6, 0] });
const kneel = T({ hip: [0, -0.48, -0.06], hipRot: [0.15, 0.25, 0], spine: [0.35, 0, 0], head: [0.45, -0.2, 0], handR: [-0.2, 0.78, 0.39],
  elbowR: [-0.86, -0.48, -0.14], thumbR: [-0.14, 0.95, 0.28], handL: [0.14, 0.55, 0.2], elbowL: [1, 0, -0.3], fingerL: [0, 0, 0], curlL: [0.3, 0.3, 0.3],
  footL: [0.14, 0.12, -0.46], footLRot: [0.1, 1.2], footR: [-0.1, 0.09, 0.3] });

// The left arm straight up, one finger to the sky; the blade rests low in the right.
const aloft = T({ hip: [0, -0.02, 0], hipRot: [0, 0, 0], spine: [-0.05, 0, 0], head: [-0.08, 0, 0], handR: [-0.39, 0.93, 0.02], thumbR: [0.19, -0.54, 0.82],
  handL: [0.19, 1.93, 0.09], elbowL: [1, -0.2, 0], fingerL: [0, 1, 0], thumbL: [-0.93, -0.35, -0.03], curlL: [1, 0, 0.9], footL: [0.16, 0.09, -0.08],
  footR: [-0.13, 0.09, 0.1], footLRot: [0.5, 0], elbowR: [-0.82, 0.53, 0.23] });
const coil = T({ hip: [0, -0.3, -0.05], hipRot: [0.15, 0.1, 0], spine: [0.25, -0.5, 0], head: [-0.25, 0.4, 0], handR: [-0.39, 0.87, -0.06],
  thumbR: [0.52, 0.49, 0.7], handL: [0.3, 1.04, 0.18], elbowL: [0.78, -0.58, 0.23], fingerL: [0, 0, 0], curlL: [0.3, 0, 0.4], footL: [0.22, 0.09, -0.3],
  footR: [-0.16, 0.09, 0.3], elbowR: [-0.62, -0.67, -0.4], thumbL: [-0.86, 0.2, 0.48] }, loose);
const burst = T({ hip: [0, -0.06, 0.06], hipRot: [-0.05, 0.2, 0], spine: [-0.28, 0.2, 0], head: [-0.1, -0.2, 0], handR: [-0.63, 1.44, 0.07],
  elbowR: [0.68, -0.1, -0.73], thumbR: [-0.09, 0.9, 0.42], handL: [0.55, 1.35, 0.05], elbowL: [0.08, -0.27, -0.96], curlL: [0.05, 0, 0.1],
  fingerL: [0.26, 0.6, 0.76], thumbL: [-0.53, -0.63, 0.56] }, coil);
const cutA = T({ hip: [0, -0.24, 0.22], hipRot: [0.2, 0.7, 0], spine: [0.2, 0.3, 0], head: [-0.2, -0.85, 0], handR: [-0.25, 1.05, 0.65], elbowR: [-1, -0.01, -0.04],
  thumbR: [0.93, 0.17, 0.32], handL: [0.41, 1.12, -0.18], footR: [-0.09, 0.09, 0.6], footL: [0.14, 0.1, -0.35], elbowL: [0.35, -0.25, -0.9],
  thumbL: [0.34, 0.75, 0.57] }, loose);
const cutB = T({ hipRot: [0, 0.1, 0], spine: [-0.1, -0.45, 0], head: [0, 0.3, 0], handR: [-0.56, 1.39, 0.2], thumbR: [0.25, 0.1, 0.96],
  elbowR: [0.84, -0.53, -0.13], handL: [0.3, 1.1, -0.35], elbowL: [0.13, -0.88, -0.45], thumbL: [0.44, 0.72, -0.54] }, cutA);
const cutC = T({ spine: [0.3, -0.3, 0], handR: [-0.53, 0.88, 0.29], thumbR: [-0.36, -0.11, 0.92], elbowR: [0.25, -0.94, -0.24], handL: [0.3, 1.1, -0.35],
  elbowL: [0.5, -0.4, -1], thumbL: [0.1, 0.99, 0.1] }, cutA);
// Her back is turned here, so targets are written for the front and spun with the body.
const still = T({ spin: [Math.PI], hip: [0, -0.03, 0], hipRot: [0.02, -0.25, 0], spine: [0.04, 0, 0], head: [0.1, -0.75, 0], footL: [0.11, 0.09, -0.08],
  footR: [-0.1, 0.09, 0.12], handR: [-0.36, 0.9, -0.02], elbowR: [0.52, 0.73, -0.44], thumbR: [-0.18, 0.13, 0.98], handL: [0.3, 1.01, 0.23],
  elbowL: [0.7, -0.29, -0.65], thumbL: [-0.89, -0.45, 0.01] });
const tickOff = T({ spin: [Math.PI], hipRot: [0, 0.2, 0], spine: [-0.05, 0, 0], head: [0.05, -1.0, 0], handR: [-0.28, 0.87, -0.07], thumbR: [-0.53, -0.4, 0.75],
  handL: [0.09, 1.44, 0.23], elbowL: [0.6, -0.47, 0.65], fingerL: [-0.66, -0.05, 0.75], thumbL: [0.06, 0.05, -1], curlL: [1, 0, 0.6], footL: [0.11, 0.09, -0.08],
  footR: [-0.1, 0.09, 0.12], elbowR: [0.97, 0.04, -0.23] }, loose);
const struck = T({ hip: [0, -0.1, -0.16], hipRot: [-0.25, 0.3, 0.1], spine: [-0.35, 0.2, 0.1], head: [0.4, -0.2, 0.2], handR: [-0.55, 1.2, 0],
  thumbR: [0.67, -0.43, 0.61], handL: [0.45, 1.35, 0.15], elbowL: [1, -0.6, -0.3], footL: [0.17, 0.09, -0.34], elbowR: [-0.96, -0.15, 0.23],
  thumbL: [-0.76, 0.62, 0.21] }, loose);
const struck2 = T({ hipRot: [0.2, 0.7, -0.1], spine: [0.3, -0.25, -0.1], head: [-0.2, -0.9, -0.2], handR: [-0.35, 0.95, 0.3], handL: [0.3, 0.95, 0.25],
  hip: [-0.04, -0.2, -0.1], elbowR: [-0.73, -0.46, 0.5], thumbR: [-0.01, -0.73, -0.68], thumbL: [0, 0, 0] }, struck);
const airborne = T({ hip: [0, 0.1, 0], hipRot: [-1.25, 0.2, 0], spine: [-0.3, 0, 0], head: [-0.2, -0.2, 0], handR: [-0.55, 0.95, -0.1], thumbR: [-0.6, 0.63, -0.5],
  handL: [0.55, 1.05, -0.05], elbowL: [0.55, -0.38, 0.75], footL: [0.18, 1.0, 0.72], footR: [-0.14, 0.78, 0.8], footLRot: [0, 0.6], footRRot: [0, 0.6],
  kneeL: [0, 1, 0], kneeR: [0, 1, 0], elbowR: [-0.09, -0.87, -0.48], thumbL: [0.23, 0.11, -0.97] }, loose);

// Flung against the wall: back and head on it, arms and legs thrown wide, then sliding.
const pinned = T({ hip: [0, -0.02, -0.33], hipRot: [-0.04, 0, 0], spine: [-0.12, 0, 0], head: [-0.2, 0.15, 0.2], handL: [0.7, 1.66, -0.34],
  elbowL: [-0.46, -0.57, 0.68], fingerL: [0, 0, 0], handR: [-0.72, 1.5, -0.34], elbowR: [0.49, 0.26, 0.83], thumbR: [-0.55, -0.83, 0.09], footL: [0.44, 0.22, -0.3],
  footR: [-0.4, 0.14, -0.28], footLRot: [0.6, 0.5], footRRot: [-0.6, 0.5], kneeL: [0.6, 0, 1], kneeR: [-0.6, 0, 1], thumbL: [0.64, 0.49, -0.59] }, loose);
const rebound = T({ hip: [0, -0.04, -0.27], spine: [0.06, 0, 0], head: [0.1, 0.1, 0.15], handL: [0.66, 1.56, -0.24], handR: [-0.68, 1.4, -0.24],
  elbowR: [-0.14, 0.2, 0.97], thumbR: [-0.48, -0.88, -0.03], elbowL: [0.01, -0.1, 0.99], fingerL: [1, 0.4, 0], thumbL: [0, 0, 0] }, pinned);
const slid = T({ hip: [0.04, -0.34, -0.28], hipRot: [0.06, 0.1, 0.06], spine: [0.3, 0, 0.12], head: [0.65, 0.1, 0.35], handL: [0.52, 0.8, -0.26],
  fingerL: [0, 0, 0], handR: [-0.56, 0.76, -0.24], thumbR: [-0.06, -0.59, 0.81], footL: [0.28, 0.1, 0.02], footR: [-0.3, 0.1, -0.08], kneeL: [0.2, 0, 1],
  kneeR: [-0.2, 0, 1], footLRot: [0.4, 0.2], footRRot: [-0.4, 0.2], elbowR: [-0.28, 0.95, 0.1], elbowL: [0.53, 0.83, 0.19], thumbL: [-0.01, -0.95, -0.31] }, pinned);
// Back out of nowhere: low, one hand on the stone, eyes up.
const surfaced = T({ hip: [0.06, -0.52, -0.02], hipRot: [0.55, 0.35, 0], spine: [0.3, -0.1, 0], head: [-0.85, -0.3, 0], handL: [0.28, 0.28, 0.35],
  elbowL: [0.69, -0.7, -0.2], fingerL: [0, 0, 0], thumbL: [-1, 0, 0], curlL: [0, 0, 0], handR: [-0.4, 0.56, -0.03], elbowR: [0.09, -0.89, -0.44],
  thumbR: [-0.2, 0.37, -0.91], footL: [0.3, 0.12, -0.4], footR: [-0.2, 0.09, 0.3], footLRot: [0.6, 0.9] });
const rising = T({ hip: [0.02, -0.22, 0], hipRot: [0.25, 0.45, 0], spine: [0.12, 0, 0], head: [-0.3, -0.45, 0], handL: [0.3, 0.75, 0.05], handR: [-0.33, 0.73, 0.1],
  elbowR: [0.17, -0.36, -0.92], thumbR: [-0.98, 0.19, 0], elbowL: [-0.18, -0.64, -0.74], thumbL: [0.04, 0.26, 0.97] }, surfaced);
// Up after someone: stretched along the line to them, the blade trailing below, the free hand reaching.
const pushOff = T({ hip: [0, -0.2, 0], hipRot: [0.45, 0.35, 0], spine: [0.1, -0.1, 0], head: [-0.6, -0.3, 0], handR: [-0.37, 0.83, -0.06], thumbR: [0.11, 0.01, -0.99],
  handL: [0.19, 1.37, 0.44], elbowL: [0.75, 0.3, -0.59], fingerL: [0, 0, 0], curlL: [0.1, 0, 0.1], footL: [0.14, 0.14, -0.28],
  footR: [-0.09, 0.3, 0.2], elbowR: [-0.95, -0.15, -0.28] });
const soar = T({ hip: [0, 0.08, 0.05], hipRot: [0.3, 0.4, 0], spine: [-0.2, -0.15, 0], head: [-0.6, -0.35, 0], handR: [-0.34, 1.07, -0.08],
  elbowR: [-0.92, 0.34, -0.21], thumbR: [0.29, -0.18, -0.94], handL: [0.13, 1.87, 0.39], elbowL: [-0.08, 0.78, 0.62], footL: [0.14, 0.12, -0.42],
  footLRot: [0.4, 1.2], footR: [-0.1, 0.66, 0.28], footRRot: [0.05, 0.9], kneeR: [0, 0.3, 1], fingerL: [-0.14, 0.54, 0.83], thumbL: [-0.19, 0.45, 0.87] }, pushOff);
const { in: easeIn, out: easeOut, snap } = tamsinEase;

// The reach: the free hand darts out, the blade drawn back out of the way. On nothing, she overruns it.
const poised = T({ hip: [0, -0.14, -0.1], hipRot: [0, 0.3, 0], spine: [0.05, 0.1, 0], head: [0, -0.3, 0], handL: [0.23, 1.22, 0.2], elbowL: [1, -0.4, -0.5],
  fingerL: [-0.24, -0.07, 0.97], curlL: [0.1, 0, 0.1], handR: [-0.47, 1.01, -0.34], thumbR: [-0.55, -0.19, 0.81], thumbL: [-0.56, 0.82, 0.09] });
const dart = T({ hip: [0, -0.2, 0.3], hipRot: [0.2, -0.6, 0], spine: [0.1, -0.3, 0], head: [-0.25, 0.85, 0], handL: [0.07, 1.24, 0.95], elbowL: [0.78, -0.27, 0.56],
  fingerL: [-0.62, -0.1, 0.78], thumbL: [-0.03, 0.51, -0.86], curlL: [0.1, 0.05, 0.1], handR: [-0.37, 1.12, -0.23], thumbR: [-0.96, 0.29, -0.03],
  footL: [0.14, 0.09, 0.5], footR: [-0.14, 0.12, -0.28], footLRot: [0.2, 0], footRRot: [-0.5, 0.7], elbowR: [0.92, 0.36, -0.17] });
const overrun = T({ hip: [0.06, -0.3, 0.36], hipRot: [0.5, -0.5, 0.1], spine: [0.35, -0.2, 0.1], head: [-0.4, 0.6, 0.1], handL: [0.18, 0.7, 0.82],
  fingerL: [-0.02, -0.71, 0.7], handR: [-0.53, 0.89, 0], thumbR: [0.24, 0.97, 0.01], footL: [0.16, 0.09, 0.54], footR: [-0.16, 0.24, -0.22],
  elbowR: [0.25, -0.48, -0.84], elbowL: [1, -0.6, 0], thumbL: [0, 1, 0] }, dart);

// The throw: a hand at their collar, the shaft behind their back, then she turns and lets their weight go.
const collared = T({ hip: [0, -0.12, 0.18], hipRot: [0.12, -0.35, 0], spine: [0.05, -0.15, 0], head: [-0.05, 0.5, 0], handL: [0.08, 1.24, 0.66], elbowL: [1, -0.6, 0],
  fingerL: [-0.46, 0.54, 0.7], thumbL: [0.05, -0.14, -0.99], curlL: [0.8, 0.8, 0.6], handR: [-0.55, 1.1, 0.16], elbowR: [-0.42, -0.33, -0.84],
  thumbR: [0.15, 0.05, 1], footL: [0.16, 0.09, 0.24], footR: [-0.14, 0.09, -0.16] });
const hooked = T({ hip: [0, -0.16, 0.14], hipRot: [0.08, 0.15, 0], spine: [0.08, 0.2, 0], head: [-0.08, -0.15, 0], handR: [-0.44, 0.92, 0.5],
  elbowR: [-0.39, -0.86, -0.33], thumbR: [0.7, -0.34, 0.63], elbowL: [0.45, -0.43, -0.78], fingerL: [0, 0.2, 1], thumbL: [-0.87, 0.38, -0.3] }, collared);
const turning = T({ hip: [-0.14, -0.22, 0.14], hipRot: [0.18, -0.85, 0], spine: [0.1, -0.5, 0.08], head: [-0.05, 1.0, 0], handR: [-0.61, 0.98, 0.18],
  elbowR: [-0.27, -0.96, -0.12], thumbR: [0.55, -0.04, 0.84], handL: [-0.05, 1.28, 0.48], footL: [0.2, 0.09, 0.26], footR: [-0.3, 0.09, -0.24], footRRot: [-1.2, 0],
  elbowL: [-0.35, -0.58, -0.74], fingerL: [-0.11, 0.69, 0.72], thumbL: [-0.09, -0.79, -0.6] }, collared);
const slung = T({ hip: [0, -0.14, 0.18], hipRot: [0.08, 0.35, 0], spine: [-0.08, 0.35, 0], head: [-0.15, -0.6, 0], handR: [-0.48, 1.39, 0.41], elbowR: [-1, -0.6, 0],
  thumbR: [0.27, 0.32, 0.91], handL: [0.4, 1.22, 0.11], elbowL: [-0.38, -0.57, -0.73], fingerL: [0, 0, 0], curlL: [0.1, 0, 0.1], footR: [-0.14, 0.09, 0.34],
  footL: [0.18, 0.09, -0.2], thumbL: [-0.74, -0.39, 0.55] }, collared);
const poisedAfter = T({ hip: [0, -0.04, 0.06], hipRot: [0, 0.5, 0], spine: [-0.1, 0.2, 0], head: [-0.1, -0.6, 0], handR: [-0.66, 1.32, 0.08], thumbR: [-0.37, 0.6, 0.71],
  handL: [0.32, 1, 0.19], elbowL: [0.5, -0.8, 0.33], fingerL: [0, 0, 0], curlL: [0.3, 0.2, 0.3], elbowR: [-0.99, -0.1, -0.12], thumbL: [-0.7, 0.2, 0.69] }, slung);

/** Their own weight does the work: hooked behind the back, drawn round her and slung away. */
const hookThrow: ThrowLook = {
  grips: [{ side: 'L', bone: 'spine3', off: [0.04, 0.02, 0.16], until: 20 }],
  clutch: [{ side: 'L', bone: 'handL', off: [0.03, -0.02, 0], until: 17 }, { side: 'R', bone: 'handL', off: [-0.03, 0.03, 0], until: 17 }],
  victim: [
    ...CAUGHT,
    { t: 10, at: [0, 0.06, -0.05], yaw: 0, pose: { hipRot: [-0.05, 0, 0], spine: [-0.05, 0, 0], head: [-0.3, 0, 0], footL: [0.17, 0.14, 0.1], footR: [-0.15, 0.18, -0.08],
      footLRot: [0.3, 0.9], footRRot: [-0.3, 0.9] } },
    { t: 15, at: [-0.18, 0.1, -0.12], yaw: -0.45, pose: { hipRot: [-0.3, 0, -0.15], spine: [-0.25, 0, 0], head: [-0.3, 0, 0], footL: [0.18, 0.2, 0.34], footR: [-0.14, 0.14, 0.14],
      footLRot: [0.3, 0.3], footRRot: [-0.3, 0.6] } },
    { t: 19, at: [-0.36, 0.18, -0.08], yaw: -0.95, pose: { hipRot: [-0.6, 0, -0.3], spine: [-0.35, 0, -0.1], head: [-0.25, 0, -0.2], footL: [0.22, 0.42, 0.55], footR: [-0.16, 0.2, 0.34],
      footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0, 1, 0.4], kneeR: [0, 1, 0.4] } },
    { t: 22, at: [-0.28, 0.34, 0.24], yaw: -0.8, pose: { hipRot: [-1.0, 0, -0.2], spine: [-0.35, 0, 0], head: [-0.3, 0, 0], footL: [0.22, 0.72, 0.58], footR: [-0.16, 0.42, 0.46],
      footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0, 1, 0], kneeR: [0, 1, 0.3] } },
  ],
};

/** Wound up like a spring: sunk onto the back leg, the chest turned away over the hips, the blade held behind and the free hand out and open. */
const waiting = T({ hip: [0.08, -0.2, -0.12], hipRot: [0.1, -0.12, 0.1], spine: [0.08, -0.62, -0.2],
  handR: [-0.27, 0.745, -0.2], elbowR: [0.97, 0, -0.26], thumbR: [-0.42, 0.03, -0.9], curlR: [1, 1, 2],
  handL: [0.19, 1.14, 0.46], elbowL: [1, -0.8, -0.2], fingerL: [-0.15, 0.55, 0.8], thumbL: [-0.85, 0.4, 0.1], curlL: [0.14, 0.05, 0],
  footL: [0.22, 0.09, -0.29], footR: [-0.13, 0.09, 0.355], footLRot: [1.15, 0], footRRot: [-0.05, 0], kneeL: [0.85, 0, 0.5], kneeR: [-0.15, 0, 1] });

function alive(seconds: number, p: Float32Array): void {
  breathe(p, seconds, 0.27, 0.012);
  shiftWeight(p, seconds, 0.11, 0.016);
  // Her own: the grip on the shaft eases and takes hold again, and the free fingers stir against it.
  const ease = Math.max(0, wave(seconds, 0.3, 0.4));
  p[LAYOUT.curlR[0]]! -= ease * 0.22;
  p[LAYOUT.curlR[0] + 1]! -= ease * 0.18;
  p[LAYOUT.curlL[0]]! += ease * 0.16;
  p[LAYOUT.curlL[0] + 1]! += wave(seconds, 0.22, 2) * 0.05;
}

export const TAMSIN_STYLE: FighterStyle = {
  stance: S,
  idle: { pose: waiting, alive, head: [0.03, 0, 0.11] },
  loose: T({ thumbR: [-0.65, -0.35, -0.6], elbowR: [0.85, 0, -0.5] }, loose),
  clips: {
    idle: ['Idle_Loop', 0.8], run: ['Sprint_Loop', 1.05], jump: ['Jump_Start', 1.6], fall: ['Jump_Loop', 1], land: ['Jump_Land', 2.2],
    dash: ['Sprint_Loop', 0.4], death: ['Death01', 1],
  },
  adjust,
  carriage,
  moves: TAMSIN_MOVES,
  gaze: -0.12,
  step: { handR: [-0.4, 0.9, 0.1], elbowR: [-0.3, -0.2, -1], thumbR: [-0.3, 0.1, 0.95], twoHand: [0, 0], handL: [0.34, 1.05, 0.3], elbowL: [0.5, -0.6, -0.6],
    fingerL: [0, 0, 0] },
  flinch: { drop: [0.11, 0.22], blade: true, square: true, curl: 0.2 },
  solids: [],
  rollAim: [-1, 0.05, -0.2],
  throwing: hookThrow,
  states: {
    grab: grabKeys(S, dart, overrun).map((k) => (k.t === 3 ? key(3, poised, easeOutCubic) : k.t === 6 ? key(6, dart, (x) => x) : k)),
    throwing: [key(0, collared), key(8, hooked, easeOutCubic), key(12, hooked), key(18, turning), key(22, slung, easeInCubic), key(28, poisedAfter, easeOutCubic),
      key(31, poisedAfter), key(40, S)],
    chase: [key(0, pushOff), key(3, soar, snap), key(12, soar)],
    splat: [key(0, pinned), key(4, rebound, easeOut), key(9, pinned), key(14, pinned), key(34, slid, easeIn)],
    slip: [key(0, surfaced), key(4, surfaced), key(8, rising), key(12, S)],
    guard: [key(0, S), key(4, guard, snap)],
    guardHit: [key(0, recoil), key(4, recoil), key(14, guard)],
    stagger: [key(0, guard), key(5, open, snap), key(17, hangL), key(30, hangR), key(43, hangL), key(56, hangR), key(70, hangL)],
    dropped: [key(0, guard), key(5, dropped, snap), key(22, sinking), key(40, sinking)],
    perfectGuard: [key(0, guard), key(6, rewind, snap), key(22, rewind), key(34, S)],
    intro: [key(0, still), key(14, still), key(34, salute), key(42, salute), key(56, loupe, easeOut), key(70, loupe), key(77, T({ handL: [0.34, 1.42, 0.38], elbowL: [1, -0.5, -0.2] }, loupe)), key(88, S)],
    win: [key(0, S), key(16, salute), key(28, salute), key(48, shouldered, easeOutBack), key(200, shouldered)],
    lose: [key(0, reel), key(24, sway), key(52, kneel, easeIn), key(200, kneel)],
  },
  cine: {
    sign: [key(0, T({ handL: [0.21, 1.17, 0.32], elbowL: [0.68, -0.7, -0.22], fingerL: [-0.34, 0.73, 0.6], thumbL: [0.22, -0.72, -0.65] })), key(0.3, aloft, easeOutBack), key(1, T({ hip: [0, -0.04, 0], head: [0.02, 0, 0], handR: [-0.42, 0.91, -0.01], elbowR: [-0.63, 0.75, 0.18], thumbR: [0.11, -0.57, 0.81],
      handL: [0.2, 2, 0.1], thumbL: [-0.6, 0, 0.8] }, aloft))],
    charge: [key(0, S), key(0.4, coil, easeOut), key(1, T({ hip: [0, -0.36, -0.07], spine: [0.3, -0.62, 0], handR: [-0.58, 0.82, -0.2], elbowR: [-0.68, 0.66, 0.32], thumbR: [0.1, -0.47, -0.88],
      handL: [0.07, 1.05, 0.43], elbowL: [0.52, -0.26, 0.81], fingerL: [0, 0, 0], thumbL: [-0.62, 0.45, -0.64] }, coil))],
    release: [key(0, coil), key(0.25, burst, snap), key(1, T({ hip: [0, -0.02, 0.06], spine: [-0.34, 0.25, 0], handR: [-0.69, 1.46, 0.15], elbowR: [0.1, -0.49, -0.87], thumbR: [-0.32, 0.94, -0.16],
      elbowL: [0.5, -1, 0], fingerL: [0.63, 0.76, 0.18], thumbL: [-0.35, 0.41, -0.84] }, burst))],
    strike: [key(0, coil), key(0.14, cutA, snap), key(0.34, cutA), key(0.45, cutB, snap), key(0.64, cutB), key(0.76, cutC, snap), key(1, cutC)],
    finish: [key(0, cutA), key(0.3, still), key(0.6, still), key(0.7, tickOff, snap), key(1, tickOff)],
    victim: [key(0, S), key(0.08, struck, snap), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
    victimAir: [key(0, struck), key(0.3, airborne, easeOut), key(1, T({ hipRot: [-1.5, 0.2, 0], handR: [-0.5, 0.85, -0.3], elbowR: [-0.32, -0.37, -0.87], thumbR: [-0.4, 0.9, -0.16], elbowL: [0.2, 0.98, 0.02],
      thumbL: [0.22, -0.87, -0.44] }, airborne))],
    aftermath: [key(0, shouldered), key(0.5, salute), key(1, T({ head: [0.12, -0.3, 0], handR: [-0.16, 1.22, 0.3], elbowR: [-1, -0.8, 0], thumbR: [0, 1, 0], handL: [0.32, 1, 0.2], elbowL: [-0.14, 0.7, 0.7],
      thumbL: [-0.24, -0.97, 0.11] }, salute))],
  },
};
