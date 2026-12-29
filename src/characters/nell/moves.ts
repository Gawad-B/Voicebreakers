/** Nell's strings: one puppet acts while her own body goes the other way, and her eyes go with the puppet. */
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { BIG_MOVES } from './bigMoves';
import { FLOOR, NELL_STANCE as S, nellPose as P } from './stance';

export const NELL_MOVES: FighterStyle['moves'] = {
  // The dog snaps forward at a chest; her head and the heron go back from it.
  light1: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.22, -0.14], hipRot: [0.24, 0.55, 0], handR: [-0.32, 0.72, -0.04], head: [-0.2, -0.6, 0], handL: [0.24, 1.26, -0.08] }),
    strike: P({ hip: [0, -0.24, 0.17], hipRot: [0.2, 1.0, 0], spine: [0.06, 0.3, 0], head: [-0.42, -1.15, 0.1], handR: [-0.12, 0.83, 0.8],
      elbowR: [-1, -0.4, 0], handL: [0.34, 1.06, -0.42], elbowL: [1, -0.2, -0.5], footR: [-0.1, FLOOR, 0.5], footRRot: [0.1, 0] }),
    follow: P({ hip: [0, -0.22, 0.08], hipRot: [0.2, 0.9, 0], head: [-0.3, -0.95, 0.05], handR: [-0.28, 0.8, 0.45], handL: [0.3, 1.1, -0.3],
      footR: [-0.1, FLOOR, 0.45], footRRot: [0.12, 0.1] }),
  }),
  // The heron comes over the top and pecks down; she sinks under it and the dog waits low behind.
  light2: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.13, -0.08], hipRot: [0.02, 0.3, 0], spine: [-0.04, 0.1, 0], head: [-0.25, -0.3, 0], handL: [0.3, 1.34, -0.02],
      elbowL: [1, 0, -0.5], handR: [-0.3, 0.76, 0.14] }),
    via: P({ hip: [0, -0.14, 0.04], hipRot: [0.1, -0.1, 0], spine: [0.08, -0.1, 0], head: [-0.2, 0.2, 0], handL: [0.24, 1.4, 0.34],
      elbowL: [1, 0.2, 0], handR: [-0.34, 0.74, 0.04] }),
    strike: P({ hip: [0, -0.3, 0.17], hipRot: [0.36, -0.55, 0], spine: [0.24, -0.34, 0], head: [-0.42, 0.85, -0.12], handL: [0.08, 0.98, 0.76],
      elbowL: [1, 0.5, 0], handR: [-0.36, 0.66, -0.2], elbowR: [-1, 0, -0.8], footL: [0.2, FLOOR, -0.34], footLRot: [0.55, 0.3],
      footR: [-0.12, FLOOR, 0.4], footRRot: [-0.1, 0] }),
    follow: P({ hip: [0, -0.3, 0.1], hipRot: [0.34, -0.3, 0], spine: [0.2, -0.2, 0], head: [-0.4, 0.45, -0.06], handL: [0.1, 0.84, 0.55],
      elbowL: [1, 0, 0], handR: [-0.18, 0.75, 0.05] }),
  }),
  // Both swung flat across from one side of her to the other, the shoulders going right round with them.
  light3: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0.04, -0.22, -0.04], hipRot: [0.18, 1.15, 0], spine: [0.1, 0.45, 0], head: [-0.2, -1.2, 0], handR: [-0.07, 0.79, 0.3],
      elbowR: [-1, -0.6, 0.2], handL: [0.48, 0.96, -0.08], elbowL: [1, -0.4, -0.3] }),
    via: P({ hip: [0.03, -0.24, 0.06], hipRot: [0.2, 0.7, 0], spine: [0.1, 0.2, 0], head: [-0.25, -0.75, 0], handR: [-0.02, 0.92, 0.6],
      elbowR: [-1, -0.5, 0], handL: [0.4, 0.98, 0.34] }),
    strike: P({ hip: [-0.03, -0.25, 0.14], hipRot: [0.2, -0.05, 0], spine: [0.1, -0.2, 0], head: [-0.25, 0.25, 0], handR: [-0.34, 0.84, 0.62],
      elbowR: [-1, -0.3, 0], fingerR: [-0.65, 0, 0.75], handL: [0.08, 1.13, 0.62], elbowL: [0.6, -0.6, 0.2], fingerL: [-0.65, 0, 0.75],
      footR: [-0.2, FLOOR, 0.34], footRRot: [-0.45, 0], footL: [0.18, FLOOR, -0.27], footLRot: [0.6, 0.2] }),
    through: P({ hip: [-0.07, -0.25, 0.09], hipRot: [0.2, -0.65, 0], spine: [0.1, -0.5, 0], head: [-0.25, 1.05, 0], handR: [-0.62, 0.92, 0.12],
      elbowR: [-0.5, -1, -0.2], fingerR: [-1, 0, -0.1], handL: [-0.26, 0.96, 0.48], elbowL: [0.4, -1, 0.3], fingerL: [-1, 0, 0.1],
      footR: [-0.2, FLOOR, 0.34], footRRot: [-0.65, 0], footL: [0.18, FLOOR, -0.27], footLRot: [0.3, 0.4] }),
    follow: P({ hip: [-0.05, -0.23, 0.04], hipRot: [0.2, -0.35, 0], spine: [0.1, -0.3, 0], head: [-0.25, 0.6, 0], handR: [-0.38, 0.78, 0.24],
      fingerR: [-0.4, 0, 0.9], handL: [-0.02, 0.96, 0.36], fingerL: [-0.8, 0, 0.6] }),
  }),
  // The dog is tossed up off the floor and she goes up on her toes after it.
  light4: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.4, 0], hipRot: [0.5, 0.65, 0], spine: [0.3, 0.1, 0], head: [-0.2, -0.65, 0], handR: [-0.46, 0.56, 0.3],
      elbowR: [-1, 0.2, -0.3], handL: [0.36, 0.9, -0.24], footR: [-0.1, FLOOR, 0.36], footRRot: [0.15, 0] }),
    via: P({ hip: [0, -0.34, 0.06], hipRot: [0.42, 0.75, 0], spine: [0.24, 0.12, 0], head: [-0.2, -0.75, 0], handR: [-0.18, 0.32, 0.52],
      elbowR: [-1, -0.2, -0.3], handL: [0.36, 0.84, -0.26], footR: [-0.1, FLOOR, 0.36], footRRot: [0.15, 0.2],
      footL: [0.12, FLOOR, -0.17], footLRot: [1.0, 0.4] }),
    strike: P({ hip: [0, 0.02, 0.1], hipRot: [-0.1, 0.9, 0], spine: [-0.16, 0.2, 0], head: [-0.42, -0.9, 0], handR: [-0.13, 1.26, 0.55],
      elbowR: [-1, -0.8, 0], handL: [0.36, 0.72, -0.3], elbowL: [1, 0, -0.6], footR: [-0.1, 0.17, 0.28], footRRot: [0.15, 0.95],
      footL: [0.13, 0.17, -0.18], footLRot: [1.0, 0.85] }),
    through: P({ hip: [0, 0.04, 0.09], hipRot: [-0.14, 0.95, 0], spine: [-0.2, 0.2, 0], head: [-0.6, -0.95, 0], handR: [-0.14, 1.38, 0.4],
      elbowR: [-1, -0.6, 0.2], handL: [0.36, 0.7, -0.32], footR: [-0.1, 0.18, 0.26], footRRot: [0.15, 1.0], footL: [0.13, 0.18, -0.18],
      footLRot: [1.0, 0.9] }),
    follow: P({ hip: [0, -0.1, 0.04], hipRot: [0.05, 0.85, 0], spine: [0, 0.15, 0], head: [-0.35, -0.85, 0], handR: [-0.3, 1.02, 0.36],
      handL: [0.32, 0.9, -0.26] }),
  }),
  // The heron's wing comes down slanting, from high on her left across to the right hip.
  heavy1: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0.05, -0.1, -0.12], hipRot: [-0.04, 0.45, -0.1], spine: [-0.14, 0.25, -0.14], head: [-0.2, -0.5, 0.15],
      handL: [0.5, 1.36, -0.06], elbowL: [1, -0.2, -0.5], handR: [-0.6, 0.88, 0.02], footR: [-0.1, 0.24, 0.3],
      footRRot: [0.1, 0.3] }),
    via: P({ hip: [0.02, -0.14, 0.04], hipRot: [0.1, -0.15, -0.05], spine: [0.04, -0.1, -0.06], head: [-0.3, 0.2, 0.05], handL: [0.3, 1.34, 0.42],
      elbowL: [1, 0, 0], handR: [-0.46, 0.85, 0.05], footR: [-0.11, 0.14, 0.45] }),
    strike: P({ hip: [-0.04, -0.34, 0.2], hipRot: [0.36, -0.75, 0.1], spine: [0.24, -0.4, 0.14], head: [-0.4, 1.1, -0.15], handL: [-0.12, 0.78, 0.7],
      elbowL: [1, 0.1, 0.1], fingerL: [-0.5, -0.3, 0.8], handR: [-0.58, 1.02, 0.14], elbowR: [-1, 0, -0.7], footR: [-0.16, FLOOR, 0.52],
      footRRot: [-0.3, 0], footL: [0.2, FLOOR, -0.3], footLRot: [0.4, 0.45] }),
    through: P({ hip: [-0.06, -0.38, 0.18], hipRot: [0.42, -0.9, 0.12], spine: [0.28, -0.45, 0.16], head: [-0.45, 1.3, -0.15],
      handL: [-0.32, 0.7, 0.55], elbowL: [0.8, 0, 0.5], fingerL: [-0.85, -0.3, 0.4], handR: [-0.58, 1.04, 0.1], footR: [-0.16, FLOOR, 0.52],
      footRRot: [-0.3, 0], footL: [0.2, FLOOR, -0.3], footLRot: [0.3, 0.55] }),
    follow: P({ hip: [-0.04, -0.28, 0.1], hipRot: [0.3, -0.45, 0.05], spine: [0.18, -0.25, 0.08], head: [-0.35, 0.6, -0.08], handL: [-0.1, 0.78, 0.46],
      fingerL: [-0.5, 0, 0.85], handR: [-0.52, 0.92, 0.08], footR: [-0.12, FLOOR, 0.44], footRRot: [-0.1, 0.1] }),
  }),
  // The dog goes round low on the outside, takes hold at the shin and drags it in.
  heavy2: (def) => strikeKeys(def, S, {
    wind: P({ hip: [-0.08, -0.32, -0.08], hipRot: [0.36, 0.25, 0.12], spine: [0.22, -0.2, 0.16], head: [-0.4, -0.1, -0.1], handR: [-0.46, 0.65, 0.37],
      elbowR: [-1, 0, -0.5], handL: [0.36, 0.94, 0.06] }),
    via: P({ hip: [-0.06, -0.34, 0.06], hipRot: [0.34, 0.6, 0.1], spine: [0.2, 0, 0.12], head: [-0.3, -0.6, 0], handR: [-0.54, 0.48, 0.52],
      elbowR: [-1, 0.3, 0], handL: [0.34, 1.16, -0.1] }),
    strike: P({ hip: [0.02, -0.42, 0.17], hipRot: [0.5, 1.0, 0], spine: [0.22, 0.34, 0], head: [-0.55, -1.15, 0.1], handR: [-0.08, 0.47, 0.72],
      elbowR: [-1, 0.2, 0], handL: [0.4, 1.14, -0.34], elbowL: [1, 0, -0.4], footR: [-0.14, FLOOR, 0.54],
      footRRot: [0.1, 0], footL: [0.17, FLOOR, -0.3], footLRot: [1.1, 0.2] }),
    through: P({ hip: [0, -0.4, -0.06], hipRot: [0.36, 0.75, 0], spine: [0.08, 0.2, 0], head: [-0.45, -0.85, 0], handR: [-0.46, 0.44, 0.26],
      elbowR: [-1, 0.1, -0.6], handL: [0.36, 1.18, -0.2], footR: [-0.13, FLOOR, 0.44], footRRot: [0.1, 0],
      footL: [0.17, FLOOR, -0.3], footLRot: [1.1, 0] }),
    follow: P({ hip: [0, -0.32, -0.06], hipRot: [0.3, 0.75, 0], head: [-0.3, -0.8, 0], handR: [-0.4, 0.6, 0.3], handL: [0.3, 1.18, -0.16],
      footR: [-0.12, FLOOR, 0.4], footRRot: [0.12, 0.1] }),
  }),
  // She sinks into the coat and both animals shoot up out of it together.
  heavy3: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.46, -0.02], hipRot: [0.55, 0.1, 0], spine: [0.45, 0, 0], head: [-0.35, -0.1, 0], handR: [-0.42, 0.46, 0.3],
      elbowR: [-1, 0.1, -0.4], handL: [0.42, 0.46, 0.3], elbowL: [1, 0.1, -0.4], footR: [-0.2, FLOOR, 0.18],
      footRRot: [-0.4, 0], footL: [0.2, FLOOR, -0.14], footLRot: [0.4, 0] }),
    strike: P({ hip: [0, -0.04, 0.08], hipRot: [-0.1, 0.25, 0], spine: [-0.16, 0, 0], head: [-0.4, -0.25, 0], handR: [-0.24, 1.22, 0.5],
      elbowR: [-1, -0.7, 0], handL: [0.24, 1.3, 0.34], elbowL: [1, -0.7, 0], footR: [-0.17, 0.15, 0.2], footRRot: [-0.3, 0.8],
      footL: [0.17, 0.15, -0.14], footLRot: [0.5, 0.8] }),
    through: P({ hip: [0, -0.01, 0.07], hipRot: [-0.14, 0.25, 0], spine: [-0.2, 0, 0], head: [-0.55, -0.25, 0], handR: [-0.28, 1.32, 0.38],
      elbowR: [-1, -0.6, 0.2], handL: [0.28, 1.38, 0.24], elbowL: [1, -0.6, 0.2], footR: [-0.17, 0.17, 0.2], footRRot: [-0.3, 0.9],
      footL: [0.17, 0.17, -0.14], footLRot: [0.5, 0.9] }),
    follow: P({ hip: [0, -0.14, 0.03], hipRot: [0.05, 0.4, 0], spine: [0, 0.05, 0], head: [-0.3, -0.4, 0], handR: [-0.3, 1.0, 0.36],
      handL: [0.3, 1.12, 0.2], footR: [-0.14, FLOOR, 0.26], footRRot: [0, 0.1] }),
  }),
  ...BIG_MOVES,
};
