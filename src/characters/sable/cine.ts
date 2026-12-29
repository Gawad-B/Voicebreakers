/** The poses of Arashi: three fingers, the first drop, the walk through the hung rain, the one thrust, and under it. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { hold, lean, LOOSE, LOW, SABLE_STANCE as S, sablePose as P } from './stance';
import { loose } from './states';

/** The umbrella low at the side at the end of a straight arm, out of the way of everything. */
const CARRIED = { carry: LOW, arm: [-0.26, -1, 0] } as const;

// Three fingers up beside the face, the palm to the front, the thumb over the little one.
const sign = P({ hip: [0.02, -0.02, 0], ...lean(0, 0.15), ...CARRIED, handL: [0.24, 1.6, 0.26], elbowL: [0.7, -1, 0.1], fingerL: [0, 1, 0.02],
  thumbL: [-1, 0, 0], curlL: [0, 0, 1], little: [1, 0], footR: [-0.12, 0.085, 0.04], footL: [0.12, 0.085, -0.06], footLRot: [0.4, 0],
  look: [0.04, 0, -0.08] });
// The open hand held out, palm up, for the first drop.
const catching = P({ hip: [0, -0.05, 0.04], ...lean(0.08, -0.25), ...CARRIED, handL: [0.2, 1.16, 0.56], elbowL: [1, -0.8, -0.2], fingerL: [-0.1, 0.05, 1],
  thumbL: [1, 0, 0], curlL: [0, 0, 0], footR: [-0.12, 0.085, -0.08], footL: [0.12, 0.085, 0.2], footLRot: [0.2, 0], look: [0.32, 0.12, 0] });
// Shut, and brought up before the face.
const closed = P({ curlL: [1, 1, 1], look: [0, 0, 0] }, catching);
const held = P({ hip: [0, -0.02, 0.02], ...lean(0, -0.1), handL: [0.1, 1.54, 0.34], elbowL: [0.6, -1, 0], fingerL: [-0.1, 1, 0.1],
  thumbL: [0, 0, 1], look: [0.02, 0, 0] }, closed);

/** One step through rain that hangs in the air: where each foot is, and the free hand. */
const walking = (footL: readonly [number, number, number], footR: readonly [number, number, number], sink: number,
  hand: Parameters<typeof P>[0]): Float32Array => P({ hip: [0, -sink, 0.02], ...lean(0.03, (footR[2] - footL[2]) * 0.4), ...CARRIED,
  elbowL: [1, -0.7, -0.2], footL, footR, footLRot: [0.15, footL[1] > 0.1 ? 0.7 : 0], footRRot: [-0.15, footR[1] > 0.1 ? 0.7 : 0],
  look: [0, 0, 0], ...hand });

const DOWN = { handL: [0.3, 0.94, 0.06], fingerL: [0, -1, 0.1], thumbL: [0, 0, 1], curlL: [0.35, 0.3, 0.25] } as const;
// Two fingers, to lay one drop aside.
const TWO = { fingerL: [0, 0.55, 0.85], thumbL: [-1, 0, 0], curlL: [1, 0, 1], middle: [1, 0] } as const;
const first = walking([0.1, 0.085, 0.46], [-0.1, 0.13, -0.34], 0.14, DOWN);
const reaching = walking([0.1, 0.085, 0.1], [-0.09, 0.22, -0.1], 0.04, { ...TWO, handL: [0.1, 1.46, 0.52] });
const aside = walking([0.1, 0.085, -0.06], [-0.09, 0.27, 0.12], 0.02, { ...TWO, handL: [0.5, 1.44, 0.34], fingerL: [0.7, 0.45, 0.55] });
const last = walking([0.1, 0.13, -0.26], [-0.1, 0.085, 0.34], 0.09, DOWN);

// The long gather, lower than anything else they ever do.
const gathering = P({ hip: [0, -0.3, -0.12], ...lean(0.25, 1.2), ...hold([-0.3, 1.0, -0.22], [0, 0.06, 1]), elbowR: [-0.5, 0, -1], ...LOOSE,
  footR: [-0.1, 0.085, 0.44], footL: [0.11, 0.085, -0.46], footLRot: [1.3, 0], look: [0.05, 0, 0] });
const deepest = P({ hip: [0, -0.52, -0.12], ...lean(0.55, 1.35), ...hold([-0.32, 0.72, -0.34], [0, 0.08, 1]), handL: [0.12, 0.72, 0.34], elbowL: [1, 0.2, -0.3], fingerL: [0, -0.9, 0.4], thumbL: [-1, 0, 0.3], footR: [-0.1, 0.085, 0.52],
  footL: [0.12, 0.085, -0.6], look: [-0.05, 0, 0] }, gathering);
// The one thrust: straight as a ruler from the back heel to the point, rising.
const short = P({ hip: [0, -0.44, 0.6], ...lean(0.9, 1.45), ...hold([-0.04, 1.14, 1.42], [0, 0.52, 0.85]), elbowR: [-1, -0.4, 0],
  footR: [-0.08, 0.085, 1.16], footRRot: [0, 0], footL: [0.08, 0.13, -0.14], footLRot: [0.3, 0.6], handL: [0.06, 0.78, 0.14], elbowL: [1, 0.2, -0.3],
  fingerL: [0, -0.6, -0.8], curlL: [1, 1, 1], look: [-0.1, 0, 0] });
const thrust = P({ hip: [0, -0.45, 0.66], ...hold([-0.04, 1.18, 1.52], [0, 0.52, 0.85]) }, short);

// Under it, the back half turned, looking at the sky.
const sheltered = P({ hip: [0, -0.02, 0], hipRot: [-0.02, 2.25, 0], spine: [-0.04, 0.2, 0], ...hold([0.33, 1.17, -0.14], [-0.12, 1, 0.12]),
  elbowR: [0.6, -1, 0.3], ...LOOSE,
  footR: [0.08, 0.085, 0.07], footRRot: [1.95, 0], footL: [-0.05, 0.085, -0.09], footLRot: [2.6, 0], look: [-0.4, 1.7, 0] });
const skyward = P({ look: [-0.65, 1.5, 0.08] }, sheltered);

// What Sable looks like when it is done to them.
const struck = P({ hip: [0, -0.1, -0.16], hipRot: [-0.28, 0.5, -0.1], spine: [-0.3, -0.2, -0.08], head: [0.35, -0.3, -0.25],
  handL: [0.54, 1.24, 0.06], ...hold([-0.6, 1.08, 0.08], [-0.4, -0.5, 0.75]), footL: [0.18, 0.085, -0.14], footR: [-0.18, 0.2, -0.24] }, loose);
const struck2 = P({ hip: [0.06, -0.28, -0.06], hipRot: [0.3, 0.8, 0.14], spine: [0.34, 0.2, 0.1], head: [-0.2, -0.8, 0.25],
  handL: [0.36, 0.72, 0.3], ...hold([-0.42, 0.82, 0.34], [-0.2, -0.6, 0.78]), footL: [0.2, 0.085, 0.2], footR: [-0.18, 0.085, -0.22] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, 0.2, 0.1], spine: [-0.26, 0, 0], head: [-0.2, 0, 0], handL: [0.58, 0.9, -0.08],
  ...hold([-0.6, 0.86, -0.06], [-0.7, 0.3, 0.6]), footL: [0.22, 0.88, 0.5], footR: [-0.2, 0.62, 0.56], footLRot: [0, 0.6],
  footRRot: [0, 0.6], kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const SABLE_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.5, sign, easeOutBack), key(1, P({ look: [0.06, 0, -0.1] }, sign))],
  charge: [key(0, S), key(0.45, catching, easeInOutCubic), key(1, P({ handL: [0.2, 1.14, 0.56], look: [0.4, 0.14, 0] }, catching))],
  release: [key(0, catching), key(0.1, closed, easeOutCubic), key(0.42, held, easeInOutCubic), key(1, held)],
  strike: [key(0, held), key(0.2, first, easeInOutCubic), key(0.42, reaching, easeInOutCubic), key(0.66, aside, easeInOutCubic),
    key(1, last, easeInOutCubic)],
  finish: [key(0, last), key(0.2, gathering, easeInOutCubic), key(0.4, deepest, easeInOutCubic), key(0.53, deepest),
    key(0.56, short, easeInCubic), key(0.65, short), key(0.67, thrust, easeOutExpo), key(1, thrust)],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, 0.2, 0.1] }, airborne))],
  aftermath: [key(0, thrust), key(0.3, sheltered, easeInOutCubic), key(0.55, sheltered), key(1, skyward)],
};
