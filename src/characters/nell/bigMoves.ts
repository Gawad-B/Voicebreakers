/** Nell's finishers, what she does off the floor and out of a run, the curtain she hides in and the dog's nose. */
import { easeOutCubic } from '../../core/math';
import type { MoveDef } from '../../core/types';
import { key } from '../poseParams';
import type { Key, PoseSpec } from '../poseParams';
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { FLOOR, NELL_STANCE as S, nellPose as P } from './stance';

const TURN = Math.PI * 2;

/** Off the floor: knees drawn up, the dog out in front and the heron behind. */
export const TUCKED = P({ hip: [0, 0, 0], hipRot: [0.14, 0.7, 0], spine: [0.14, 0.1, 0], head: [-0.2, -0.72, 0], handR: [-0.24, 0.94, 0.36],
  handL: [0.3, 1.26, -0.14], footR: [-0.1, 0.34, 0.24], footRRot: [0.3, 0.7], footL: [0.14, 0.26, -0.16], footLRot: [0.9, 1.0] });
const AIR = (spec: PoseSpec): Float32Array => P(spec, TUCKED);

/** Wide open and straight up, as thin as one of her own cards: the curtain flicked out to either side. */
export const FLAT = P({ hip: [0, -0.03, -0.02], hipRot: [0, 0, 0], spine: [-0.06, 0, 0], head: [-0.05, 0.45, 0.2],
  handR: [-0.58, 0.98, 0.28], elbowR: [-0.3, -1, 0], fingerR: [-1, 0, 0.15], handL: [0.58, 0.98, 0.28], elbowL: [0.3, -1, 0],
  fingerL: [1, 0, 0.15], footR: [-0.05, 0.14, 0.03], footRRot: [-0.15, 0.85], footL: [0.06, 0.14, -0.04], footLRot: [0.15, 0.85] });
/** Drawn in small before the curtain flies. */
const GATHERED = P({ hip: [0, -0.3, -0.04], hipRot: [0.3, 0, 0], spine: [0.34, 0, 0], head: [0.15, -0.2, -0.15], handR: [-0.2, 0.66, 0.26],
  elbowR: [-1, 0, -0.3], fingerR: [0.4, 0, 0.9], handL: [0.22, 0.98, 0.2], elbowL: [1, 0, -0.3], fingerL: [-0.4, 0, 0.9],
  footR: [-0.12, FLOOR, 0.1], footRRot: [-0.2, 0], footL: [0.12, FLOOR, -0.1], footLRot: [0.3, 0] });

/** No blow: it flies open, stays a card for a moment and closes into the stance. */
function curtain(def: MoveDef): Key[] {
  const { startup, active, recovery } = def;
  const end = startup + active;
  return [key(0, S), key(startup - 1, GATHERED, easeOutCubic), key(startup, FLAT), key(end + recovery * 0.35, FLAT),
    key(end + recovery, S)];
}

export const BIG_MOVES: FighterStyle['moves'] = {
  // A stamp, the deepest bow of the evening and both animals driven out in front of it.
  smash: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.04, -0.14], hipRot: [-0.14, 0.35, 0], spine: [-0.2, 0.1, 0], head: [0, -0.4, 0], handR: [-0.4, 0.98, -0.04],
      elbowR: [-1, 0.2, -0.5], handL: [0.4, 1.02, -0.08], elbowL: [1, 0.2, -0.5], footR: [-0.12, 0.34, 0.16], footRRot: [0, 0.3] }),
    strike: P({ hip: [0, -0.3, 0.26], hipRot: [0.82, 0.3, 0], spine: [0.26, 0.1, 0], head: [-1.0, -0.35, 0], handR: [-0.17, 0.74, 0.96],
      elbowR: [-1, 0, 0], handL: [0.19, 0.8, 0.84], elbowL: [1, 0, 0], footR: [-0.12, FLOOR, 0.56], footRRot: [-0.1, 0],
      footL: [0.14, 0.12, -0.46], footLRot: [0.3, 0.8] }),
    follow: P({ hip: [0, -0.34, 0.24], hipRot: [0.9, 0.3, 0], spine: [0.3, 0.1, 0], head: [-0.95, -0.35, 0], handR: [-0.24, 0.66, 0.82],
      handL: [0.26, 0.72, 0.72], footR: [-0.12, FLOOR, 0.56], footRRot: [-0.1, 0], footL: [0.14, 0.11, -0.44], footLRot: [0.4, 0.7] }),
  }),
  // Both brought down together like a curtain that has slipped its cord.
  hammer: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.02, -0.08], hipRot: [-0.14, 0.2, 0], spine: [-0.2, 0, 0], head: [-0.45, -0.2, 0], handR: [-0.42, 1.22, 0.16],
      elbowR: [-1, 0, 0], handL: [0.36, 1.32, 0.12], elbowL: [1, 0, 0],
      footR: [-0.16, 0.14, 0.24], footRRot: [-0.2, 0.7], footL: [0.16, 0.14, -0.18], footLRot: [0.6, 0.7] }),
    via: P({ hip: [0, -0.06, 0.06], hipRot: [0.1, 0.2, 0], spine: [0.05, 0, 0], head: [-0.4, -0.2, 0], handR: [-0.26, 1.28, 0.52],
      elbowR: [-1, 0, 0], handL: [0.26, 1.28, 0.52], elbowL: [1, 0, 0] }),
    strike: P({ hip: [0, -0.46, 0.04], hipRot: [0.66, 0.2, 0], spine: [0.5, 0, 0], head: [-0.8, -0.22, 0], handR: [-0.2, 0.42, 0.64],
      elbowR: [-1, 0.2, 0], handL: [0.2, 0.42, 0.64], elbowL: [1, 0.2, 0],
      footR: [-0.34, FLOOR, 0.18], footRRot: [-0.6, 0], footL: [0.34, FLOOR, -0.04], footLRot: [0.8, 0] }),
    through: P({ hip: [0, -0.52, 0.02], hipRot: [0.74, 0.2, 0], spine: [0.56, 0, 0], head: [-0.9, -0.22, 0], handR: [-0.18, 0.32, 0.6],
      elbowR: [-1, 0.2, 0], handL: [0.18, 0.32, 0.6], elbowL: [1, 0.2, 0],
      footR: [-0.34, FLOOR, 0.18], footRRot: [-0.6, 0], footL: [0.34, FLOOR, -0.04], footLRot: [0.8, 0] }),
    follow: P({ hip: [0, -0.4, 0.08], hipRot: [0.5, 0.35, 0], spine: [0.34, 0.05, 0], head: [-0.6, -0.4, 0], handR: [-0.4, 0.52, 0.46],
      handL: [0.4, 0.52, 0.46], footR: [-0.24, FLOOR, 0.34], footRRot: [-0.3, 0], footL: [0.24, FLOOR, -0.22], footLRot: [0.9, 0] }),
  }),
  // In the air the dog noses straight ahead, both legs folded back from it.
  air1: (def) => strikeKeys(def, TUCKED, {
    wind: AIR({ hipRot: [0, 0.4, 0], head: [-0.15, -0.4, 0], handR: [-0.34, 1.0, 0.04], elbowR: [-1, 0, -0.6] }),
    strike: AIR({ hip: [0, 0, 0.1], hipRot: [0.32, 1.0, 0], spine: [0.12, 0.3, 0], head: [-0.42, -1.2, 0], handR: [-0.1, 0.9, 0.78],
      elbowR: [-1, -0.3, 0], handL: [0.34, 1.18, -0.4], footR: [-0.1, 0.42, -0.08], footRRot: [0.2, 1.1], footL: [0.14, 0.34, -0.42] }),
    follow: AIR({ hipRot: [0.24, 0.9, 0], head: [-0.3, -0.95, 0], handR: [-0.26, 0.92, 0.48], handL: [0.3, 1.22, -0.28] }),
  }),
  // The heron darts down and ahead over one knee, the other leg trailing.
  air2: (def) => strikeKeys(def, TUCKED, {
    wind: AIR({ hipRot: [-0.14, 0.4, 0], spine: [-0.1, 0.1, 0], head: [-0.15, -0.35, 0], handL: [0.34, 1.4, -0.04], elbowL: [1, 0, -0.4],
      handR: [-0.34, 0.92, 0.14] }),
    strike: AIR({ hip: [0, 0, 0.1], hipRot: [0.4, -0.65, 0], spine: [0.26, -0.36, 0], head: [-0.4, 0.95, 0], handL: [0.06, 0.9, 0.74],
      elbowL: [1, 0.6, 0], fingerL: [0, -0.4, 0.92], handR: [-0.41, 0.98, 0.08], elbowR: [-1, -0.5, -0.4], footL: [0.14, 0.46, 0.24],
      footLRot: [0.2, 0.6], footR: [-0.12, 0.3, -0.48], footRRot: [-0.3, 1.2] }),
    follow: AIR({ hipRot: [0.3, -0.4, 0], spine: [0.2, -0.2, 0], head: [-0.3, 0.6, 0], handL: [0.1, 0.84, 0.52], handR: [-0.37, 1.0, 0.1],
      footL: [0.14, 0.4, 0.16], footR: [-0.12, 0.3, -0.34] }),
  }),
  // Both held out to one side while she turns right round with them.
  air3: (def) => {
    const out = { handR: [-0.58, 0.96, 0.06], elbowR: [-0.3, -1, -0.3], fingerR: [-1, 0, 0.1], handL: [-0.14, 1.04, 0.36],
      elbowL: [1, -0.4, 0.3], fingerL: [-1, 0, 0.25], hipRot: [0.1, 0, -0.08], spine: [0.06, 0, -0.1], footR: [-0.08, 0.28, 0.04],
      footRRot: [0, 1.0], footL: [0.12, 0.44, 0.02], footLRot: [0.4, 0.9] };
    return strikeKeys(def, TUCKED, {
      wind: AIR({ ...out, spin: [-0.7], head: [-0.2, 0.5, 0] }),
      strike: AIR({ ...out, spin: [1.3], head: [-0.2, -1.1, 0] }),
      through: AIR({ ...out, spin: [1.75], head: [-0.2, -1.3, 0] }),
      follow: AIR({ ...out, spin: [4.6], head: [-0.2, 0.6, 0] }),
      rest: AIR({ spin: [TURN] }),
    });
  },
  // Dropped like a stage weight: sat on her own coat, an animal spread out to each side.
  slam: (def) => strikeKeys(def, TUCKED, {
    wind: AIR({ hip: [0, 0.08, -0.04], hipRot: [0.3, 0, 0], spine: [0.26, 0, 0], head: [0.2, 0, 0], handR: [-0.17, 1.24, 0.36],
      elbowR: [-1, -0.3, 0], handL: [0.24, 1.32, 0.24], elbowL: [1, -0.3, 0], footR: [-0.12, 0.54, 0.2], footRRot: [-0.1, 0],
      footL: [0.12, 0.54, 0.2], footLRot: [0.1, 0] }),
    strike: AIR({ hip: [0, -0.4, -0.1], hipRot: [-0.22, 0, 0], spine: [0.1, 0, 0], head: [0.3, 0, 0], handR: [-0.6, 0.68, 0.26],
      elbowR: [-0.3, 1, -0.3], fingerR: [-0.7, 0, 0.7], handL: [0.6, 0.68, 0.26], elbowL: [0.3, 1, -0.3], fingerL: [0.7, 0, 0.7],
      footR: [-0.34, 0.2, 0.56], footRRot: [-0.5, -0.4], footL: [0.34, 0.2, 0.56], footLRot: [0.5, -0.2], kneeR: [-0.6, 0.6, 0.4],
      kneeL: [0.6, 0.6, 0.4] }),
    follow: AIR({ hip: [0, -0.3, -0.04], hipRot: [0, 0.1, 0], head: [0.15, -0.1, 0], handR: [-0.54, 0.74, 0.18], fingerR: [-0.7, 0, 0.7],
      handL: [0.54, 0.74, 0.18], fingerL: [0.7, 0, 0.7], footR: [-0.28, 0.14, 0.36], footL: [0.28, 0.14, 0.36], kneeR: [-0.5, 0.5, 0.6],
      kneeL: [0.5, 0.5, 0.6] }),
  }),
  // A slide on both slippers and the dog held out as far as an arm and a rod will go.
  dash: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.34, -0.1], hipRot: [0.34, 0.5, 0], spine: [0.24, 0, 0], head: [-0.4, -0.5, 0], handR: [-0.36, 0.6, -0.16],
      elbowR: [-1, 0, -0.6], handL: [0.3, 1.06, 0.02] }),
    strike: P({ hip: [0, -0.48, 0.34], hipRot: [0.7, 1.2, 0], spine: [0.24, 0.3, 0], head: [-0.95, -1.35, 0.1], handR: [-0.04, 0.6, 1.02],
      elbowR: [-1, -0.2, 0], handL: [0.4, 0.62, -0.4], elbowL: [1, 0, -0.4], footR: [-0.1, FLOOR, 0.82],
      footRRot: [0.3, 0], footL: [0.16, FLOOR, -0.34], footLRot: [1.3, 0.5] }),
    follow: P({ hip: [0, -0.36, 0.22], hipRot: [0.32, 1.0, 0], spine: [0.1, 0.2, 0], head: [-0.4, -1.1, 0.05], handR: [-0.3, 0.76, 0.42],
      handL: [0.3, 1.1, -0.14], footR: [-0.1, FLOOR, 0.6], footRRot: [0.2, 0], footL: [0.16, FLOOR, -0.24], footLRot: [1.2, 0] }),
  }),
  // Still sliding she turns her back on it, and the back of the heron's wing comes round last.
  dashHeavy: (def) => strikeKeys(def, S, {
    wind: P({ spin: [1.7], hip: [0, -0.24, -0.02], hipRot: [0.2, -0.2, 0], spine: [0.1, -0.3, 0], head: [-0.25, -0.9, 0],
      handL: [0.12, 1.0, 0.4], elbowL: [1, -0.5, 0.2], handR: [-0.3, 0.8, 0.16], footR: [-0.1, FLOOR, 0.2],
      footL: [0.14, 0.18, -0.2] }),
    strike: P({ hip: [0, -0.28, 0.3], hipRot: [-0.12, -1.55, -0.1], spine: [-0.26, -0.4, -0.14], head: [-0.05, 1.45, 0], handL: [0.04, 1.06, 0.82],
      elbowL: [1, 0, 0], fingerL: [-0.45, 0, 0.9], handR: [-0.54, 0.84, 0.0], elbowR: [-1, 0, -0.5], fingerR: [-0.4, 0, -0.9],
      footL: [0.16, FLOOR, 0.66], footLRot: [-0.4, 0], footR: [-0.14, FLOOR, -0.14], footRRot: [-1.3, 0.3] }),
    through: P({ spin: [-0.6], hip: [0, -0.28, 0.3], hipRot: [-0.12, -1.55, -0.1], spine: [-0.26, -0.4, -0.14], head: [-0.05, 1.55, 0],
      handL: [0.06, 1.06, 0.8], elbowL: [1, 0, 0], fingerL: [-0.6, 0, 0.8], handR: [-0.42, 0.82, 0.36], footL: [0.16, FLOOR, 0.64],
      footLRot: [-0.4, 0], footR: [-0.14, FLOOR, -0.14], footRRot: [-1.3, 0.3] }),
    follow: P({ spin: [-0.25], hip: [0, -0.28, 0.2], hipRot: [0.2, -0.3, 0], spine: [0.05, -0.2, 0], head: [-0.25, 0.5, 0],
      handL: [0.1, 0.96, 0.46], fingerL: [-0.5, 0, 0.85], handR: [-0.4, 0.8, 0], footL: [0.15, FLOOR, 0.4], footR: [-0.12, FLOOR, -0.04],
      footRRot: [-0.6, 0.2] }),
  }),
  special: curtain,
  // The dog reaches out and puts its nose to a chest. There it stays.
  ultOpener: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.3, -0.14], hipRot: [0.3, 0.5, 0], spine: [0.22, 0, 0], head: [-0.3, -0.5, 0.2], handR: [-0.34, 0.52, 0.2],
      elbowR: [-1, 0, -0.6], handL: [0.3, 1.0, -0.2] }),
    strike: P({ hip: [0, -0.03, 0.24], hipRot: [0.3, 0.95, 0], spine: [0.1, 0.26, 0], head: [-0.42, -1.05, -0.12], handR: [-0.06, 0.88, 0.9],
      elbowR: [-1, -0.6, 0], handL: [0.16, 0.66, -0.26], elbowL: [1, 0, -0.6], footR: [-0.1, 0.17, 0.46], footRRot: [0.1, 0.8],
      footL: [0.12, 0.19, 0.0], footLRot: [0.7, 0.9] }),
    follow: P({ hip: [0, -0.03, 0.24], hipRot: [0.3, 0.95, 0], spine: [0.1, 0.26, 0], head: [-0.36, -1.05, -0.34], handR: [-0.06, 0.88, 0.9],
      elbowR: [-1, -0.6, 0], handL: [0.16, 0.66, -0.26], elbowL: [1, 0, -0.6], footR: [-0.1, 0.17, 0.46], footRRot: [0.1, 0.8],
      footL: [0.12, 0.19, 0.0], footLRot: [0.7, 0.9] }),
  }),
};
