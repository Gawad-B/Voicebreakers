/** Odalys's strings: elbow, elbow, knee and the organ; forearm, seat and both forearms. Every blow steps in. */
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { BIG_MOVES } from './bigMoves';
import { FLOOR, HOLD, HOOKED, lean, ODALYS_STANCE as S, odalysPose as P, OPEN } from './stance';

export const ODALYS_MOVES: FighterStyle['moves'] = {
  // The left elbow driven straight ahead at the breastbone, the body side on behind it; the hand flat by the far shoulder.
  light1: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(-0.02, 0.25), hip: [0.02, -0.13, 0.4], spine: [0.08, 0.1, 0], head: [-0.05, -0.3, 0], handL: [0.34, 1.34, 0.52], elbowL: [0.4, 0, -1], fingerL: [-0.3, 0.3, 1], thumbL: [-1, 0, 0], curlL: OPEN, handR: [-0.36, 1.08, 0.5], elbowR: [-1, -0.5, 0],
      fingerR: [0, 0, 1], curlR: OPEN, footL: [0.24, 0.2, 0.66], footR: [-0.3, FLOOR, 0.02] }),
    via: P({ ...lean(0.12, -0.55), hip: [0.02, -0.14, 0.78], head: [-0.05, 0.5, 0], handL: [0.2, 1.3, 0.95], elbowL: [0.6, -0.2, 0.6],
      fingerL: [-1, 0, 0], curlL: OPEN, handR: [-0.34, 1.0, 0.7], curlR: HOLD, footL: [0.14, 0.17, 1.12], footR: [-0.25, FLOOR, 0.3] }),
    strike: P({ ...lean(0.24, -1.12), hip: [0.02, -0.14, 1.2], spine: [0.04, -0.05, 0], head: [-0.05, 1.05, 0], handL: [-0.02, 1.1, 1.44], elbowL: [0.5, -0.2, 1], fingerL: [-0.8, 0.05, -0.6], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.42, 1.06, 0.66],
      elbowR: [-0.6, 0.1, -1], footL: [0.1, FLOOR, 1.52], footLRot: [-0.25, 0], footR: [-0.2, 0.15, 0.68], footRRot: [-1.2, 0.6] }),
    follow: P({ ...lean(0.2, -0.95), hip: [0.02, -0.16, 1.04], head: [-0.05, 0.9, 0], handL: [0.02, 1.26, 1.12], elbowL: [0.2, -0.3, 1],
      fingerL: [-0.8, 0, -0.5], curlL: OPEN, handR: [-0.4, 1.06, 0.6], footL: [0.12, FLOOR, 1.38], footLRot: [-0.2, 0], footR: [-0.24, FLOOR, 0.58], footRRot: [-1.0, 0.2] }),
  }),
  // The other elbow from underneath, up past the chin: sunk, then rising with the point of it above the hand.
  light2: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(0.34, -0.55), hip: [-0.02, -0.36, 0.78], spine: [0.14, -0.1, 0], head: [-0.3, 0.55, 0], handR: [-0.38, 0.86, 0.74],
      elbowR: [-0.7, -0.2, -1], fingerR: [0, -0.2, 1], thumbR: [0.4, 1, 0], curlR: OPEN, handL: [0.02, 1.0, 1.08], elbowL: [1, -0.4, 0],
      fingerL: [-0.6, 0, 1], curlL: OPEN, footL: [0.18, FLOOR, 1.12], footR: [-0.28, FLOOR, 0.45] }),
    strike: P({ ...lean(0.08, 1.05), hip: [-0.02, -0.04, 1.24], spine: [-0.06, 0.08, 0], head: [-0.2, -0.95, -0.1], handR: [-0.2, 1.46, 1.36],
      elbowR: [-0.15, 0.85, 1], fingerR: [0.2, 0.1, -1], thumbR: [1, 0, 0], curlR: OPEN, handL: [0.3, 1.16, 1.62],
      elbowL: [1, 0.1, -0.6], fingerL: [0.3, -0.5, 1], curlL: OPEN, footR: [-0.1, FLOOR, 1.5], footRRot: [0.25, 0], footL: [0.22, 0.2, 0.76], footLRot: [1.2, 0.85] }),
    follow: P({ ...lean(0.04, 0.9), hip: [-0.02, -0.08, 1.02], head: [-0.15, -0.85, 0], handR: [-0.26, 1.54, 1.04], elbowR: [-0.4, 0.8, 0.8],
      curlR: OPEN, handL: [0.44, 1.0, 1.4], curlL: OPEN, footR: [-0.12, FLOOR, 1.28], footL: [0.24, 0.14, 0.62], footLRot: [1.0, 0.4] }),
  }),
  // Both hands take the collar high and haul it down onto the right knee.
  light3: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(0.16, 0.2), hip: [0, -0.1, 0.9], head: [-0.3, -0.2, 0], handL: [0.14, 1.74, 1.22], elbowL: [1, -0.3, 0],
      fingerL: [0, 0.6, 1], thumbL: [-1, 0, 0], curlL: OPEN, handR: [-0.14, 1.74, 1.22], elbowR: [-1, -0.3, 0], fingerR: [0, 0.6, 1],
      thumbR: [1, 0, 0], curlR: OPEN, footL: [0.16, FLOOR, 1.06], footR: [-0.26, FLOOR, 0.45] }),
    strike: P({ ...lean(-0.14, 0.2), hip: [0.04, -0.02, 1.26], spine: [0.2, 0, 0], head: [0.3, -0.2, 0], handL: [0.3, 0.96, 1.5],
      elbowL: [1, 0.3, -0.3], fingerL: [-0.4, -0.3, 1], thumbL: [0, 1, 0], curlL: HOLD, handR: [-0.34, 0.94, 1.46], elbowR: [-1, 0.3, -0.3],
      fingerR: [0.4, -0.3, 1], thumbR: [0, 1, 0], curlR: HOLD, footL: [0.14, 0.13, 1.1], footLRot: [0.15, 0.6], footR: [-0.1, 0.5, 1.46],
      footRRot: [0, 1.0], kneeR: [0, 0.4, 1] }),
    follow: P({ ...lean(0.06, 0.1), hip: [0.02, -0.14, 1.12], spine: [0.18, 0, 0], head: [0.1, -0.1, 0], handL: [0.34, 0.92, 1.24], curlL: HOLD,
      handR: [-0.36, 0.92, 1.2], curlR: HOLD, footL: [0.18, FLOOR, 1.08], footR: [-0.18, 0.2, 1.22], footRRot: [-0.1, 0.5] }),
  }),
  // The hip goes round and the organ with it: back to the other, up off the knees, the pipes swung in under the chin.
  light4: (def) => {
    const up = { handL: [-0.3, 1.66, 1.5], elbowL: [-1, 0, -0.4], handR: [0.4, 1.62, 1.52], elbowR: [1, 0, -0.4], curlL: OPEN, curlR: OPEN,
      fingerL: [-0.5, 1, 0], fingerR: [0.5, 1, 0], thumbL: [0, 0, -1], thumbR: [0, 0, -1] };
    return strikeKeys(def, S, {
      wind: P({ ...lean(0.18, -0.95), hip: [-0.04, -0.2, 0.72], spine: [0, -0.3, 0.12], head: [-0.1, 1.1, 0], handL: [0.16, 1.72, 0.56],
        elbowL: [1, 0, -0.4], curlL: OPEN, handR: [-0.46, 1.08, 1.34], elbowR: [-1, -0.3, 0], curlR: OPEN, footL: [0.2, FLOOR, 1.02],
        footR: [-0.3, FLOOR, 0.4] }),
      via: P({ ...lean(0.4, 1.1), hip: [0, -0.28, 0.98], spine: [0.05, 0.1, 0], head: [-0.1, -1.0, 0], handL: [0.42, 1.2, 0.62],
        elbowL: [0.6, -0.4, -1], curlL: OPEN, handR: [-0.3, 1.2, 1.32], elbowR: [-1, -0.4, 0], curlR: OPEN, footL: [0.26, FLOOR, 0.82],
        footR: [-0.14, 0.14, 1.2], footRRot: [1.2, 0.2] }),
      strike: P({ ...up, ...lean(0.34, 2.75), hip: [0, -0.06, 1.22], spine: [-0.06, 0.15, 0], head: [-0.1, -1.4, 0], footL: [-0.24, 0.13, 1.24],
        footLRot: [2.6, 0.55], footR: [0.24, 0.13, 1.18], footRRot: [2.4, 0.55] }),
      through: P({ ...up, ...lean(0.16, 3.15), hip: [0, 0.0, 1.24], spine: [-0.12, 0.1, 0], head: [-0.2, -1.4, 0], footL: [-0.24, 0.15, 1.24],
        footLRot: [3.0, 0.75], footR: [0.24, 0.15, 1.18], footRRot: [2.8, 0.75] }),
      follow: P({ ...lean(0.14, 4.6), hip: [0, -0.14, 0.9], head: [-0.1, 1.2, 0], handL: [-0.1, 1.2, 0.6], elbowL: [-0.5, -0.5, 1],
        curlL: HOOKED, handR: [0.05, 1.05, 1.25], elbowR: [1, -0.4, 0.3], curlR: OPEN, footL: [-0.05, FLOOR, 0.68], footLRot: [4.9, 0],
        footR: [-0.1, FLOOR, 1.2], footRRot: [4.4, 0] }),
      // Round once, and left standing as before.
      rest: P({ hipRot: [0.07, -0.2 + Math.PI * 2, 0], footLRot: [0.4 + Math.PI * 2, 0], footRRot: [-0.45 + Math.PI * 2, 0] }),
    });
  },
  // The left forearm brought round level from as far out as the arm goes, a bar across the chest.
  heavy1: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(0.05, 0.75), hip: [0.1, -0.16, 0.2], spine: [0, 0.3, -0.08], head: [-0.05, -1.0, 0], handL: [0.82, 1.4, -0.02],
      elbowL: [0, 0.3, -1], fingerL: [1, 0.1, 0], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.3, 1.2, 0.62], elbowR: [-1, -0.3, 0], curlR: OPEN,
      footR: [-0.28, FLOOR, 0.46], footL: [0.34, FLOOR, -0.14] }),
    via: P({ ...lean(0.14, -0.1), hip: [0.06, -0.18, 0.7], head: [-0.05, 0, 0], handL: [0.68, 1.4, 1.22], elbowL: [1, 0.2, -0.4],
      fingerL: [-0.2, 0, 1], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.46, 1.2, 0.5], curlR: OPEN, footR: [-0.26, FLOOR, 0.82],
      footL: [0.3, 0.2, 0.5] }),
    strike: P({ ...lean(0.2, -0.85), hip: [0, -0.18, 1.16], spine: [0.04, -0.2, 0.05], head: [-0.02, 0.9, 0], handL: [0, 1.32, 1.92], elbowL: [1, 0.15, 0.2], fingerL: [-1, 0.1, -0.1], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.42, 1.02, 0.68], elbowR: [-1, 0, -0.8],
      fingerR: [0, -1, 0], curlR: HOOKED, footR: [-0.3, FLOOR, 0.94], footRRot: [-1.2, 0.3], footL: [0.1, FLOOR, 1.46], footLRot: [-0.3, 0] }),
    through: P({ ...lean(0.2, -1.3), hip: [-0.06, -0.2, 1.14], spine: [0.04, -0.3, 0.08], head: [0, 1.25, 0], handL: [-0.56, 1.3, 1.34],
      elbowL: [0.2, 0.2, 1], fingerL: [-0.6, 0, -0.8], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.36, 1.02, 0.6], curlR: HOOKED,
      footR: [-0.32, FLOOR, 0.9], footRRot: [-1.5, 0.3], footL: [0.1, FLOOR, 1.46] }),
    follow: P({ ...lean(0.18, -0.9), hip: [-0.02, -0.18, 1.02], head: [-0.05, 0.85, 0], handL: [-0.12, 1.2, 1.3], elbowL: [1, -0.3, 0.3],
      fingerL: [-0.8, 0, 0], curlL: OPEN, handR: [-0.38, 1.04, 0.7], curlR: HOOKED, footR: [-0.3, FLOOR, 0.84], footL: [0.14, FLOOR, 1.32] }),
  }),
  // One stamp to set the beat, and on the next they are round and sitting into the other with the back of the hip.
  heavy2: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(-0.02, 0.1), hip: [0.06, -0.06, 1.04], spine: [0.06, 0, -0.1], head: [0.1, -0.1, 0], handL: [-0.14, 1.22, 1.5], elbowL: [1, -0.6, 0], fingerL: [-0.8, 0.5, 0], curlL: OPEN, handR: [-0.5, 1.22, 1.14], elbowR: [-1, -0.4, -0.2], fingerR: [-0.6, 0.8, 0],
      curlR: OPEN, footL: [0.2, FLOOR, 0.94], footR: [-0.34, 0.62, 1.14], kneeR: [-0.5, 0.4, 1] }),
    via: P({ ...lean(0.22, -1.2), hip: [-0.02, -0.3, 1.0], head: [0, 1.0, 0], handL: [0.6, 1.34, 1.12], elbowL: [1, -0.3, 0], curlL: OPEN,
      handR: [-0.5, 1.1, 0.8], elbowR: [-1, -0.3, -0.3], curlR: OPEN, footL: [0.2, 0.2, 0.9], footR: [-0.28, FLOOR, 1.14],
      footRRot: [-1.2, 0] }),
    strike: P({ ...lean(-0.56, -2.4), hip: [0, -0.24, 1.52], spine: [0.1, 0, 0], head: [-0.35, 1.4, 0], handL: [0.22, 1.42, 1.82], elbowL: [1, -0.4, 0], fingerL: [0, 0, 1], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.34, 0.86, 0.84], elbowR: [-1, 0.4, 0],
      fingerR: [-0.5, -0.6, -0.6], thumbR: [0, 1, 0], curlR: OPEN, footL: [-0.34, FLOOR, 1.4], footLRot: [-2.5, 0],
      footR: [0.24, FLOOR, 1.08], footRRot: [-3.0, 0] }),
    follow: P({ ...lean(-0.4, -2.4), hip: [0, -0.2, 1.24], head: [-0.2, 1.4, 0], handL: [0.36, 0.8, 0.86], elbowL: [1, 0, 0], curlL: OPEN,
      handR: [-0.4, 1.1, 0.62], curlR: OPEN, footL: [-0.24, FLOOR, 1.14], footLRot: [-2.0, 0], footR: [0.02, FLOOR, 0.98],
      footRRot: [-2.6, 0] }),
  }),
  // Down to the floor with both forearms, then up under them: everything stretches, the fists of nobody, two open hands high.
  heavy3: (def) => {
    const under = { thumbL: [-1, 0, 0], thumbR: [1, 0, 0], curlL: OPEN, curlR: OPEN };
    const wide = { footL: [0.36, FLOOR, 1.14], footR: [-0.36, FLOOR, 0.82], footLRot: [0.5, 0], footRRot: [-0.6, 0] };
    return strikeKeys(def, S, {
      wind: P({ ...under, ...wide, ...lean(0.55, 0), hip: [0, -0.46, 0.86], spine: [0.2, 0, 0], head: [-0.65, 0, 0], handL: [0.34, 0.6, 0.9],
        elbowL: [1, 0.2, -0.7], fingerL: [0, -0.3, -1], handR: [-0.34, 0.6, 0.9], elbowR: [-1, 0.2, -0.7], fingerR: [0, -0.3, -1] }),
      via: P({ ...under, ...wide, ...lean(0.32, 0), hip: [0, -0.34, 1.12], head: [-0.45, 0, 0], handL: [0.16, 0.92, 1.62],
        elbowL: [0.5, -1, -0.2], fingerL: [0, 0.3, 1], handR: [-0.16, 0.92, 1.62], elbowR: [-0.5, -1, -0.2], fingerR: [0, 0.3, 1] }),
      strike: P({ ...under, ...lean(0.06, 0), hip: [0, 0.0, 1.3], spine: [-0.05, 0, 0], head: [-0.4, 0, 0], handL: [0.13, 1.6, 1.74],
        elbowL: [0.25, -1, 0.2], fingerL: [0, 1, 0.1], handR: [-0.13, 1.6, 1.74], elbowR: [-0.25, -1, 0.2], fingerR: [0, 1, 0.1],
        footL: [0.24, 0.16, 1.28], footLRot: [0.2, 0.85], footR: [-0.26, 0.16, 1.0], footRRot: [-0.2, 0.85] }),
      through: P({ ...under, ...lean(-0.08, 0), hip: [0, 0.04, 1.3], spine: [-0.14, 0, 0], head: [-0.5, 0, 0], handL: [0.18, 1.86, 1.5],
        elbowL: [0.6, -0.6, 0.4], fingerL: [0, 1, -0.2], handR: [-0.18, 1.86, 1.5], elbowR: [-0.6, -0.6, 0.4], fingerR: [0, 1, -0.2],
        footL: [0.24, 0.18, 1.28], footLRot: [0.2, 0.9], footR: [-0.26, 0.18, 1.0], footRRot: [-0.2, 0.9] }),
      follow: P({ ...under, ...lean(0.06, 0), hip: [0, -0.1, 1.06], head: [-0.3, 0, 0], handL: [0.3, 1.5, 1.3], elbowL: [0.7, -0.8, 0],
        fingerL: [0, 1, 0.2], handR: [-0.3, 1.5, 1.3], elbowR: [-0.7, -0.8, 0], fingerR: [0, 1, 0.2], footL: [0.3, FLOOR, 1.14],
        footR: [-0.32, FLOOR, 0.82] }),
    });
  },
  ...BIG_MOVES,
};
