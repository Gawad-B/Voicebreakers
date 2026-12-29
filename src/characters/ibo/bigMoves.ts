/** Ibo's whole weight: the shove, the fall of both fists, the blows out of the air and the run, and the root. */
import { easeInOutCubic } from '../../core/math';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { strikeKeys } from '../style';
import { FIST_L, FIST_R, heels, IBO_STANCE as R, iboPose as P, PALM_L, PALM_R } from './stance';

/** Knees low and apart, or the apron swells into a bag over them. */
const ALOFT = P({ footL: [0.34, 0.28, 0.1], footR: [-0.34, 0.22, -0.12], footLRot: [0.4, 0.5], footRRot: [-0.4, 0.6] });
const AIR = (spec: Parameters<typeof P>[0]): Float32Array => P(spec, ALOFT);

/** Fists laid into one another. */
const CLASP = { fingerL: [-1, 0.1, 0.3], thumbL: [0, 0, -1], curlL: [0.95, 0.9, -1], fingerR: [1, 0.1, 0.3], thumbR: [0, 0, -1], curlR: [0.95, 0.9, -1] };

/** Aimed past the arm's length: the wrist stops at (-0.18, 0.28, 0.73), fingertips on the floor, while the root is out. */
const ROOTED: readonly [number, number, number] = [-0.18, 0.13, 0.76];

/** Down on the right knee with the arm in the floor, the eyes on the foe. */
const planted = P({ ...FIST_R, hip: [-0.02, -0.5, 0.02], hipRot: [0.3, 0.24, 0], spine: [0.76, 0.2, 0.05], head: [-1.05, -0.4, 0],
  handR: ROOTED, elbowR: [-1, 0.2, -0.2], fingerR: [0, -1, 0.15], thumbR: [1, 0, 0],
  handL: [0.5, 0.66, 0.34], elbowL: [1, 0.2, -0.4], fingerL: [-0.3, -0.7, 0.6], curlL: [0.3, 0.2, 0.2],
  footL: [0.42, 0.1, 0.64], footR: [-0.24, 0.25, -0.2], footLRot: [0.3, 0], footRRot: [-0.2, 1.2], kneeR: [-0.2, -1, 0.7] });
/** Leaning back against the root with all of him, the arm pulled straight. */
const haul = P({ hip: [0.02, -0.5, -0.02], hipRot: [0.06, 0.36, -0.08], spine: [0.4, 0.45, -0.12], head: [-0.75, -0.75, 0],
  elbowR: [-1, 0, 0.2], handL: [0.7, 0.85, -0.1], elbowL: [1, 0, -0.8] }, planted);
const freed = P({ hip: [0, -0.28, -0.1], hipRot: [0.2, 0.1, 0], spine: [0.24, 0.1, 0], head: [-0.25, -0.15, 0], handR: [-0.46, 0.82, 0.42],
  elbowR: [-1, 0, -0.5], fingerR: [0, -0.6, 0.8], handL: [0.52, 0.9, 0.3], footL: [0.36, 0.1, 0.34], footR: [-0.3, 0.2, -0.2], footRRot: [-0.4, 0.55], kneeR: [0, 0, 0] }, planted);

export const BIG_MOVES: FighterStyle['moves'] = {
  // Both palms and the belly together: a shove that sends them across the court.
  smash: (def) => strikeKeys(def, R, {
    wind: P({ ...PALM_L, ...PALM_R, hip: [0, -0.2, -0.3], hipRot: [0.24, 0, 0], spine: [0.3, 0, 0], head: [-0.45, 0, 0],
      handL: [0.56, 1.1, -0.04], elbowL: [1, -0.2, -1], handR: [-0.56, 1.1, -0.04], elbowR: [-1, -0.2, -1],
      footL: [0.34, 0.1, 0.12], footR: [-0.34, 0.1, -0.2] }),
    strike: P({ ...PALM_L, ...PALM_R, hip: [0, -0.18, 0.36], hipRot: [0.06, 0, 0], spine: [-0.12, 0, 0], head: [-0.1, 0, 0],
      handL: [0.24, 1.22, 1.14], elbowL: [1, -0.5, 0], handR: [-0.24, 1.22, 1.14], elbowR: [-1, -0.5, 0],
      footL: [0.32, 0.1, 0.62], footR: [-0.34, 0.1, -0.22] }),
    through: P({ ...PALM_L, ...PALM_R, hip: [0, -0.22, 0.44], hipRot: [0.1, 0, 0], spine: [-0.08, 0, 0], head: [-0.15, 0, 0],
      handL: [0.3, 1.22, 1.22], elbowL: [1, -0.5, 0], handR: [-0.3, 1.22, 1.22], elbowR: [-1, -0.5, 0],
      footL: [0.32, 0.1, 0.62], footR: [-0.34, 0.1, -0.22] }),
    follow: P({ ...PALM_L, ...PALM_R, hip: [0, -0.24, 0.3], hipRot: [0.18, 0, 0], spine: [0.14, 0, 0], head: [-0.25, 0, 0],
      handL: [0.46, 1.08, 0.82], elbowL: [1, -0.5, -0.2], handR: [-0.46, 1.08, 0.82], elbowR: [-1, -0.5, -0.2],
      footL: [0.32, 0.1, 0.58], footR: [-0.34, 0.1, -0.2] }),
  }),
  // Both fists clasped over the head and brought down.
  hammer: (def) => strikeKeys(def, R, {
    wind: P({ ...CLASP, hip: [0, -0.04, -0.12], hipRot: [-0.14, 0, 0], spine: [-0.34, 0, 0], head: [0.15, 0, 0],
      handL: [0.11, 2.18, -0.14], elbowL: [1, 0, 0.1], handR: [-0.11, 2.18, -0.14], elbowR: [-1, 0, 0.1] }),
    via: P({ ...CLASP, hip: [0, -0.02, 0.06], hipRot: [-0.02, 0, 0], spine: [-0.1, 0, 0], head: [-0.1, 0, 0],
      handL: [0.11, 2.2, 0.42], elbowL: [1, 0.3, 0], handR: [-0.11, 2.2, 0.42], elbowR: [-1, 0.3, 0] }),
    strike: P({ ...CLASP, hip: [0, -0.22, 0.22], hipRot: [0.24, 0, 0], spine: [0.26, 0, 0], head: [-0.4, 0, 0],
      handL: [0.11, 1.34, 0.96], elbowL: [1, 0, 0], handR: [-0.11, 1.34, 0.96], elbowR: [-1, 0, 0],
      footL: [0.34, 0.1, 0.22], footR: [-0.34, 0.1, -0.12] }),
    through: P({ ...CLASP, hip: [0, -0.3, 0.14], hipRot: [0.36, 0, 0], spine: [0.6, 0, 0], head: [-0.75, 0, 0],
      handL: [0.11, 0.62, 0.84], elbowL: [1, 0.2, 0], handR: [-0.11, 0.62, 0.84], elbowR: [-1, 0.2, 0],
      footL: [0.34, 0.1, 0.22], footR: [-0.34, 0.1, -0.12] }),
    follow: P({ ...CLASP, hip: [0, -0.33, 0.1], hipRot: [0.38, 0, 0], spine: [0.64, 0, 0], head: [-0.7, 0, 0],
      handL: [0.11, 0.54, 0.76], elbowL: [1, 0.2, 0], handR: [-0.11, 0.54, 0.76], elbowR: [-1, 0.2, 0],
      footL: [0.34, 0.1, 0.22], footR: [-0.34, 0.1, -0.12] }),
  }),
  // A falling slap of the right palm.
  air1: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ ...PALM_R, hipRot: [-0.1, -0.35, 0], spine: [-0.1, -0.45, 0.1], head: [0, 0.75, 0], handR: [-0.66, 1.84, -0.08],
      elbowR: [-1, 0, -0.3], handL: [0.56, 1.35, 0.45], elbowL: [1, -0.5, 0] }),
    strike: AIR({ hip: [0, 0, 0.12], hipRot: [0.28, 0.35, 0], spine: [0.28, 0.3, -0.08], head: [-0.3, -0.6, 0],
      handR: [-0.1, 1.16, 0.94], elbowR: [-1, 0.3, 0], fingerR: [0.2, -0.15, 1], thumbR: [1, 0, 0], curlR: [0.08, 0.05, 0.1],
      handL: [0.68, 1.55, 0.05], elbowL: [1, -0.3, -0.5] }),
    follow: AIR({ hip: [0, 0, 0.08], hipRot: [0.34, 0.5, 0], spine: [0.34, 0.4, -0.1], head: [-0.3, -0.85, 0],
      handR: [0.18, 0.84, 0.66], elbowR: [-1, 0.2, 0.2], fingerR: [0.5, -0.8, 0.4], thumbR: [0, 0, 1], curlR: [0.15, 0.1, 0.2],
      handL: [0.66, 1.72, 0.06], elbowL: [1, -0.2, -0.5] }),
  }),
  // The left forearm chops down.
  air2: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ ...FIST_L, hipRot: [-0.14, 0.4, 0], spine: [-0.18, 0.4, -0.1], head: [0.05, -0.75, 0], handL: [0.62, 1.95, -0.05],
      elbowL: [1, 0.2, 0], handR: [-0.62, 1.4, 0.4], elbowR: [-1, -0.4, 0] }),
    strike: AIR({ ...FIST_L, hip: [0, 0, 0.14], hipRot: [0.34, -0.25, 0], spine: [0.32, -0.3, 0.1], head: [-0.4, 0.5, 0],
      handL: [-0.14, 1.08, 0.9], elbowL: [1, 0.2, 0.2], handR: [-0.68, 1.56, 0], elbowR: [-1, -0.2, -0.5] }),
    follow: AIR({ ...FIST_L, hip: [0, 0, 0.1], hipRot: [0.44, -0.4, 0], spine: [0.4, -0.4, 0.14], head: [-0.45, 0.75, 0],
      handL: [-0.18, 0.76, 0.62], elbowL: [1, 0.2, 0.2], handR: [-0.66, 1.62, -0.02], elbowR: [-1, -0.2, -0.5] }),
  }),
  // Belly first, arms and legs spread, both forearms down.
  slam: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hip: [0, 0.08, -0.08], hipRot: [-0.3, 0, 0], spine: [-0.3, 0, 0], head: [0.1, 0, 0],
      handL: [0.72, 1.8, 0.02], elbowL: [1, -0.2, -0.2], handR: [-0.72, 1.8, 0.02], elbowR: [-1, -0.2, -0.2],
      footL: [0.3, 0.36, -0.1], footR: [-0.3, 0.36, -0.1] }),
    strike: AIR({ hip: [0, 0.02, 0.08], hipRot: [0.95, 0, 0], spine: [-0.15, 0, 0], head: [-0.95, 0, 0],
      handL: [0.66, 0.96, 0.86], elbowL: [1, 0.5, 0], fingerL: [0, -0.6, 0.8], thumbL: [-1, 0, 0], curlL: [0.2, 0.1, 0.2],
      handR: [-0.66, 0.96, 0.86], elbowR: [-1, 0.5, 0], fingerR: [0, -0.6, 0.8], thumbR: [1, 0, 0], curlR: [0.2, 0.1, 0.2],
      footL: [0.56, 0.62, -0.52], footR: [-0.56, 0.62, -0.52], footLRot: [0.6, 1.1], footRRot: [-0.6, 1.1] }),
    through: AIR({ hip: [0, -0.02, 0.08], hipRot: [1.08, 0, 0], spine: [-0.2, 0, 0], head: [-1.0, 0, 0],
      handL: [0.7, 0.72, 0.82], elbowL: [1, 0.5, 0], fingerL: [0, -0.8, 0.5], thumbL: [-1, 0, 0],
      handR: [-0.7, 0.72, 0.82], elbowR: [-1, 0.5, 0], fingerR: [0, -0.8, 0.5], thumbR: [1, 0, 0],
      footL: [0.58, 0.7, -0.5], footR: [-0.58, 0.7, -0.5], footLRot: [0.6, 1.1], footRRot: [-0.6, 1.1] }),
    follow: AIR({ hip: [0, -0.08, 0.04], hipRot: [0.6, 0, 0], spine: [0.1, 0, 0], head: [-0.55, 0, 0],
      handL: [0.66, 0.8, 0.6], elbowL: [1, 0, -0.3], handR: [-0.66, 0.8, 0.6], elbowR: [-1, 0, -0.3],
      footL: [0.44, 0.3, -0.1], footR: [-0.44, 0.3, -0.1] }),
  }),
  // The run ends shoulder first, as at a barn door that sticks.
  dash: (def) => heels(strikeKeys(def, R, {
    wind: P({ ...FIST_R, hip: [0, -0.2, -0.18], hipRot: [0.2, -0.15, 0], spine: [0.24, -0.2, 0], head: [-0.35, 0.25, 0],
      handR: [-0.55, 1.05, 0.1], elbowR: [-1, -0.3, -0.5], handL: [0.55, 1.0, 0.35] }),
    strike: P({ ...FIST_R, hip: [0, -0.22, 0.38], hipRot: [0.34, 0.55, 0], spine: [0.28, 0.3, 0.12], head: [-0.45, -0.75, 0],
      handR: [0.1, 1.12, 1.06], elbowR: [-0.6, -1, 0.4], handL: [0.6, 1.15, -0.2], elbowL: [1, 0, -0.6],
      footL: [0.34, 0.18, -0.3], footR: [-0.18, 0.1, 0.66], footLRot: [0.6, 0.4], footRRot: [-0.1, 0] }),
    through: P({ ...FIST_R, hip: [0, -0.24, 0.42], hipRot: [0.38, 0.65, 0], spine: [0.3, 0.34, 0.14], head: [-0.45, -0.85, 0],
      handR: [0.18, 1.1, 1.08], elbowR: [-0.6, -1, 0.4], handL: [0.66, 1.15, -0.1], elbowL: [1, 0, -0.6],
      footL: [0.34, 0.18, -0.28], footR: [-0.18, 0.1, 0.66], footLRot: [0.6, 0.4], footRRot: [-0.1, 0] }),
    follow: P({ hip: [0, -0.24, 0.26], hipRot: [0.24, 0.4, 0], spine: [0.24, 0.25, 0], head: [-0.25, -0.55, 0],
      handR: [-0.25, 0.95, 0.6], handL: [0.72, 1.14, 0.08], elbowL: [1, -0.2, -0.6], footL: [0.32, 0.1, -0.1], footR: [-0.24, 0.1, 0.45] }),
  })),
  // A clothesline of the left forearm at a run, swept out and past.
  dashHeavy: (def) => heels(strikeKeys(def, R, {
    wind: P({ ...FIST_L, hip: [0, -0.2, -0.16], hipRot: [0.16, -0.45, 0], spine: [0.2, -0.55, 0], head: [-0.3, 0.85, 0],
      handL: [-0.22, 1.3, 0.4], elbowL: [1, -0.3, 0.5], handR: [-0.62, 1.1, -0.1], elbowR: [-1, 0, -0.6] }),
    via: P({ ...FIST_L, hip: [0, -0.17, 0.14], hipRot: [0.18, -0.2, 0], spine: [0.2, -0.2, -0.08], head: [-0.35, 0.35, 0],
      handL: [0.1, 1.42, 0.9], elbowL: [1, -0.2, 0], handR: [-0.66, 1.05, 0], elbowR: [-1, 0, -0.6] }),
    strike: P({ ...FIST_L, hip: [0.02, -0.18, 0.4], hipRot: [0.24, 0.05, 0], spine: [0.22, 0.1, -0.14], head: [-0.4, -0.15, 0],
      handL: [0.66, 1.46, 0.92], elbowL: [0.3, -1, 0], handR: [-0.68, 1.0, -0.05], elbowR: [-1, 0, -0.6],
      footL: [0.34, 0.1, 0.62], footR: [-0.28, 0.19, -0.28], footRRot: [-0.4, 0.5] }),
    through: P({ ...FIST_L, hip: [0.04, -0.2, 0.46], hipRot: [0.24, 0.35, 0], spine: [0.22, 0.35, -0.16], head: [-0.4, -0.6, 0],
      handL: [1.02, 1.42, 0.46], elbowL: [0.3, -1, 0], handR: [-0.6, 1.0, 0.2], elbowR: [-1, 0, -0.4],
      footL: [0.34, 0.1, 0.62], footR: [-0.28, 0.19, -0.25], footRRot: [-0.4, 0.5] }),
    follow: P({ hip: [0.04, -0.24, 0.3], hipRot: [0.22, 0.4, 0], spine: [0.24, 0.4, -0.08], head: [-0.25, -0.65, 0],
      handL: [0.76, 1.18, 0.12], elbowL: [0.8, -0.4, -0.5], handR: [-0.45, 0.95, 0.45], footL: [0.32, 0.1, 0.48], footR: [-0.28, 0.1, -0.12] }),
  })),
  // Long Root: the arm is driven into the floor and stays there while he hauls; from tick 24 any pose can be stood up from.
  special: (def) => {
    const keys = strikeKeys(def, R, {
      wind: P({ ...FIST_R, hip: [-0.05, -0.14, -0.08], hipRot: [-0.05, -0.3, 0], spine: [-0.18, -0.35, 0.1], head: [-0.05, 0.6, 0],
        handR: [-0.56, 1.96, 0.02], elbowR: [-1, 0, 0], handL: [0.48, 1.15, 0.55], elbowL: [1, -0.6, 0], footL: [0.34, 0.1, 0.26] }),
      via: P({ ...FIST_R, hip: [-0.04, -0.16, 0.04], hipRot: [0.08, -0.05, 0], spine: [0.1, -0.05, 0], head: [-0.4, 0, 0],
        handR: [-0.42, 1.45, 0.82], elbowR: [-1, 0.2, 0], handL: [0.6, 1.0, 0.2], footL: [0.38, 0.1, 0.5] }),
      strike: planted,
      follow: planted,
    });
    const end = def.startup + def.active + def.recovery;
    return heels([
      ...keys.filter((k) => k.t <= def.startup + def.active),
      key(24, planted), key(38, haul, easeInOutCubic), key(end - 16, haul), key(end - 8, freed), key(end, R),
    ]);
  },
};
