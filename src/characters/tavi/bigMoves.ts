/** Tavi's finishers, the blows in the air, the two out of a run, the train and the stamp that begins Supido. */
import { easeInCubic, easeOutCubic, easeOutExpo } from '../../core/math';
import type { MoveDef } from '../../core/types';
import { key, mixPose } from '../poseParams';
import type { Key } from '../poseParams';
import type { FighterStyle } from '../style';
import { releaseTick, strikeKeys } from '../style';
import { FLAT_R, HOLD_L, HOLD_R, TAVI_STANCE as R, taviPose as P } from './stance';

const TAU = Math.PI * 2;

/** Off the floor, still running: one knee ahead, the other heel behind, hands at the ribs. */
const ALOFT = P({ hip: [0, 0, 0.1], hipRot: [0.3, 0.1, 0], spine: [0.2, 0, 0], head: [-0.4, -0.1, 0],
  handL: [0.2, 1.02, 0.34], elbowL: [1, -0.4, -0.6], handR: [-0.22, 0.94, 0.18], elbowR: [-0.8, -0.3, -1], fingerR: [0, -0.1, 1], ...HOLD_R,
  fingerL: [0, 0.2, 1], footL: [0.12, 0.5, 0.26], footLRot: [0, 0.3], kneeL: [0, 0.5, 1], footR: [-0.12, 0.42, -0.34], footRRot: [0, 1.2] });
const AIR = (spec: Parameters<typeof P>[0]): Float32Array => P(spec, ALOFT);

/** For a blow that leaves the floor: the gather ends on the way up, so that the body is not off it in a single tick. */
function rising(keys: Key[], def: MoveDef, up: Float32Array): Key[] {
  keys.find((k) => k.t === releaseTick(def))!.p = up;
  return keys;
}

/** The blow of Through Train: nearly level, the right shoulder ahead, the satchel flung past it. Also the run itself. */
export const TRAIN = P({ ...HOLD_R, hip: [0, -0.2, 0.2], hipRot: [1.4, 0.35, 0], spine: [0.22, 0.35, 0], head: [-1.45, -0.55, 0],
  handR: [-0.04, 0.94, 1.18], elbowR: [-1, 0, 0], fingerR: [0, 0, 1], handL: [0.2, 0.62, 0.34], elbowL: [1, 0.4, -0.5], fingerL: [0, -0.3, 1],
  footL: [0.1, 0.42, -0.56], footLRot: [0, 1.3], kneeL: [0, -0.3, 1], footR: [-0.08, 0.092, 0.2], footRRot: [0, 0], kneeR: [0, 0, 1] });

// The dead stop after it: upright on both heel wheels, the satchel swung back, already reading the next address.
const stopped = P({ hip: [0, -0.14, -0.08], hipRot: [-0.22, 0.25, 0], spine: [-0.05, 0.1, 0], head: [0.15, 0.85, 0],
  handR: [-0.3, 0.86, -0.18], elbowR: [-1, 0, -0.6], fingerR: [0, -1, -0.3], ...HOLD_R, handL: [0.12, 1.08, 0.3], elbowL: [1, -0.5, -0.4],
  footL: [0.13, 0.092, 0.24], footLRot: [0.15, -0.3], footR: [-0.14, 0.092, 0.06], footRRot: [-0.25, -0.3] });

export const BIG_MOVES: FighterStyle['moves'] = {
  // The whole run goes into one leg: body and heel in a single line, the other foot far behind and off the floor.
  smash: (def) => rising(strikeKeys(def, R, {
    wind: P({ hip: [0, -0.34, -0.06], hipRot: [0.8, 0, 0], spine: [0.4, 0, 0], head: [-1, 0, 0],
      handR: [-0.3, 0.82, 0.32], elbowR: [-0.6, -0.4, -1], ...HOLD_R, handL: [0.24, 0.66, -0.04], elbowL: [0.6, 0, -1], ...HOLD_L,
      footL: [0.13, 0.092, 0.3], footR: [-0.12, 0.18, -0.52], footRRot: [-0.1, 1.1] }),
    strike: P({ hip: [0, -0.02, 0.84], hipRot: [-0.5, 1.15, 0.35], spine: [-0.1, -0.2, 0.2], head: [0.3, -0.9, -0.3],
      handR: [-0.16, 1.24, 1.12], elbowR: [-1, -0.8, 0], fingerR: [0.1, 0.3, 1], ...HOLD_R, handL: [0.5, 0.9, 0.3],
      elbowL: [1, 0, -0.6], fingerL: [0.4, -0.5, -1], ...HOLD_L,
      footR: [-0.02, 0.92, 1.62], footRRot: [1, -1.35], kneeR: [0.3, 1, 0], footL: [0.1, 0.4, 0.3], footLRot: [1.3, 1.1], kneeL: [0.8, -0.3, 0.6] }),
    through: P({ hip: [0, -0.04, 0.88], hipRot: [-0.55, 1.25, 0.38], spine: [-0.1, -0.2, 0.2], head: [0.35, -1, -0.3],
      handR: [-0.18, 1.22, 1.14], elbowR: [-1, -0.8, 0], ...HOLD_R, handL: [0.54, 0.86, 0.3], elbowL: [1, 0, -0.6], ...HOLD_L,
      footR: [-0.02, 0.9, 1.66], footRRot: [1, -1.4], kneeR: [0.3, 1, 0], footL: [0.1, 0.36, 0.36], footLRot: [1.3, 1.1], kneeL: [0.8, -0.3, 0.6] }),
    follow: P({ hip: [0, -0.24, 0.45], hipRot: [0.2, 0.3, 0], spine: [0.2, 0, 0], head: [-0.4, -0.3, 0],
      handR: [-0.18, 0.96, 0.72], ...HOLD_R, handL: [0.26, 0.8, 0.3], footR: [-0.11, 0.092, 0.86], footRRot: [0, -0.3],
      footL: [0.13, 0.17, 0.02], footLRot: [0.3, 0.9] }),
  }), def, P({ hip: [0, -0.2, 0.3], hipRot: [0.2, 0.2, 0], spine: [0.2, 0, 0], head: [-0.4, -0.2, 0], handR: [-0.24, 0.82, 0.2], ...HOLD_R,
    handL: [0.2, 0.96, 0.55], footR: [-0.08, 0.6, 0.55], footRRot: [0, 0], kneeR: [0, 1, 0.6], footL: [0.13, 0.17, 0.22], footLRot: [0.3, 0.8] })),
  // Off both feet with the satchel over the head in both hands, and the whole body folding down behind it.
  hammer: (def) => rising(strikeKeys(def, R, {
    wind: P({ ...HOLD_R, hip: [0, -0.4, 0.04], hipRot: [0.6, 0, 0], spine: [0.35, 0, 0], head: [-0.7, 0, 0],
      handR: [0.24, 0.8, 0.3], elbowR: [-0.4, -1, 0], fingerR: [0.6, -0.5, -0.5], handL: [0.4, 0.8, 0.14], elbowL: [1, 0, -0.3],
      fingerL: [0.6, -0.5, -0.5], footL: [0.15, 0.092, 0.24], footR: [-0.15, 0.17, -0.24], footRRot: [0, 0.8] }),
    via: P({ ...HOLD_R, hip: [0, 0.24, 0.24], hipRot: [-0.35, 0, 0], spine: [-0.45, 0, 0], head: [0.2, 0, 0],
      handR: [-0.09, 2.04, 0.16], elbowR: [-1, 0.2, 0], fingerR: [0, 1, -0.3], handL: [0.09, 2.04, 0.16], elbowL: [1, 0.2, 0],
      fingerL: [0, 1, -0.3], footL: [0.14, 0.62, -0.04], footLRot: [0, 1.3], kneeL: [0.2, -0.1, 1], footR: [-0.14, 0.58, -0.1],
      footRRot: [0, 1.3], kneeR: [-0.2, -0.1, 1] }),
    strike: P({ ...HOLD_R, hip: [0, -0.04, 0.5], hipRot: [0.75, 0, 0], spine: [0.42, 0, 0], head: [-0.8, 0, 0],
      handR: [-0.07, 0.92, 1.18], elbowR: [-1, 0.4, 0], fingerR: [0, -0.6, 1], handL: [0.07, 0.92, 1.18], elbowL: [1, 0.4, 0],
      fingerL: [0, -0.6, 1], footL: [0.17, 0.42, 0.4], footLRot: [0, 0.6], kneeL: [0.3, 0.4, 1], footR: [-0.17, 0.46, 0.34],
      footRRot: [0, 0.6], kneeR: [-0.3, 0.4, 1] }),
    through: P({ ...HOLD_R, hip: [0, -0.42, 0.5], hipRot: [0.95, 0, 0], spine: [0.45, 0, 0], head: [-0.95, 0, 0],
      handR: [-0.07, 0.3, 1.04], elbowR: [-1, 0.4, 0], fingerR: [0, -1, 0.3], handL: [0.07, 0.3, 1.04], elbowL: [1, 0.4, 0],
      fingerL: [0, -1, 0.3], footL: [0.2, 0.092, 0.6], footR: [-0.2, 0.092, 0.34] }),
    follow: P({ ...HOLD_R, hip: [0, -0.4, 0.34], hipRot: [0.7, 0.1, 0], spine: [0.4, 0, 0], head: [-0.8, -0.1, 0],
      handR: [-0.14, 0.45, 0.75], handL: [0.12, 0.5, 0.75], footL: [0.19, 0.092, 0.55], footR: [-0.18, 0.17, 0.14], footRRot: [0, 0.7] }),
  }), def, P({ ...HOLD_R, hip: [0, 0.02, 0.14], hipRot: [0.05, 0, 0], spine: [-0.1, 0, 0], head: [-0.2, 0, 0],
    handR: [-0.16, 1.3, 0.4], elbowR: [-1, -0.3, 0], handL: [0.16, 1.3, 0.4], elbowL: [1, -0.3, 0], footL: [0.14, 0.24, 0.14],
    footLRot: [0, 0.9], footR: [-0.14, 0.24, -0.06], footRRot: [0, 1] })),
  // A stride in mid air: the front leg stabs out level, the back one folds up behind.
  air1: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hipRot: [0.45, -0.3, 0], footR: [-0.1, 0.45, -0.1], footRRot: [0, 1.2], kneeR: [0, 0, 1], footL: [0.12, 0.45, 0.1] }),
    strike: AIR({ hip: [0, 0, 0.5], hipRot: [-0.3, 0.4, 0], spine: [0.3, -0.15, 0], head: [0, -0.3, 0],
      handL: [0.1, 1.1, 0.95], elbowL: [1, -0.7, 0], handR: [-0.34, 0.98, 0.14],
      footR: [-0.02, 0.82, 1.32], footRRot: [0.05, -0.3], kneeR: [0, 1, 0], footL: [0.14, 0.56, -0.02], footLRot: [0, 1.4], kneeL: [0.1, -0.5, 1] }),
    follow: AIR({ hip: [0, 0, 0.25], hipRot: [0.1, 0.1, 0], handL: [0.14, 1.06, 0.6], footR: [-0.1, 0.5, 0.6], footRRot: [0, 0.4],
      kneeR: [0, 0.8, 1], footL: [0.13, 0.5, 0] }),
  }),
  // The other foot, swept across from the side with the hips turned over it.
  air2: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hipRot: [0.15, 0.5, 0.2], spine: [0.1, 0.3, 0], head: [-0.2, -0.75, 0], handL: [0.24, 1.12, 0.46], handR: [-0.14, 1.12, 0.36],
      footL: [0.45, 0.66, -0.1], footLRot: [0.3, 1], kneeL: [1, 0, 0.5], footR: [-0.12, 0.45, 0.04] }),
    strike: AIR({ hip: [0, 0.02, 0.58], hipRot: [-0.15, -1.1, 0.55], spine: [0.05, -0.2, 0], head: [0, 1.15, -0.45],
      handL: [0.2, 1.16, 1.0], elbowL: [1, -0.3, -0.6], handR: [-0.14, 1.12, 1.1], elbowR: [-1, -0.6, 0], fingerR: [0, 0, 1],
      footL: [-0.12, 0.9, 1.44], footLRot: [-1, 0.5], kneeL: [0.5, 1, 0], footR: [-0.12, 0.4, 0.12], footRRot: [-0.8, 1.1], kneeR: [-0.3, -0.3, 1] }),
    through: AIR({ hip: [0, 0.02, 0.58], hipRot: [-0.1, -1.35, 0.55], spine: [0.05, -0.3, 0], head: [0, 1.4, -0.45],
      handL: [0.3, 1.12, 0.2], handR: [-0.2, 1.04, 0.86], elbowR: [-1, -0.6, 0],
      footL: [-0.46, 0.84, 1.24], footLRot: [-1.4, 0.6], kneeL: [0.3, 1, 0], footR: [-0.1, 0.4, 0.12], footRRot: [-1, 1.1] }),
    follow: AIR({ hipRot: [0.15, -0.6, 0.15], head: [-0.2, 0.6, 0], footL: [-0.1, 0.55, 0.45], footLRot: [-0.5, 0.6], kneeL: [0, 1, 0.5] }),
  }),
  // A whole flat turn with the satchel out at the end of both arms, knees drawn up under it.
  air3: (def) => {
    const flung = AIR({ ...HOLD_L, hip: [0, 0.04, 0.58], hipRot: [0.3, 0, 0], spine: [0.12, 0, 0], head: [-0.3, 0, 0],
      handR: [-0.1, 1.14, 1.3], elbowR: [-1, -0.5, 0], fingerR: [0, 0, 1], handL: [0.1, 1.16, 1.28], elbowL: [1, -0.5, 0],
      fingerL: [0, 0, 1], footL: [0.12, 0.6, 0.76], footLRot: [0, 0.8], kneeL: [0.2, 0.5, 1], footR: [-0.12, 0.54, 0.24],
      footRRot: [0, 1.3], kneeR: [-0.2, -0.3, 1] });
    const at = (spin: number): Float32Array => P({ spin: [spin] }, flung);
    return strikeKeys(def, ALOFT, {
      wind: P({ spin: [-4.6], handR: [-0.38, 1.1, -0.24], handL: [-0.45, 1.12, 0], hip: [0, 0.02, 0.1] }, flung),
      strike: at(-TAU),
      through: at(-TAU - 0.9),
      follow: AIR({ spin: [-TAU - 0.95], handR: [-0.3, 1.02, 0.4], handL: [0.3, 1.04, 0.14], ...HOLD_L }),
      rest: AIR({ spin: [-TAU] }),
    });
  },
  // Both heel wheels first, the body spinning above them with the arms drawn in.
  slam: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hip: [0, 0.1, 0], hipRot: [0.5, 0, 0], spine: [0.3, 0, 0], head: [-0.5, 0, 0], handR: [-0.16, 1.02, 0.34],
      handL: [0.16, 1.02, 0.34], footL: [0.1, 0.62, 0.22], footLRot: [0, 0], kneeL: [0.2, 0.6, 1], footR: [-0.1, 0.62, 0.22],
      footRRot: [0, 0], kneeR: [-0.2, 0.6, 1] }),
    strike: AIR({ spin: [TAU], hip: [0, -0.06, 0.16], hipRot: [-0.55, 0, 0], spine: [0.2, 0, 0], head: [0.6, 0, 0],
      handR: [-0.25, 1.02, 0.5], elbowR: [-1, -0.8, 0], handL: [0.25, 1.02, 0.5], elbowL: [1, -0.8, 0], ...HOLD_L,
      footL: [0.07, 0.16, 0.78], footLRot: [0, -0.8], kneeL: [0.1, 1, 0.3], footR: [-0.07, 0.16, 0.78], footRRot: [0, -0.8], kneeR: [-0.1, 1, 0.3] }),
    through: AIR({ spin: [TAU * 3], hip: [0, -0.1, 0.16], hipRot: [-0.55, 0, 0], spine: [0.2, 0, 0], head: [0.6, 0, 0],
      handR: [-0.25, 1.0, 0.5], elbowR: [-1, -0.8, 0], handL: [0.25, 1.0, 0.5], elbowL: [1, -0.8, 0], ...HOLD_L,
      footL: [0.07, 0.12, 0.74], footLRot: [0, -0.8], kneeL: [0.1, 1, 0.3], footR: [-0.07, 0.12, 0.74], footRRot: [0, -0.8], kneeR: [-0.1, 1, 0.3] }),
    follow: P({ spin: [TAU * 3], hip: [0, -0.34, 0.06], hipRot: [0.2, 0.2, 0], spine: [0.25, 0, 0], head: [-0.35, -0.2, 0],
      handR: [-0.26, 0.74, 0.3], handL: [0.26, 0.8, 0.34], footL: [0.14, 0.092, 0.3], footLRot: [0, -0.3], footR: [-0.14, 0.092, 0.1],
      footRRot: [0, -0.3] }, ALOFT),
    rest: AIR({ spin: [TAU * 3] }),
  }),
  // Down at knee height on one hand and a hip, one leg straight out in front.
  dash: (def) => strikeKeys(def, R, {
    wind: P({ hip: [0, -0.4, 0.14], hipRot: [0.5, 0.2, 0], spine: [0.3, 0, 0], head: [-0.6, -0.2, 0], handR: [-0.22, 0.6, 0.4], ...HOLD_R,
      handL: [0.3, 0.55, 0.06], footL: [0.12, 0.092, 0.24], footR: [-0.1, 0.17, 0.02], footRRot: [0, 0.6] }),
    strike: P({ hip: [0, -0.64, 0.56], hipRot: [-0.95, 0.35, 0.15], spine: [0.42, -0.1, 0], head: [0.45, -0.3, 0],
      handR: [-0.27, 0.98, 0.62], elbowR: [-1, -0.4, 0], fingerR: [0, 0.2, 1], ...HOLD_R, handL: [0.2, 0.68, 0.98],
      elbowL: [1, -0.6, 0], fingerL: [0, 0.2, 1], ...HOLD_L,
      footR: [-0.02, 0.13, 1.43], footRRot: [0.05, -0.6], kneeR: [0, 1, 0], footL: [0.26, 0.1, 0.62], footLRot: [1.3, 0.3], kneeL: [0.5, 1, 0.3] }),
    through: P({ hip: [0, -0.66, 0.6], hipRot: [-1, 0.4, 0.15], spine: [0.44, -0.1, 0], head: [0.5, -0.3, 0],
      handR: [-0.27, 0.94, 0.62], elbowR: [-1, -0.4, 0], ...HOLD_R, handL: [0.2, 0.66, 1.0], elbowL: [1, -0.6, 0], ...HOLD_L,
      footR: [-0.02, 0.12, 1.47], footRRot: [0.05, -0.6], kneeR: [0, 1, 0], footL: [0.26, 0.1, 0.66], footLRot: [1.3, 0.3], kneeL: [0.5, 1, 0.3] }),
    follow: P({ hip: [0, -0.42, 0.34], hipRot: [0.25, 0.2, 0], spine: [0.35, 0, 0], head: [-0.5, -0.2, 0],
      handR: [-0.22, 0.6, 0.55], ...HOLD_R, handL: [0.3, 0.5, 0.2], footR: [-0.11, 0.092, 0.7], footRRot: [0, -0.2],
      footL: [0.16, 0.17, 0.12], footLRot: [0.3, 0.7] }),
  }),
  // Off the run and into them knee guard first, then pushed off them to the floor again.
  dashHeavy: (def) => rising(strikeKeys(def, R, {
    wind: P({ hip: [0, -0.38, 0.12], hipRot: [0.75, 0, 0], spine: [0.35, 0, 0], head: [-0.95, 0, 0], handR: [-0.24, 0.68, -0.02],
      ...HOLD_R, handL: [0.24, 0.72, 0.52], footL: [0.12, 0.092, 0.34], footR: [-0.12, 0.17, -0.36], footRRot: [0, 1.1] }),
    strike: P({ hip: [0, -0.08, 1.3], hipRot: [0.66, 0.2, 0], spine: [0.3, -0.05, 0], head: [-0.95, -0.2, 0],
      handR: [-0.36, 0.86, 0.72], elbowR: [-1, 0, -0.6], fingerR: [-0.2, -0.4, -1], ...HOLD_R, handL: [0.22, 1.02, 1.6], elbowL: [1, -0.6, 0],
      fingerL: [0, 0.3, 1], ...HOLD_L, footR: [-0.04, 0.66, 1.38], footRRot: [0, 1.4], kneeR: [0, 0.6, 1], footL: [0.12, 0.3, 0.42],
      footLRot: [0, 1.3], kneeL: [0.1, -0.7, 1] }),
    through: P({ hip: [0, -0.06, 1.34], hipRot: [0.72, 0.2, 0], spine: [0.3, -0.05, 0], head: [-1, -0.2, 0],
      handR: [-0.38, 0.84, 0.74], elbowR: [-1, 0, -0.6], ...HOLD_R, handL: [0.22, 1.0, 1.62], elbowL: [1, -0.6, 0], ...HOLD_L,
      footR: [-0.04, 0.68, 1.42], footRRot: [0, 1.4], kneeR: [0, 0.7, 1], footL: [0.12, 0.28, 0.44], footLRot: [0, 1.3], kneeL: [0.1, -0.7, 1] }),
    follow: P({ hip: [0, -0.22, 0.54], hipRot: [0.3, 0.2, 0], spine: [0.3, 0, 0], head: [-0.5, -0.2, 0], handR: [-0.28, 0.82, 0.5], ...HOLD_R,
      handL: [0.22, 0.95, 0.8], footL: [0.14, 0.092, 0.62], footR: [-0.14, 0.17, 0.22], footRRot: [0, 0.9] }),
  }), def, P({ hip: [0, -0.04, 0.55], hipRot: [0.2, 0.15, 0], spine: [0.3, 0, 0], head: [-0.45, -0.1, 0], handR: [-0.3, 0.96, 0.3], ...HOLD_R,
    handL: [0.18, 1.14, 0.88], footR: [-0.08, 0.42, 0.55], footRRot: [0, 0.8], kneeR: [0, 0.6, 1], footL: [0.13, 0.22, 0.22], footLRot: [0, 1.1] })),
  // Through Train. The count stands at the contact for as long as the run lasts, so that one pose is both; then a dead
  // stop. Without a blow the move goes from the run straight to the tick 26, which is why that one is already sinking back.
  special: (def) => {
    const { startup, active, recovery } = def;
    const end = startup + active + recovery;
    // Down as at a starting line: fingertips of one hand on it, the other arm resting over the knee.
    const line = P({ hip: [0, -0.46, -0.06], hipRot: [0.85, 0.15, 0], spine: [0.4, 0, 0], head: [-1.15, -0.15, 0],
      handR: [-0.16, 0.17, 0.42], elbowR: [-1, 0.3, -0.5], fingerR: [0, -1, 0.3], ...FLAT_R, handL: [0.12, 0.56, 0.4],
      elbowL: [1, 0.2, -0.3], fingerL: [-0.6, -0.5, 0.6], footL: [0.15, 0.092, 0.22], footR: [-0.14, 0.17, -0.55], footRRot: [-0.1, 1.1] });
    const cocked = P({ hip: [0, -0.4, -0.14], hipRot: [1, -0.05, 0], head: [-1.25, 0, 0] }, line);
    return [
      key(0, mixPose(R, line, 0.6)),
      key(releaseTick(def) * 0.8, line, easeOutCubic),
      key(releaseTick(def), cocked),
      key(startup, TRAIN, easeInCubic),
      key(startup + active, stopped, easeOutExpo),
      key(startup + active + 7, P({ head: [0.1, 1, 0.08] }, stopped)),
      key(end - 14, mixPose(stopped, R, 0.45)),
      key(end - 7, mixPose(stopped, R, 0.8)),
      key(end, R),
    ];
  },
  // One long step, and a flat hand sticks something on their chest.
  ultOpener: (def) => strikeKeys(def, R, {
    wind: P({ ...FLAT_R, hip: [0, -0.24, 0.02], hipRot: [0.25, -0.6, 0], spine: [0.1, -0.3, 0], head: [-0.3, 0.8, 0],
      handR: [-0.32, 1.1, 0.04], elbowR: [-0.7, -0.6, -1], fingerR: [0, 1, 0.2], thumbR: [1, 0, 0], handL: [0.14, 1.06, 0.48],
      footL: [0.13, 0.092, 0.26], footR: [-0.12, 0.2, -0.3], footRRot: [0, 1] }),
    strike: P({ ...FLAT_R, ...HOLD_L, hip: [0, -0.14, 0.42], hipRot: [0.3, 0.55, 0], spine: [0.15, 0.25, 0], head: [-0.4, -0.7, 0],
      handR: [-0.04, 1.06, 1.02], elbowR: [-1, -0.8, 0], fingerR: [0, 1, 0.25], thumbR: [1, 0, 0], handL: [0.3, 0.84, 0.06],
      elbowL: [1, 0, -0.8], footL: [0.13, 0.092, 0.74], footR: [-0.14, 0.19, -0.14], footRRot: [0, 1.1] }),
    follow: P({ ...FLAT_R, hip: [0, -0.16, 0.34], hipRot: [0.25, 0.4, 0], spine: [0.15, 0.2, 0], head: [-0.35, -0.55, 0],
      handR: [-0.1, 1.04, 0.86], elbowR: [-1, -0.8, 0], fingerR: [0, 1, 0.25], thumbR: [1, 0, 0], handL: [0.24, 0.86, 0.14],
      footL: [0.13, 0.092, 0.66], footR: [-0.13, 0.18, -0.16], footRRot: [0, 1] }),
  }),
};
