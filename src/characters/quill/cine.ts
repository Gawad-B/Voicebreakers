/** The poses of Hanabi: the sign at the camera, the lines taken in hand, the run down with every kite, and after. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import type { MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { QUILL_MOVES } from './moves';
import { FREE_L, FREE_R, OPEN_L, QUILL_STANCE as S, quillPose as P, REEL_R, SIGN_L } from './stance';
import { loose } from './states';

/** The contact of one of their own blows: the three of the strike are ones they know. */
const blow = (slot: MoveSlot): Float32Array => {
  const def = FIGHTERS.quill.moves[slot]!;
  return QUILL_MOVES[slot]!(def).find((k) => k.t === def.startup)!.p;
};
const front = blow('light1');
const heel = blow('heavy2');
const side = blow('heavy1');

// Two fingers up beside the face, palm to the camera, on one hip.
const sign = P({ ...SIGN_L, hip: [0.05, -0.03, 0], hipRot: [-0.02, 0.2, 0.1], spine: [0, 0.05, -0.12], head: [-0.06, -0.2, 0.14],
  handL: [0.35, 1.38, 0.24], elbowL: [0.7, -1, 0], fingerL: [0, 1, 0.05], thumbL: [-1, 0.1, 0], handR: [-0.3, 0.9, 0.02],
  elbowR: [-1, 0.2, -0.5], fingerR: [0.3, -0.7, 0.4], footL: [0.1, 0.085, -0.02], footLRot: [0.4, 0], footR: [-0.17, 0.13, 0.08],
  footRRot: [-0.2, 0.75] });
// All the lines in the hands, rising on tiptoe.
const low = P({ hip: [0, -0.14, 0], hipRot: [0.1, 0.25, 0], spine: [0.15, 0, 0], head: [0.1, -0.25, 0], handL: [0.4, 0.78, 0.14],
  handR: [-0.4, 0.78, 0.14], ...REEL_R, curlL: [0.8, 0.5, 0.4], footL: [0.11, 0.085, -0.06],
  footLRot: [0.4, 0], footR: [-0.12, 0.085, 0.08], footRRot: [-0.3, 0] });
const high = P({ hip: [0, 0.08, 0], hipRot: [-0.1, 0.25, 0], spine: [-0.18, 0, 0], head: [-0.4, -0.25, 0], handL: [0.44, 1.76, 0.06],
  elbowL: [1, -0.5, 0], handR: [-0.44, 1.76, 0.06], elbowR: [-1, -0.5, 0],
  thumbL: [-1, 0, 0], thumbR: [1, 0, 0], footL: [0.07, 0.19, -0.05], footLRot: [0.3, 1.2], footR: [-0.07, 0.19, 0.06],
  footRRot: [-0.2, 1.2] }, low);
// Everything pulled down past the hips.
const hauled = P({ hip: [0, -0.3, 0.06], hipRot: [0.35, 0.25, 0], spine: [0.15, 0, 0], head: [-0.55, -0.25, 0], handL: [0.36, 0.62, -0.34],
  elbowL: [1, 0.3, -0.3], handR: [-0.36, 0.62, -0.34], elbowR: [-1, 0.3, -0.3],
  footL: [0.2, 0.085, -0.14], footLRot: [0.7, 0], footR: [-0.2, 0.085, 0.18], footRRot: [-0.4, 0] }, low);
// At the top of the leap, bent back like a bow.
const arched = P({ ...OPEN_L, hip: [0, 0.14, 0.08], hipRot: [-0.2, 0.3, 0], spine: [-0.8, 0, 0], head: [-0.5, -0.3, 0],
  handL: [0.54, 1.5, -0.42], elbowL: [1, -0.3, 0], fingerL: [0.3, 0.3, -1], handR: [-0.54, 1.5, -0.42], elbowR: [-1, -0.3, 0],
  fingerR: [-0.3, 0.3, -1], footL: [0.14, 0.52, -0.55], footR: [-0.12, 0.4, -0.4], footLRot: [0.2, 1.3], footRRot: [-0.2, 1.3],
  kneeL: [0, 0, 1], kneeR: [0, 0, 1] });
const cocked = P({ ...FREE_L, ...FREE_R, hipRot: [-0.4, 0.35, 0], spine: [-0.15, 0, 0], head: [0.12, -0.35, 0], handL: [0.55, 1.45, -0.15], handR: [-0.55, 1.5, 0.15],
  footR: [-0.13, 1.68, 0.44], footRRot: [0, -0.3], kneeR: [0, 0.3, -1], footL: [0.14, 0.4, -0.25], kneeL: [0.2, 0.3, 1] }, arched);
// The knee drawn up in front on the way there, not the foot through the hip.
const drawn = P({ hipRot: [-0.3, 0.33, 0], spine: [-0.4, 0, 0], head: [0, -0.33, 0], footR: [-0.12, 0.9, 0.46], footRRot: [0, 0.6], kneeR: [0, 1, 0.6] }, arched);
// Coming down on the heel: that leg straight as a post, the other knee to the chest, arms streaming up, eyes on the mark.
const falling = P({ ...OPEN_L, hip: [0, 0.01, 0.02], hipRot: [0.02, 0.45, 0], spine: [0.12, 0.05, 0], head: [0.55, -0.5, 0],
  handL: [0.2, 1.86, -0.12], elbowL: [1, 0, 0], fingerL: [0, 1, -0.3], handR: [-0.2, 1.86, -0.12], elbowR: [-1, 0, 0],
  fingerR: [0, 1, -0.3], footR: [-0.07, 0.11, 0.13], footRRot: [0, -0.75], kneeR: [0, 0, 1], footL: [0.1, 0.78, 0.18],
  footLRot: [0.3, 0.9], kneeL: [0, 0.6, 1] });

// One knee and one hand on the floor, looking up at what is left in the sky.
const knelt = P({ hip: [0.02, -0.46, -0.04], hipRot: [0.3, 0.5, 0], spine: [0.05, 0.05, -0.05], head: [-0.95, -0.5, 0.15],
  handL: [0.36, 0.12, 0.22], elbowL: [1, 0.2, -0.3], fingerL: [0.1, -0.6, 0.8], thumbL: [-1, 0, 0], curlL: [0.05, 0, 0.1],
  handR: [-0.2, 0.62, 0.26], elbowR: [-1, -0.2, -0.4], footR: [-0.14, 0.085, 0.3], footRRot: [-0.1, 0], kneeR: [-0.2, 0.4, 1],
  footL: [0.2, 0.13, -0.5], footLRot: [0.3, 1.2], kneeL: [0.2, -1, 0.5] });
const gazing = P({ head: [-1.05, -0.35, 0.22], spine: [-0.04, 0.05, -0.05] }, knelt);

// What Quill looks like when it is done to them.
const struck = P({ hip: [0, -0.08, -0.18], hipRot: [-0.3, 0.7, -0.15], spine: [-0.32, -0.2, -0.1], head: [0.35, -0.4, -0.3],
  handL: [0.62, 1.34, 0.05], handR: [-0.68, 1.12, 0.02], footL: [0.14, 0.085, -0.3], footR: [-0.2, 0.28, 0.24], footRRot: [0, 0.8] }, loose);
const struck2 = P({ hip: [0.08, -0.24, -0.06], hipRot: [0.3, 0.2, 0.2], spine: [0.34, 0.25, 0.12], head: [-0.2, 0.2, 0.3],
  handL: [0.46, 0.7, 0.34], handR: [-0.5, 0.95, 0.3], footL: [0.24, 0.3, -0.2], footR: [-0.16, 0.085, 0.2] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, 0.3, 0.1], spine: [-0.28, 0.1, 0], head: [-0.2, 0, 0], handL: [0.66, 0.9, -0.1],
  handR: [-0.6, 0.7, -0.14], footL: [0.3, 0.9, 0.5], footR: [-0.22, 0.56, 0.62], footLRot: [0, 0.6], footRRot: [0, 0.6],
  kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const QUILL_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.55, sign, easeOutBack), key(1, P({ hip: [0.06, -0.035, 0], head: [-0.04, -0.2, 0.18] }, sign))],
  charge: [key(0, S), key(0.22, low, easeInOutCubic), key(0.85, high, easeInOutCubic), key(1, P({ hip: [0, 0.09, 0], head: [-0.45, -0.25, 0] }, high))],
  release: [key(0, high), key(0.2, P({ hip: [0, 0.1, -0.02], spine: [-0.26, 0, 0] }, high)), key(0.5, hauled, easeOutExpo),
    key(1, P({ hip: [0, -0.32, 0.06] }, hauled))],
  strike: [key(0, hauled), key(0.2, front, easeOutExpo), key(0.32, front), key(0.55, heel, easeOutExpo), key(0.66, heel),
    key(0.88, side, easeOutExpo), key(1, side)],
  finish: [key(0, side), key(0.3, arched, easeOutCubic), key(0.42, arched), key(0.52, drawn, easeInCubic), key(0.62, cocked, easeOutCubic),
    key(0.8, falling, easeInCubic), key(1, P({ head: [0.68, -0.5, 0], spine: [0.18, 0.05, 0] }, falling), easeOutCubic)],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, 0.3, 0.1] }, airborne))],
  aftermath: [key(0, falling), key(0.35, knelt, easeInOutCubic), key(1, gazing)],
};
