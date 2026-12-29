/** The poses of Lamplight: the thumb up, the crank, the step out of the light, three blows from the dark, and after. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import type { MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { MARLO_MOVES } from './moves';
import { FIST, FLAT_L, FLOOR, JAB_L, MARLO_STANCE as S, marloPose as P } from './stance';
import { loose } from './states';

/** The contact of one of his own blows: the three out of the dark are ones he knows. */
const blow = (slot: MoveSlot): Float32Array => {
  const def = FIGHTERS.marlo.moves[slot]!;
  return MARLO_MOVES[slot]!(def).find((k) => k.t === def.startup)!.p;
};
const hook = blow('heavy1');
const uppercut = blow('light4');
const straight = blow('smash');

// The thumb straight up beside the shoulder, the forearm level, the face free.
const sign = P({ hip: [0, -0.06, 0], hipRot: [0, -0.1, 0], spine: [-0.02, -0.04, 0], head: [0.06, 0.12, 0], handL: [0.58, 1.38, 0.38],
  elbowL: [0.6, -1, -0.4], fingerL: [0.1, 0.05, 1], thumbL: [0.1, 1, 0], curlL: [1, 1, 0], handR: [-0.33, 0.95, 0.06], curlR: FIST });
// Winding the lamp: the right hand goes round on its crank, the whole trunk after it.
const crank = (turn: number): Float32Array => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return P({ hip: [c * 0.03, -0.22 + s * 0.04, -0.07], hipRot: [0.3 - s * 0.1, -0.35 + c * 0.14, 0], spine: [0.18 - s * 0.08, c * 0.14, 0],
    head: [0.15, 0.3, 0], handR: [-0.33, 1.0 + s * 0.17, 0.5 + c * 0.13], elbowR: [-1, 0, -0.3], fingerR: [1, 0, 0.3], thumbR: [0, 1, 0],
    curlR: FIST, handL: [0.35, 1.0, 0.44], elbowL: [1, -0.4, -0.5], fingerL: [-0.15, 0, 1], thumbL: [0, 1, 0], curlL: [0.4, 0.35, 0.3], footL: [0.3, FLOOR, 0.26],
    footR: [-0.3, FLOOR, -0.22] });
};
// Out of the lamp's way as it comes round to the front, then up to it.
const aside = P({ hip: [0.12, -0.12, -0.24], hipRot: [0.1, -0.35, -0.1], spine: [0.1, -0.1, -0.1], head: [0.1, 0.4, 0], handL: [0.52, 1.1, 0.1],
  handR: [-0.42, 0.92, -0.16], footL: [0.32, FLOOR, 0.02], footR: [-0.26, FLOOR, -0.4] });
// Lets go of the handle, both hands open, and steps back out of the light.
const released = P({ ...FLAT_L, hip: [0.05, -0.1, -0.12], hipRot: [-0.04, -0.6, 0], spine: [-0.06, -0.15, 0], head: [0.05, 0.75, 0],
  handL: [0.44, 1.18, 0.24], fingerL: [0.25, 0.7, 0.7], handR: [-0.44, 1.12, -0.12], curlR: [0.1, 0.1, 0.15], footL: [0.26, FLOOR, 0.14],
  footR: [-0.3, FLOOR, -0.4] });
const gone = P({ spin: [-0.9], hip: [0.1, -0.28, -0.12], handL: [0.2, 1.0, 0.3], handR: [-0.3, 1.0, 0.1], curlL: FIST, curlR: FIST }, released);
// The lamp held high in the right hand, the left fist waiting.
const aloftLamp = P({ hip: [0, -0.18, -0.12], hipRot: [-0.04, 0.55, 0], spine: [-0.06, 0.3, 0], head: [-0.05, -0.8, 0], handR: [-0.64, 1.6, 0.0],
  elbowR: [0, 1, 0], fingerR: [0.3, 1, 0], thumbR: [0, 0, 1], curlR: FIST, handL: [0.36, 1.2, -0.2], elbowL: [1, -0.1, -0.8],
  fingerL: [0, 0, 1], curlL: FIST, footL: [0.26, FLOOR, 0.2], footR: [-0.26, FLOOR, -0.3] });
const through = P({ ...JAB_L, hip: [0, -0.24, 0.36], hipRot: [0.24, -0.7, 0], spine: [0.04, -0.38, 0], head: [-0.05, 1.05, 0], handL: [0.05, 1.34, 1.7],
  elbowL: [1, -0.2, 0], handR: [-0.58, 1.54, 0.0], footL: [0.24, FLOOR, 0.72], footR: [-0.24, FLOOR, -0.36], footLRot: [0, 0],
  footRRot: [-0.9, 0.5] }, aloftLamp);
// Back to the other, the chimney held to his lips.
const blowing = P({ spin: [2.15], hip: [0, -0.07, 0], hipRot: [0.06, 0, 0], spine: [0.14, 0, 0], head: [0.3, 0.1, 0], handL: [0.14, 1.38, 0.33],
  elbowL: [1, -0.8, 0], fingerL: [-0.4, 0.2, 1], thumbL: [-1, 0, 0], curlL: [0.45, 0.4, 0.3], handR: [-0.14, 1.38, 0.33], elbowR: [-1, -0.8, 0],
  fingerR: [0.4, 0.2, 1], thumbR: [1, 0, 0], curlR: [0.45, 0.4, 0.3], footL: [0.22, FLOOR, 0.1], footR: [-0.24, FLOOR, -0.12] });
// The lamp taken at his right side, where it comes round to, before it is brought to the front.
const taken = P({ hipRot: [0.02, -0.3, 0], spine: [0.04, -0.25, 0], head: [0.2, -0.2, 0], handL: [-0.36, 1.3, 0.16], elbowL: [0.6, -0.8, 0.6], fingerL: [-1, 0, 0.2],
  thumbL: [0, 1, 0], handR: [-0.72, 1.32, 0.18], elbowR: [0.2, -0.6, 1], fingerR: [-0.6, 0.2, -0.5] }, blowing);
const blown = P({ head: [0.12, 0.1, 0], spine: [0, 0, 0], handL: [0.18, 1.14, 0.34], handR: [-0.18, 1.14, 0.34] }, blowing);

// What Marlo looks like when it is done to him.
const struck = P({ hip: [0, -0.1, -0.16], hipRot: [-0.26, -0.15, -0.1], spine: [-0.3, -0.2, -0.08], head: [0.35, 0.3, -0.25],
  handL: [0.56, 1.24, 0.1], handR: [-0.62, 1.06, 0.04], footL: [0.26, FLOOR, -0.04], footR: [-0.26, 0.2, -0.3] }, loose);
const struck2 = P({ hip: [0.06, -0.26, -0.06], hipRot: [0.3, -0.5, 0.14], spine: [0.34, 0.2, 0.1], head: [-0.2, 0.6, 0.25],
  handL: [0.36, 0.72, 0.32], handR: [-0.44, 0.86, 0.26], footL: [0.28, FLOOR, 0.2], footR: [-0.24, FLOOR, -0.24] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, -0.1, 0.1], spine: [-0.26, 0, 0], head: [-0.2, 0, 0], handL: [0.64, 0.9, -0.08],
  handR: [-0.64, 0.8, -0.1], footL: [0.3, 0.9, 0.52], footR: [-0.26, 0.64, 0.6], footLRot: [0, 0.6], footRRot: [0, 0.6],
  kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const MARLO_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.55, sign, easeOutBack), key(1, P({ head: [0.1, 0.12, 0], handL: [0.58, 1.4, 0.39] }, sign))],
  charge: [key(0, S), key(0.05, aside, easeOutCubic), key(0.13, aside), key(0.2, crank(0), easeInOutCubic), ...Array.from({ length: 8 }, (_, i) => key(0.26 + i * 0.09, crank(((i + 1) * Math.PI) / 2), (x) => x)),
    key(1, crank(Math.PI * 4))],
  release: [key(0, crank(0)), key(0.3, released, easeOutExpo), key(0.55, released), key(1, gone, easeInCubic)],
  strike: [key(0, gone), key(0.18, hook, easeOutExpo), key(0.32, hook), key(0.5, uppercut, easeOutExpo), key(0.66, uppercut),
    key(0.86, straight, easeOutExpo), key(1, straight)],
  finish: [key(0, straight), key(0.26, aloftLamp, easeOutCubic), key(0.58, P({ hip: [0, -0.22, -0.16] }, aloftLamp)),
    key(0.74, through, easeInCubic), key(1, through)],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, -0.1, 0.1] }, airborne))],
  aftermath: [key(0, through), key(0.28, taken, easeInOutCubic), key(0.36, taken), key(0.43, P({ elbowR: [-1, 0.6, -0.2], fingerR: [0.4, 0, 0.6] }, taken)), key(0.6, blowing, easeInOutCubic), key(0.66, blowing), key(1, blown)],
};
