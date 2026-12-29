/** The poses of Phantom: the two ears, the light put out, the cord, three shadow blows, the great shadow and after. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import type { MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { NELL_MOVES } from './moves';
import { FIST, FLOOR, NELL_STANCE as S, nellPose as P } from './stance';
import { loose } from './states';

/** The contact of one of her own blows, seen strictly from the side and so turned fully side on. */
const blow = (slot: MoveSlot): Float32Array => {
  const def = FIGHTERS.nell.moves[slot]!;
  return NELL_MOVES[slot]!(def).find((k) => k.t === def.startup)!.p;
};
const jaw = blow('heavy2');
const beak = blow('light2');
const both = blow('smash');

// Two fingers up beside her face like ears, the thumb over the rest, the palm out; the heron looks over her shoulder.
const sign = P({ hip: [0, -0.12, 0], hipRot: [0.05, 0.1, 0], spine: [0.04, 0.05, 0], head: [0.02, -0.12, 0.16], handR: [-0.24, 1.22, 0.26],
  elbowR: [-0.7, -1, 0], fingerR: [0, 1, 0], thumbR: [1, 0, 0], curlR: [1, 0, 1], middle: [0, 0], little: [0, -1], handL: [0.35, 0.98, 0.14],
  elbowL: [1, -0.6, -0.5], footR: [-0.14, 0.13, 0.18], footRRot: [-0.1, 0.5], footL: [0.14, FLOOR, -0.14],
  footLRot: [0.6, 0] });
// Leaned right over, a hand curved round a flame nobody else sees.
const leaning = P({ hip: [0, -0.24, -0.04], hipRot: [0.55, 0.2, 0], spine: [0.34, 0, 0], head: [-0.2, -0.2, 0], handR: [-0.2, 0.7, 0.62],
  elbowR: [-1, -0.2, 0], fingerR: [0.7, 0.2, 0.7], thumbR: [0, 1, 0], curlR: [0.45, 0.4, 0.3], handL: [0.44, 1.0, -0.24],
  elbowL: [1, -0.2, -0.6], footR: [-0.14, FLOOR, 0.24], footRRot: [-0.1, 0], footL: [0.15, 0.13, -0.24], footLRot: [0.6, 0.6] });
const blown = P({ hip: [0, -0.28, 0], hipRot: [0.66, 0.2, 0], head: [-0.05, -0.2, 0] }, leaning);
// Up on her toes for the cord, then all of her weight on it.
const caughtCord = P({ hip: [0, 0.02, 0], hipRot: [-0.1, 0.5, 0], spine: [-0.18, 0, 0], head: [-0.6, -0.45, 0], handR: [-0.1, 1.4, 0.24],
  elbowR: [-1, -0.3, 0], handL: [0.12, 1.3, 0.2], elbowL: [1, -0.3, 0], footR: [-0.1, 0.17, 0.12], footRRot: [0, 0.95],
  footL: [0.11, 0.17, -0.1], footLRot: [0.6, 0.95] });
const pulled = P({ hip: [0, -0.44, -0.16], hipRot: [0.3, 0.5, 0], spine: [0.3, 0, 0], head: [0.1, -0.45, 0], handR: [-0.1, 0.62, 0.34],
  handL: [0.14, 0.56, 0.3], footR: [-0.16, FLOOR, 0.26], footRRot: [-0.1, 0], footL: [0.18, FLOOR, -0.18], footLRot: [0.8, 0] }, caughtCord);
// Taller than she is: up on her toes, both animals as high as her arms go.
const giant = P({ hip: [0, 0.04, 0], hipRot: [-0.1, 0.1, 0], spine: [-0.2, 0, 0], head: [-0.35, 0, 0], handR: [-0.42, 1.44, 0.04],
  elbowR: [-1, -0.2, 0], fingerR: [-0.7, 0.7, 0.1], handL: [0.42, 1.44, 0.04], elbowL: [1, -0.2, 0], fingerL: [0.7, 0.7, 0.1],
  footR: [-0.14, 0.18, 0.04], footRRot: [-0.2, 1.0], footL: [0.14, 0.18, -0.04], footLRot: [0.2, 1.0] });
const down = P({ hip: [0, -0.46, 0.14], hipRot: [0.66, 0.2, 0], spine: [0.4, 0, 0], head: [-0.6, -0.2, 0], handR: [-0.3, 0.4, 0.66],
  elbowR: [-1, 0.4, 0], fingerR: [0, -0.3, 0.95], handL: [0.3, 0.4, 0.66], elbowL: [1, 0.4, 0], fingerL: [0, -0.3, 0.95],
  footR: [-0.34, FLOOR, 0.36], footRRot: [-0.6, 0], footL: [0.34, FLOOR, -0.2], footLRot: [0.8, 0] });
// A finger to the side of her lips, so that the heron's rod goes past the cheek, and then the smallest of bows.
const hush = P({ hip: [0, -0.1, 0], hipRot: [0.05, -0.1, 0], spine: [0.08, -0.05, 0], head: [0.05, -0.1, -0.12], handL: [0.08, 1.06, 0.24],
  elbowL: [0.8, -1, 0], fingerL: [-0.15, 1, 0], thumbL: [-1, 0, 0], curlL: [1, 0, 0.7], handR: [-0.36, 0.72, 0.14], elbowR: [-1, -0.4, -0.4],
  fingerR: [0, 0, 0], footR: [-0.1, FLOOR, 0.12], footRRot: [-0.3, 0], footL: [0.11, FLOOR, -0.08], footLRot: [0.5, 0] });
const bowed = P({ hip: [0, -0.18, -0.06], hipRot: [0.4, -0.1, 0], spine: [0.22, -0.05, 0], head: [0.1, -0.1, 0], handL: [0.4, 0.82, 0.24],
  fingerL: [0.6, 0, 0.8], thumbL: [0, 1, 0], curlL: FIST, handR: [-0.4, 0.82, 0.24] }, hush);

// What Nell looks like when it is done to her.
const struck = P({ hip: [0, -0.12, -0.16], hipRot: [-0.3, 0.3, -0.1], spine: [-0.3, -0.2, -0.08], head: [0.35, -0.3, -0.25],
  handL: [0.52, 1.14, 0.06], handR: [-0.56, 1.02, 0.02], footL: [0.18, FLOOR, -0.08], footR: [-0.18, 0.2, -0.26] }, loose);
const struck2 = P({ hip: [0.06, -0.3, -0.06], hipRot: [0.3, 0.6, 0.14], spine: [0.34, 0.2, 0.1], head: [-0.2, -0.6, 0.25],
  handL: [0.34, 0.7, 0.3], handR: [-0.42, 0.74, 0.28], footL: [0.2, FLOOR, 0.18], footR: [-0.18, FLOOR, -0.22] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, 0.1, 0.1], spine: [-0.26, 0, 0], head: [-0.2, 0, 0], handL: [0.56, 0.88, -0.08],
  handR: [-0.56, 0.8, -0.1], footL: [0.22, 0.86, 0.48], footR: [-0.2, 0.62, 0.56], footLRot: [0, 0.6], footRRot: [0, 0.6],
  kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const NELL_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.55, sign, easeOutBack), key(1, P({ head: [0.04, -0.12, 0.2], handR: [-0.24, 1.23, 0.27] }, sign))],
  charge: [key(0, S), key(0.3, leaning, easeInOutCubic), key(0.6, leaning), key(0.72, blown, easeOutCubic), key(1, blown)],
  release: [key(0, blown), key(0.34, caughtCord, easeOutCubic), key(0.5, caughtCord), key(0.68, pulled, easeInCubic), key(1, pulled)],
  strike: [key(0, pulled), key(0.16, jaw, easeOutExpo), key(0.32, jaw), key(0.48, beak, easeOutExpo), key(0.64, beak),
    key(0.82, both, easeOutExpo), key(1, both)],
  finish: [key(0, both), key(0.28, giant, easeOutBack), key(0.62, P({ hip: [0, 0.05, -0.02] }, giant)), key(0.74, down, easeInCubic), key(1, down)],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, 0.1, 0.1] }, airborne))],
  aftermath: [key(0, down), key(0.28, hush, easeInOutCubic), key(0.64, hush), key(0.86, bowed, easeInOutCubic), key(1, bowed)],
};
