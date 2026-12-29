import { makePose } from './poseParams';
import type { PoseSpec } from './poseParams';
import type { FighterStyle } from './style';
import { strikeKeys } from './style';

const TAU = Math.PI * 2;

/** Low southpaw guard: right foot and right fist forward, both gauntlets up by the chin. */
export const JUNO_STANCE = makePose(null, {
  hip: [0, -0.11, 0], hipRot: [0.12, 0.3, 0], spine: [0.12, 0, 0], head: [-0.2, -0.3, 0],
  handR: [-0.13, 1.02, 0.32], elbowR: [-0.8, -0.8, -0.2], fingerR: [0.15, 0.7, 0.7], thumbR: [0.9, 0.3, -0.3], curlR: [1, 1, 1],
  handL: [0.19, 1.04, 0.18], elbowL: [0.8, -0.8, -0.2], fingerL: [-0.15, 0.75, 0.65], thumbL: [-0.9, 0.3, -0.3], curlL: [1, 1, 1],
  footL: [0.22, 0.09, -0.15], footR: [-0.19, 0.09, 0.17], footLRot: [0.55, 0], footRRot: [-0.1, 0], weapon: [1],
});

export const junoPose = (spec: PoseSpec, base: Float32Array = JUNO_STANCE): Float32Array => makePose(base, spec);
const J = junoPose;
const R = JUNO_STANCE;
/** Legs drawn up, for the blows struck in the air. */
const ALOFT = J({ footL: [0.2, 0.3, -0.14], footR: [-0.17, 0.24, 0.12] });
/** A straight fist pointing forward, thumb turned in. */
const FIST_R = { fingerR: [0, 0, 1], thumbR: [1, 0.1, 0] };
const FIST_L = { fingerL: [0, 0, 1], thumbL: [-1, 0.1, 0] };

export const JUNO_MOVES: FighterStyle['moves'] = {
  // Snapping right jab. Targets past arm's reach lock the elbow straight.
  light1: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0, -0.13, -0.08], hipRot: [0.12, 0.1, 0], spine: [0.1, -0.35, 0], head: [-0.2, 0.2, 0], handR: [-0.32, 0.98, 0.1], elbowR: [-1, -0.5, -0.5], handL: [0.31, 1.04, 0.18] }),
    strike: J({ ...FIST_R, hip: [0, -0.16, 0.22], hipRot: [0.22, 0.6, 0], spine: [0.16, 0.45, 0], head: [-0.3, -1.05, 0],
      handR: [0, 1.0, 1.3], elbowR: [-1, -0.3, 0], handL: [0.31, 1.01, 0.03], footR: [-0.18, 0.09, 0.45], footL: [0.22, 0.11, -0.2], footLRot: [0.3, 0.5] }),
    follow: J({ ...FIST_R, hip: [0, -0.15, 0.16], hipRot: [0.2, 0.55, 0], spine: [0.14, 0.35, 0], head: [-0.25, -0.9, 0], handR: [-0.06, 1.02, 0.66], footR: [-0.18, 0.09, 0.42], handL: [0.29, 1.08, 0.18], elbowL: [0.74, -0.8, -0.2] }),
  }),
  // Left cross with the whole hip behind it.
  light2: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0.03, -0.17, -0.06], hipRot: [0.12, 0.65, 0], spine: [0.1, 0.35, 0], head: [-0.2, -0.85, 0], handL: [0.35, 0.95, -0.08], elbowL: [0.8, -0.3, -1], handR: [0.05, 1.08, 0.46], elbowR: [-0.8, -0.74, 0.24] }),
    strike: J({ ...FIST_L, hip: [-0.04, -0.17, 0.22], hipRot: [0.24, -0.45, 0], spine: [0.18, -0.55, 0], head: [-0.32, 1.0, 0],
      handL: [-0.02, 1.0, 1.3], elbowL: [1, -0.3, 0], handR: [-0.35, 0.98, 0.08], footR: [-0.18, 0.09, 0.42], footL: [0.21, 0.13, -0.16], footLRot: [-0.3, 0.7] }),
    follow: J({ ...FIST_L, hip: [-0.03, -0.16, 0.17], hipRot: [0.2, -0.4, 0], spine: [0.15, -0.45, 0], head: [-0.25, 0.85, 0],
      handL: [0, 0.98, 0.63], handR: [-0.46, 0.98, -0.08], elbowR: [-0.7, -0.3, -1], footR: [-0.18, 0.09, 0.4] }),
  }),
  // Straight-armed right haymaker.
  light3: (def) => strikeKeys(def, R, {
    wind: J({ hip: [-0.04, -0.2, -0.06], hipRot: [0.12, -0.3, 0.1], spine: [0.1, -0.6, 0.12], head: [-0.2, 0.85, 0],
      handR: [-0.62, 1.05, -0.2], elbowR: [-0.2, 0.3, -1], fingerR: [-1, 0, 0], thumbR: [0, 1, 0], handL: [0.21, 1.08, 0.18] }),
    via: J({ hip: [0, -0.18, 0.08], spine: [0.12, 0, 0], head: [-0.2, -0.2, 0], handR: [-1.0, 1.04, 0.75], elbowR: [-0.3, 0.3, -0.6], fingerR: [-0.4, 0, 1], thumbR: [0, 1, 0], handL: [0.34, 1.05, 0.26] }),
    strike: J({ hip: [0.03, -0.17, 0.22], hipRot: [0.2, 0.65, -0.08], spine: [0.15, 0.5, -0.1], head: [-0.25, -1.1, 0],
      handR: [0.05, 1.02, 1.3], elbowR: [-1, 0.2, 0], fingerR: [0.2, 0, 1], thumbR: [0, 1, 0], handL: [0.4, 0.96, 0.03], footR: [-0.18, 0.09, 0.45], footLRot: [0.2, 0.5] }),
    through: J({ hip: [0.06, -0.17, 0.2], hipRot: [0.2, 0.95, -0.1], spine: [0.15, 0.65, -0.1], head: [-0.25, -1.5, 0],
      handR: [1.0, 1.0, 0.75], elbowR: [-0.3, 0.2, 1], fingerR: [1, 0, 0.2], thumbR: [0, 1, 0], footR: [-0.18, 0.09, 0.45], handL: [0.33, 1.14, 0.28] }),
    follow: J({ hip: [0.04, -0.15, 0.12], hipRot: [0.15, 0.85, -0.05], spine: [0.12, 0.45, 0], head: [-0.2, -1.2, 0],
      handR: [0.29, 0.9, 0.35], fingerR: [1, -0.2, 0], thumbR: [0, 1, 0], handL: [0.44, 0.72, 0.05], elbowL: [0.7, -0.2, -1] }),
  }),
  // Rising left uppercut.
  light4: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0.05, -0.34, 0], hipRot: [0.3, 0.55, -0.1], spine: [0.3, 0.3, -0.15], head: [-0.4, -0.7, 0],
      handL: [0.42, 0.62, 0.16], elbowL: [0.6, 0, -1], fingerL: [0, -0.4, 0.9], thumbL: [-1, 0, 0], footL: [0.26, 0.09, -0.18], handR: [-0.19, 1.02, 0.41] }),
    via: J({ hip: [0.02, -0.3, 0.1], hipRot: [0.25, 0.2, 0], handL: [0.2, 0.62, 0.48], elbowL: [0.8, -0.5, -0.5], fingerL: [0, 0, 1], thumbL: [-1, 0, 0], handR: [-0.19, 1.02, 0.41] }),
    strike: J({ hip: [-0.02, 0.02, 0.28], hipRot: [0.02, -0.5, 0], spine: [-0.1, -0.4, 0.05], head: [-0.25, 0.8, 0],
      handL: [-0.02, 1.34, 0.72], elbowL: [0.5, -1, 0.2], fingerL: [0, 1, 0.15], thumbL: [-0.3, 0, -1], footL: [0.2, 0.16, -0.06], footLRot: [0, 0.8], handR: [-0.21, 1.01, 0.34] }),
    follow: J({ hip: [-0.02, 0.09, 0.16], hipRot: [-0.15, -0.45, 0], spine: [-0.3, -0.35, 0.05], head: [-0.35, 0.65, 0],
      handL: [0.03, 1.68, 0.29], elbowL: [0.8, -0.5, 0.4], fingerL: [0, 1, -0.15], thumbL: [-0.3, -0.1, -1], footL: [0.2, 0.2, -0.04], footLRot: [0, 0.9], handR: [-0.27, 0.97, 0.33] }),
  }),
  // Whistle Blast: a full turn with both arms flung out.
  blast: (def) => {
    const wind = J({ hip: [0, -0.38, 0], hipRot: [0.4, 0, 0], spine: [0.4, -0.7, 0], head: [-0.4, 0.55, 0], handR: [0, 0.63, 0.39], handL: [0.3, 0.61, 0.32], spin: [-0.9], elbowR: [-0.81, -0.8, -0.2] });
    const open = J({ hip: [0, -0.26, 0], hipRot: [0, 0, 0], spine: [-0.18, 0, 0], head: [-0.05, 0, 0], handR: [-1.4, 1.1, 0.1], elbowR: [-0.2, -1, -0.2],
      fingerR: [-1, 0, 0], thumbR: [0, 0, 1], handL: [1.4, 1.1, 0.1], elbowL: [0.2, -1, -0.2], fingerL: [1, 0, 0], thumbL: [0, 0, 1],
      footL: [0.42, 0.09, 0], footR: [-0.42, 0.09, 0], footLRot: [0.5, 0], footRRot: [-0.5, 0], spin: [TAU] });
    return strikeKeys(def, R, {
      wind, strike: open,
      through: J({ spin: [TAU * 2], hip: [0, -0.24, 0] }, open),
      follow: J({ spin: [TAU * 2 + 0.35], hip: [0, -0.3, 0], handR: [-0.8, 0.7, 0.2], handL: [0.58, 0.72, 0.03], elbowL: [0.02, -1.18, -0.27] }, open),
      rest: J({ spin: [TAU * 2] }),
    });
  },
  // Right hook to the ribs: shoulder dropped, hips turned all the way in.
  heavy1: (def) => strikeKeys(def, R, {
    wind: J({ hip: [-0.08, -0.27, -0.08], hipRot: [0.2, -0.25, 0.1], spine: [0.26, -0.55, 0.28], head: [-0.3, 0.75, -0.15],
      handR: [-0.56, 0.66, -0.14], elbowR: [-0.6, 0, -1], fingerR: [0.1, 0, 1], thumbR: [0, 1, 0], handL: [0.14, 1.06, 0.3], footR: [-0.22, 0.09, 0.14] }),
    via: J({ hip: [-0.03, -0.29, 0.1], hipRot: [0.2, 0.3, 0.05], spine: [0.22, 0, 0.25], head: [-0.3, -0.2, 0],
      handR: [-0.55, 0.82, 0.5], elbowR: [-1, 0, -0.3], fingerR: [0.3, 0, 1], thumbR: [0, 1, 0], handL: [0.32, 1.03, 0.18] }),
    strike: J({ hip: [0.05, -0.24, 0.26], hipRot: [0.2, 0.9, -0.05], spine: [0.15, 0.55, 0.18], head: [-0.3, -1.4, 0],
      handR: [0.02, 0.9, 0.74], elbowR: [-1, 0.15, 0.1], fingerR: [0.85, 0, 0.5], thumbR: [0, 1, 0], handL: [0.28, 0.98, -0.04],
      footR: [-0.2, 0.09, 0.44], footL: [0.24, 0.11, -0.2], footLRot: [-0.15, 0.6] }),
    through: J({ hip: [0.06, -0.24, 0.25], hipRot: [0.2, 0.92, -0.05], spine: [0.15, 0.55, 0.15], head: [-0.3, -1.45, 0],
      handR: [0.12, 0.92, 0.74], elbowR: [-1, 0.15, 0.1], fingerR: [0.9, 0, 0.35], thumbR: [0, 1, 0], handL: [0.26, 0.98, -0.1],
      footR: [-0.2, 0.09, 0.44], footL: [0.24, 0.11, -0.2], footLRot: [-0.15, 0.6] }),
    follow: J({ hip: [0.06, -0.22, 0.18], hipRot: [0.18, 0.98, 0], spine: [0.15, 0.55, 0], head: [-0.25, -1.45, 0],
      handR: [0.38, 1.02, 0.31], elbowR: [-0.64, -0.24, 0.85], fingerR: [0.9, 0.2, 0], thumbR: [0, 1, 0], handL: [0.46, 1.06, -0.02], footR: [-0.2, 0.09, 0.4], elbowL: [0.8, -0.68, -0.2] }),
  }),
  // Left overhand, over the top and down.
  heavy2: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0.08, -0.22, -0.12], hipRot: [-0.02, 0.75, -0.1], spine: [-0.18, 0.5, -0.18], head: [-0.12, -1.15, 0.1],
      handL: [0.46, 1.26, -0.14], elbowL: [1, 0.2, -0.5], fingerL: [0, 0.3, 0.9], handR: [-0.23, 1.1, 0.44], footL: [0.26, 0.09, -0.24] }),
    via: J({ hip: [0.02, -0.14, 0.06], hipRot: [0.1, 0.2, -0.05], spine: [0, -0.05, -0.05], head: [-0.2, -0.2, 0],
      handL: [0.34, 1.6, 0.34], elbowL: [1, 0.6, 0], fingerL: [-0.2, 0.2, 1], handR: [-0.36, 1, 0.2] }),
    strike: J({ hip: [-0.04, -0.2, 0.28], hipRot: [0.3, -0.45, 0], spine: [0.26, -0.55, 0.22], head: [-0.35, 1.0, -0.1],
      handL: [-0.02, 1.1, 0.92], elbowL: [1, 0.55, 0], fingerL: [0, -0.42, 0.9], thumbL: [-1, 0, 0], handR: [-0.3, 0.92, -0.02],
      footR: [-0.2, 0.09, 0.46], footL: [0.22, 0.13, -0.14], footLRot: [-0.3, 0.7] }),
    through: J({ hip: [-0.06, -0.36, 0.26], hipRot: [0.48, -0.68, 0], spine: [0.46, -0.6, 0.15], head: [-0.55, 1.25, 0],
      handL: [-0.36, 0.56, 0.56], elbowL: [0.94, 0.36, 0.3], fingerL: [-0.4, -0.9, 0.2], thumbL: [-1, 0, 0], handR: [-0.36, 0.8, -0.1],
      footR: [-0.2, 0.09, 0.46], footL: [0.22, 0.13, -0.14], footLRot: [-0.3, 0.7] }),
    follow: J({ hip: [-0.06, -0.38, 0.18], hipRot: [0.48, -0.68, 0], spine: [0.46, -0.55, 0.1], head: [-0.5, 1.2, 0],
      handL: [-0.15, 0.62, 0.66], elbowL: [1.11, 0.45, 0.19], fingerL: [-0.5, -0.85, 0], handR: [-0.48, 0.93, -0.13], footR: [-0.2, 0.09, 0.42] }),
  }),
  // Both fists together, scooped from the floor to over her head.
  heavy3: (def) => strikeKeys(def, R, {
    wind: J({ hip: [-0.05, -0.46, -0.08], hipRot: [0.46, -0.35, 0], spine: [0.42, -0.4, 0], head: [-0.6, 0.55, 0],
      handR: [-0.56, 0.48, -0.09], elbowR: [-1, 0, -0.3], fingerR: [0, -0.6, 0.8], thumbR: [1, 0, 0],
      handL: [0.04, 0.36, 0.34], elbowL: [0.6, 0.13, 0.2], fingerL: [-0.1, -0.6, 0.8], thumbL: [-1, 0, 0],
      footL: [0.3, 0.09, -0.14], footR: [-0.28, 0.09, 0.2] }),
    via: J({ hip: [0, -0.4, 0.1], hipRot: [0.36, 0, 0], spine: [0.3, -0.1, 0], head: [-0.55, 0.1, 0],
      handR: [-0.2, 0.44, 0.51], fingerR: [0, 0, 1], thumbR: [1, 0, 0], handL: [0.14, 0.41, 0.68], fingerL: [0, 0, 1], thumbL: [-1, 0, 0],
      elbowR: [-1, -0.2, -0.2], elbowL: [1, -0.2, -0.08] }),
    strike: J({ hip: [0, -0.02, 0.26], hipRot: [-0.08, 0.1, 0], spine: [-0.12, 0, 0], head: [-0.3, -0.1, 0],
      handR: [-0.11, 1.22, 0.72], elbowR: [-1, -0.6, 0], fingerR: [0, 0.7, 0.7], thumbR: [1, 0, 0],
      handL: [0.11, 1.22, 0.72], elbowL: [1, -0.6, 0], fingerL: [0, 0.7, 0.7], thumbL: [-1, 0, 0], footL: [0.24, 0.11, -0.06], footR: [-0.2, 0.11, 0.36] }),
    through: J({ hip: [0, 0.09, 0.22], hipRot: [-0.22, 0.05, 0], spine: [-0.32, 0, 0], head: [-0.35, 0, 0],
      handR: [-0.11, 1.72, 0.34], elbowR: [-1, -0.3, 0.2], fingerR: [0, 1, 0], thumbR: [1, 0, 0],
      handL: [0.13, 1.72, 0.34], elbowL: [1, -0.3, 0.2], fingerL: [0, 1, 0], thumbL: [-1, 0, 0],
      footL: [0.22, 0.18, -0.04], footR: [-0.2, 0.18, 0.32], footLRot: [0.2, 0.9], footRRot: [-0.2, 0.9] }),
    follow: J({ hip: [0, 0.1, 0.18], hipRot: [-0.28, 0.05, 0], spine: [-0.4, 0, 0], head: [-0.35, 0, 0],
      handR: [-0.11, 1.74, 0.02], elbowR: [-1, 0, 0.2], fingerR: [0, 0.8, -0.6], thumbR: [1, 0, 0],
      handL: [0.13, 1.74, 0.02], elbowL: [1, 0, 0.2], fingerL: [0, 0.8, -0.6], thumbL: [-1, 0, 0],
      footL: [0.22, 0.18, -0.04], footR: [-0.2, 0.18, 0.3], footLRot: [0.2, 0.9], footRRot: [-0.2, 0.9] }),
  }),
  // Right piston: elbow far behind her, then the whole body straight behind the fist, the front foot stamping.
  smash: (def) => strikeKeys(def, R, {
    wind: J({ hip: [-0.02, -0.18, -0.24], hipRot: [0, -0.7, 0], spine: [-0.05, -0.6, 0], head: [-0.12, 1.15, 0],
      handR: [-0.58, 1.05, -0.28], elbowR: [-0.1, 0, -1], fingerR: [0, 0, 1], thumbR: [0, 1, 0],
      handL: [0.2, 1.04, 0.53], elbowL: [1, -0.6, 0], fingerL: [-0.2, 0.2, 1], footR: [-0.2, 0.3, 0.12], footRRot: [-0.1, 0.35], footL: [0.24, 0.09, -0.3] }),
    // The fist goes by outside her ribs, or it would come through the boiler as she turns.
    via: J({ ...FIST_R, hip: [-0.01, -0.19, 0.06], hipRot: [0.25, -0.3, 0], spine: [0.05, -0.3, 0], head: [-0.3, 0.55, 0],
      handR: [-0.5, 1.06, 0.55], elbowR: [-1, 0.2, -0.3], handL: [0.42, 1.02, 0.58], elbowL: [1, 0.2, 0], fingerL: [-0.2, 0.1, 1],
      footR: [-0.19, 0.24, 0.46], footRRot: [-0.1, 0.2], footL: [0.23, 0.11, -0.4], footLRot: [0.4, 0.5] }),
    strike: J({ ...FIST_R, hip: [0, -0.2, 0.44], hipRot: [0.55, 0.78, 0], spine: [0.15, 0.45, 0], head: [-0.55, -1.1, 0],
      handR: [0, 1.04, 1.45], elbowR: [-0.43, -0.42, 0], handL: [0.45, 0.92, -0.38], elbowL: [1, 0.3, -0.6], fingerL: [0, -0.3, -1],
      footR: [-0.18, 0.09, 0.76], footL: [0.22, 0.14, -0.46], footLRot: [0.3, 1.0] }),
    through: J({ ...FIST_R, hip: [0, -0.25, 0.48], hipRot: [0.58, 0.82, 0], spine: [0.18, 0.52, 0], head: [-0.55, -1.12, 0],
      handR: [0, 1.0, 1.5], elbowR: [-1, -0.1, 0], handL: [0.45, 0.94, -0.36], elbowL: [1, 0.3, -0.6], fingerL: [0, -0.3, -1],
      footR: [-0.18, 0.09, 0.76], footL: [0.22, 0.14, -0.46], footLRot: [0.3, 1.0] }),
    follow: J({ ...FIST_R, hip: [0, -0.28, 0.4], hipRot: [0.5, 0.74, 0], spine: [0.18, 0.45, 0], head: [-0.6, -1.15, 0],
      handR: [-0.02, 0.96, 1.0], handL: [0.7, 1.01, -0.41], fingerL: [0, -0.3, -1], footR: [-0.18, 0.09, 0.74], footL: [0.22, 0.12, -0.44], footLRot: [0.3, 0.9], elbowL: [0.68, -0.8, -0.2] }),
  }),
  // Both fists clasped above her head, brought down to the floor.
  hammer: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0, 0.03, -0.1], hipRot: [-0.24, 0.1, 0], spine: [-0.4, 0, 0], head: [0.25, -0.1, 0],
      handR: [-0.14, 1.72, -0.18], elbowR: [-1, 0.2, 0.3], fingerR: [0.4, 0.3, -0.85], thumbR: [0, 1, 0],
      handL: [0.11, 1.72, -0.14], elbowL: [1, 0.2, 0.3], fingerL: [-0.4, 0.3, -0.85], thumbL: [0, 1, 0],
      footR: [-0.2, 0.15, 0.2], footL: [0.22, 0.15, -0.14], footRRot: [-0.1, 0.7], footLRot: [0.5, 0.7] }),
    via: J({ hip: [0, 0.02, 0.06], hipRot: [0, 0.1, 0], spine: [-0.1, 0, 0], head: [-0.1, -0.1, 0],
      handR: [-0.09, 1.76, 0.3], elbowR: [-1, 0.2, 0], fingerR: [0, 0.6, 0.8], thumbR: [0, 1, 0],
      handL: [0.13, 1.77, 0.3], elbowL: [1, 0.2, 0], fingerL: [0, 0.6, 0.8], thumbL: [0, 1, 0] }),
    strike: J({ hip: [0, -0.18, 0.22], hipRot: [0.32, 0.1, 0], spine: [0.26, 0, 0], head: [-0.38, -0.1, 0],
      handR: [-0.14, 1.1, 0.72], elbowR: [-1, 0.1, 0.2], fingerR: [0.2, -0.3, 0.93], thumbR: [0, 1, 0],
      handL: [0.16, 1.1, 0.72], elbowL: [1, -0.1, 0], fingerL: [-0.2, -0.3, 0.93], thumbL: [0, 1, 0], footR: [-0.22, 0.09, 0.46], footL: [0.24, 0.11, -0.2] }),
    through: J({ hip: [0, -0.48, 0.2], hipRot: [0.78, 0.1, 0], spine: [0.56, 0, 0], head: [-0.75, -0.1, 0],
      handR: [-0.16, 0.23, 0.69], elbowR: [-1, 0.45, 0.2], fingerR: [0.2, -0.9, 0.35], thumbR: [0, 0, 1],
      handL: [0.14, 0.23, 0.69], elbowL: [1, 0.45, 0.2], fingerL: [-0.2, -0.9, 0.35], thumbL: [0, 0, 1], footR: [-0.3, 0.09, 0.36], footL: [0.32, 0.09, -0.3] }),
    follow: J({ hip: [0, -0.51, 0.16], hipRot: [0.84, 0.1, 0], spine: [0.62, 0, 0], head: [-0.62, 0, 0],
      handR: [-0.15, 0.36, 0.68], elbowR: [-1, 0.5, 0.3], fingerR: [0.2, -0.9, 0.35], thumbR: [0, 0, 1],
      handL: [0.18, 0.36, 0.67], elbowL: [1, 0.5, 0.2], fingerL: [-0.2, -0.9, 0.35], thumbL: [0, 0, 1], footR: [-0.3, 0.09, 0.36], footL: [0.32, 0.09, -0.3] }),
  }),
  // Right straight.
  air1: (def) => strikeKeys(def, ALOFT, {
    wind: J({ hip: [0, 0.02, -0.08], hipRot: [0.05, -0.15, 0], spine: [0, -0.6, 0], head: [-0.1, 0.65, 0],
      handR: [-0.36, 1.12, -0.2], elbowR: [-0.8, -0.3, -1], fingerR: [0, 0, 1], thumbR: [1, 0.1, 0],
      footL: [0.2, 0.42, 0.06], footR: [-0.2, 0.36, -0.26], footRRot: [-0.1, 0.9], handL: [0.29, 1.03, 0.26] }, ALOFT),
    strike: J({ ...FIST_R, hip: [0, 0, 0.18], hipRot: [0.32, 0.55, 0], spine: [0.1, 0.45, 0], head: [-0.35, -0.95, 0],
      handR: [0, 0.96, 1.35], elbowR: [-1, -0.3, 0], handL: [0.3, 1.05, 0], footL: [0.22, 0.3, -0.46], footR: [-0.15, 0.44, 0.22], footLRot: [0.2, 0.9] }, ALOFT),
    follow: J({ hip: [0, 0, 0.08], hipRot: [0.05, 0.4, 0], spine: [-0.08, 0.3, 0], head: [-0.15, -0.65, 0],
      handR: [-0.17, 1.5, 0.18], elbowR: [-1, -0.4, 0], fingerR: [0.2, 0.8, 0.4], handL: [0.4, 1.15, -0.01], footL: [0.22, 0.3, -0.3], footR: [-0.16, 0.34, 0.15] }, ALOFT),
  }),
  // Left hook.
  air2: (def) => strikeKeys(def, ALOFT, {
    wind: J({ hipRot: [0.05, 0.7, 0], spine: [0, 0.55, -0.12], head: [-0.05, -1.1, 0],
      handL: [0.58, 1.16, -0.08], elbowL: [1, 0.1, -0.5], fingerL: [-0.2, 0, 1], thumbL: [0, 1, 0], handR: [-0.24, 1.1, 0.3],
      footL: [0.2, 0.24, -0.32], footR: [-0.17, 0.5, 0.16] }, ALOFT),
    via: J({ hipRot: [0.15, 0.15, 0], spine: [0.08, 0, 0], head: [-0.15, -0.15, 0],
      handL: [0.56, 1.02, 0.56], elbowL: [1, 0.3, -0.2], fingerL: [-0.6, 0, 0.8], thumbL: [0, 1, 0], handR: [-0.28, 1.08, 0.1] }, ALOFT),
    strike: J({ hip: [0, 0, 0.16], hipRot: [0.25, -0.5, 0], spine: [0.15, -0.55, 0.12], head: [-0.25, 1.0, 0],
      handL: [-0.06, 0.98, 0.74], elbowL: [1, 0.25, 0.2], fingerL: [-0.9, 0, 0.45], thumbL: [0, 1, 0], handR: [-0.31, 1.05, -0.01],
      footL: [0.2, 0.44, 0.24], footR: [-0.17, 0.3, -0.42], footRRot: [-0.1, 1] }, ALOFT),
    through: J({ hipRot: [0.2, -0.75, 0], spine: [0.1, -0.7, 0.1], head: [-0.2, 1.4, 0],
      handL: [-0.44, 1.02, 0.44], elbowL: [0.5, 0.2, 1], fingerL: [-0.8, 0, -0.55], thumbL: [0, 1, 0], handR: [-0.32, 1.26, 0.06],
      footL: [0.2, 0.42, 0.2], footR: [-0.17, 0.3, -0.4], footRRot: [-0.1, 1] }, ALOFT),
    follow: J({ hipRot: [0.1, -0.55, 0], spine: [0, -0.4, 0], head: [-0.15, 0.9, 0],
      handL: [-0.17, 1.16, 0.27], elbowL: [1, -0.3, 0], handR: [-0.26, 1.44, -0.01], fingerR: [0.1, 0.9, 0.1], footL: [0.2, 0.36, 0], footR: [-0.17, 0.3, -0.2] }, ALOFT),
  }),
  // Spinning right backfist, turning on the way the hook was going.
  air3: (def) => strikeKeys(def, ALOFT, {
    wind: J({ spin: [-4.3], hipRot: [0.05, 0, 0], spine: [0.05, 0.45, 0], head: [-0.1, 0.7, 0],
      handR: [0.03, 1.1, 0.42], elbowR: [-1, 0, 0.3], fingerR: [1, 0.2, 0], thumbR: [0, 1, 0], handL: [0.38, 1, 0.16],
      footL: [0.2, 0.5, -0.05], footR: [-0.14, 0.4, 0] }, ALOFT),
    strike: J({ spin: [-TAU], hip: [0, 0.02, 0.16], hipRot: [0.18, 0.5, 0], spine: [0.05, 0.35, -0.12], head: [-0.2, -0.75, 0],
      handR: [-0.04, 1.02, 1.35], elbowR: [-1, 0.1, 0], fingerR: [0, 0, 1], thumbR: [0, 1, 0], handL: [0.46, 0.95, -0.28], elbowL: [1, 0.2, -0.6],
      footL: [0.24, 0.34, -0.42], footR: [-0.16, 0.5, 0.2] }, ALOFT),
    through: J({ spin: [-TAU - 0.15], hipRot: [0.1, 0.25, 0], spine: [0, -0.2, 0], head: [-0.15, -0.1, 0],
      handR: [-0.55, 1.28, 0.55], elbowR: [-0.7, -0.6, -0.2], fingerR: [-0.7, 0.3, 0.65], thumbR: [0, 1, 0], handL: [0.4, 0.95, -0.2],
      footL: [0.24, 0.34, -0.42], footR: [-0.16, 0.45, 0.2] }, ALOFT),
    follow: J({ spin: [-TAU - 0.35], hipRot: [0.05, 0.1, 0], spine: [-0.1, -0.3, 0], head: [-0.1, 0.1, 0],
      handR: [-0.13, 1.6, 0.02], elbowR: [-1, -0.3, 0], fingerR: [0, 1, 0], handL: [0.3, 1.1, 0.1], footL: [0.22, 0.32, -0.25], footR: [-0.16, 0.36, 0.12] }, ALOFT),
    rest: J({ spin: [-TAU] }, ALOFT),
  }),
  // Both fists from over her head straight down.
  slam: (def) => strikeKeys(def, ALOFT, {
    wind: J({ hip: [0, -0.02, -0.06], hipRot: [-0.15, 0, 0], spine: [-0.34, 0, 0], head: [0.15, 0, 0], handR: [-0.09, 1.54, 0.02], elbowR: [-1, 0, 0.4],
      fingerR: [0.3, 0.6, -0.7], thumbR: [0, 0.7, 0.7], handL: [0.13, 1.54, 0.02], elbowL: [1, 0, 0.4], fingerL: [-0.3, 0.6, -0.7], thumbL: [0, 0.7, 0.7],
      footL: [0.22, 0.46, -0.32], footR: [-0.2, 0.42, -0.2], footLRot: [0.2, 0.8], footRRot: [-0.2, 0.8] }, ALOFT),
    via: J({ handR: [-0.09, 1.5, 0.42], handL: [0.23, 1.5, 0.42], fingerR: [0.2, 0.5, 0.85], fingerL: [-0.2, 0.5, 0.85],
      footL: [0.22, 0.4, -0.28], footR: [-0.2, 0.36, -0.1] }, ALOFT),
    strike: J({ hip: [0, -0.1, 0.1], hipRot: [0.42, 0, 0], spine: [0.36, 0, 0], head: [-0.45, 0, 0], handR: [-0.16, 0.76, 0.64], elbowR: [-1, 0.4, 0.2],
      fingerR: [0.2, -0.7, 0.7], thumbR: [0.3, 0.7, 0.7], handL: [0.16, 0.76, 0.64], elbowL: [1, 0, -0.2], fingerL: [-0.2, -0.7, 0.7], thumbL: [-0.3, 0.7, 0.7],
      footL: [0.22, 0.26, -0.42], footR: [-0.2, 0.36, 0.24], footLRot: [0.3, 0.7] }, ALOFT),
    through: J({ hip: [0, -0.14, 0.08], hipRot: [0.55, 0, 0], spine: [0.46, 0, 0], head: [-0.55, 0, 0], handR: [-0.12, 0.56, 0.58], elbowR: [-1, 0.5, 0.2],
      fingerR: [0.2, -0.9, 0.35], thumbR: [0.3, 0.3, 0.9], handL: [0.26, 0.56, 0.58], elbowL: [1, 0.5, 0.2], fingerL: [-0.2, -0.9, 0.35], thumbL: [-0.3, 0.3, 0.9],
      footL: [0.22, 0.3, -0.4], footR: [-0.22, 0.26, 0.08] }, ALOFT),
    follow: J({ hip: [0, -0.14, 0.04], hipRot: [0.45, 0, 0], spine: [0.4, 0, 0], head: [-0.45, 0, 0], handR: [-0.13, 0.66, 0.58], fingerR: [0.2, -0.9, 0.35],
      handL: [0.13, 0.66, 0.54], fingerL: [-0.2, -0.9, 0.35], footL: [0.22, 0.14, -0.2], footR: [-0.19, 0.14, 0.18], elbowR: [-0.49, -0.8, 0.3] }, ALOFT),
  }),
  // A flying ram: both gauntlets together in front, the body flat behind them.
  dashHeavy: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0, -0.42, -0.22], hipRot: [0.38, 0, 0], spine: [0.32, 0, 0], head: [-0.6, 0, 0],
      handR: [-0.37, 0.81, -0.24], elbowR: [-0.8, 0, -1], fingerR: [0, 0, 1], handL: [0.37, 0.8, -0.18], elbowL: [0.8, 0, -1], fingerL: [0, 0, 1],
      footL: [0.28, 0.09, -0.24], footR: [-0.28, 0.09, 0.2] }),
    strike: J({ ...FIST_R, ...FIST_L, hip: [0, 0.08, 0.34], hipRot: [1.25, 0, 0], spine: [0.02, 0, 0], head: [-0.8, 0, 0],
      handR: [-0.11, 0.96, 1.5], elbowR: [-1, -0.2, 0], handL: [0.11, 0.96, 1.5], elbowL: [1, -0.2, 0],
      footL: [0.18, 0.76, -0.72], footR: [-0.18, 0.62, -0.74], footLRot: [0, 1.4], footRRot: [0, 1.4] }),
    through: J({ ...FIST_R, ...FIST_L, hip: [0, -0.02, 0.4], hipRot: [1.15, 0, 0], spine: [0.02, 0, 0], head: [-0.8, 0, 0],
      handR: [-0.11, 0.9, 1.55], elbowR: [-1, -0.2, 0], handL: [0.28, 0.98, 0.62], elbowL: [1, -0.2, 0],
      footL: [0.18, 0.52, -0.66], footR: [-0.18, 0.4, -0.66], footLRot: [0, 1.4], footRRot: [0, 1.4] }),
    follow: J({ hip: [0, -0.3, 0.22], hipRot: [0.35, 0.2, 0], spine: [0.1, 0.2, 0], head: [-0.4, -0.35, 0],
      handR: [-0.1, 0.95, 0.56], handL: [0.45, 1.05, -0.14], elbowL: [1.06, -0.3, -0.6], footR: [-0.22, 0.09, 0.56], footL: [0.26, 0.09, -0.28] }),
  }),
  // Lunging right straight, shoulder first.
  dash: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0, -0.26, -0.1], hipRot: [0.3, -0.1, 0], spine: [0.25, -0.45, 0], head: [-0.35, 0.45, 0], handR: [-0.51, 0.78, 0.04], elbowR: [-1.17, -0.06, -1], handL: [0.29, 1.04, 0.18] }),
    strike: J({ ...FIST_R, hip: [0, -0.24, 0.3], hipRot: [0.45, 0.75, 0], spine: [0.25, 0.3, 0], head: [-0.6, -0.9, 0], handR: [-0.06, 0.94, 0.86],
      elbowR: [-1, -0.2, 0], handL: [0.36, 0.9, -0.15], footR: [-0.18, 0.09, 0.62], footL: [0.22, 0.15, -0.36], footLRot: [0.3, 0.8] }),
    follow: J({ ...FIST_R, hip: [0, -0.22, 0.24], hipRot: [0.35, 0.65, 0], head: [-0.45, -0.8, 0], handR: [-0.08, 0.92, 0.66],
      footR: [-0.18, 0.09, 0.56], footL: [0.22, 0.1, -0.26], handL: [0.35, 1.03, 0.19], elbowL: [0.86, -0.74, -0.2] }),
  }),
  // Kettle Charge: cocked far back, then flying behind the fist.
  special: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0, -0.4, -0.22], hipRot: [0.25, -0.5, 0], spine: [0.25, -0.85, 0], head: [-0.4, 1.25, 0], handR: [-0.65, 0.81, -0.28], elbowR: [-0.64, 0.11, -1],
      fingerR: [0.1, 0.1, 1], handL: [0.26, 0.85, 0.56], elbowL: [1, -0.5, 0], fingerL: [-0.2, 0.2, 1], footL: [0.3, 0.09, -0.28], footR: [-0.24, 0.09, 0.34] }),
    strike: J({ ...FIST_R, hip: [0, -0.1, 0.36], hipRot: [1.05, 0.7, 0], spine: [0.15, 0.5, 0], head: [-0.7, -0.95, 0], handR: [0, 0.98, 1.6],
      elbowR: [-1, -0.06, 0], handL: [0.5, 1.02, -0.7], elbowL: [1, 0.5, -0.3], fingerL: [0, 0, -1], footL: [0.18, 0.52, -0.66], footR: [-0.12, 0.3, -0.42], footLRot: [0, 1.3], footRRot: [0, 1.2] }),
    follow: J({ ...FIST_R, hip: [0, -0.34, 0.24], hipRot: [0.45, 0.55, 0], spine: [0.15, 0.2, 0], head: [-0.5, -0.75, 0], handR: [-0.1, 0.72, 0.62], handL: [0.5, 0.82, 0],
      footL: [0.3, 0.09, -0.34], footR: [-0.2, 0.09, 0.52] }),
  }),
  // Both fists drawn back, then driven out together.
  ultOpener: (def) => strikeKeys(def, R, {
    wind: J({ hip: [0, -0.4, -0.2], hipRot: [0.4, 0, 0], spine: [0.2, 0, 0], head: [-0.5, 0, 0], handR: [-0.55, 0.62, -0.4], elbowR: [-0.6, 0.2, -1],
      handL: [0.55, 0.62, -0.4], elbowL: [0.6, 0.2, -1], fingerR: [0, 0, 1], fingerL: [0, 0, 1], footL: [0.32, 0.09, -0.2], footR: [-0.32, 0.09, 0.2] }),
    strike: J({ ...FIST_R, ...FIST_L, hip: [0, -0.24, 0.36], hipRot: [0.7, 0, 0], spine: [0.2, 0, 0], head: [-0.72, 0, 0], handR: [-0.14, 0.9, 1.5],
      elbowR: [-1, -0.3, 0], handL: [0.14, 0.9, 1.5], elbowL: [1, -0.3, 0], footR: [-0.22, 0.09, 0.66], footL: [0.26, 0.18, -0.48], footLRot: [0.3, 0.9] }),
    follow: J({ ...FIST_R, ...FIST_L, hip: [0, -0.22, 0.24], hipRot: [0.4, 0, 0], head: [-0.45, 0, 0], handR: [-0.15, 0.88, 0.6], handL: [0.13, 0.87, 0.59], footR: [-0.2, 0.09, 0.5] }),
  }),
};
