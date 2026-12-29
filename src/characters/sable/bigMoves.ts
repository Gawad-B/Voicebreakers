/** Sable's heaviest blows, those in the air, the two out of a run and the touch that begins the ultimate. */
import { strikeKeys } from '../style';
import type { FighterStyle } from '../style';
import { both, hold, lean, LOOSE, LOW, SABLE_STANCE as S, sablePose as P } from './stance';

const TAU = Math.PI * 2;

/** Off the floor: legs together and a little drawn up, the umbrella before the hip. */
const ALOFT = P({ ...lean(0.08, 1.05), ...hold([-0.24, 1.05, 0.38], [0, -0.5, 0.87]), footR: [-0.08, 0.34, 0.14], footRRot: [0.1, 0.7],
  footL: [0.08, 0.26, -0.1], footLRot: [1.0, 0.8] });
const AIR = (spec: Parameters<typeof P>[0]): Float32Array => P(spec, ALOFT);

export const BIG_MOVES: FighterStyle['moves'] = {
  // Both hands on the handle at the hip, the body slanted far behind it: the back leg and the shaft are one line.
  smash: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.18, -0.2], ...lean(-0.16, 1.3), ...both([-0.3, 0.9, -0.24], [0, 0.38, 0.92]), elbowR: [-0.5, 0, -1],
      footR: [-0.09, 0.085, 0.26], footL: [0.12, 0.085, -0.34] }),
    strike: P({ hip: [0, -0.4, 1.08], ...lean(0.74, 0.7), footR: [-0.13, 0.085, 1.56], footRRot: [0, 0], footL: [0.12, 0.12, 0.34],
      footLRot: [0.4, 0.6], ...both([-0.17, 0.76, 1.54], [0, 0.42, 0.91]), elbowR: [-1, -0.2, -1], look: [-0.05, 0, 0] }),
    follow: P({ hip: [0, -0.38, 0.98], ...lean(0.66, 0.75), footR: [-0.13, 0.085, 1.46], footL: [0.12, 0.11, 0.3], footLRot: [0.4, 0.4],
      ...both([-0.18, 0.78, 1.42], [0, 0.36, 0.93]), elbowR: [-1, -0.2, -1] }),
  }),
  // Lifted high with the tip hanging, and driven down like a pile to the floor.
  hammer: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, 0.03, -0.04], ...lean(-0.12, 0.35), ...both([-0.09, 1.72, 0.38], [0, -0.98, 0.2]), elbowR: [-1, 0, -0.2],
      footR: [-0.14, 0.15, 0.2], footRRot: [0, 0.7], footL: [0.14, 0.15, -0.12], footLRot: [0.5, 0.7], look: [-0.15, 0, 0] }),
    strike: P({ hip: [0, -0.2, 0.82], ...lean(0.46, 0.5), footR: [-0.15, 0.085, 1.14], footL: [0.15, 0.085, 0.28], footLRot: [0.6, 0.2],
      ...both([-0.07, 1.34, 1.46], [0, -0.45, 0.89]), elbowR: [-1, -0.2, 0], look: [0.15, 0, 0] }),
    through: P({ hip: [0, -0.46, 0.66], ...lean(0.64, 0.45), footR: [-0.18, 0.085, 1.1], footL: [0.18, 0.085, 0.24], footLRot: [0.8, 0.2],
      ...both([-0.09, 1.03, 1.34], [0, -0.99, 0.12]), elbowR: [-1, -0.2, 0], look: [0.3, 0, 0] }),
    follow: P({ hip: [0, -0.42, 0.58], ...lean(0.58, 0.45), footR: [-0.17, 0.085, 1.04], footL: [0.17, 0.085, 0.2], footLRot: [0.8, 0.2],
      ...both([-0.1, 1.04, 1.22], [0, -0.99, 0.14]), look: [0.2, 0, 0] }),
  }),
  // A thrust with the legs hanging behind it.
  air1: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ ...lean(-0.05, 1.3), ...hold([-0.3, 1.64, 0.0], [0, -0.55, 0.83]), elbowR: [-1, 0.2, -0.6] }),
    strike: AIR({ hip: [0, 0, 0.32], ...lean(0.36, 1.35), ...hold([-0.07, 1.14, 1.12], [0, -0.14, 0.99]), footR: [-0.07, 0.3, -0.04],
      footRRot: [0.2, 1.0], footL: [0.07, 0.36, -0.24], footLRot: [0.8, 1.1] }),
    follow: AIR({ hip: [0, 0, 0.14], ...lean(0.2, 1.3), ...hold([-0.12, 1.14, 0.8], [0, -0.14, 0.99]) }),
  }),
  // The back of the hand leading: from across the far shoulder outward, chest open, the tip rising.
  air2: (def) => strikeKeys(def, ALOFT, {
    wind: AIR({ hip: [0, 0, 0.14], ...lean(0.05, -0.35), ...hold([0.05, 1.22, 0.84], [0.1, 0.5, -0.86]), elbowR: [-0.3, -0.4, 1],
      handL: [0.3, 1.0, -0.1], elbowL: [1, 0, -0.5], fingerL: [0, -1, 0] }),
    via: AIR({ ...lean(0, 0.25), ...hold([-0.1, 1.66, 0.68], [0, 0.98, 0.2]), elbowR: [-1, -0.3, 0] }),
    strike: AIR({ hip: [0, 0.02, 0.54], ...lean(0.12, 0.7), ...hold([-0.14, 1.48, 1.3], [0, 0.34, 0.94]), elbowR: [-1, -0.2, -0.2],
      handL: [0.34, 1.1, -0.02], elbowL: [0.6, -1, 0], fingerL: [0.2, -0.3, -1], curlL: [0.2, 0.1, 0.2],
      footR: [-0.1, 0.5, 0.7], footRRot: [0.1, 0.5], footL: [0.12, 0.2, 0.14], footLRot: [0.8, 1.0] }),
    through: AIR({ hip: [0, 0, 0.44], ...lean(0.06, 1.0), ...hold([-0.3, 1.52, 1.1], [-0.4, 0.4, 0.82]), elbowR: [-0.6, -1, -0.2],
      handL: [0.34, 1.1, -0.06], fingerL: [0.2, -0.3, -1] }),
    follow: AIR({ hip: [0, 0, 0.2], ...lean(0, 1.0), ...hold([-0.42, 1.2, 0.6], [-0.1, -0.2, 0.97]) }),
  }),
  // One flat turn with the umbrella at its full length, the other arm straight out behind it.
  air3: (def) => {
    const flat = AIR({ hip: [0, 0, 0.48], hipRot: [0.04, 1.45, 0.16], spine: [0, 0.05, 0], ...hold([-0.06, 1.34, 1.2], [0, 0, 1]),
      elbowR: [-1, -0.3, 0], handL: [0.06, 1.34, -0.18], elbowL: [1, -0.4, 0], fingerL: [0, 0, -1], thumbL: [0, 1, 0],
      curlL: [0.1, 0.05, 0.15], footR: [-0.05, 0.3, 0.54], footRRot: [0.4, 1.0], footL: [0.06, 0.52, 0.22], footLRot: [1.3, 1.1],
      look: [0, 0, 0] });
    return strikeKeys(def, ALOFT, {
      wind: P({ spin: [-4.2], hip: [0, 0, 0], ...hold([-0.12, 1.34, 0.5], [0.2, 0.1, 0.97]), handL: [0.16, 1.25, 0.14],
        footR: [-0.05, 0.3, 0.06], footL: [0.06, 0.52, -0.26] }, flat),
      strike: P({ spin: [-TAU] }, flat),
      through: P({ spin: [-TAU - 0.12] }, flat),
      follow: AIR({ spin: [-TAU - 0.3], hip: [0, 0, 0.3], ...lean(0.05, 1.3), ...hold([-0.18, 1.3, 0.9], [-0.1, -0.1, 0.99]) }),
      rest: AIR({ spin: [-TAU] }),
    });
  },
  // Down on the point of it, both hands on the handle, the legs drawn up behind.
  slam: (def) => {
    const drawn = { footR: [-0.1, 0.62, -0.06], footRRot: [0.1, 0.9], footL: [0.11, 0.56, -0.24], footLRot: [0.6, 1.0],
      kneeR: [-0.15, 0, 1], kneeL: [0.15, 0, 1] };
    return strikeKeys(def, ALOFT, {
      wind: AIR({ hip: [0, 0.06, 0.16], ...lean(-0.12, 0.4), ...both([-0.1, 1.45, 0.9], [0, -0.9, 0.44]), elbowR: [-1, 0, -0.3], ...drawn }),
      strike: AIR({ hip: [0, 0.02, 0], ...lean(0.22, 0.35), ...both([-0.07, 0.96, 0.5], [0, -0.93, 0.37]), elbowR: [-1, -0.2, -0.4], ...drawn,
        look: [0.5, 0, 0] }),
      through: AIR({ ...lean(0.32, 0.35), ...both([-0.07, 0.88, 0.5], [0, -0.96, 0.28]), ...drawn, look: [0.55, 0, 0] }),
      follow: AIR({ ...lean(0.18, 0.6), ...both([-0.12, 1.0, 0.44], [0, -0.85, 0.53]) }),
    });
  },
  // Low and long: the free arm thrown straight out behind as the counterweight, the tip below the hand.
  dash: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.24, -0.02], ...lean(0.14, 1.35), ...hold([-0.32, 1.22, -0.14], [0, -0.05, 1]), elbowR: [-0.5, 0, -1],
      handL: [0.1, 1.3, 0.62], elbowL: [1, -0.4, 0], fingerL: [0, 0, 1], curlL: [0.15, 0.1, 0.2] }),
    strike: P({ hip: [0, -0.46, 0.74], ...lean(0.8, 1.42), footR: [-0.08, 0.085, 1.36], footRRot: [0, 0], footL: [0.1, 0.13, 0.02],
      footLRot: [1.2, 0.6], ...hold([-0.04, 0.98, 1.66], [0, -0.22, 0.975]), handL: [0.08, 1.24, 0.0], elbowL: [0, 1, 0],
      fingerL: [0, 0.2, -1], curlL: [0.15, 0.1, 0.2] }),
    follow: P({ hip: [0, -0.4, 0.66], ...lean(0.6, 1.38), footR: [-0.08, 0.085, 1.26], footL: [0.1, 0.11, 0.0], footLRot: [1.2, 0.4],
      ...hold([-0.22, 1.36, 0.52], [0, -0.36, 0.93]), elbowR: [-1, -0.6, -0.4], handL: [0.08, 1.1, 0.0], fingerL: [0, -0.2, -1] }),
  }),
  // The same lunge turned into a cut that rises from the floor behind to over the head.
  dashHeavy: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.34, -0.06], ...lean(0.42, 0.8), ...hold([-0.42, 0.9, -0.26], [0, -0.34, -0.94]), elbowR: [-0.6, 0.3, -1],
      handL: [0.2, 1.08, 0.34], elbowL: [1, -0.6, 0], fingerL: [0, 0, 1], footR: [-0.09, 0.085, 0.34], footL: [0.12, 0.085, -0.3],
      look: [0, 0, 0] }),
    via: P({ hip: [0, -0.4, 0.4], ...lean(0.45, 1.1), footR: [-0.08, 0.085, 0.9], footL: [0.11, 0.1, -0.1], footLRot: [1.2, 0.3],
      ...hold([-0.3, 0.76, 0.72], [0, -0.55, 0.83]) }),
    strike: P({ hip: [0, -0.28, 0.94], ...lean(0.42, 1.42), footR: [-0.08, 0.085, 1.48], footRRot: [0, 0], footL: [0.1, 0.13, 0.28],
      footLRot: [1.2, 0.6], ...hold([-0.05, 1.34, 1.7], [0, 0.7, 0.71]), handL: [0.12, 0.9, 0.28], elbowL: [1, 0, -0.5],
      fingerL: [0, -0.7, -0.7], look: [-0.1, 0, 0] }),
    through: P({ hip: [0, -0.06, 0.86], ...lean(-0.06, 1.3), footR: [-0.08, 0.085, 1.28], footL: [0.1, 0.185, 0.44], footLRot: [1.2, 0.8],
      ...hold([-0.14, 1.9, 1.3], [0, 0.97, 0.24]), elbowR: [-1, 0, -0.2], handL: [0.2, 0.9, 0.44], fingerL: [0, -1, -0.3], look: [-0.45, 0, 0] }),
    follow: P({ hip: [0, -0.1, 0.56], ...lean(-0.04, 1.2), footR: [-0.08, 0.085, 0.96], footL: [0.1, 0.11, 0.14], footLRot: [1.2, 0.4],
      ...hold([-0.2, 1.3, 0.72], [0, 0.8, 0.6]), elbowR: [-1, -0.4, -0.2], ...LOOSE }),
  }),
  // Walked up to them, umbrella hanging, and stood: upright, feet nearly together, the tip laid on a breastbone like a
  // finger. No lunge.
  ultOpener: (def) => {
    const together = { footR: [-0.07, 0.085, 1.0], footRRot: [0.12, 0], footL: [0.08, 0.085, 0.86], footLRot: [1.0, 0] };
    return strikeKeys(def, S, {
      wind: P({ hip: [0, -0.02, 0.36], ...lean(0, 1.0), ...hold([-0.38, 0.88, 0.52], LOW), elbowR: [-1, 0, -0.6],
        footR: [-0.07, 0.085, 0.56], footL: [0.08, 0.085, 0.2], footLRot: [1.0, 0] }),
      strike: P({ hip: [0, -0.02, 0.94], ...lean(0.03, 1.45), ...together, ...hold([-0.04, 1.37, 1.66], [0, -0.03, 1]), look: [0, 0, 0] }),
      follow: P({ hip: [0, -0.02, 0.93], ...lean(0, 1.45), ...together, ...hold([-0.04, 1.36, 1.62], [0, -0.03, 1]), look: [0, 0, 0] }),
    });
  },
};
