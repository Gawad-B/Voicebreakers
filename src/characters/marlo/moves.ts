/** Marlo's strings: short work from the shoulder over feet that stay where they are. */
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { BIG_MOVES } from './bigMoves';
import { FIST, FLOOR, JAB_L, JAB_R, MARLO_STANCE as S, marloPose as P } from './stance';

export const MARLO_MOVES: FighterStyle['moves'] = {
  // A short straight left at the chin, the right fist already brought back to the hip.
  light1: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0.01, -0.09, -0.03], hipRot: [0.04, -0.05, 0], head: [0.18, 0.05, 0], handL: [0.3, 1.32, 0.14], elbowL: [1, -1, -0.3],
      curlL: FIST, handR: [-0.36, 1.02, 0.0], elbowR: [-0.5, -0.2, -1], curlR: FIST }),
    strike: P({ ...JAB_L, hip: [0.01, -0.09, 0.1], hipRot: [0.06, -0.7, 0], spine: [0.03, -0.25, 0], head: [0.12, 0.92, 0],
      handL: [0.07, 1.45, 1.1], elbowL: [1, -0.5, 0], handR: [-0.38, 1.04, -0.12], elbowR: [-0.5, -0.2, -1], curlR: FIST,
      footRRot: [-0.35, 0.15] }),
    follow: P({ hip: [0.01, -0.09, 0.05], hipRot: [0.05, -0.55, 0], spine: [0.03, -0.18, 0], head: [0.15, 0.7, 0], handL: [0.2, 1.33, 0.55],
      curlL: FIST, handR: [-0.38, 1.03, -0.08], elbowR: [-0.5, -0.2, -1], curlR: FIST }),
  }),
  // The right goes straight from the hip into the belly, low and level; the left crosses to the far shoulder.
  light2: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.11, -0.02], hipRot: [0.05, -0.55, 0], spine: [0.02, -0.22, 0], head: [0.16, 0.75, 0], handR: [-0.38, 1.0, -0.1],
      elbowR: [-0.5, 0, -1], curlR: FIST, handL: [0.14, 1.28, 0.46], curlL: FIST }),
    strike: P({ ...JAB_R, hip: [0, -0.22, 0.15], hipRot: [0.24, 0.45, 0], spine: [0.14, 0.38, 0], head: [0.08, -0.82, 0],
      handR: [-0.03, 0.94, 1.08], elbowR: [-1, -0.4, 0], handL: [-0.06, 1.3, 0.24], elbowL: [1, -0.4, 0.5], fingerL: [-1, 0.3, 0.2],
      thumbL: [0, 1, 0], curlL: FIST, footRRot: [-0.05, 0.25], footLRot: [0.4, 0] }),
    follow: P({ hip: [0, -0.14, 0.09], hipRot: [0.1, 0.35, 0], spine: [0.05, 0.26, 0], head: [0.12, -0.6, 0], handR: [-0.1, 1.06, 0.62],
      ...JAB_R, handL: [0.08, 1.3, 0.38], elbowL: [1, -0.4, 0.3], fingerL: [-1, 0.3, 0.2], curlL: FIST }),
  }),
  // The left forearm swept across from the far shoulder, like clearing spray off a pane.
  light3: (def) => {
    const arm = { fingerL: [-1, 0.05, 0.25], thumbL: [0, 1, 0], curlL: FIST };
    return strikeKeys(def, S, {
      wind: P({ ...arm, hip: [-0.03, -0.12, 0], hipRot: [0.06, -0.55, 0], spine: [0.04, -0.4, 0], head: [0.14, 0.95, 0],
        handL: [-0.22, 1.36, 0.22], elbowL: [0.5, -0.2, 1], handR: [-0.39, 1.22, 0.0], elbowR: [-1, -0.4, -0.5], curlR: FIST }),
      via: P({ ...arm, hip: [0, -0.13, 0.07], hipRot: [0.08, -0.2, 0], spine: [0.05, -0.1, 0], head: [0.14, 0.3, 0],
        handL: [-0.18, 1.36, 0.6], elbowL: [1, 0, 0.6], handR: [-0.39, 1.26, 0.02], curlR: FIST }),
      strike: P({ ...arm, hip: [0.04, -0.13, 0.13], hipRot: [0.08, 0.15, 0], spine: [0.05, 0.2, 0], head: [0.12, -0.35, 0],
        handL: [-0.04, 1.4, 0.56], elbowL: [1, 0.15, 0.7], handR: [-0.39, 1.28, 0.05], elbowR: [-1, -0.4, -0.5], curlR: FIST }),
      through: P({ hip: [0.07, -0.13, 0.11], hipRot: [0.08, 0.45, 0], spine: [0.05, 0.4, 0], head: [0.12, -0.8, 0], handL: [0.66, 1.36, 0.48],
        elbowL: [0.6, -0.2, -0.8], fingerL: [0, 0, 1], thumbL: [0, 1, 0], curlL: FIST, handR: [-0.39, 1.28, 0.05], curlR: FIST }),
      follow: P({ hip: [0.04, -0.12, 0.05], hipRot: [0.06, 0.15, 0], head: [0.15, -0.15, 0], handL: [0.46, 1.16, 0.28], curlL: FIST,
        handR: [-0.35, 1.16, 0.08], curlR: FIST }),
    });
  },
  // The knees straighten under a right uppercut: one line from the back heel to the fist.
  light4: (def) => strikeKeys(def, S, {
    wind: P({ hip: [-0.04, -0.32, -0.02], hipRot: [0.2, -0.4, 0], spine: [0.2, -0.18, -0.08], head: [-0.05, 0.6, 0], handR: [-0.4, 0.88, 0.06],
      elbowR: [-0.7, 0, -1], curlR: FIST, handL: [0.18, 1.2, 0.4], curlL: FIST }),
    via: P({ hip: [-0.02, -0.28, 0.08], hipRot: [0.18, 0, 0], spine: [0.15, 0, 0], head: [0, 0, 0], handR: [-0.2, 0.86, 0.45],
      elbowR: [-0.7, -0.6, -0.4], fingerR: [0, 0.3, 1], thumbR: [-0.5, 0.3, -0.5], curlR: FIST, handL: [0.24, 1.2, 0.3], curlL: FIST }),
    strike: P({ hip: [0, -0.02, 0.16], hipRot: [-0.06, 0.45, 0], spine: [-0.14, 0.3, 0], head: [-0.05, -0.7, 0], handR: [-0.04, 1.58, 0.66],
      elbowR: [-0.6, -1, 0.1], fingerR: [0, 1, 0.3], thumbR: [-1, 0, -0.2], curlR: FIST, handL: [0.34, 1.02, 0.02], elbowL: [1, -0.3, -0.7],
      curlL: FIST, footRRot: [-0.1, 0.6], footR: [-0.23, 0.14, -0.12] }),
    through: P({ hip: [0, 0.02, 0.15], hipRot: [-0.12, 0.5, 0], spine: [-0.2, 0.34, 0], head: [-0.2, -0.75, 0], handR: [-0.06, 1.98, 0.42],
      elbowR: [-1, -0.6, 0.3], fingerR: [0, 1, 0], thumbR: [-1, 0, -0.2], curlR: FIST, handL: [0.36, 0.98, -0.04], elbowL: [1, -0.3, -0.7],
      curlL: FIST, footRRot: [-0.1, 0.8], footR: [-0.22, 0.17, -0.1], footLRot: [0.12, 0.35], footL: [0.24, 0.13, 0.17] }),
    follow: P({ hip: [0, -0.05, 0.08], hipRot: [0, 0.3, 0], spine: [-0.08, 0.2, 0], head: [0, -0.45, 0], handR: [-0.2, 1.6, 0.36],
      elbowR: [-1, -0.7, 0], curlR: FIST, handL: [0.32, 1.0, 0.1], curlL: FIST }),
  }),
  // A right hook with the elbow as high as the fist, the whole trunk turning behind it.
  heavy1: (def) => {
    const flat = { thumbR: [0, 1, 0], curlR: FIST };
    return strikeKeys(def, S, {
      wind: P({ ...flat, hip: [-0.07, -0.16, -0.04], hipRot: [0.06, -0.65, 0], spine: [0.04, -0.4, 0.08], head: [0.1, 1.0, 0],
        handR: [-0.66, 1.3, 0.02], elbowR: [-1, 0.15, -0.5], fingerR: [0.3, 0, 1], handL: [0.14, 1.36, 0.42], curlL: FIST }),
      via: P({ ...flat, hip: [-0.02, -0.16, 0.08], hipRot: [0.08, -0.1, 0], spine: [0.05, -0.05, 0], head: [0.1, 0.1, 0],
        handR: [-0.7, 1.3, 0.56], elbowR: [-1, 0.2, 0], fingerR: [0.6, 0, 1], handL: [0.24, 1.3, 0.3], curlL: FIST }),
      strike: P({ ...flat, hip: [0.05, -0.16, 0.16], hipRot: [0.1, 0.5, 0], spine: [0.06, 0.45, -0.06], head: [0.08, -0.95, 0],
        handR: [0.04, 1.23, 0.76], elbowR: [-1, 0.2, 0.25], fingerR: [1, 0, 0.15], handL: [0.42, 1.12, -0.08], elbowL: [0.5, -0.3, -1],
        curlL: FIST, footRRot: [0.0, 0.35] }),
      through: P({ ...flat, hip: [0.08, -0.16, 0.14], hipRot: [0.1, 0.72, 0], spine: [0.06, 0.55, -0.08], head: [0.08, -1.25, 0],
        handR: [0.34, 1.2, 0.52], elbowR: [-1, 0.2, 0.5], fingerR: [1, 0, -0.4], handL: [0.43, 1.1, -0.16], elbowL: [0.5, -0.3, -1], curlL: FIST,
        footRRot: [0.1, 0.4] }),
      follow: P({ ...flat, hip: [0.04, -0.14, 0.07], hipRot: [0.08, 0.4, 0], spine: [0.04, 0.3, 0], head: [0.12, -0.65, 0],
        handR: [0.08, 1.12, 0.4], elbowR: [-1, -0.4, 0], fingerR: [0.8, 0, 0.5], handL: [0.4, 1.06, 0.1], elbowL: [0.5, -0.3, -1], curlL: FIST }),
    });
  },
  // Sunk under it, a left hook into the ribs.
  heavy2: (def) => {
    const flat = { thumbL: [0, 1, 0], curlL: FIST };
    return strikeKeys(def, S, {
      wind: P({ ...flat, hip: [0.09, -0.2, -0.02], hipRot: [0.1, 0.3, 0], spine: [0.12, 0.3, 0.18], head: [0.05, -0.6, 0],
        handL: [0.34, 1.04, 0.18], elbowL: [1, 0, -0.8], fingerL: [0, 0, 1], handR: [-0.18, 1.25, 0.36], curlR: FIST }),
      via: P({ ...flat, hip: [0.05, -0.27, 0.07], hipRot: [0.14, -0.1, 0], spine: [0.14, 0, 0.12], head: [0.05, 0.1, 0],
        handL: [0.58, 0.98, 0.48], elbowL: [1, 0, -0.2], fingerL: [-0.5, 0, 1], handR: [-0.22, 1.05, 0.34], curlR: FIST }),
      strike: P({ ...flat, hip: [-0.03, -0.27, 0.15], hipRot: [0.18, -0.72, 0], spine: [0.16, -0.45, -0.14], head: [0.0, 1.15, 0],
        handL: [-0.02, 1.02, 0.72], elbowL: [1, 0.1, 0.45], fingerL: [-1, 0, 0.15], handR: [-0.38, 1.0, 0.38], elbowR: [-1, -0.3, -0.5],
        curlR: FIST, footLRot: [-0.15, 0], footRRot: [-0.55, 0.2] }),
      through: P({ ...flat, hip: [-0.06, -0.27, 0.13], hipRot: [0.18, -0.9, 0], spine: [0.16, -0.55, -0.16], head: [0.0, 1.45, 0],
        handL: [-0.3, 1.1, 0.5], elbowL: [1, 0.1, 0.8], fingerL: [-1, 0, -0.3], handR: [-0.37, 0.9, 0.34], curlR: FIST,
        footRRot: [-0.6, 0.25] }),
      follow: P({ ...flat, hip: [-0.04, -0.2, 0.07], hipRot: [0.12, -0.6, 0], spine: [0.1, -0.35, -0.06], head: [0.1, 0.9, 0],
        handL: [-0.2, 1.24, 0.34], elbowL: [0.6, -0.3, 0.9], fingerL: [-1, 0.2, 0], handR: [-0.37, 0.9, 0.34], curlR: FIST }),
    });
  },
  // Both gloves under an edge at the knees and heaved up, as a hatch is lifted.
  heavy3: (def) => {
    const under = { fingerL: [-0.8, 0, 0.6], thumbL: [0, 1, 0], fingerR: [0.8, 0, 0.6], thumbR: [0, 1, 0],
      curlL: [0.55, 0.5, 0.2], curlR: [0.55, 0.5, 0.2] };
    const feet = { footL: [0.3, FLOOR, 0.16], footR: [-0.3, FLOOR, -0.12], footLRot: [0.3, 0], footRRot: [-0.4, 0] };
    return strikeKeys(def, S, {
      wind: P({ ...under, ...feet, hip: [0, -0.44, -0.08], hipRot: [0.45, -0.08, 0], spine: [0.22, 0, 0], head: [-0.55, 0.08, 0],
        handL: [0.22, 0.54, 0.46], elbowL: [1, 0.2, -0.3], handR: [-0.22, 0.54, 0.46], elbowR: [-1, 0.2, -0.3] }),
      via: P({ ...under, ...feet, hip: [0, -0.32, 0.05], hipRot: [0.22, -0.08, 0], spine: [0.02, 0, 0], head: [-0.35, 0.08, 0],
        handL: [0.23, 0.9, 0.6], elbowL: [1, -0.6, -0.3], handR: [-0.23, 0.9, 0.6], elbowR: [-1, -0.6, -0.3] }),
      strike: P({ ...under, ...feet, hip: [0, -0.07, 0.13], hipRot: [-0.04, -0.08, 0], spine: [-0.12, 0, 0], head: [-0.3, 0.08, 0],
        handL: [0.24, 1.68, 0.56], elbowL: [1, -0.6, 0], handR: [-0.24, 1.68, 0.56], elbowR: [-1, -0.6, 0] }),
      through: P({ ...under, ...feet, hip: [0, 0.0, 0.12], hipRot: [-0.1, -0.08, 0], spine: [-0.22, 0, 0], head: [-0.45, 0.08, 0],
        handL: [0.26, 2.0, 0.36], elbowL: [1, -0.5, 0.3], handR: [-0.26, 1.96, 0.42],
        elbowR: [-1, -0.5, 0.3], footLRot: [0.3, 0.4], footRRot: [-0.4, 0.4], footL: [0.3, 0.14, 0.16], footR: [-0.3, 0.14, -0.12] }),
      follow: P({ ...under, ...feet, hip: [0, -0.05, 0.08], hipRot: [-0.04, -0.1, 0], spine: [-0.12, 0, 0], head: [-0.2, 0.1, 0],
        handL: [0.3, 1.76, 0.4], elbowL: [1, -0.6, 0.2], handR: [-0.3, 1.7, 0.4],
        elbowR: [-1, -0.6, 0.2] }),
    });
  },
  ...BIG_MOVES,
};
