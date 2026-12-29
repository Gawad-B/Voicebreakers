import { easeInCubic, easeOutCubic, easeOutExpo } from '../core/math';
import type { MoveDef } from '../core/types';
import type { FighterStyle, Strike } from './style';
import { strikeKeys } from './style';
import { key, LAYOUT, makePose, mixPose } from './poseParams';
import type { Key, PoseSpec } from './poseParams';

const TAU = Math.PI * 2;

/**
 * Side-on, right foot forward: the weapon arm hangs straight down from the shoulder with the blade low ahead of her, the
 * free hand is out in front of the coat.
 */
export const TAMSIN_STANCE = makePose(null, {
  hip: [0, -0.04, 0], hipRot: [0, 0.45, 0], spine: [0.02, 0.05, 0], head: [0, -0.45, 0],
  handL: [0.37, 0.92, 0.07], elbowL: [1, -0.5, -0.4], curlL: [0.3, 0.2, 0.3],
  handR: [-0.39, 0.91, 0.02], elbowR: [-0.1, 0, -1], thumbR: [-0.2, -0.26, 0.95], curlR: [1, 1, 2],
  footL: [0.14, 0.09, -0.17], footR: [-0.09, 0.09, 0.22], footLRot: [1.0, 0], footRRot: [0.05, 0], grip: [1], weapon: [1],
});

/**
 * One of her poses. A left hand that takes hold of the shaft lies along it, whichever way that points, and closes round it:
 * a thumb at 2 goes round it too.
 */
export function tamsinPose(spec: PoseSpec, base: Float32Array = TAMSIN_STANCE): Float32Array {
  const pose = makePose(base, spec);
  const [along, length] = LAYOUT.thumbR;
  if (pose[LAYOUT.twoHand[0]]! > 0) {
    pose.copyWithin(LAYOUT.thumbL[0], along, along + length);
    if (!spec.curlL) pose.set([1, 1, 2], LAYOUT.curlL[0]);
  } else if (base[LAYOUT.twoHand[0]]! > 0 && !spec.thumbL) pose.fill(0, LAYOUT.thumbL[0], LAYOUT.thumbL[0] + length);
  return pose;
}
const T = tamsinPose;
const R = TAMSIN_STANCE;

/** Legs drawn up, for the blows struck in the air. */
const ALOFT = T({ footL: [0.13, 0.4, -0.12], footR: [-0.09, 0.3, 0.14] });

/** One pace, but for a soft start and a soft end. */
const evenly = (x: number): number => (x < 0.15 ? (x * x) / 0.255 : x > 0.85 ? 1 - ((1 - x) * (1 - x)) / 0.255 : (x - 0.075) / 0.85);
/** How far the blade itself swings on while hand and body follow through, and the share of the recovery that takes. */
const CARRY = 0.2;
const CARRY_TIME = 0.2;

/**
 * A strike with the blade out. Its point is over a metre from her hand, so it cannot come home in the bursts a fist
 * does: it swings on a little and returns to the guard in one even turn. `home`: what is not on the straight way there,
 * at even steps of it, where hands or haft would go through her.
 */
function cut(def: MoveDef, ready: Float32Array, s: Strike, home: readonly PoseSpec[] = []): Key[] {
  const end = def.startup + def.active;
  const rest = s.rest ?? ready;
  const [aim, length] = LAYOUT.thumbR;
  const swung = s.follow.slice();
  swung.set(mixPose(s.through ?? s.strike, s.follow, CARRY).subarray(aim, aim + length), aim);
  return [
    ...strikeKeys(def, ready, s).filter((k) => k.t <= end),
    key(end + def.recovery * CARRY_TIME, swung, easeOutCubic),
    ...[...home, {}].map((by, i, steps) => {
      const [from, to] = [evenly(i / steps.length), evenly((i + 1) / steps.length)];
      const part = (i + 1) / steps.length;
      return key(end + def.recovery * (CARRY_TIME + (1 - CARRY_TIME) * part), part < 1 ? T(by, mixPose(swung, rest, to)) : rest,
        (x) => (evenly((i + x) / steps.length) - from) / (to - from));
    }),
  ];
}

export const TAMSIN_MOVES: FighterStyle['moves'] = {
  // Flat cut from her right to her left.
  light1: (def) => cut(def, R, {
    wind: T({ hip: [0, -0.09, -0.06], hipRot: [0, 0.15, 0], spine: [0.05, -0.6, 0], head: [0, 0.35, 0], handR: [-0.42, 0.9, 0.08],
      elbowR: [0.64, 0.33, -0.7], thumbR: [-0.54, 0.48, 0.69], handL: [0.61, 1.14, 0.01], fingerL: [0.64, -0.74, 0.19], thumbL: [-0.39, -0.19, 0.9],
      elbowL: [-0.04, 0.45, -0.89] }),
    strike: T({ hip: [0, -0.11, 0.14], hipRot: [0.07, 0.6, 0], spine: [0.1, 0.2, 0], head: [0, -0.7, 0], handR: [-0.33, 0.91, 0.47],
      elbowR: [-0.33, -0.59, -0.74], thumbR: [0.17, 0.22, 0.96], footR: [-0.09, 0.09, 0.42], handL: [0.57, 1.18, 0.08], elbowL: [-0.27, 0.06, -0.96],
      fingerL: [0, 0, 0], thumbL: [-0.17, -0.11, 0.98] }),
    through: T({ hip: [0, -0.11, 0.15], hipRot: [0.07, 0.68, 0], spine: [0.1, 0.45, 0], head: [0, -0.95, 0], handR: [0.01, 0.94, 0.59],
      elbowR: [-0.73, 0.6, -0.32], thumbR: [0.98, 0.12, 0.14], footR: [-0.09, 0.09, 0.42], elbowL: [-0.21, -0.21, -0.95], thumbL: [-0.16, 0.32, 0.93],
      handL: [0.57, 1.24, 0.03] }),
    follow: T({ hip: [0, -0.1, 0.11], hipRot: [0.08, 0.7, 0], spine: [0.1, 0.55, 0], head: [0, -1.05, 0], handR: [-0.35, 1.05, 0.63],
      elbowR: [-0.92, 0.23, 0.33], thumbR: [0.72, 0.36, 0.59], footR: [-0.09, 0.09, 0.38], elbowL: [-0.92, 0.23, -0.31], thumbL: [-0.69, 0.35, 0.64],
      handL: [0.58, 1.24, 0] }),
  }),
  // Backhand returning as a rising diagonal.
  light2: (def) => cut(def, R, {
    wind: T({ hip: [0, -0.17, 0], hipRot: [0.12, 0.75, 0], spine: [0.2, 0.55, 0.12], head: [-0.05, -1.15, 0], handR: [-0.11, 0.74, 0.47],
      elbowR: [-0.96, 0.17, 0.22], thumbR: [0.75, 0.03, 0.66], thumbL: [-0.85, 0.19, 0.5], elbowL: [0.8, -0.31, -0.52], fingerL: [0, 0, 0],
      handL: [0.56, 1.29, -0.03] }),
    strike: T({ hip: [0, -0.04, 0.16], hipRot: [-0.02, 0.3, 0], spine: [-0.06, -0.15, -0.05], head: [0, -0.15, 0], handR: [-0.3, 1.09, 0.59],
      elbowR: [-0.79, 0.38, -0.48], thumbR: [0.1, 0.41, 0.91], footR: [-0.09, 0.09, 0.44], handL: [0.56, 1.04, 0.14], thumbL: [0.24, -0.42, 0.88],
      elbowL: [0.08, -0.5, -0.86] }),
    through: T({ hip: [0, 0, 0.14], hipRot: [-0.04, 0.12, 0], spine: [-0.12, -0.5, -0.1], head: [0, 0.3, 0], handR: [-0.56, 1.12, 0.11],
      elbowR: [0.72, 0.12, -0.69], thumbR: [-0.61, 0.78, 0.14], footR: [-0.09, 0.09, 0.44], elbowL: [-0.45, -0.14, -0.88], thumbL: [-0.29, 0.35, 0.89],
      handL: [0.62, 1.35, 0.39] }),
    follow: T({ hip: [0, -0.04, 0.1], hipRot: [-0.02, 0.05, 0], spine: [-0.08, -0.65, -0.08], head: [0, 0.5, 0], handR: [-0.58, 1.2, -0.07],
      thumbR: [-0.65, 0.59, -0.48], footR: [-0.09, 0.09, 0.36], elbowR: [-0.14, -0.29, -0.95], handL: [0.55, 1.1, 0.4], elbowL: [0.47, -0.47, -0.74],
      thumbL: [-0.44, 0.73, 0.52] }),
  }),
  // The blade is out at the opponent on the first active tick, then the whole body carries it round.
  light3: (def) => {
    const wind = T({ hip: [0, -0.2, 0], spine: [0.15, -0.65, 0], head: [0, 0.5, 0], handR: [-0.27, 0.79, 0.24], thumbR: [0, 0.69, 0.73], spin: [-0.6],
      elbowR: [-0.96, -0.13, -0.25], thumbL: [0.66, 0.61, 0.44], handL: [0, 0.8, -0.29], elbowL: [-0.39, -0.33, -0.86] });
    const hit = T({ hip: [0, -0.18, 0.12], hipRot: [0.1, 0.5, 0], spine: [0.08, 0.15, 0.1], head: [0, -0.55, 0], handR: [-0.2, 0.73, 0.35],
      elbowR: [0.04, 0.98, -0.21], thumbR: [0.08, 0.3, 0.95], handL: [0.3, 0.88, -0.1], fingerL: [0.47, -0.7, -0.53], elbowL: [-0.19, -0.56, -0.81],
      thumbL: [0.88, 0.47, 0.13] });
    const keys = cut(def, R, {
      wind, strike: hit,
      through: T({ spin: [TAU], handR: [-0.36, 0.74, 0.16], thumbR: [-0.91, 0.31, 0.25], thumbL: [-0.63, -0.33, 0.71], handL: [0.28, 0.75, 0.25],
        elbowL: [0.43, 0.85, -0.3], elbowR: [-0.07, -0.97, -0.22], fingerL: [0.4, -0.63, 0.66] }, hit),
      follow: T({ spin: [TAU + 0.35], handR: [-0.57, 0.94, 0.05], thumbR: [0.92, -0.38, 0.07], hip: [0, -0.22, 0.06], spine: [0.2, -0.25, 0],
        elbowR: [-0.59, -0.73, -0.35], handL: [0.57, 0.9, 0.31], elbowL: [0.92, 0.27, -0.3], thumbL: [-0.35, -0.24, 0.9], fingerL: [0, 0, 0] }, hit),
      rest: T({ spin: [TAU] }),
    });
    // An even turn, so the sweep is seen all the way round.
    keys.find((k) => k.t === def.startup + def.active)!.ease = (x) => x;
    return keys;
  },
  // Deep two-handed scoop that launches.
  light4: (def) => cut(def, R, {
    // The left hand is out at her side: on the haft behind her it would reach through her waist. It takes hold on the way up.
    wind: T({ hip: [0, -0.34, -0.06], hipRot: [0.32, 0.3, 0], spine: [0.32, -0.5, 0], head: [-0.3, 0.15, 0], handR: [-0.35, 0.56, 0.07],
      elbowR: [0.54, 0.84, -0.01], thumbR: [-0.79, 0.52, -0.31], handL: [0.31, 0.79, 0.52], elbowL: [0.84, -0.37, -0.39], fingerL: [0, 0, 0],
      curlL: [0.25, 0.1, 0.1], footL: [0.18, 0.09, -0.3], thumbL: [-0.46, 0.82, -0.34] }),
    via: T({ hip: [0, -0.3, 0.08], hipRot: [0.2, 0.35, 0], spine: [0.25, -0.2, 0], handR: [-0.38, 0.9, 0.56], thumbR: [-0.71, 0.02, 0.7],
      handL: [0.46, 1.35, 0.44], elbowL: [1, -0.4, 0], fingerL: [0, 0, 0], curlL: [0.4, 0.3, 0.2], footR: [-0.09, 0.09, 0.42], elbowR: [0.24, -0.55, -0.8],
      thumbL: [-0.43, 0.73, 0.53] }),
    strike: T({ hip: [0, -0.02, 0.22], hipRot: [-0.05, 0.3, 0], spine: [-0.15, 0.1, 0], head: [-0.2, -0.4, 0], handR: [0.14, 1.09, 0.53],
      elbowR: [0.69, -0.71, -0.14], thumbR: [-0.24, 0.56, 0.8], twoHand: [1, 0.12], footR: [-0.09, 0.09, 0.48], handL: [1.2, 1.24, 0.66],
      elbowL: [0.76, -0.08, -0.64] }),
    through: T({ hip: [0, 0.03, 0.2], hipRot: [-0.1, 0.3, 0], spine: [-0.26, 0.2, 0], head: [-0.35, -0.45, 0], handR: [0.06, 1.55, 0.57],
      elbowR: [-0.81, -0.57, -0.13], thumbR: [-0.06, 0.99, -0.15], twoHand: [1, 0.12], footR: [-0.09, 0.09, 0.46], footLRot: [0.8, 0.6], footL: [0.14, 0.13, -0.14],
      elbowL: [0.74, -0.57, -0.35] }),
    follow: T({ hip: [0, 0.05, 0.16], hipRot: [-0.14, 0.3, 0], spine: [-0.34, 0.25, 0], head: [-0.45, -0.45, 0], handR: [-0.04, 1.69, 0.43],
      elbowR: [-0.85, -0.26, 0.45], thumbR: [0.18, -0.23, -0.96], twoHand: [1, 0.12], footR: [-0.09, 0.09, 0.42], footLRot: [0.8, 0.7], footL: [0.14, 0.15, -0.12],
      handL: [0.04, 1.69, 0.49], elbowL: [0.33, -0.94, -0.04] }),
  }, [
    { handR: [-0.17, 1.42, 0.49], handL: [-0.1, 1.57, 0.38], elbowL: [1, -0.6, 0], twoHand: [0, 0.22], thumbR: [-0.14, 0.98, 0.12],
      elbowR: [-0.74, -0.57, 0.36] },
    { handR: [-0.43, 1.05, 0.37], handL: [0.36, 1.12, 0.3], elbowL: [0.31, -0.45, -0.84], twoHand: [0, 0], elbowR: [-0.93, -0.35, 0.16],
      thumbR: [0.01, 0.43, 0.9] },
  ]),
  // Two-handed diagonal cut, from over her right shoulder down to her left knee.
  heavy1: (def) => cut(def, R, {
    wind: T({ hip: [-0.04, -0.08, -0.14], hipRot: [-0.08, -0.05, 0.04], spine: [-0.22, -0.55, 0.1], head: [0.1, 0.55, 0], handR: [-0.45, 1.35, 0.04],
      elbowR: [-0.16, -0.81, 0.56], thumbR: [0.166, 0.291, -0.942], twoHand: [1, 0.12], elbowL: [-0.88, -0.42, 0.22], footR: [-0.1, 0.11, 0.14],
      handL: [-0.75, 1.48, -0.03] }),
    via: T({ hip: [0, -0.06, 0.04], hipRot: [0, 0.35, 0], spine: [-0.08, -0.2, 0], handR: [-0.4, 1.13, 0.1], elbowR: [-0.17, 0.11, 0.98],
      thumbR: [0.28, -0.94, -0.21], twoHand: [1, 0.12], footR: [-0.1, 0.18, 0.38], fingerL: [-0.71, -0.05, -0.7], elbowL: [0.85, 0.4, 0.35],
      handL: [0.9, 1.96, -1.24] }),
    strike: T({ hip: [0, -0.16, 0.18], hipRot: [0.14, 0.6, 0], spine: [0.2, 0.15, -0.06], head: [-0.15, -0.75, 0], handR: [-0.38, 1.07, 0.34],
      elbowR: [-0.53, 0.37, 0.76], thumbR: [0.74, -0.42, 0.53], twoHand: [1, 0.26], footR: [-0.1, 0.09, 0.54], elbowL: [-0.18, 0.86, 0.47],
      fingerL: [-0.74, -0.68, -0.04] }),
    through: T({ hip: [0.04, -0.32, 0.2], hipRot: [0.28, 0.75, 0], spine: [0.36, 0.4, -0.12], head: [-0.4, -1.05, 0], handR: [-0.14, 0.69, 0.61],
      elbowR: [-0.87, 0.4, -0.28], thumbR: [0.84, 0.53, 0.13], twoHand: [1, 0.42], footR: [-0.1, 0.09, 0.54], elbowL: [-0.96, 0.21, -0.19],
      fingerL: [0.08, -0.31, 0.95] }),
    follow: T({ hip: [0.05, -0.34, 0.16], hipRot: [0.3, 0.8, 0], spine: [0.36, 0.52, -0.12], head: [-0.4, -1.15, 0], handR: [0.08, 0.85, 0.65],
      elbowR: [-0.91, 0.2, 0.36], thumbR: [0.44, 0.63, -0.64], twoHand: [1, 0.14], footR: [-0.1, 0.09, 0.5], handL: [-0.24, 0.82, 0.67],
      elbowL: [-0.88, -0.3, 0.38] }),
  }, [
    // The left hand goes home round her hip.
    { handL: [0.44, 1.12, 0.34], elbowL: [1, -0.5, -0.3], fingerL: [0, 0, 0], twoHand: [0, 0.2] },
  ]),
  // Wide two-handed backhand at hip height, the back foot dragging round after it.
  heavy2: (def) => cut(def, R, {
    wind: T({ hip: [0.06, -0.24, -0.04], hipRot: [0.12, 0.9, 0], spine: [0.2, 0.6, 0], head: [-0.15, -1.35, 0], handR: [0.24, 0.71, 0.32],
      elbowR: [-0.73, 0.2, 0.66], thumbR: [0.61, 0.78, -0.14], twoHand: [1, 0.35], elbowL: [-0.26, -0.51, -0.82], footL: [0.22, 0.09, -0.28],
      handL: [0.16, 0.92, 0.36] }),
    via: T({ hip: [0.02, -0.27, 0.08], hipRot: [0.12, 0.65, 0], spine: [0.16, 0.2, 0], head: [-0.15, -0.8, 0], handR: [0.32, 0.78, 0.48],
      elbowR: [-0.7, -0.6, 0.3], thumbR: [0.75, 0.42, 0.51], twoHand: [1, 0.26], elbowL: [0.29, -0.32, -0.9], fingerL: [0.68, -0.55, 0.48] }),
    strike: T({ hip: [0, -0.32, 0.22], hipRot: [0.24, 0.32, 0], spine: [0.24, -0.12, 0], head: [-0.4, -0.2, 0], handR: [0.12, 0.68, 0.59],
      elbowR: [-0.49, -0.68, -0.55], thumbR: [-0.11, 0.09, 0.99], twoHand: [1, 0.12], footR: [-0.1, 0.09, 0.54], elbowL: [0.72, -0.46, -0.53],
      fingerL: [-0.17, -0.79, 0.58] }),
    through: T({ hip: [-0.05, -0.24, 0.18], hipRot: [0.08, -0.2, 0], spine: [0.05, -0.5, 0], head: [-0.1, 0.65, 0], handR: [-0.4, 0.93, 0.56],
      elbowR: [-0.32, -0.88, 0.35], thumbR: [-0.3, 0.88, -0.36], twoHand: [1, 0.32], footR: [-0.1, 0.09, 0.52], footL: [0.32, 0.12, 0.02], footLRot: [0.6, 0.7],
      elbowL: [0.75, 0.1, 0.65], fingerL: [-0.96, 0.22, 0.19] }),
    follow: T({ hip: [-0.07, -0.19, 0.1], hipRot: [0.05, -0.4, 0], spine: [0, -0.55, 0], head: [0, 0.85, 0], handR: [-0.44, 1.12, 0.29],
      elbowR: [-0.55, -0.51, 0.66], thumbR: [0.38, 0.91, -0.15], twoHand: [1, 0.26], footR: [-0.1, 0.09, 0.5], footL: [0.32, 0.09, 0.14], footLRot: [0.3, 0],
      handL: [-1.32, 1.19, 0.59], elbowL: [0.11, -0.07, 0.99] }),
  }),
  // Underarm half-moon from low on her right to high over her head, up on her toes.
  heavy3: (def) => cut(def, R, {
    wind: T({ hip: [-0.06, -0.38, -0.1], hipRot: [0.28, 0, 0.06], spine: [0.32, -0.6, 0.12], head: [-0.45, 0.55, 0], handR: [-0.56, 0.55, -0.04],
      elbowR: [-0.4, -0.9, 0.14], thumbR: [0.17, 0.3, -0.94], handL: [0.32, 0.75, 0.42], elbowL: [0.71, -0.1, -0.7], fingerL: [0, 0, 0], curlL: [0.15, 0, 0.2],
      footL: [0.22, 0.09, -0.3], footR: [-0.14, 0.09, 0.26], thumbL: [-0.83, 0.55, -0.05] }),
    via: T({ hip: [0, -0.36, 0.08], hipRot: [0.24, 0.3, 0], spine: [0.24, -0.25, 0], handR: [-0.43, 0.88, 0.41], elbowR: [-0.56, 0.38, 0.74],
      thumbR: [0.64, -0.74, -0.17], handL: [0.25, 0.83, 0.68], fingerL: [0, 0, 0], footR: [-0.1, 0.09, 0.46], thumbL: [-0.39, 0.58, 0.72],
      elbowL: [0.36, -0.7, -0.61] }),
    strike: T({ hip: [0, 0, 0.22], hipRot: [-0.05, 0.55, 0], spine: [-0.14, 0.15, 0], head: [-0.1, -0.65, 0], handR: [-0.49, 1.33, 0.63],
      elbowR: [-0.67, 0.68, -0.31], thumbR: [0.29, 0.39, 0.87], handL: [0.35, 1.24, 0.39], elbowL: [1, -0.3, -0.4], fingerL: [0, 0, 0], footL: [0.14, 0.15, -0.1],
      footLRot: [0.7, 0.8], footR: [-0.09, 0.13, 0.46], footRRot: [0.05, 0.5], thumbL: [-0.93, 0.35, 0.1] }),
    through: T({ hip: [0, 0.08, 0.2], hipRot: [-0.16, 0.55, 0], spine: [-0.32, 0.25, 0], head: [-0.32, -0.7, 0], handR: [-0.57, 1.82, 0.36],
      elbowR: [-0.83, -0.49, -0.27], thumbR: [0.36, 0.93, -0.07], handL: [0.37, 1.48, -0.09], elbowL: [0.77, -0.04, -0.63], footL: [0.14, 0.2, -0.08],
      footLRot: [0.7, 1.0], footR: [-0.09, 0.16, 0.44], footRRot: [0.05, 0.75], thumbL: [-0.72, 0.14, 0.67] }),
    follow: T({ hip: [0, 0.09, 0.17], hipRot: [-0.2, 0.55, 0], spine: [-0.38, 0.3, 0], head: [-0.35, -0.75, 0], handR: [-0.75, 1.43, 0.15],
      elbowR: [-0.97, -0.25, -0.06], thumbR: [-0.12, 0.94, -0.31], handL: [0.23, 1.17, -0.09], elbowL: [0.15, -0.39, -0.91], footL: [0.14, 0.2, -0.08],
      footLRot: [0.7, 1.0], footR: [-0.09, 0.16, 0.42], footRRot: [0.05, 0.75], thumbL: [-0.52, 0.25, 0.82] }),
  }),
  // Feet planted wide, a two-handed swing through the foe as if felling a tree, the body wound out at the end.
  smash: (def) => cut(def, R, {
    wind: T({ hip: [-0.08, -0.26, -0.1], hipRot: [0.08, -0.25, 0.08], spine: [0.1, -0.8, 0.06], head: [-0.1, 0.95, 0], handR: [-0.492, 0.975, 0.16],
      elbowR: [-0.9, -0.38, 0.23], thumbR: [0.25, 0.96, -0.14], twoHand: [1, 0.14], elbowL: [-0.37, -0.34, 0.86], footL: [0.34, 0.09, -0.26],
      footR: [-0.3, 0.09, 0.26], footLRot: [0.9, 0], footRRot: [-0.3, 0], handL: [-0.66, 0.96, 0.24], fingerL: [-0.97, 0, 0.25] }),
    via: T({ hip: [-0.02, -0.29, 0.05], hipRot: [0.1, 0.2, 0], spine: [0.1, -0.3, 0], head: [-0.12, 0.1, 0], handR: [-0.47, 1.2, 0.14],
      elbowR: [-0.86, -0.35, -0.37], thumbR: [0.72, 0.64, 0.26], twoHand: [1, 0.34], footL: [0.36, 0.09, -0.26], footR: [-0.3, 0.09, 0.42],
      elbowL: [-0.02, -0.95, 0.3], fingerL: [-0.78, 0.43, 0.45] }),
    strike: T({ hip: [0, -0.28, 0.04], hipRot: [-0.04, 0.55, 0], spine: [-0.12, 0.05, 0.1], head: [0.08, -0.57, -0.08], handR: [-0.37, 1.31, 0.144],
      elbowR: [-0.27, -0.6, -0.75], thumbR: [0.46, 0.06, 0.89], twoHand: [1, 0.14], footL: [0.3, 0.09, -0.48], footR: [-0.24, 0.09, 0.56], footLRot: [1.2, 0],
      footRRot: [-0.1, 0], elbowL: [-0.93, -0.14, 0.33] }),
    through: T({ hip: [0.08, -0.28, 0.16], hipRot: [0.1, 0.95, -0.06], spine: [0.1, 0.65, 0], head: [-0.1, -1.45, 0], handR: [0.05, 1.42, 0.56],
      elbowR: [-0.45, -0.82, -0.35], thumbR: [0.91, -0.25, -0.32], twoHand: [1, 0.41], footL: [0.36, 0.09, -0.26], footR: [-0.3, 0.09, 0.46],
      elbowL: [-0.79, 0.37, 0.49] }),
    follow: T({ hip: [0.1, -0.26, 0.1], hipRot: [0.08, 1.1, -0.1], spine: [0.06, 0.8, -0.06], head: [-0.05, -1.7, 0], handR: [0.24, 1.47, 0.35],
      elbowR: [-0.46, -0.86, 0.22], thumbR: [0.71, -0.29, -0.64], twoHand: [1, 0.2], footL: [0.36, 0.09, -0.26], footR: [-0.3, 0.09, 0.46], footLRot: [1.3, 0],
      elbowL: [-0.72, -0.46, 0.51] }),
  }, [
    // Home in front of her.
    { handR: [-0.05, 1.33, 0.5], elbowR: [-0.25, -0.53, 0.81], twoHand: [1, 0.22], thumbR: [0.95, 0.24, -0.2], elbowL: [0.6, -0.7, -0.2],
      handL: [0.2, 1.4, 0.5] },
    { handR: [-0.59, 1.25, 0.22], elbowR: [-0.96, -0.22, -0.15], handL: [0.4, 1.14, 0.36], elbowL: [1, -0.5, -0.3], fingerL: [0, 0, 0],
      twoHand: [0, 0.2], thumbR: [0.6, -0.15, 0.79] },
  ]),
  // The blade hangs behind her back, then comes straight down until its weight strikes the stone.
  hammer: (def) => cut(def, R, {
    wind: T({ hip: [0, 0.03, -0.1], hipRot: [-0.22, 0.2, 0], spine: [-0.38, -0.1, 0], head: [0.3, -0.1, 0], handR: [0.22, 1.61, 0.15],
      elbowR: [-0.03, -0.9, 0.43], thumbR: [-0.79, 0.56, -0.24], twoHand: [1, 0.12], elbowL: [-0.06, -1, 0.03], footL: [0.15, 0.1, -0.2], footR: [-0.1, 0.16, 0.18],
      footRRot: [0, 0.6], footLRot: [1, 0.5], handL: [-0.26, 1.46, 0.17], fingerL: [0.05, 0.83, 0.56] }),
    via: T({ hip: [0, 0.02, 0.02], hipRot: [-0.05, 0.25, 0], spine: [-0.14, 0, 0], handR: [0.22, 1.48, 0.43], elbowR: [0.32, -0.91, 0.27],
      thumbR: [-0.6, 0.76, 0.25], twoHand: [1, 0.12], footR: [-0.1, 0.2, 0.4], handL: [0.37, 1.06, -0.01], fingerL: [0.32, 0.85, 0.42], elbowL: [0.13, -0.97, 0.18] }),
    strike: T({ hip: [0, -0.18, 0.16], hipRot: [0.2, 0.3, 0], spine: [0.26, 0, 0], head: [-0.25, -0.3, 0], handR: [0.27, 1.12, 0.57],
      elbowR: [0.33, -0.92, 0.19], thumbR: [-0.55, 0.38, 0.74], twoHand: [1, 0.22], footR: [-0.1, 0.09, 0.56], elbowL: [-0.18, -0.75, -0.64],
      fingerL: [0.25, -0.08, 0.96] }),
    through: T({ hip: [0, -0.5, 0.14], hipRot: [0.4, 0.35, 0], spine: [0.42, 0, 0], head: [-0.6, -0.35, 0], handR: [-0.15, 0.58, 0.76],
      elbowR: [-0.7, -0.61, 0.37], thumbR: [0.5, 0.86, 0.05], twoHand: [1, 0.28], footL: [0.15, 0.12, -0.46], footLRot: [0.3, 1.1], footR: [-0.12, 0.09, 0.44],
      elbowL: [-0.51, -0.82, -0.27], fingerL: [-0.1, 0, 1] }),
    follow: T({ hip: [0, -0.54, 0.12], hipRot: [0.42, 0.35, 0], spine: [0.48, 0, 0], head: [-0.55, -0.35, 0], handR: [-0.26, 0.8, 0.57],
      elbowR: [-1, -0.07, 0.07], thumbR: [-0.58, 0.42, 0.7], twoHand: [1, 0.12], footL: [0.15, 0.12, -0.46], footLRot: [0.3, 1.1], footR: [-0.12, 0.09, 0.44],
      elbowL: [-0.85, -0.46, 0.23], fingerL: [-0.75, -0.05, 0.54], handL: [-0.92, 0.73, 0.88] }),
  }, [
    // The left hand goes home round her hip.
    { handL: [0.44, 1.12, 0.34], elbowL: [1, -0.5, -0.3], fingerL: [0, 0, 0], twoHand: [0, 0.2] },
  ]),
  // Cut from her right, rising across to her left.
  air1: (def) => cut(def, ALOFT, {
    wind: T({ hip: [0, 0.02, -0.06], hipRot: [0, 0, 0], spine: [0, -0.7, 0], head: [0, 0.6, 0], handR: [-0.36, 0.96, -0.01], thumbR: [-0.5, 0.16, 0.85],
      footL: [0.14, 0.52, 0], footR: [-0.1, 0.34, -0.22], footRRot: [0, 0.9], footLRot: [0.4, 0.6], elbowL: [-0.33, 0.92, -0.18], handL: [0.48, 1.08, -0.07],
      elbowR: [-0.12, 0.71, -0.69], thumbL: [-0.95, -0.26, 0.19] }, ALOFT),
    strike: T({ hip: [0, 0, 0.12], hipRot: [0.14, 0.6, 0], spine: [0.1, 0.2, 0], head: [-0.1, -0.75, 0], handR: [-0.3, 0.93, 0.35],
      elbowR: [-0.41, 0.62, -0.67], thumbR: [0.16, -0.04, 0.99], footL: [0.16, 0.3, -0.38], footR: [-0.1, 0.54, 0.26], footLRot: [0.5, 0.8],
      handL: [0.34, 1.09, -0.18], elbowL: [0.08, 0.76, -0.64], thumbL: [-0.78, -0.59, -0.2] }, ALOFT),
    through: T({ hip: [0, 0, 0.1], hipRot: [0, 0.75, 0], spine: [-0.1, 0.45, 0], head: [0, -1.05, 0], handR: [-0.18, 1.32, 0.38], elbowR: [-0.45, 0.45, -0.77],
      thumbR: [0.82, 0.53, 0.2], footL: [0.16, 0.3, -0.38], footR: [-0.1, 0.54, 0.26], handL: [0.22, 1.06, -0.24], elbowL: [-0.43, 0.9, -0.07],
      thumbL: [-0.64, 0.48, 0.6] }, ALOFT),
    follow: T({ hipRot: [-0.05, 0.75, 0], spine: [-0.1, 0.5, 0], head: [0, -1.1, 0], handR: [-0.28, 1.16, 0.25], elbowR: [-0.97, 0.23, -0.01],
      thumbR: [0.01, 0.54, -0.84], footL: [0.15, 0.35, -0.25], footR: [-0.1, 0.45, 0.15], handL: [0.35, 1.07, -0.43], thumbL: [-0.18, -0.51, 0.84],
      elbowL: [0.29, -0.12, -0.95] }, ALOFT),
  }),
  // Backhand from high on her left, out to her right, legs scissoring the other way.
  air2: (def) => cut(def, ALOFT, {
    wind: T({ hipRot: [0, 0.85, 0], spine: [-0.05, 0.6, 0], head: [0, -1.3, 0], handR: [0.34, 0.97, 0.13], elbowR: [-0.98, 0.2, -0.02],
      thumbR: [0.28, 0.28, 0.92], footL: [0.14, 0.3, 0.12], footR: [-0.1, 0.48, -0.26], footRRot: [0, 0.9], handL: [0.39, 1.02, -0.1], elbowL: [-0.33, 0.62, -0.72],
      thumbL: [-0.44, -0.12, 0.89], fingerL: [0.23, -0.94, -0.25] }, ALOFT),
    strike: T({ hip: [0, 0, 0.12], hipRot: [0.12, 0.18, 0], spine: [0.1, -0.2, 0], head: [-0.15, -0.02, 0], handR: [0.17, 1.11, 0.43],
      elbowR: [0.13, -0.97, -0.22], thumbR: [-0.24, -0.06, 0.97], handL: [0.52, 1.02, 0.11], fingerL: [0, 0, 0], footL: [0.15, 0.58, 0.22],
      footR: [-0.1, 0.3, -0.44], footLRot: [0.4, 0.4], footRRot: [0, 1], elbowL: [-0.09, -0.16, -0.98], thumbL: [-0.61, -0.44, 0.66] }, ALOFT),
    through: T({ hipRot: [0, -0.18, 0], spine: [-0.1, -0.55, 0], head: [0, 0.7, 0], handR: [-0.37, 1.15, 0.27], elbowR: [-0.39, -0.71, -0.58],
      thumbR: [-0.73, 0.68, 0.06], handL: [0.49, 0.98, 0.01], fingerL: [0, 0, 0], footL: [0.15, 0.55, 0.2], footR: [-0.1, 0.3, -0.42], footRRot: [0, 1],
      elbowL: [-0.27, 0.88, -0.4], thumbL: [-0.99, 0.01, -0.12] }, ALOFT),
    follow: T({ hipRot: [-0.05, -0.28, 0], spine: [-0.12, -0.6, 0], head: [0, 0.85, 0], handR: [-0.54, 1.23, 0.06], elbowR: [-0.83, -0.54, 0.14],
      thumbR: [0.85, 0.45, -0.28], footL: [0.15, 0.45, 0.12], footR: [-0.1, 0.32, -0.3], handL: [0.54, 1.07, 0.1], elbowL: [-0.27, 0.74, -0.61],
      thumbL: [-0.86, 0.5, -0.05] }, ALOFT),
  }),
  // A whole turn with the blade out.
  air3: (def) => {
    const keys = cut(def, ALOFT, {
      wind: T({ spin: [-0.75], hipRot: [0.12, 0.1, 0], spine: [0.15, -0.55, 0], head: [0, 0.65, 0], handR: [-0.26, 1.04, 0.31], thumbR: [0.29, 0.63, 0.72],
        handL: [0.5, 0.96, 0.15], fingerL: [0, 0, 0], footL: [0.14, 0.58, 0], footR: [-0.1, 0.48, -0.16], elbowR: [-0.93, -0.28, 0.25],
        elbowL: [-0.69, -0.29, 0.66] }, ALOFT),
      strike: T({ hip: [0, 0.02, 0.12], hipRot: [0.18, 0.5, 0], spine: [0.1, 0.15, 0.1], head: [-0.1, -0.6, 0], handR: [-0.22, 0.99, 0.35],
        elbowR: [0.01, 1, -0.09], thumbR: [0.24, 0.23, 0.94], handL: [0.21, 0.92, 0.19], elbowL: [-0.02, -1, 0.08], fingerL: [0.12, -0.99, 0.03],
        footL: [0.22, 0.42, -0.4], footR: [-0.1, 0.62, 0.22], footLRot: [0.6, 0.9], thumbL: [0.87, 0.43, 0.25] }, ALOFT),
      through: T({ spin: [TAU], hipRot: [0.1, 0.5, 0], spine: [0, -0.1, 0.1], head: [-0.1, -0.35, 0], handR: [-0.35, 0.88, -0.1], elbowR: [-0.08, -0.96, -0.27],
        thumbR: [-0.8, 0.37, -0.48], handL: [0.05, 0.89, 0.21], fingerL: [0, 0, 0], footL: [0.22, 0.42, -0.4], footR: [-0.1, 0.55, 0.2],
        elbowL: [0.174, 0.964, -0.203], thumbL: [-0.904, -0.389, -0.179] }, ALOFT),
      follow: T({ spin: [TAU + 0.35], hipRot: [-0.05, 0.4, 0], spine: [-0.15, -0.05, 0], head: [0, -0.35, 0], handR: [-0.48, 1.02, -0.15],
        elbowR: [0.72, -0.39, 0.57], thumbR: [0.85, -0.21, 0.49], footL: [0.18, 0.4, -0.3], footR: [-0.1, 0.45, 0.15], thumbL: [-0.02, -0.85, 0.52],
        elbowL: [-0.01, -0.18, 0.98], handL: [0.16, 1.01, 0.32] }, ALOFT),
      rest: T({ spin: [TAU] }, ALOFT),
    });
    keys.find((k) => k.t === def.startup + def.active)!.ease = (x) => x;
    return keys;
  },
  // Overhead plunge with the legs tucked, the blade straight down.
  slam: (def) => cut(def, ALOFT, {
    wind: T({ hip: [0, 0.06, -0.08], spine: [-0.4, 0, 0], head: [0.25, -0.45, 0], handR: [-0.29, 1.26, 0.1], elbowR: [-0.86, -0.36, -0.35],
      thumbR: [0.07, 0.99, 0.1], twoHand: [1, 0.12], footL: [0.13, 0.55, -0.24], footR: [-0.09, 0.5, -0.12], footLRot: [0.4, 0.8], footRRot: [0, 0.8],
      fingerL: [-0.77, -0.08, 0.64], elbowL: [-0.74, -0.25, -0.63], handL: [-0.32, 1.25, 0.08] }, ALOFT),
    via: T({ hipRot: [0.05, 0.3, 0], spine: [-0.1, 0, 0], handR: [-0.32, 1.18, 0.29], elbowR: [-0.89, 0.19, -0.41], thumbR: [0.18, 0.65, 0.74],
      twoHand: [1, 0.12], footL: [0.13, 0.5, -0.3], footR: [-0.09, 0.45, 0], elbowL: [-0.15, 0.25, -0.96] }, ALOFT),
    strike: T({ hipRot: [0.32, 0.2, 0], spine: [0.32, 0, 0], head: [-0.2, -0.2, 0], handR: [-0.29, 1.03, 0.23], thumbR: [0.16, -0.17, 0.97],
      twoHand: [1, 0.12], footL: [0.14, 0.36, -0.46], footR: [-0.09, 0.45, 0.26], footLRot: [0.3, 0.9], elbowR: [-1, 0.03, -0.07], elbowL: [0.54, 0.7, -0.47] }, ALOFT),
    through: T({ hipRot: [0.45, 0.2, 0], spine: [0.48, 0, 0], head: [-0.38, -0.2, 0], handR: [-0.37, 1.07, 0.23], thumbR: [0.67, -0.48, 0.57],
      twoHand: [1, 0.22], footL: [0.14, 0.46, -0.44], footR: [-0.09, 0.45, 0.2], elbowR: [-0.79, -0.6, -0.12], elbowL: [-0.94, -0.07, 0.32],
      handL: [-0.89, 0.37, 1.14] }, ALOFT),
    follow: T({ hipRot: [0.3, 0.3, 0], spine: [0.38, 0.1, 0], handR: [-0.44, 0.91, 0.18], thumbR: [-0.77, -0.62, -0.17], footL: [0.14, 0.2, -0.2],
      footR: [-0.09, 0.2, 0.2], handL: [0, 1.02, 0.51], elbowL: [-0.93, -0.17, 0.33] }, ALOFT),
  }),
  // Fencer's lunge, drawn back to her left hip afterwards.
  dash: (def) => cut(def, R, {
    wind: T({ hip: [0, -0.16, -0.18], hipRot: [0.05, 0.78, 0], spine: [0.05, -0.22, 0], head: [0, -0.6, 0], handR: [-0.59, 1.02, 0.05],
      elbowR: [-0.37, 0.18, -0.91], thumbR: [0, 0.4, 0.92], elbowL: [-0.17, 0.85, -0.5], handL: [0.52, 0.95, -0.45], thumbL: [-0.11, -0.32, 0.94] }),
    strike: T({ hip: [0, -0.3, 0.3], hipRot: [0.15, 0.95, 0], spine: [0.2, 0.15, 0], head: [-0.2, -1.0, 0], handR: [-0.52, 0.98, 0.53],
      elbowR: [-0.99, -0.1, -0.07], thumbR: [0.27, 0.06, 0.96], handL: [0.36, 0.95, -0.12], elbowL: [-0.61, 0.62, -0.49], fingerL: [0, 0, 0], curlL: [0.1, 0, 0.1],
      footR: [-0.08, 0.09, 0.82], footL: [0.14, 0.11, -0.4], footLRot: [1.3, 0.3], thumbL: [0.06, -0.59, 0.81] }),
    through: T({ hip: [0, -0.3, 0.3], hipRot: [0.15, 0.95, 0], spine: [0.2, 0.3, 0], head: [-0.2, -1.1, 0], handR: [-0.14, 0.71, 0.76],
      elbowR: [-0.92, 0.36, -0.17], thumbR: [0.66, 0.23, 0.72], handL: [0.38, 0.91, -0.04], fingerL: [0, 0, 0], footR: [-0.08, 0.09, 0.82],
      footL: [0.14, 0.11, -0.4], footLRot: [1.3, 0.3], thumbL: [-0.79, 0.21, 0.58], elbowL: [-0.06, 0.43, -0.9] }),
    follow: T({ hip: [0, -0.22, 0.2], hipRot: [0.1, 0.8, 0], spine: [0.15, 0.45, 0], head: [-0.1, -1.1, 0], handR: [-0.1, 0.83, 0.56],
      elbowR: [-0.95, -0.1, -0.31], thumbR: [-0.38, -0.16, -0.91], handL: [0.53, 0.95, 0.02], footR: [-0.08, 0.09, 0.66], footL: [0.14, 0.09, -0.3],
      thumbL: [-0.72, 0.54, 0.43], elbowL: [0.64, -0.09, -0.76] }),
  }, [
    // Home beside the thigh and the coat.
    { handR: [-0.48, 0.97, 0.32] },
  ]),
  // A leaping two-handed thrust: both feet off the floor, blade and body one line.
  dashHeavy: (def) => cut(def, R, {
    wind: T({ hip: [0, -0.36, -0.2], hipRot: [0.32, 0.1, 0], spine: [0.28, -0.4, 0], head: [-0.5, 0.3, 0], handR: [-0.416, 0.714, -0.011],
      elbowR: [-0.63, 0.76, 0.14], thumbR: [0.47, -0.02, 0.88], twoHand: [1, 0.22], elbowL: [-0.36, -0.9, -0.23], footL: [0.18, 0.09, -0.32],
      footR: [-0.12, 0.09, 0.28], handL: [-0.37, 0.79, 0.08], fingerL: [0, 0, 0] }),
    // Round the front of the hip, which the straight way to the hit goes through.
    via: T({ hip: [0, -0.1, 0.1], hipRot: [0.6, 0.25, 0], spine: [0.23, -0.1, 0], head: [-0.7, -0.1, 0], handR: [-0.15, 0.99, 0.44],
      elbowR: [-0.28, 0.81, 0.51], thumbR: [0.3, -0.1, 0.95], twoHand: [1, 0.2], footL: [0.16, 0.35, -0.45], footR: [-0.1, 0.28, 0], footLRot: [0.6, 0.6],
      elbowL: [-0.09, -0.89, -0.45] }),
    strike: T({ hip: [0, 0.14, 0.36], hipRot: [0.85, 0.45, 0], spine: [0.18, 0.15, 0], head: [-0.95, -0.55, 0], handR: [0.1, 0.96, 0.41],
      elbowR: [-0.96, 0.27, -0.05], thumbR: [-0.14, 0.01, 0.99], twoHand: [1, 0.18], footL: [0.14, 0.66, -0.56], footR: [-0.08, 0.48, -0.36], footLRot: [0.2, 1.3],
      footRRot: [0, 1.2], handL: [1.11, 3.62, 1.37], elbowL: [0.65, 0.42, -0.63] }),
    through: T({ hip: [0, 0.04, 0.42], hipRot: [0.75, 0.5, 0], spine: [0.2, 0.2, 0], head: [-0.85, -0.6, 0], handR: [0.2, 0.8, 0.68],
      elbowR: [-0.56, 0.66, -0.5], thumbR: [0, 0.35, 0.94], twoHand: [1, 0.12], footL: [0.14, 0.5, -0.45], footR: [-0.08, 0.2, 0.55], footLRot: [0.3, 1.1],
      elbowL: [-0.18, 0.51, -0.84] }),
    follow: T({ hip: [0, -0.3, 0.24], hipRot: [0.22, 0.72, 0], spine: [0.22, 0.3, 0], head: [-0.25, -0.95, 0], handR: [0.23, 0.71, 0.53],
      elbowR: [-0.85, 0.14, -0.51], thumbR: [0.11, 0.87, 0.48], twoHand: [1, 0.12], footR: [-0.09, 0.09, 0.56], footL: [0.15, 0.1, -0.36],
      elbowL: [-0.4, 0.19, -0.9] }),
  }, [
    { handR: [0.39, 0.87, 0.45], twoHand: [1, 0.12], thumbR: [-0.12, 0.58, 0.81], elbowR: [-0.41, -0.36, -0.84], handL: [0.23, 0.88, 0.76],
      fingerL: [0, 0, 0], elbowL: [-0.7, -0.71, -0.09] },
    { handR: [-0.32, 0.93, 0.47], handL: [0.01, 0.98, 0.41], elbowL: [-0.16, -0.88, 0.45], fingerL: [0, 0, 0], twoHand: [0, 0.2],
      thumbR: [-0.16, 0.56, 0.81], elbowR: [-0.88, -0.35, -0.32] },
  ]),
  // Pendulum Cast: an overarm throw. The game hides the blade once it flies.
  special: (def) => strikeKeys(def, R, {
    wind: T({ hip: [0, -0.12, -0.12], hipRot: [-0.05, -0.1, 0], spine: [-0.25, -0.65, 0], head: [0.1, 0.55, 0], handR: [-0.33, 1.4, -0.68],
      elbowR: [-0.07, -0.08, -0.99], thumbR: [-0.08, 0.98, 0.16], handL: [0.28, 1.64, 0.22], elbowL: [0.61, -0.48, -0.63], fingerL: [0, 0, 0], curlL: [0.2, 0, 0.3],
      thumbL: [-0.82, 0.42, -0.37] }),
    via: T({ hip: [0, -0.08, 0], spine: [-0.1, -0.2, 0], handR: [0.19, 1.28, -0.15], elbowR: [0.4, -0.88, 0.24], thumbR: [0.02, 0.86, 0.52],
      fingerL: [0, 0, 0], thumbL: [-0.35, -0.1, -0.93], handL: [0.37, 1.37, 0.31], elbowL: [0.47, -0.46, -0.75] }),
    strike: T({ hip: [0, -0.18, 0.22], hipRot: [0.15, 0.75, 0], spine: [0.2, 0.35, 0], head: [-0.15, -0.9, 0], handR: [0.37, 1.33, 0.33],
      elbowR: [-0.27, -0.96, 0.07], thumbR: [-0.35, -0.04, 0.94], handL: [0.33, 1.35, 0.46], footR: [-0.09, 0.09, 0.55], thumbL: [-0.87, 0.49, -0.04],
      elbowL: [0.42, -0.26, -0.87] }),
    follow: T({ hip: [0, -0.22, 0.2], hipRot: [0.25, 0.75, 0], spine: [0.35, 0.4, 0], head: [-0.4, -0.95, 0], handR: [0.1, 0.87, 0.71],
      elbowR: [-0.91, 0.04, -0.42], thumbR: [-0.07, 0.96, 0.28], handL: [0.61, 1, 0.26], footR: [-0.09, 0.09, 0.52], thumbL: [-0.7, 0.63, 0.32],
      elbowL: [0.63, 0.4, -0.67] }),
  }),
  // The blade stands upright like a clock hand, then drives through.
  ultOpener: (def) => cut(def, R, {
    wind: T({ hip: [0, -0.16, -0.08], hipRot: [0, 0.2, 0], spine: [0, -0.15, 0], head: [0.15, -0.1, 0], handR: [0.131, 1.013, 0.428],
      elbowR: [-0.84, -0.53, -0.13], thumbR: [-0.3, 0.91, 0.28], fingerR: [1, 0, 0.2], twoHand: [1, 0.124], elbowL: [0.94, -0.1, 0.32], handL: [-0.02, 1.11, 0.48],
      fingerL: [-0.38, -0.26, 0.89] }),
    strike: T({ hip: [0, -0.28, 0.28], hipRot: [0.35, 0.6, 0], spine: [0.25, 0.1, 0], head: [-0.45, -0.65, 0], handR: [0.227, 0.844, 0.95],
      elbowR: [-0.69, -0.32, -0.65], thumbR: [-0.32, 0.37, 0.87], twoHand: [0, 0], handL: [0.53, 1.3, 0.71], fingerL: [-0.06, 0.36, 0.93],
      footR: [-0.09, 0.09, 0.75], footL: [0.14, 0.14, -0.42], footLRot: [0.6, 0.7], thumbL: [-0.17, -0.18, -0.97], elbowL: [0.99, 0.1, 0.03] }),
    follow: T({ hip: [0, -0.18, 0.15], spine: [0.15, 0.4, 0], handR: [-0.3, 0.9, 0.66], thumbR: [0.359, -0.345, -0.867], footR: [-0.09, 0.09, 0.5],
      elbowR: [-0.62, 0.46, -0.63], thumbL: [-0.82, 0.55, 0.16], handL: [0.3, 1.48, 0.5] }),
  }),
};

export const tamsinEase = { in: easeInCubic, out: easeOutCubic, snap: easeOutExpo };
