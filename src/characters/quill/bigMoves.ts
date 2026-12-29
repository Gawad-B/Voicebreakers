/** Quill's finishers, the blows in the air, the two out of a run, the thrown kite and the touch that begins Hanabi. */
import type { Key } from '../poseParams';
import type { MoveDef } from '../../core/types';
import type { FighterStyle } from '../style';
import { releaseTick, strikeKeys } from '../style';
import { OPEN_L, QUILL_STANCE as R, quillPose as P, REEL_R, SIGN_R } from './stance';

const TAU = Math.PI * 2;

/** Off the floor: knees soft and apart, toes down, the arms still steering. */
const ALOFT = P({ hipRot: [0, 0.6, 0], spine: [0, 0.1, 0], head: [-0.05, -0.65, 0], handR: [-0.3, 1.12, 0.36], handL: [0.44, 1.14, -0.22],
  footL: [0.16, 0.3, -0.18], footLRot: [0.6, 0.9], footR: [-0.14, 0.38, 0.14], footRRot: [0, 0.8] });
const AIR = (spec: Parameters<typeof P>[0]): Float32Array => P(spec, ALOFT);
// The flat turn in the air, written facing forward: the leading leg level with the hip.
const wheel = AIR({ hipRot: [0, 1.4, -0.85], spine: [0, 0, -0.1], head: [0, -1.35, 0.55], handR: [-0.3, 1.14, 0.3], elbowR: [-1, -0.6, 0],
  handL: [0.36, 1.2, -0.45], footR: [-0.04, 0.98, 0.84], footRRot: [1.4, 0.2], kneeR: [0, 1, 0], footL: [0.14, 0.45, -0.15], footLRot: [1.9, 0.9],
  kneeL: [0.6, -0.2, 1] });

/** For a blow that leaves the floor: the gather ends on the way up, so that the body is not off it in a single tick. */
export function rising(keys: Key[], def: MoveDef, up: Float32Array): Key[] {
  keys.find((k) => k.t === releaseTick(def))!.p = up;
  return keys;
}

export const BIG_MOVES: FighterStyle['moves'] = {
  // A short kick at the shin with the other hand swept to the floor behind: it ends low, where the sweep starts.
  smash: (def) => strikeKeys(def, R, {
    wind: P({ ...OPEN_L, hip: [0.03, -0.2, -0.12], hipRot: [0.15, 1.35, 0], spine: [0.15, 0.2, 0], head: [-0.15, -1.4, 0],
      handR: [-0.28, 1.04, -0.02], handL: [0.36, 1.2, -0.3], footR: [-0.1, 0.36, -0.02], footRRot: [0.5, 0.7], kneeR: [0, 0.3, 1],
      footL: [0.14, 0.085, -0.2], footLRot: [1.5, 0] }),
    strike: P({ ...OPEN_L, hip: [0.04, -0.3, 0.1], hipRot: [-0.42, 0.85, -0.2], spine: [0.15, 0.15, 0], head: [0.2, -0.95, 0],
      handR: [-0.34, 0.9, 0.36], elbowR: [-1, -0.4, -0.3], fingerR: [0, -0.2, 1], handL: [0.4, 0.2, -0.32], elbowL: [1, 0.3, -0.3],
      fingerL: [0.2, -1, -0.2], footR: [-0.04, 0.34, 0.9], footRRot: [0.9, 0.45], kneeR: [0, 1, 0], footL: [0.15, 0.085, -0.12],
      footLRot: [1.7, 0], kneeL: [1, 0, 0.6] }),
    through: P({ ...OPEN_L, hip: [0.04, -0.32, 0.12], hipRot: [-0.45, 0.6, -0.2], spine: [0.15, 0.1, 0], head: [0.2, -0.7, 0],
      handR: [-0.4, 0.92, 0.3], elbowR: [-1, -0.4, -0.3], handL: [0.44, 0.16, -0.3], elbowL: [1, 0.3, -0.3], fingerL: [0.2, -1, -0.2],
      footR: [-0.14, 0.36, 0.88], footRRot: [0.4, 0.5], kneeR: [0, 1, 0], footL: [0.15, 0.085, -0.12], footLRot: [1.6, 0], kneeL: [1, 0, 0.6] }),
    follow: P({ ...OPEN_L, hip: [0.03, -0.28, 0.06], hipRot: [0.15, 0.5, 0], spine: [0.2, 0.3, 0], head: [-0.2, -0.75, 0],
      handR: [-0.3, 0.92, 0.3], handL: [0.36, 0.4, -0.24], footR: [-0.12, 0.085, 0.34], footRRot: [0.1, 0], footL: [0.14, 0.085, -0.18],
      footLRot: [1.3, 0] }),
  }),
  // The heel carried up over the head and let fall.
  hammer: (def) => strikeKeys(def, R, {
    wind: P({ hip: [0.02, -0.08, -0.02], hipRot: [-0.3, 0.45, 0], head: [0.1, -0.55, 0], handR: [-0.34, 1.0, 0.26], handL: [0.4, 0.95, -0.2],
      footR: [-0.08, 0.8, 0.55], footRRot: [0.1, 0.5], kneeR: [0, 1, 0], footL: [0.07, 0.085, -0.12], footLRot: [1.0, 0] }),
    via: P({ ...OPEN_L, hip: [0.02, 0.06, 0.02], hipRot: [-0.4, 0.3, 0], spine: [-0.1, 0.05, 0], head: [0.2, -0.35, 0],
      handR: [-0.5, 1.56, 0.12], elbowR: [-1, -0.5, 0], fingerR: [-0.5, 1, 0], handL: [0.54, 1.46, -0.16], elbowL: [1, -0.5, 0], fingerL: [0.6, 1, 0],
      footR: [-0.06, 1.74, 0.34], footRRot: [0, -0.3], kneeR: [0, 0.3, -1], footL: [0.07, 0.18, -0.02], footLRot: [1.0, 0.9] }),
    strike: P({ hip: [0.02, -0.08, 0.17], hipRot: [0.2, 0.3, 0], spine: [0.25, 0.1, 0], head: [-0.3, -0.4, 0],
      handR: [-0.38, 0.9, 0.4], elbowR: [-1, -0.2, -0.4], handL: [0.52, 0.86, -0.28],
      footR: [-0.04, 1.42, 0.84], footRRot: [0, 0.1], kneeR: [0, 1, -0.5], footL: [0.07, 0.085, -0.02], footLRot: [1.1, 0] }),
    through: P({ hip: [0.02, -0.24, 0.2], hipRot: [0.42, 0.3, 0], spine: [0.25, 0.1, 0], head: [-0.45, -0.4, 0],
      handR: [-0.38, 0.72, 0.34], elbowR: [-1, 0, -0.5], handL: [0.44, 0.7, -0.12],
      footR: [-0.08, 0.2, 0.74], footRRot: [0.1, -0.35], kneeR: [0, 0.3, 1], footL: [0.1, 0.12, -0.08], footLRot: [1.0, 0.6] }),
    follow: P({ hip: [0.02, -0.24, 0.12], hipRot: [0.36, 0.45, 0], spine: [0.2, 0.15, 0], head: [-0.4, -0.55, 0],
      handR: [-0.34, 0.76, 0.3], handL: [0.4, 0.74, -0.2], footR: [-0.1, 0.085, 0.58], footRRot: [0.1, 0], footL: [0.1, 0.11, -0.1],
      footLRot: [1.1, 0.5] }),
  }),
  // Knee first, then the shin snapped up from under it, leaning away with both arms out as on a rope.
  air1: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hipRot: [0.1, 0.8, 0], head: [-0.15, -0.85, 0], handR: [-0.36, 1.08, 0.32], handL: [0.46, 1.06, -0.12],
      footR: [-0.1, 0.5, 0.02], footRRot: [0.2, 1.3], kneeR: [0, 1, 1] }),
    via: AIR({ hip: [0, 0, 0.06], hipRot: [-0.4, 0.55, 0], head: [0.25, -0.6, 0], handR: [-0.48, 1.22, 0.42], handL: [0.62, 1.2, -0.12],
      footR: [-0.06, 0.66, 0.46], footRRot: [0.1, 1.3], kneeR: [0, 1, -0.2] }),
    strike: AIR({ hip: [0, 0, 0.1], hipRot: [-0.72, 0.4, 0], spine: [-0.16, 0.1, 0], head: [0.65, -0.45, 0],
      handR: [-0.28, 1.56, 0.54], elbowR: [-1, -0.3, 0], fingerR: [-0.2, 0.6, 1], handL: [0.6, 0.98, -0.48], elbowL: [0.3, -1, 0],
      fingerL: [0.6, -0.3, -1], footR: [-0.04, 1.14, 0.84], footRRot: [0, 1.0], kneeR: [0, 1, 0], footL: [0.15, 0.3, -0.06] }),
    follow: AIR({ hipRot: [-0.22, 0.4, 0], head: [0.1, -0.4, 0], handR: [-0.4, 1.14, 0.34], handL: [0.4, 1.16, 0.02],
      footR: [-0.1, 0.5, 0.36], footRRot: [0.1, 1.1], footL: [0.14, 0.45, -0.02], kneeL: [0.2, 1, 1] }),
  }),
  // The other foot, as the first is drawn back under.
  air2: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hipRot: [-0.05, 0.3, 0], head: [0, -0.3, 0], handL: [0.3, 1.2, 0.24], handR: [-0.36, 1.1, 0.34],
      footL: [0.14, 0.62, 0.06], footLRot: [0.1, 0.9], kneeL: [0, 1, 1], footR: [-0.14, 0.4, 0.2] }),
    strike: AIR({ ...OPEN_L, hip: [0, 0, 0.1], hipRot: [-0.4, -0.7, 0.35], spine: [-0.05, -0.2, 0], head: [0.35, 0.8, -0.2],
      handL: [0.5, 0.82, -0.16], elbowL: [1, -0.4, -0.4], fingerL: [0.5, -0.5, -0.8], handR: [-0.2, 1.2, 0.56], elbowR: [-1, -0.4, 0],
      footL: [0.0, 1.22, 0.82], footLRot: [-0.05, 0.9], kneeL: [0, 1, 0], footR: [-0.16, 0.36, -0.2], footRRot: [-0.4, 0.9] }),
    follow: AIR({ ...OPEN_L, hipRot: [-0.12, -0.3, 0], head: [0.05, 0.3, 0], handL: [0.46, 1.1, -0.1], handR: [-0.2, 1.18, 0.3],
      footL: [0.12, 0.45, 0.34], footR: [-0.14, 0.4, -0.1] }),
  }),
  // A level turn, the leg out like the arm of a weathercock.
  air3: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ spin: [-4.2], hipRot: [0, 1.0, -0.2], head: [0, -1.0, 0.1], handR: [-0.18, 1.2, -0.24], handL: [0.24, 1.18, -0.1],
      footR: [-0.12, 0.55, 0.12], kneeR: [0, 1, 1], footRRot: [1.0, 0.7] }),
    strike: P({ spin: [-TAU] }, wheel),
    through: P({ spin: [-TAU - 0.55] }, wheel),
    follow: AIR({ spin: [-TAU - 0.75], hipRot: [0, 1.0, -0.3], head: [0, -1.0, 0.2], handR: [-0.3, 1.14, 0.3], handL: [0.4, 1.16, -0.3],
      footR: [-0.1, 0.55, 0.4], footRRot: [0.8, 0.6] }),
    rest: AIR({ spin: [-TAU] }),
  }),
  // Knees to the chest, then both feet shot out together.
  air4: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hip: [0, 0.04, -0.08], hipRot: [0.3, 0.2, 0], spine: [0.4, 0, 0], head: [-0.6, -0.15, 0],
      handR: [-0.4, 1.06, 0.26], handL: [0.4, 1.06, 0.2], footR: [-0.13, 0.66, 0.2], footRRot: [0, 0.6], footL: [0.13, 0.62, 0.14],
      footLRot: [0, 0.6], kneeR: [-0.3, 1, 1], kneeL: [0.3, 1, 1] }),
    strike: AIR({ ...OPEN_L, hip: [0, 0.02, 0.12], hipRot: [-0.95, 0.1, 0], spine: [0.15, 0, 0], head: [0.6, -0.1, 0],
      handR: [-0.42, 1.05, 0.56], elbowR: [-0.4, -1, 0], handL: [0.55, 1.12, -0.12], elbowL: [0.4, -1, -0.3], fingerL: [1, 0, -0.3],
      footR: [-0.12, 0.86, 0.9], footRRot: [-0.05, 0.3], footL: [0.12, 0.82, 0.88], footLRot: [0.05, 0.3], kneeR: [0, 1, 0], kneeL: [0, 1, 0] }),
    follow: AIR({ hip: [0, 0, 0.04], hipRot: [-0.4, 0.3, 0], head: [0.2, -0.3, 0], handR: [-0.45, 1.1, 0.3], handL: [0.5, 1.15, -0.15],
      footR: [-0.14, 0.5, 0.45], footL: [0.14, 0.42, 0.36], kneeR: [0, 1, 0.5], kneeL: [0, 1, 0.5] }),
  }),
  // Straight down behind one heel, both arms thrown up.
  slam: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hip: [0, 0.06, -0.04], hipRot: [-0.3, 0.4, 0], head: [0.2, -0.45, 0], handR: [-0.3, 0.95, 0.3], handL: [0.34, 0.95, 0.1],
      footR: [-0.08, 1.05, 0.55], footRRot: [0, 0], kneeR: [0, 1, 0], footL: [0.16, 0.45, -0.2] }),
    strike: AIR({ ...OPEN_L, hip: [0, 0.02, 0.04], hipRot: [-0.3, 0.35, 0], spine: [-0.1, 0.05, 0], head: [0.35, -0.4, 0],
      handR: [-0.5, 1.56, 0.36], elbowR: [-1, -0.2, 0], fingerR: [-0.4, 1, 0.1], handL: [0.58, 1.56, -0.14], elbowL: [1, -0.2, 0],
      fingerL: [0.2, 1, 0], footR: [-0.05, 0.22, 0.66], footRRot: [0, -0.7], kneeR: [0, 0.6, 1], footL: [0.18, 0.66, -0.34],
      footLRot: [0.8, 1.0], kneeL: [0.4, 0.3, 1] }),
    follow: AIR({ hip: [0, -0.12, 0.03], hipRot: [0.3, 0.45, 0], spine: [0.15, 0.1, 0], head: [-0.25, -0.55, 0],
      handR: [-0.44, 1.1, 0.3], handL: [0.46, 1.1, -0.2], footR: [-0.1, 0.14, 0.26], footL: [0.18, 0.3, -0.24] }),
  }),
  // Down on the seat of the trousers, the leading leg sliding in front.
  dash: (def) => strikeKeys(def, R, {
    wind: P({ ...OPEN_L, hip: [0.02, -0.26, -0.06], hipRot: [0.3, 0.6, 0], spine: [0.2, 0.1, 0], head: [-0.4, -0.7, 0],
      handR: [-0.3, 0.9, 0.02], handL: [0.36, 0.9, -0.3], footR: [-0.1, 0.2, 0.05], footRRot: [0.2, 0.5], footL: [0.14, 0.085, -0.25],
      footLRot: [0.8, 0] }),
    strike: P({ ...OPEN_L, hip: [0.04, -0.55, 0.06], hipRot: [-0.75, 0.55, -0.1], spine: [0.3, 0.15, 0], head: [0.35, -0.65, 0],
      handR: [-0.28, 0.78, 0.42], elbowR: [-1, -0.3, -0.3], handL: [0.36, 0.1, -0.42], elbowL: [1, 0.4, -0.4],
      fingerL: [0.3, -0.5, -1], footR: [-0.04, 0.17, 0.92], footRRot: [0.1, -0.5], kneeR: [0, 1, 0.2], footL: [0.24, 0.1, 0.06],
      footLRot: [1.5, 0.3], kneeL: [1, 0.5, 0.5] }),
    through: P({ ...OPEN_L, hip: [0.04, -0.57, 0.1], hipRot: [-0.8, 0.55, -0.1], spine: [0.3, 0.15, 0], head: [0.4, -0.65, 0],
      handR: [-0.32, 0.76, 0.42], elbowR: [-1, -0.3, -0.3], handL: [0.38, 0.09, -0.4], elbowL: [1, 0.4, -0.4], fingerL: [0.3, -0.5, -1],
      footR: [-0.04, 0.16, 0.95], footRRot: [0.1, -0.55], kneeR: [0, 1, 0.2], footL: [0.24, 0.1, 0.08], footLRot: [1.5, 0.3], kneeL: [1, 0.5, 0.5] }),
    follow: P({ hip: [0.02, -0.34, 0.05], hipRot: [0.05, 0.7, 0], spine: [0.2, 0.15, 0], head: [-0.2, -0.85, 0],
      handR: [-0.26, 0.96, 0.34], handL: [0.36, 0.6, -0.34], footR: [-0.1, 0.085, 0.42], footRRot: [0.1, 0], footL: [0.18, 0.085, -0.14],
      footLRot: [1.3, 0] }),
  }),
  // The run goes on into the air: a flat flight, one leg long in front and the other behind.
  dashHeavy: (def) => rising(strikeKeys(def, R, {
    wind: P({ hip: [0.02, -0.3, -0.08], hipRot: [0.45, 0.7, 0], spine: [0.2, 0.1, 0], head: [-0.55, -0.8, 0],
      handR: [-0.3, 0.8, -0.14], handL: [0.36, 0.82, -0.3], footR: [-0.1, 0.085, 0.16], footRRot: [0.1, 0],
      footL: [0.14, 0.14, -0.32], footLRot: [0.4, 0.8] }),
    via: P({ ...OPEN_L, hip: [0.02, 0.08, 0.08], hipRot: [0.15, 1.15, -0.45], head: [-0.2, -1.15, 0.3], handR: [-0.28, 1.1, 0.2],
      handL: [0.3, 1.1, -0.45], footR: [-0.06, 0.72, 0.56], footRRot: [0.9, 0.3], kneeR: [0, 1, 0.3], footL: [0.12, 0.4, -0.36],
      footLRot: [1.2, 1.2] }),
    strike: P({ ...OPEN_L, hip: [0.02, 0.23, 0.14], hipRot: [0, 1.4, -0.78], spine: [0, 0, -0.1], head: [0, -1.35, 0.55],
      handR: [-0.2, 1.4, 0.46], elbowR: [-1, -0.8, 0], fingerR: [0, 0, 1], handL: [0.14, 1.48, -0.6], elbowL: [0.6, -0.6, 0.4],
      fingerL: [0, 0.3, -1], footR: [-0.03, 1.16, 0.95], footRRot: [1.45, 0.05], kneeR: [0, 1, 0], footL: [0.08, 0.55, -0.42],
      footLRot: [1.8, 1.25], kneeL: [0.4, 0.2, 1] }),
    through: P({ ...OPEN_L, hip: [0.02, 0.19, 0.18], hipRot: [0, 1.45, -0.72], spine: [0, 0, -0.1], head: [0, -1.4, 0.5],
      handR: [-0.22, 1.37, 0.48], elbowR: [-1, -0.8, 0], handL: [0.18, 1.45, -0.6], elbowL: [0.6, -0.6, 0.4], fingerL: [0, 0.3, -1],
      footR: [-0.05, 1.03, 0.96], footRRot: [1.45, 0.1], kneeR: [0, 1, 0], footL: [0.08, 0.5, -0.38], footLRot: [1.8, 1.2], kneeL: [0.4, 0.2, 1] }),
    follow: P({ hip: [0.02, -0.26, 0.08], hipRot: [0.2, 0.95, -0.1], spine: [0.2, 0.1, 0], head: [-0.2, -1.0, 0],
      handR: [-0.3, 0.9, 0.3], handL: [0.4, 0.85, -0.3], footR: [-0.08, 0.085, 0.5], footRRot: [0.3, 0], footL: [0.1, 0.085, -0.22],
      footLRot: [1.5, 0] }),
  }), def, P({ hip: [0.02, -0.06, 0.04], hipRot: [0.2, 1.0, -0.3], head: [-0.3, -1.05, 0.2], handR: [-0.3, 0.95, 0.02],
    handL: [0.36, 0.92, -0.38], footR: [-0.09, 0.34, 0.36], footRRot: [0.6, 0.3], footL: [0.11, 0.2, -0.32], footLRot: [0.8, 1.15] })),
  // Kite Dive: half turned away, then the open hand throws from behind the ear while the glove pays out line.
  // Neither foot carries anything, so the same keys serve in the air.
  special: (def) => strikeKeys(def, R, {
    wind: P({ hip: [0.02, -0.12, -0.1], hipRot: [0.05, 2.25, 0], spine: [-0.08, 0.45, 0], head: [-0.05, -1.55, 0],
      handL: [-0.3, 1.52, -0.26], elbowL: [0, 0.3, -1], fingerL: [0, 1, -0.3], thumbL: [0, 0, -1], curlL: [0.45, 0.2, 0.3],
      handR: [-0.1, 1.12, 0.34], elbowR: [-1, -0.6, 0.4], ...REEL_R,
      footL: [0.12, 0.13, 0.1], footLRot: [1.9, 0.5], footR: [-0.1, 0.26, -0.24], footRRot: [2.4, 0.9], kneeR: [0, 0.2, 1] }),
    strike: P({ ...OPEN_L, hip: [0, -0.16, 0.2], hipRot: [0.45, -0.65, 0], spine: [0.2, -0.3, 0], head: [-0.55, 0.9, 0],
      handL: [0.05, 1.3, 0.7], elbowL: [1, -0.2, 0], fingerL: [0, 0.1, 1], thumbL: [0, 1, 0],
      handR: [-0.24, 0.74, -0.14], elbowR: [-1, 0.2, -0.6], ...REEL_R,
      footL: [0.11, 0.14, 0.2], footLRot: [0, 0.6], footR: [-0.14, 0.36, -0.46], footRRot: [-0.5, 1.2], kneeR: [-0.3, -0.3, 1] }),
    through: P({ ...OPEN_L, hip: [0, -0.12, 0.18], hipRot: [0.34, -0.85, 0], spine: [0.18, -0.35, 0], head: [-0.35, 1.15, 0],
      handL: [-0.1, 1.08, 0.66], elbowL: [1, 0, 0], fingerL: [-0.2, -0.4, 1], thumbL: [0, 1, 0],
      handR: [-0.32, 0.96, -0.34], elbowR: [-1, 0.2, -0.3], ...REEL_R,
      footL: [0.11, 0.13, 0.2], footLRot: [-0.2, 0.5], footR: [-0.16, 0.46, -0.44], footRRot: [-0.7, 1.2], kneeR: [-0.3, -0.3, 1] }),
    follow: P({ ...OPEN_L, hip: [0.02, -0.1, 0.06], hipRot: [0.15, -0.3, 0], spine: [0.08, -0.15, 0], head: [-0.15, 0.4, 0],
      handL: [0.02, 0.95, 0.44], elbowL: [1, -0.2, -0.3], handR: [-0.28, 1.02, 0.06], ...REEL_R,
      footL: [0.11, 0.1, 0.1], footLRot: [0.4, 0.2], footR: [-0.12, 0.2, -0.18], footRRot: [0, 0.9] }),
  }),
  // One long step, and two fingers laid on a forehead.
  ultOpener: (def) => strikeKeys(def, R, {
    wind: P({ ...SIGN_R, hip: [0.02, -0.14, -0.14], hipRot: [0.05, 1.3, 0], head: [0, -1.3, 0],
      handR: [-0.14, 1.26, 0.1], elbowR: [-1, -0.8, 0], fingerR: [0, 1, 0.3], handL: [0.3, 1.0, -0.44],
      footR: [-0.08, 0.16, 0.16], footRRot: [0.3, 0.8] }),
    strike: P({ ...SIGN_R, ...OPEN_L, hip: [0, -0.1, 0.22], hipRot: [0.2, 0.75, 0], spine: [0, 0.2, 0], head: [-0.3, -0.85, 0],
      handR: [-0.05, 1.5, 0.74], elbowR: [-1, -0.8, 0], fingerR: [0.1, 0.35, 1], thumbR: [0, 1, -0.2],
      handL: [0.3, 0.92, -0.42], elbowL: [1, 0, -0.4], fingerL: [0.2, -0.4, -1],
      footR: [-0.06, 0.1, 0.62], footRRot: [0.2, 0.2], footL: [0.08, 0.2, -0.2], footLRot: [0.9, 1.15] }),
    follow: P({ ...SIGN_R, hip: [0, -0.1, 0.18], hipRot: [0.14, 0.85, 0], head: [-0.2, -0.95, 0], handR: [-0.08, 1.42, 0.66],
      fingerR: [0.1, 0.5, 1], thumbR: [0, 1, -0.2], handL: [0.28, 0.95, -0.42], footR: [-0.06, 0.09, 0.55], footRRot: [0.2, 0.1],
      footL: [0.08, 0.16, -0.18], footLRot: [1.0, 0.9] }),
  }),
};
