/** Quill's strings: long legs do the work, the arms steer, and each blow turns into the next. */
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { BIG_MOVES, rising } from './bigMoves';
import { OPEN_L, QUILL_STANCE as R, quillPose as P } from './stance';

const TAU = Math.PI * 2;
const HALF = Math.PI;

// The low turn, written facing forward: the back leg reaches out behind, and the turn brings it round to the front.
const sweep = P({ ...OPEN_L, hip: [0, -0.36, 0.03], hipRot: [0.75, 0, 0], spine: [0.15, 0, 0], head: [-0.6, 1.2, 0],
  handR: [-0.4, 0.84, -0.42], elbowR: [-1, 0.2, 0], handL: [0.3, 0.45, 0.4], elbowL: [1, 0, -0.3],
  footL: [0.1, 0.17, -0.76], footLRot: [0, 1.25], kneeL: [0, -1, -0.3], footR: [-0.06, 0.085, 0.05], footRRot: [-0.15, 0], kneeR: [-0.4, 0, 1] });
// The high one from the same side: chest down, the heel coming round at the height of a head.
const hook = P({ ...OPEN_L, hip: [0, -0.08, 0.07], hipRot: [0.85, 0, 0], spine: [0.05, -0.45, 0], head: [-0.7, 1.25, 0],
  handR: [-0.22, 1.02, -0.4], elbowR: [-1, 0, 0], handL: [0.42, 0.8, 0.32], elbowL: [1, 0, -0.2],
  footL: [0.1, 1.2, -0.76], footLRot: [0, 1.4], kneeL: [1, -0.2, 0], footR: [-0.04, 0.085, 0.04], footRRot: [-0.35, 0], kneeR: [-0.3, 0, 1] });

export const QUILL_MOVES: FighterStyle['moves'] = {
  // A front kick off the leading leg, flicked at the waist; the open hand crosses the chest for what follows.
  light1: (def) => strikeKeys(def, R, {
    wind: P({ hip: [0.04, -0.07, -0.1], hipRot: [-0.12, 0.7, 0], head: [-0.02, -0.8, 0], handR: [-0.2, 1.14, 0.3], handL: [0.3, 1.0, -0.22],
      footR: [-0.08, 0.5, 0.16], footRRot: [0.2, 0.7], kneeR: [0, 1, 1], footL: [0.07, 0.085, -0.18], footLRot: [1.0, 0] }),
    strike: P({ hip: [0.02, -0.04, 0.07], hipRot: [-0.34, 0.4, 0], spine: [-0.06, 0.15, 0], head: [0.14, -0.55, 0],
      handR: [-0.38, 0.98, 0.34], elbowR: [-1, -0.3, -0.5], fingerR: [-0.4, 0, 1], handL: [0.06, 1.12, 0.22], elbowL: [1, -0.7, 0],
      fingerL: [-1, 0.2, 0.3], footR: [-0.05, 0.94, 0.88], footRRot: [0.05, 0.85], kneeR: [0, 1, 0], footL: [0.06, 0.085, -0.1], footLRot: [1.25, 0] }),
    follow: P({ hip: [0.02, -0.06, 0.05], hipRot: [-0.12, 0.55, 0], spine: [0, 0.3, 0], head: [0, -0.8, 0],
      handR: [-0.28, 1.04, 0.3], handL: [0.02, 1.14, 0.27], elbowL: [1, -0.5, 0.3],
      footR: [-0.08, 0.34, 0.4], footRRot: [0.1, 0.8], kneeR: [0, 0.5, 1] }),
  }),
  // The turn the kick leaves carries the back of the open hand across.
  light2: (def) => strikeKeys(def, R, {
    wind: P({ ...OPEN_L, hip: [0.02, -0.09, -0.02], hipRot: [0.05, 0.65, 0], spine: [0.08, 0.5, 0], head: [0, -1.05, 0],
      handL: [-0.12, 1.16, 0.25], elbowL: [0.5, -0.4, 1], fingerL: [-1, 0.3, -0.2], handR: [-0.24, 1.02, 0.28],
      footR: [-0.1, 0.09, 0.3], footRRot: [0, 0.2] }),
    strike: P({ ...OPEN_L, hip: [0.0, -0.13, 0.17], hipRot: [0.2, -0.8, 0], spine: [0.1, -0.35, -0.12], head: [-0.05, 1.05, 0],
      handL: [0.03, 1.26, 0.7], elbowL: [1, -0.25, 0], fingerL: [0.8, 0.1, 0.5], thumbL: [0, 1, 0],
      handR: [-0.26, 0.9, -0.08], elbowR: [-0.6, 0, -1],
      footR: [-0.14, 0.085, 0.3], footRRot: [-0.8, 0], footL: [0.1, 0.13, -0.16], footLRot: [-0.1, 0.7] }),
    through: P({ ...OPEN_L, hip: [0.02, -0.14, 0.16], hipRot: [0.2, -1.0, 0], spine: [0.1, -0.45, -0.14], head: [-0.05, 1.35, 0],
      handL: [0.42, 1.34, 0.52], elbowL: [0.5, -0.8, 0], fingerL: [1, 0.4, 0.1], thumbL: [0, 1, 0],
      handR: [-0.22, 0.9, -0.12], elbowR: [-0.6, 0, -1],
      footR: [-0.14, 0.085, 0.3], footRRot: [-0.9, 0], footL: [0.1, 0.16, -0.14], footLRot: [-0.3, 0.8] }),
    follow: P({ ...OPEN_L, hip: [0.02, -0.09, 0.08], hipRot: [0.06, -0.8, 0], spine: [0, -0.35, -0.05], head: [0, 1.05, 0],
      handL: [0.44, 1.1, 0.18], elbowL: [0.7, -0.6, -0.4], handR: [-0.3, 0.98, -0.2],
      footR: [-0.14, 0.085, 0.28], footRRot: [-0.7, 0], footL: [0.11, 0.12, -0.16], footLRot: [0, 0.6] }),
  }),
  // The same turn goes on, down and all the way round: the heel sweeps the whole ring.
  light3: (def) => {
    const at = (spin: number): Float32Array => P({ spin: [spin] }, sweep);
    return strikeKeys(def, R, {
      wind: P({ spin: [-1.1], hip: [0, -0.28, 0], hipRot: [0.6, 0, 0], footL: [0.22, 0.14, -0.42], handR: [-0.44, 0.76, 0.24], elbowR: [-1, -0.3, -0.3] }, sweep),
      strike: at(-HALF),
      through: at(-HALF - 1.7),
      follow: P({ spin: [-TAU + 0.25], hip: [0.02, -0.22, -0.02], hipRot: [0.25, 0.7, 0], head: [-0.2, -0.6, 0], handR: [-0.3, 0.95, 0.32],
        handL: [0.34, 0.8, -0.3], footL: [0.12, 0.09, -0.34], footLRot: [1.2, 0], kneeL: [0, 0, 0], footR: [-0.08, 0.09, 0.2],
        footRRot: [0.1, 0.4], kneeR: [0, 0, 0] }, sweep),
      rest: P({ spin: [-TAU] }),
    });
  },
  // Both feet leave the floor with the leg that is thrown straight up past the chin, and the other comes down first.
  light4: (def) => rising(strikeKeys(def, R, {
    wind: P({ hip: [0.02, -0.26, -0.06], hipRot: [0.35, 0.55, 0], spine: [0.2, 0.1, 0], head: [-0.4, -0.65, 0],
      handR: [-0.32, 0.72, -0.08], elbowR: [-1, 0, -0.5], fingerR: [0, -1, 0], handL: [0.34, 0.72, -0.28], fingerL: [0, -1, -0.2],
      footR: [-0.12, 0.09, 0.14], footRRot: [0.1, 0], footL: [0.14, 0.085, -0.2], footLRot: [0.8, 0] }),
    strike: P({ ...OPEN_L, hip: [0.02, 0.33, 0.1], hipRot: [-0.62, 0.2, 0], spine: [-0.14, 0.05, 0], head: [0.5, -0.25, 0],
      handR: [-0.36, 1.32, 0.4], elbowR: [-1, -0.5, -0.2], fingerR: [-0.3, -0.3, 1], handL: [0.6, 1.42, -0.3], elbowL: [0.5, -1, 0],
      fingerL: [1, 0.1, -0.3], footR: [-0.05, 1.94, 0.52], footRRot: [0, 0.3], kneeR: [0, 0.4, -1],
      footL: [0.07, 0.47, 0.02], footLRot: [0.7, 1.25] }),
    through: P({ ...OPEN_L, hip: [0.02, 0.33, 0.08], hipRot: [-0.75, 0.15, 0], spine: [-0.18, 0.05, 0], head: [0.6, -0.2, 0],
      handR: [-0.45, 1.26, 0.3], elbowR: [-1, -0.5, -0.2], handL: [0.66, 1.44, -0.34], elbowL: [0.5, -1, 0], fingerL: [1, 0.1, -0.3],
      footR: [-0.05, 2.02, 0.28], footRRot: [0, 0.2], kneeR: [0, 0, -1], footL: [0.07, 0.46, 0.0], footLRot: [0.7, 1.3] }),
    follow: P({ hip: [0.02, -0.08, 0.02], hipRot: [-0.22, 0.6, 0], head: [0.1, -0.75, 0], handR: [-0.3, 1.14, 0.3], handL: [0.4, 1.0, -0.3],
      footR: [-0.08, 0.55, 0.45], footRRot: [0.1, 0.7], kneeR: [0, 1, 0.6], footL: [0.07, 0.085, -0.12], footLRot: [1.1, 0] }),
  }), def, P({ hip: [0.02, -0.02, 0.03], hipRot: [-0.1, 0.45, 0], head: [0.05, -0.55, 0], handR: [-0.34, 0.9, 0.16],
    handL: [0.46, 0.92, -0.3], footR: [-0.1, 0.42, 0.34], footRRot: [0.1, 0.5], kneeR: [0, 0.6, 1], footL: [0.09, 0.19, -0.1],
    footLRot: [0.8, 1.1] })),
  // The whole hip behind a side kick at the height of a face, the body laid back along the same line.
  heavy1: (def) => strikeKeys(def, R, {
    wind: P({ hip: [0.02, -0.09, -0.12], hipRot: [0.05, 1.35, -0.15], spine: [0.1, 0.1, 0], head: [-0.05, -1.35, 0],
      handR: [-0.2, 1.16, 0.22], elbowR: [-0.8, -1, 0], handL: [0.25, 1.06, -0.04], elbowL: [1, -0.6, -0.3],
      footR: [-0.1, 0.6, 0.06], footRRot: [1.2, 0.3], kneeR: [0, 1, 1], footL: [0.05, 0.085, -0.16], footLRot: [1.8, 0] }),
    strike: P({ hip: [0.01, -0.01, 0.12], hipRot: [0, 1.52, -0.72], spine: [0, 0, -0.14], head: [0, -1.45, 0.5],
      handR: [-0.22, 1.12, 0.4], elbowR: [-1, -0.7, 0], fingerR: [0, -0.2, 1], handL: [0.14, 1.08, -0.62], elbowL: [0.6, -1, 0],
      fingerL: [0, 0, -1], footR: [-0.03, 1.3, 0.92], footRRot: [1.45, 0.05], kneeR: [0, 1, -0.2], footL: [0.03, 0.085, -0.03],
      footLRot: [2.35, 0] }),
    through: P({ hip: [0.01, -0.01, 0.13], hipRot: [0, 1.6, -0.76], spine: [0, 0, -0.15], head: [0, -1.5, 0.52],
      handR: [-0.24, 1.1, 0.38], elbowR: [-1, -0.7, 0], handL: [0.16, 1.1, -0.64], elbowL: [0.6, -1, 0], fingerL: [0, 0, -1],
      footR: [-0.08, 1.33, 0.9], footRRot: [1.55, 0.05], kneeR: [0, 1, -0.2], footL: [0.03, 0.085, -0.03], footLRot: [2.4, 0] }),
    follow: P({ hip: [0.02, -0.07, 0.05], hipRot: [0.05, 1.15, -0.2], head: [0, -1.15, 0.12], handR: [-0.22, 1.05, 0.34],
      handL: [0.2, 1.0, -0.42], footR: [-0.1, 0.45, 0.42], footRRot: [0.9, 0.5], kneeR: [0, 1, 0.5], footL: [0.05, 0.085, -0.1],
      footLRot: [1.8, 0] }),
  }),
  // Out of that turn the other heel comes round, from the far side and higher.
  heavy2: (def) => {
    const at = (spin: number): Float32Array => P({ spin: [spin] }, hook);
    return strikeKeys(def, R, {
      wind: P({ spin: [-1.25], hip: [0, -0.16, 0], hipRot: [0.45, 0.2, 0], head: [-0.3, -1.2, 0], handR: [-0.05, 0.98, 0.46], elbowR: [-1, -0.6, 0],
        handL: [0.34, 0.95, 0.06], footL: [0.22, 0.2, -0.22], footLRot: [0.5, 0.8], kneeL: [0, 0, 0] }, hook),
      via: P({ spin: [-2.35], hip: [0, -0.1, 0], footL: [0.3, 0.8, -0.56] }, hook),
      strike: at(-HALF),
      through: at(-HALF - 0.85),
      follow: P({ spin: [-TAU + 0.55], hip: [0.02, -0.14, 0], hipRot: [0.3, 0.65, 0], head: [-0.15, -0.7, 0], handR: [-0.24, 1.02, 0.34],
        handL: [0.36, 0.98, -0.3], footL: [0.2, 0.3, -0.45], footLRot: [1.0, 0.8], kneeL: [0, 0, 0], footR: [-0.08, 0.085, 0.14],
        footRRot: [0, 0.2], kneeR: [0, 0, 0] }, hook),
      rest: P({ spin: [-TAU] }),
    });
  },
  // Down on the open hand and both legs driven up over it, as out of a cartwheel that stops half way.
  heavy3: (def) => {
    const [hand, grip] = [{ fingerL: [0, -0.1, 1], thumbL: [-1, 0, 0], curlL: [0.05, 0, 0.1] }, { elbowR: [-1, 0, -0.4] }];
    return strikeKeys(def, R, {
      wind: P({ ...OPEN_L, hip: [0.02, -0.34, 0.02], hipRot: [0.85, 0.5, 0], spine: [0.2, 0, 0], head: [-0.8, -0.5, 0],
        handL: [0.16, 0.42, 0.42], elbowL: [1, 0, -0.3], fingerL: [0, -0.3, 1], handR: [-0.36, 0.9, 0.02], ...grip,
        footL: [0.2, 0.085, -0.2], footLRot: [0.5, 0], footR: [-0.18, 0.085, 0.14], footRRot: [-0.2, 0] }),
      via: P({ ...hand, ...grip, hip: [0, -0.22, 0.08], hipRot: [1.65, 0.25, 0], spine: [0, 0, 0], head: [-0.9, -0.2, 0],
        handL: [0.12, 0.08, 0.38], elbowL: [1, 0, -0.3], handR: [-0.3, 0.45, 0.42],
        footL: [0.2, 0.14, -0.3], footLRot: [0.2, 0.8], footR: [-0.2, 0.55, -0.42], footRRot: [0, 1.2], kneeL: [0, 0, 1], kneeR: [0, -0.3, -1] }),
      strike: P({ ...hand, ...grip, hip: [0, -0.1, 0.13], hipRot: [2.55, 0.12, 0], spine: [-0.12, 0, 0], head: [-0.95, 0, 0],
        handL: [0.12, 0.07, 0.34], elbowL: [1, 0, -0.2], handR: [-0.3, 0.3, 0.5],
        footL: [0.19, 1.6, 0.34], footLRot: [0.2, 1.9], footR: [-0.17, 1.45, 0.66], footRRot: [-0.1, 1.9], kneeL: [0, 0, 1], kneeR: [0, 0, 1] }),
      through: P({ ...hand, ...grip, hip: [0, -0.06, 0.16], hipRot: [2.8, 0.1, 0], spine: [-0.18, 0, 0], head: [-1.0, 0, 0],
        handL: [0.12, 0.07, 0.3], elbowL: [1, 0, -0.2], handR: [-0.32, 0.28, 0.46],
        footL: [0.21, 1.68, 0.12], footLRot: [0.2, 2.2], footR: [-0.19, 1.66, 0.46], footRRot: [-0.1, 2.2], kneeL: [0, 0, 1], kneeR: [0, 0, 1] }),
      follow: P({ ...hand, ...grip, hip: [0, -0.24, 0.06], hipRot: [1.3, 0.3, 0], spine: [0.1, 0, 0], head: [-0.8, -0.3, 0],
        handL: [0.14, 0.2, 0.36], elbowL: [1, 0, -0.3], handR: [-0.34, 0.6, 0.36],
        footL: [0.2, 0.09, -0.24], footLRot: [0.3, 0], footR: [-0.18, 0.55, -0.3], footRRot: [0, 1], kneeL: [0, 0, 1], kneeR: [0, 0, 1] }),
    });
  },
  ...BIG_MOVES,
};
