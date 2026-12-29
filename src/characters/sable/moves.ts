/** Sable's strings: one step, one thrust, and the umbrella is still where it should be. Few shapes, long held. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic } from '../../core/math';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import { releaseTick, strikeKeys } from '../style';
import type { FighterStyle } from '../style';
import { BIG_MOVES } from './bigMoves';
import { both, hold, lean, SABLE_STANCE as S, sablePose as P, LOOSE } from './stance';

/** The feet of a lunge: the front one far out, the back one at `back` with its heel up. */
const step = (front: number, back: number, heel = 0): Parameters<typeof P>[0] => ({ footR: [-0.08, 0.085, front], footRRot: [0.05, 0],
  footL: [0.09, 0.085 + heel * 0.07, back], footLRot: [1.25, heel] });

export const SABLE_MOVES: FighterStyle['moves'] = {
  // From the elbow: the tip cocked up by the ribs, levelled at the chest behind a short upright step, and snapped back.
  light1: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.04, -0.06], ...hold([-0.2, 1.05, 0.2], [0, 0.65, 0.76]) }),
    strike: P({ hip: [0, -0.13, 0.82], ...lean(0.14, 1.35), ...step(1.16, 0.4, 0.5), ...hold([-0.08, 1.22, 1.36], [0, 0.05, 1]),
      elbowR: [-0.5, -1, -0.2] }),
    through: P({ hip: [0, -0.11, 0.68], ...lean(0.1, 1.25), ...step(1.14, 0.34, 0.4), ...hold([-0.12, 1.2, 0.92], [0, 0.04, 1]),
      elbowR: [-0.5, -1, -0.2] }),
    follow: P({ hip: [0, -0.09, 0.4], ...step(0.74, 0.0, 0.3), ...hold([-0.11, 1.12, 0.84], [0, -0.03, 1]) }),
  }),
  // The same line a step deeper: the elbow folded out and back, the hand by the collar, then the whole arm straight.
  light2: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.07, 0.08], ...lean(-0.04, 1.3), ...hold([-0.19, 1.47, 0.62], [0, -0.3, 0.95]), elbowR: [-1, 0.2, -0.6] }),
    strike: P({ hip: [0, -0.25, 0.66], ...lean(0.32, 1.35), ...step(1.14, 0.14, 0.5), ...hold([-0.07, 1.18, 1.48], [0, 0.02, 1]) }),
    follow: P({ hip: [0, -0.2, 0.52], ...lean(0.2, 1.3), ...step(1.0, 0.08, 0.4), ...hold([-0.1, 1.14, 1.2], [0, -0.04, 1]) }),
  }),
  // The third at the knees: long and low, the back leg straight.
  light3: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.3, 0.64], ...lean(0.24, 1.2), ...step(0.98, -0.06, 0.4), ...hold([-0.21, 1.02, 1.05], [0, -0.2, 0.98]), elbowR: [-0.6, -0.1, -1] }),
    strike: P({ hip: [0, -0.44, 0.58], ...lean(0.62, 1.35), ...step(1.14, -0.18), ...hold([-0.07, 0.8, 1.5], [0, -0.28, 0.96]),
      look: [0.08, 0, 0] }),
    follow: P({ hip: [0, -0.36, 0.48], ...lean(0.45, 1.3), ...step(1.0, -0.14), ...hold([-0.09, 0.82, 1.28], [0, -0.3, 0.95]) }),
  }),
  // One step in, and the arm shoots out with the canopy opening at the end of it, at the height of a face.
  light4: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.18, 0.5], ...lean(-0.02, 0.95), ...hold([-0.12, 0.9, 1.34], [0, 0.78, 0.62]), elbowR: [-1, -0.6, -0.3],
      footR: [-0.08, 0.14, 0.84], footRRot: [0.1, 0.2] }),
    strike: P({ hip: [0, -0.13, 0.72], ...lean(0.2, 1.45), ...step(1.1, 0.24, 0.6), ...hold([-0.06, 1.42, 1.34], [0, 0.02, 1]) }),
    follow: P({ hip: [0, -0.11, 0.6], ...lean(0.12, 1.4), ...step(1.0, 0.18, 0.3), ...hold([-0.08, 1.38, 1.14], [0, 0.02, 1]) }),
  }),
  // One step in and up through the face of whoever stands there, then drawn back over the feet and stretched on the
  // toes: a post nobody in the air passes.
  heavy1: (def) => {
    const toes = { footR: [-0.07, 0.195, 0.62], footRRot: [0.12, 0.95], footL: [0.08, 0.195, 0.34], footLRot: [1.1, 0.95] };
    return strikeKeys(def, S, {
      wind: P({ hip: [0, -0.26, 0.2], ...lean(0.16, 0.8), ...hold([-0.14, 0.94, 0.7], [0, 1, 0.06]), elbowR: [-0.8, -0.6, -0.5],
        footR: [-0.08, 0.14, 0.7], footRRot: [0.1, 0.2] }),
      strike: P({ hip: [0, -0.1, 0.72], ...lean(0.16, 1.3), ...step(1.06, 0.26, 0.6), ...hold([-0.08, 1.44, 1.32], [0, 0.44, 0.9]),
        handL: [0.17, 0.86, 0.3], fingerL: [0.1, -1, -0.15], curlL: [0.2, 0.1, 0.2], look: [-0.12, 0, 0] }),
      through: P({ hip: [0, 0.075, 0.48], ...lean(-0.07, 0.9), ...toes, ...hold([-0.13, 1.85, 0.8], [0, 1, 0.05]), elbowR: [-1, 0, -0.3],
        handL: [0.18, 0.87, 0.24], fingerL: [0.1, -1, -0.2], curlL: [0.2, 0.1, 0.2], look: [-0.28, 0, 0] }),
      follow: P({ hip: [0, -0.06, 0.32], ...hold([-0.17, 1.5, 0.8], [0, 0.95, 0.3]), footR: [-0.08, 0.085, 0.5], footL: [0.1, 0.085, 0.08] }),
    });
  },
  // From above the shoulder down to the hip, short.
  heavy2: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.04, 0.04], ...lean(-0.12, 0.85), ...hold([-0.14, 1.48, 0.66], [0, 0.66, -0.75]), elbowR: [-1, 0.1, 0],
      handL: [0.2, 1.2, 0.3], elbowL: [1, -0.6, 0], fingerL: [0, 0.2, 1] }),
    via: P({ hip: [0, -0.06, 0.26], ...lean(0.05, 1.1), ...hold([-0.14, 1.75, 0.86], [0, 0.95, 0.3]), elbowR: [-1, 0, -0.2] }),
    strike: P({ hip: [0, -0.22, 0.66], ...lean(0.38, 1.4), ...step(1.12, 0.18, 0.4), ...hold([-0.07, 1.12, 1.42], [0, -0.42, 0.91]),
      handL: [0.2, 1.0, -0.05], elbowL: [1, -0.3, -0.6], fingerL: [0, -0.6, -0.8] }),
    through: P({ hip: [0, -0.32, 0.62], ...lean(0.44, 1.35), ...step(1.12, 0.18, 0.4), ...hold([-0.13, 0.86, 1.14], [0, -0.66, 0.75]),
      handL: [0.22, 0.95, -0.15], elbowL: [1, -0.3, -0.6], fingerL: [0, -0.6, -0.8] }),
    follow: P({ hip: [0, -0.24, 0.46], ...lean(0.25, 1.2), ...step(0.94, 0.06, 0.3), ...hold([-0.22, 0.86, 0.8], [0, -0.78, 0.62]) }),
  }),
  // Both hands, from low behind the knee up under the chin, and heaved on.
  heavy3: (def) => {
    const wide = { footR: [-0.12, 0.085, 1.24], footRRot: [0, 0], footL: [0.15, 0.085, 0.3], footLRot: [0.9, 0.3] };
    return strikeKeys(def, S, {
      wind: P({ hip: [0, -0.46, -0.02], ...lean(0.5, 0.25), ...both([-0.2, 0.7, 0.26], [0, -0.2, 0.98]), elbowR: [-1, 0, -0.6],
        footR: [-0.12, 0.085, 0.42], footL: [0.16, 0.085, -0.22], footLRot: [1.1, 0], look: [0.1, 0, 0] }),
      via: P({ hip: [0, -0.42, 0.6], ...lean(0.45, 0.75), ...wide, ...both([-0.12, 0.72, 1.08], [0, 0.05, 1]) }),
      strike: P({ hip: [0, -0.26, 0.92], ...lean(0.28, 0.95), ...wide, ...both([-0.05, 1.22, 1.52], [0, 0.62, 0.78]), look: [-0.1, 0, 0] }),
      through: P({ hip: [0, -0.08, 0.84], ...lean(-0.08, 0.75), ...wide, ...both([-0.06, 1.68, 1.22], [0, 0.94, 0.34]), look: [-0.4, 0, 0] }),
      follow: P({ hip: [0, -0.06, 0.56], ...lean(-0.1, 0.7), footR: [-0.1, 0.085, 0.92], footL: [0.13, 0.085, 0.14],
        ...both([-0.09, 1.76, 0.86], [0, 0.97, 0.22]), look: [-0.3, 0, 0] }),
    });
  },
  ...BIG_MOVES,
};

/** A tick-by-tick path that is not a swing: each key is reached at its own pace. */
export const path = (...keys: readonly (readonly [number, Float32Array, ((x: number) => number)?])[]): Key[] =>
  keys.map(([t, p, ease]) => key(t, p, ease));

/**
 * The tip set on the floor behind, drawn past the feet in one slow stroke and lifted in front as the wave leaves. The
 * stroke is its own path and no snap, so these keys are written out rather than built as a blow's.
 */
SABLE_MOVES.special = (def) => {
  const behind = P({ hip: [0, -0.1, -0.06], ...lean(0.06, 1.2), ...hold([-0.36, 0.93, -0.3], [0, -0.72, -0.69]), elbowR: [-0.7, 0, -1],
    ...LOOSE, look: [0.05, 0, 0] });
  const beside = P({ hip: [0, -0.14, 0.04], ...lean(0.1, 1.15), ...hold([-0.38, 0.99, 0.08], [0, -1, -0.02]), elbowR: [-1, -0.2, -0.6], ...LOOSE });
  const ahead = P({ hip: [0, -0.24, 0.24], ...lean(0.24, 1.2), ...step(0.62, -0.18), ...hold([-0.3, 0.88, 0.52], [0, -0.86, 0.5]), ...LOOSE });
  const lifted = P({ hip: [0, -0.32, 0.42], ...lean(0.34, 1.25), ...step(0.86, -0.12, 0.3), ...hold([-0.14, 0.78, 1.06], [0, -0.46, 0.89]),
    ...LOOSE });
  const after = P({ hip: [0, -0.2, 0.34], ...lean(0.16, 1.2), ...step(0.76, -0.1, 0.2), ...hold([-0.12, 1.12, 1.0], [0, 0.14, 0.99]), ...LOOSE });
  const end = def.startup + def.active + def.recovery;
  const release = releaseTick(def);
  return path([0, behind], [release * 0.45, behind, easeOutCubic], [release * 0.7, behind], [release, beside, easeInOutCubic],
    [(release + def.startup) / 2, ahead, easeInCubic], [def.startup, lifted, (x) => x], [def.startup + def.active + 3, after, easeOutCubic],
    [end - 7, after], [end, S, easeOutBack]);
};
