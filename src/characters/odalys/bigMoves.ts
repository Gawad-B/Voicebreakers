/** Odalys's finishers, the blows in the air, the two out of a run, both chords and the two hands that ask for a dance. */
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { FLOOR, HOLD, lean, ODALYS_STANCE as S, odalysPose as P, OPEN } from './stance';

/** Off the floor: knees drawn up and apart, elbows out. */
export const HUNG = P({ ...lean(0.14, -0.15), hip: [0, 0, 0], spine: [0.08, 0, 0], head: [-0.08, 0.15, 0], handL: [0.44, 1.24, 0.24],
  elbowL: [1, 0.2, -0.3], curlL: OPEN, handR: [-0.46, 1.2, 0.18], elbowR: [-1, 0.2, -0.3], curlR: OPEN, footL: [0.24, 0.38, 0.16],
  footLRot: [0.35, 0.4], footR: [-0.25, 0.32, 0.02], footRRot: [-0.4, 0.5], kneeL: [0.5, 0, 1], kneeR: [-0.5, 0, 1] });
const AIR = (spec: Parameters<typeof P>[0]): Float32Array => P(spec, HUNG);

export const BIG_MOVES: FighterStyle['moves'] = {
  // The whole of them behind the left shoulder, the trunk laid over into it, the other arm thrown back and up.
  smash: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(-0.16, -1.3), hip: [-0.08, -0.22, 0.6], spine: [0, -0.15, 0], head: [-0.05, 1.3, 0], handL: [0.12, 1.02, 1.12],
      elbowL: [0.6, -0.6, 1], fingerL: [-1, 0, -0.3], curlL: OPEN, handR: [-0.3, 1.3, 0.12], elbowR: [-1, -0.2, -0.4], curlR: OPEN,
      footL: [0.18, 0.2, 0.86], footR: [-0.3, FLOOR, 0.2], footRRot: [-1.4, 0] }),
    strike: P({ ...lean(0.55, -1.5), hip: [0, -0.2, 1.4], spine: [-0.06, 0, 0], head: [-0.1, 1.35, 0.2], handL: [-0.1, 0.94, 1.68],
      elbowL: [0.8, -0.7, 0.5], fingerL: [-1, -0.2, -0.3], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.16, 1.6, 0.68], elbowR: [-0.6, 0.6, -1],
      fingerR: [0, 0.8, -0.6], curlR: OPEN, footL: [0.1, FLOOR, 1.66], footLRot: [-0.5, 0], footR: [-0.14, 0.17, 0.8], footRRot: [-1.4, 0.8] }),
    follow: P({ ...lean(0.4, -1.35), hip: [0, -0.24, 1.25], head: [0, 1.25, 0], handL: [-0.08, 0.98, 1.46], elbowL: [0.8, -0.7, 0.5],
      fingerL: [-1, 0, -0.3], curlL: OPEN, handR: [-0.3, 1.34, 0.7], elbowR: [-0.8, 0.2, -1], curlR: OPEN, footL: [0.12, FLOOR, 1.56],
      footLRot: [-0.4, 0], footR: [-0.2, FLOOR, 0.74], footRRot: [-1.2, 0.2] }),
  }),
  // Up on the toes with both elbows high, and both brought down together, the trunk coming over them.
  hammer: (def) => {
    const hands = { fingerL: [0, 1, 0], fingerR: [0, 1, 0], thumbL: [-1, 0, 0], thumbR: [1, 0, 0], curlL: OPEN, curlR: OPEN };
    return strikeKeys(def, S, {
      wind: P({ ...hands, ...lean(-0.05, 0), hip: [0, 0.03, 0.82], spine: [-0.12, 0, 0], head: [-0.2, 0, 0], handL: [0.22, 1.32, 1.16],
        elbowL: [1, 1.8, -0.4], handR: [-0.24, 1.22, 1.24], elbowR: [-1, 1.8, -0.4], footL: [0.2, 0.17, 0.94], footLRot: [0.2, 0.85],
        footR: [-0.24, 0.17, 0.56], footRRot: [-0.3, 0.85] }),
      strike: P({ ...hands, ...lean(0.62, 0), hip: [0, -0.28, 1.2], spine: [0.22, 0, 0], head: [-0.7, 0, 0], handL: [0.2, 1.04, 1.58],
        elbowL: [0.2, -1, 0.55], fingerL: [0, 0.9, -0.4], handR: [-0.2, 1.04, 1.58], elbowR: [-0.2, -1, 0.55], fingerR: [0, 0.9, -0.4],
        footL: [0.38, FLOOR, 1.28], footLRot: [0.6, 0], footR: [-0.38, FLOOR, 0.82], footRRot: [-0.7, 0] }),
      through: P({ ...hands, ...lean(0.74, 0), hip: [0, -0.4, 1.18], spine: [0.26, 0, 0], head: [-0.85, 0, 0], handL: [0.22, 0.84, 1.52],
        elbowL: [0.2, -1, 0.4], handR: [-0.22, 0.84, 1.52], elbowR: [-0.2, -1, 0.4], footL: [0.4, FLOOR, 1.28], footR: [-0.4, FLOOR, 0.82] }),
      follow: P({ ...hands, ...lean(0.5, 0), hip: [0, -0.34, 1.0], head: [-0.6, 0, 0], handL: [0.3, 0.92, 1.3], elbowL: [0.6, -0.8, 0],
        handR: [-0.3, 0.92, 1.3], elbowR: [-0.6, -0.8, 0], footL: [0.36, FLOOR, 1.14], footR: [-0.36, FLOOR, 0.72] }),
    });
  },
  // One knee thrust ahead, the other leg left trailing, both arms swept back.
  air1: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ ...lean(0.3, -0.15), hip: [0, 0.02, 0.55], handL: [0.3, 1.42, 1.0], elbowL: [1, -0.4, 0], handR: [-0.3, 1.42, 1.0],
      elbowR: [-1, -0.4, 0], footL: [0.2, 0.44, 0.72], footR: [-0.2, 0.3, 0.28] }),
    strike: AIR({ ...lean(-0.22, 0.2), hip: [0, 0.02, 1.2], spine: [0.1, 0, 0], head: [0.1, -0.2, 0], handL: [0.4, 1.56, 1.56], elbowL: [1, -0.4, 0], fingerL: [0, 0.4, 1], handR: [-0.46, 1.08, 0.66], elbowR: [-1, 0.4, -0.4], fingerR: [-0.4, -0.3, -1],
      footL: [0.18, 0.42, 0.5], footLRot: [0.1, 1.2], footR: [-0.1, 0.52, 1.4], footRRot: [0, 1.1], kneeL: [0, -0.3, 1], kneeR: [0, 0.4, 1] }),
    follow: AIR({ ...lean(-0.08, 0.1), hip: [0, 0, 0.95], handL: [0.44, 1.38, 0.8], handR: [-0.46, 1.1, 0.56], footL: [0.2, 0.36, 0.56],
      footR: [-0.16, 0.42, 1.08], kneeR: [0, 0.4, 1] }),
  }),
  // The left elbow speared down and ahead, the other hand trailing high, the legs folded away behind.
  air2: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ ...lean(-0.25, 0.4), hip: [0, 0.04, 0.8], spine: [-0.12, 0.2, 0], head: [0.1, -0.35, 0], handL: [0.42, 1.46, 0.92], elbowL: [1, 0.3, -0.4], fingerL: [-0.3, 1, -0.4], handR: [-0.3, 1.1, 1.1], elbowR: [-1, -0.3, 0], footL: [0.22, 0.34, 0.88],
      footR: [-0.22, 0.42, 0.7] }),
    strike: AIR({ ...lean(0.7, -0.9), hip: [0, 0.06, 1.18], spine: [0.1, -0.1, 0], head: [-0.6, 0.85, 0], handL: [-0.02, 1.36, 1.46], elbowL: [0.15, -0.5, 1], fingerL: [-0.7, 0.4, -0.5], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.3, 1.64, 0.58], elbowR: [-1, 0.2, -0.5],
      fingerR: [0, 0.6, -1], footL: [0.22, 0.6, 0.48], footLRot: [0.2, 1.3], footR: [-0.2, 0.84, 0.36], footRRot: [-0.2, 1.3],
      kneeL: [0, -0.5, 1], kneeR: [0, -0.5, 1] }),
    follow: AIR({ ...lean(0.5, -0.7), hip: [0, 0.03, 0.96], head: [-0.4, 0.65, 0], handL: [-0.05, 1.14, 1.34], elbowL: [0.5, -0.6, 1],
      curlL: OPEN, handR: [-0.4, 1.5, 0.6], footL: [0.22, 0.46, 0.44], footR: [-0.22, 0.6, 0.34] }),
  }),
  // All the way round in the air with the arms flung out, the organ on the outside of the turn.
  air3: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ ...lean(0.1, -1.1), hip: [0, 0.02, 0.6], head: [0, 1.0, 0], handL: [-0.14, 1.22, 0.86], elbowL: [1, -0.2, 0.4],
      fingerL: [-1, 0, 0], handR: [-0.3, 1.12, 0.62], elbowR: [-1, -0.4, 0], footL: [0.14, 0.4, 0.72], footR: [-0.14, 0.3, 0.46] }),
    via: AIR({ ...lean(0.2, 1.0), hip: [0, 0.04, 0.94], head: [0, -0.9, 0], handL: [0.6, 1.4, 0.6], elbowL: [0, 0, -1], fingerL: [0, 0, 0],
      handR: [-0.3, 1.4, 1.6], elbowR: [-1, 0, 0], fingerR: [0, 0, 0], footL: [0.18, 0.42, 0.9], footR: [-0.14, 0.4, 1.12] }),
    strike: AIR({ ...lean(0.26, 3.1), hip: [0, 0.04, 1.2], head: [0, -1.35, 0], handL: [-0.76, 1.46, 1.12], elbowL: [0, -0.3, -1],
      fingerL: [-1, 0, 0], thumbL: [0, 1, 0], handR: [0.56, 1.46, 1.66], elbowR: [1, -0.3, 0], fingerR: [0.3, 0, 1], thumbR: [0, 1, 0],
      footL: [-0.14, 0.4, 1.02], footLRot: [3.0, 0.5], footR: [0.3, 0.6, 0.72], footRRot: [3.2, 0.7] }),
    follow: AIR({ ...lean(0.16, 4.8), hip: [0, 0.02, 0.95], head: [0, 1.2, 0], handL: [0.2, 1.3, 0.36], elbowL: [0, -0.3, -1],
      handR: [-0.4, 1.3, 0.86], elbowR: [-1, -0.3, 0], footL: [-0.1, 0.34, 0.8], footLRot: [4.6, 0.4], footR: [0.1, 0.36, 1.08],
      footRRot: [4.9, 0.4] }),
    rest: AIR({ hipRot: [0.14, -0.15 + Math.PI * 2, 0], footLRot: [0.35 + Math.PI * 2, 0.4], footRRot: [-0.4 + Math.PI * 2, 0.5] }),
  }),
  // Knees up first, then down on the seat with the legs as wide as they go and both hands up out of the way.
  slam: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ ...lean(0.34, 0), hip: [0, 0.12, -0.04], spine: [0.2, 0, 0], head: [0.1, 0, 0], handL: [0.3, 1.28, 0.5], elbowL: [1, 0, 0],
      handR: [-0.3, 1.28, 0.5], elbowR: [-1, 0, 0], footL: [0.2, 0.74, 0.28], footR: [-0.2, 0.74, 0.28] }),
    strike: AIR({ ...lean(-0.1, 0), hip: [0, -0.22, 0.06], spine: [0.18, 0, 0], head: [0.3, 0, 0], handL: [0.56, 1.54, 0.4], elbowL: [1, -0.3, -0.2], fingerL: [0.3, 1, 0], thumbL: [-1, 0, 0], handR: [-0.56, 1.54, 0.4], elbowR: [-1, -0.3, -0.2],
      fingerR: [-0.3, 1, 0], thumbR: [1, 0, 0], footL: [0.74, 0.42, 0.44], footLRot: [0.6, -0.3], footR: [-0.74, 0.42, 0.44],
      footRRot: [-0.6, -0.3], kneeL: [0.3, 1, 0.2], kneeR: [-0.3, 1, 0.2] }),
    follow: AIR({ ...lean(0.02, 0), hip: [0, -0.1, 0.04], handL: [0.56, 1.36, 0.16], handR: [-0.56, 1.36, 0.16], footL: [0.56, 0.34, 0.34],
      footR: [-0.56, 0.34, 0.34] }),
  }),
  // Left hip first, the trunk left far behind it, one flat hand out past it.
  dash: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(0.34, -0.5), hip: [-0.06, -0.24, 0.62], head: [-0.2, 0.45, 0], handR: [-0.14, 1.16, 1.0], elbowR: [-1, -0.6, 0],
      curlR: OPEN, handL: [0.2, 1.1, 0.98], elbowL: [1, -0.6, 0], curlL: OPEN, footR: [-0.2, FLOOR, 0.5], footL: [0.24, 0.24, 0.8] }),
    strike: P({ ...lean(-0.66, -1.45), hip: [0, -0.16, 1.62], spine: [0, 0, 0], head: [-0.1, 1.35, 0.2], handL: [0.1, 1.28, 1.9],
      elbowL: [0.4, -1, 0], fingerL: [0, 0.6, 1], thumbL: [-1, 0, 0], curlL: OPEN, handR: [-0.3, 1.18, 0.98], elbowR: [0.4, -1, -0.4],
      fingerR: [0, 1, 0], thumbR: [0, 0, 1], curlR: HOLD, footR: [-0.04, FLOOR, 1.12], footRRot: [-1.6, 0], footL: [0.12, 0.3, 1.46],
      footLRot: [-1.3, 0.7] }),
    follow: P({ ...lean(-0.32, -1.3), hip: [0, -0.18, 1.42], head: [-0.05, 1.25, 0], handL: [0.02, 1.24, 1.48], elbowL: [0.4, -1, 0],
      fingerL: [0, 0.6, 1], curlL: OPEN, handR: [-0.3, 1.16, 0.9], elbowR: [0.4, -1, -0.4], curlR: HOLD, footR: [-0.08, FLOOR, 1.02],
      footRRot: [-1.5, 0], footL: [0.12, FLOOR, 1.62], footLRot: [-1.1, 0] }),
  }),
  // Low as a cart: the left shoulder under everything, the right leg stretched out long behind.
  dashHeavy: (def) => strikeKeys(def, S, {
    wind: P({ ...lean(-0.12, 0.45), hip: [0, -0.08, 0.6], head: [-0.1, -0.4, 0], handR: [-0.56, 1.52, 0.3], elbowR: [-1, 0, -0.5], curlR: OPEN,
      handL: [0.56, 1.5, 0.24], elbowL: [1, 0, -0.5], curlL: OPEN, footR: [-0.22, FLOOR, 0.52], footL: [0.24, 0.46, 0.76] }),
    strike: P({ ...lean(1.14, -0.75), hip: [0, -0.36, 1.42], spine: [0.06, -0.1, 0], head: [-1.0, 0.7, 0], handL: [0.3, 0.6, 1.78],
      elbowL: [1, 0.2, 0.2], fingerL: [-1, -0.3, -0.2], thumbL: [0, 0, 1], curlL: OPEN, handR: [-0.36, 1.06, 0.82], elbowR: [-1, 0.6, -0.3],
      fingerR: [-0.2, 0, -1], curlR: OPEN, footL: [0.2, FLOOR, 1.6], footLRot: [-0.2, 0], footR: [-0.22, 0.17, 0.56],
      footRRot: [-0.5, 1.15], kneeR: [0, -1, 0.4] }),
    follow: P({ ...lean(0.8, -0.6), hip: [0, -0.38, 1.22], head: [-0.7, 0.55, 0], handL: [0.04, 1.04, 1.28], elbowL: [1, 0, 0], curlL: OPEN,
      handR: [-0.42, 0.94, 0.76], elbowR: [-1, 0.2, -0.4], curlR: OPEN, footL: [0.22, FLOOR, 1.46], footR: [-0.24, 0.16, 0.54],
      footRRot: [-0.5, 0.9] }),
  }),
};

// The chord: the chest thrown open with the elbows drawn back as the bellows fill, then both hands flat out to the sides.
const filled = P({ ...lean(-0.02, 0), hip: [0, -0.14, -0.04], spine: [-0.16, 0, 0], head: [-0.2, 0, 0], handL: [0.72, 1.4, -0.04], elbowL: [0.4, -0.2, -1], fingerL: [1, 0.2, 0], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.72, 1.4, -0.04], elbowR: [-0.4, -0.2, -1], fingerR: [-1, 0.2, 0], thumbR: [0, 1, 0], curlR: OPEN, footL: [0.32, FLOOR, 0.08], footR: [-0.32, FLOOR, -0.08] });
const sounded = P({ ...lean(0.24, 0), hip: [0, -0.24, 0.1], spine: [0.08, 0, 0], head: [-0.25, 0, 0], handL: [0.48, 1.04, 0.66], elbowL: [1, -0.3, -0.4], fingerL: [0.2, 1, 0.1], thumbL: [-1, 0, 0], handR: [-0.48, 1.04, 0.66], elbowR: [-1, -0.3, -0.4], fingerR: [-0.2, 1, 0.1], thumbR: [1, 0, 0], footL: [0.42, FLOOR, 0.12], footR: [-0.42, FLOOR, -0.1] }, filled);
BIG_MOVES.special = (def) => strikeKeys(def, S, { wind: filled, strike: sounded, follow: P({ hip: [0, -0.2, 0.08] }, sounded) });

// The full chord: the same gesture from off the floor, both feet come down on it, the head thrown back.
const deep = P({ hip: [0, -0.34, -0.04], spine: [-0.1, 0, 0], head: [0, 0, 0], handL: [0.62, 1.0, 0.04], elbowL: [0.6, 0, -1], handR: [-0.62, 1.0, 0.04], elbowR: [-0.6, 0, -1] }, filled);
const leapt = P({ hip: [0, 0.22, 0], spine: [-0.14, 0, 0], handL: [0.5, 1.82, 0], elbowL: [0.8, -0.4, -0.6], handR: [-0.5, 1.82, 0],
  elbowR: [-0.8, -0.4, -0.6], footL: [0.28, 0.5, 0.1], footR: [-0.28, 0.46, -0.06], footLRot: [0.4, 0.6], footRRot: [-0.4, 0.6] }, filled);
const stamped = P({ ...lean(0.22, 0), hip: [0, -0.3, 0.06], spine: [-0.02, 0, 0], head: [-0.6, 0, 0], handL: [0.68, 1.62, 0.3],
  handR: [-0.68, 1.62, 0.3], footL: [0.5, FLOOR, 0.14], footR: [-0.5, FLOOR, -0.1] }, sounded);
BIG_MOVES.blast = (def) => strikeKeys(def, S, { wind: deep, via: leapt, strike: stamped, follow: P({ hip: [0, -0.22, 0.04] }, stamped) });

// Two flat hands on the other's shoulders, chin up: may I?
const asking = P({ ...lean(0.2, 0), hip: [0, -0.14, 0.2], spine: [0.04, 0, 0], head: [-0.25, 0, 0.18], handL: [0.22, 1.38, 0.86],
  elbowL: [1, -0.6, 0], fingerL: [-0.15, 0.2, 1], thumbL: [-1, 0, 0], curlL: OPEN, handR: [-0.22, 1.38, 0.86], elbowR: [-1, -0.6, 0],
  fingerR: [0.15, 0.2, 1], thumbR: [1, 0, 0], curlR: OPEN, footL: [0.2, FLOOR, 0.46], footR: [-0.24, 0.13, -0.16], footRRot: [-0.4, 0.5] });
BIG_MOVES.ultOpener = (def) => strikeKeys(def, S, {
  wind: P({ hip: [0, -0.18, -0.08], spine: [0, 0, 0], handL: [0.56, 1.3, 0.12], elbowL: [1, -0.5, -0.3], handR: [-0.56, 1.3, 0.12],
    elbowR: [-1, -0.5, -0.3], footL: [0.26, 0.2, 0.2] }, asking),
  strike: asking,
  follow: P({ hip: [0, -0.14, 0.18] }, asking),
});
