/** The poses of Melody: both hands open, the bellows drawn, the keys struck, elbow, hip and knee, and: again? */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import type { MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { ODALYS_MOVES } from './moves';
import { FLOOR, lean, ODALYS_STANCE as S, odalysPose as P, OPEN } from './stance';
import { loose } from './states';

/** The contact of one of their own blows. */
const blow = (slot: MoveSlot): Float32Array => {
  const def = FIGHTERS.odalys.moves[slot]!;
  return ODALYS_MOVES[slot]!(def).find((k) => k.t === def.startup)!.p;
};
const elbow = blow('light1');
const hip = blow('dash');
const knee = blow('light3');

// Both open hands beside the face, palms to the front, everything spread.
const sign = P({ hip: [0, -0.06, 0], ...lean(0.06, 0), spine: [0.02, 0, 0], head: [-0.1, 0, 0.16], handL: [0.36, 1.5, 0.3], elbowL: [1, -0.9, 0],
  fingerL: [0.28, 1, 0.05], thumbL: [-1, 0.25, 0], curlL: [0, 0, 0], little: [-1, -1], handR: [-0.36, 1.5, 0.3], elbowR: [-1, -0.9, 0],
  fingerR: [-0.28, 1, 0.05], thumbR: [1, 0.25, 0], curlR: [0, 0, 0], footL: [0.34, FLOOR, 0.1], footR: [-0.34, FLOOR, -0.02] });

// The bellows drawn as wide as two arms go: a star, the chest to the sky.
const narrow = P({ hip: [0, -0.3, 0], ...lean(0.4, 0), spine: [0.24, 0, 0], head: [-0.3, 0, 0], handL: [0.06, 1.0, 0.46], elbowL: [1, 0, 0],
  fingerL: [-1, 0, 0], thumbL: [0, 1, 0], curlL: OPEN, handR: [-0.06, 1.0, 0.46], elbowR: [-1, 0, 0], fingerR: [1, 0, 0], thumbR: [0, 1, 0],
  curlR: OPEN, footL: [0.34, FLOOR, 0.08], footR: [-0.34, FLOOR, -0.08] });
const drawn = P({ hip: [0, -0.06, 0], ...lean(-0.02, 0), spine: [-0.14, 0, 0], head: [-0.25, 0, 0], handL: [0.78, 1.46, 0.06], elbowL: [0, -1, -0.3],
  fingerL: [1, 0.1, 0], thumbL: [0, 1, 0], handR: [-0.78, 1.46, 0.06], elbowR: [0, -1, -0.3], fingerR: [-1, 0.1, 0],
  footL: [0.46, FLOOR, 0.08], footR: [-0.46, FLOOR, -0.08] }, narrow);

// Both hands down on a keyboard nobody sees, the whole back over it.
const raised = P({ hip: [0, 0, 0], ...lean(-0.04, 0), spine: [-0.06, 0, 0], head: [-0.35, 0, 0], handL: [0.3, 1.82, 0.3], elbowL: [1, -0.2, 0],
  fingerL: [0, 0.6, 1], thumbL: [-1, 0, 0], handR: [-0.3, 1.82, 0.3], elbowR: [-1, -0.2, 0], fingerR: [0, 0.6, 1], thumbR: [1, 0, 0],
  footL: [0.3, FLOOR, 0.14], footR: [-0.3, FLOOR, -0.14] }, narrow);
const struckKeys = P({ hip: [0, -0.42, -0.14], ...lean(0.6, 0), spine: [0.24, 0, 0], head: [-0.6, 0, 0], handL: [0.26, 0.7, 0.62],
  elbowL: [1, 0.2, -0.1], fingerL: [0, -0.3, 1], thumbL: [-1, 0, 0], curlL: [0.3, 0.1, 0.1], handR: [-0.26, 0.7, 0.62], elbowR: [-1, 0.2, -0.1],
  fingerR: [0, -0.3, 1], thumbR: [1, 0, 0], curlR: [0.3, 0.1, 0.1], footL: [0.46, FLOOR, 0.1], footR: [-0.46, FLOOR, -0.1] }, narrow);

// Arms thrown to the sky, up on one foot, the head right back.
const thrown = P({ hip: [0, 0.02, 0.04], ...lean(0.04, -0.2), spine: [-0.18, 0, 0], head: [-0.55, 0.2, 0], handL: [0.56, 1.86, 0.1],
  elbowL: [1, -0.5, 0], fingerL: [0.5, 1, 0], thumbL: [-1, 0, 0], curlL: OPEN, handR: [-0.56, 1.86, 0.1], elbowR: [-1, -0.5, 0],
  fingerR: [-0.5, 1, 0], thumbR: [1, 0, 0], curlR: OPEN, footL: [0.16, 0.14, 0.08], footLRot: [0.3, 0.7], footR: [-0.44, 0.44, -0.2],
  footRRot: [-0.8, 1.0] });

// One flat hand behind the ear, leaning out toward them: again?
const again = P({ hip: [-0.06, -0.18, 0.04], ...lean(0.34, -0.5), spine: [0.1, 0, -0.14], head: [-0.2, -0.45, -0.3], handL: [0.46, 1.44, 0.3], elbowL: [1, -0.6, 0], fingerL: [-0.3, 1, -0.2], thumbL: [-0.3, 0, -1], curlL: [0.2, 0.15, 0.3], handR: [-0.38, 0.94, 0.08],
  elbowR: [-1, 0.2, -0.4], fingerR: [0.2, -0.6, 1], curlR: [0.8, 0.75, 0.6], footL: [0.36, FLOOR, 0.3], footR: [-0.3, FLOOR, -0.14] });

// What Odalys looks like when it is done to them.
const struck = P({ hip: [0, -0.1, -0.16], hipRot: [-0.26, -0.2, -0.1], spine: [-0.28, -0.2, -0.08], head: [0.35, 0.3, -0.25],
  handL: [0.6, 1.26, 0.1], handR: [-0.66, 1.08, 0.04], footL: [0.3, FLOOR, -0.04], footR: [-0.3, 0.2, -0.28] }, loose);
const struck2 = P({ hip: [0.06, -0.28, -0.06], hipRot: [0.3, -0.5, 0.14], spine: [0.34, 0.2, 0.1], head: [-0.2, 0.6, 0.25],
  handL: [0.4, 0.72, 0.34], handR: [-0.48, 0.86, 0.28], footL: [0.32, FLOOR, 0.2], footR: [-0.28, FLOOR, -0.24] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, -0.1, 0.1], spine: [-0.2, 0, 0], head: [-0.1, 0, 0], handL: [0.68, 0.9, -0.04],
  handR: [-0.68, 0.8, -0.06], footL: [0.34, 0.9, 0.52], footR: [-0.3, 0.64, 0.6], footLRot: [0, 0.6], footRRot: [0, 0.6],
  kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const ODALYS_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.55, sign, easeOutBack), key(1, P({ hip: [0, -0.04, 0], head: [-0.16, 0, 0.18] }, sign))],
  charge: [key(0, S), key(0.3, narrow, easeInOutCubic), key(0.75, drawn, easeOutCubic), key(1, P({ handL: [0.8, 1.48, 0.04],
    handR: [-0.8, 1.48, 0.04], spine: [-0.18, 0, 0] }, drawn))],
  release: [key(0, drawn), key(0.3, raised, easeInOutCubic), key(0.5, struckKeys, easeInCubic), key(1, struckKeys)],
  strike: [key(0, struckKeys), key(0.16, elbow, easeOutExpo), key(0.33, elbow), key(0.5, hip, easeOutExpo), key(0.66, hip),
    key(0.83, knee, easeOutExpo), key(1, knee)],
  finish: [key(0, knee), key(0.35, thrown, easeOutBack), key(1, P({ head: [-0.62, 0.2, 0], handL: [0.6, 1.86, 0.08], handR: [-0.6, 1.86, 0.08] }, thrown))],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, -0.1, 0.1] }, airborne))],
  aftermath: [key(0, thrown), key(0.35, again, easeInOutCubic), key(1, P({ head: [-0.2, -0.4, -0.36] }, again))],
};
