/** The poses of Supido: the sign at the camera, the start, off, three blows in passing, the parcel handed over, and away. */
import { easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import type { MoveSlot } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { FighterStyle } from '../style';
import { TAVI_MOVES } from './moves';
import { FLAT_L, FLAT_R, HOLD_L, HOLD_R, placed, POINT_L, TAVI_STANCE as S, taviPose as P } from './stance';
import { loose } from './states';

/** The contact of one of their own blows, brought back over the mark. */
const blow = (slot: MoveSlot, back: number): Float32Array => {
  const def = FIGHTERS.tavi.moves[slot]!;
  return placed(TAVI_MOVES[slot]!(def).find((k) => k.t === def.startup)!.p, 0, -back);
};
const foot = blow('light2', 0.45);
const satchel = blow('light3', 0.35);
// The knee, from the other side and standing: a short hop into them.
const knee = P({ ...HOLD_L, ...HOLD_R, hip: [0, 0.04, 0.1], hipRot: [-0.25, 0.9, 0], spine: [0.2, 0.15, 0], head: [-0.05, -0.95, 0],
  handL: [0.3, 1.16, 0.45], elbowL: [1, -0.6, 0], handR: [-0.2, 1.3, 0.5], elbowR: [-1, -0.6, 0], footL: [0.1, 0.62, -0.02],
  footLRot: [0.5, 1.3], kneeL: [0, 0.2, 1], footR: [-0.1, 0.17, -0.1], footRRot: [0.3, 0.9], kneeR: [0, 0, 1] });

// The arm level out to the side with one finger pointing away, the other hand on the cap, the face to the front.
const sign = P({ ...POINT_L, hip: [-0.04, -0.06, 0], hipRot: [0, 0, -0.08], spine: [0, 0, 0.02], head: [-0.05, 0, 0.12],
  handL: [0.66, 1.34, 0.08], elbowL: [0, -1, 0], fingerL: [1, 0.02, 0], thumbL: [0, 1, 0.3],
  handR: [-0.13, 1.49, 0.13], elbowR: [-1, -0.3, 0.2], fingerR: [0.8, 0.6, 0], thumbR: [0, 0, 1], curlR: [0.35, 0.3, 0.2],
  footL: [0.2, 0.092, 0.04], footLRot: [0.4, 0], footR: [-0.15, 0.092, -0.02], footRRot: [-0.25, 0] });

/** The start position, shaking harder and harder. */
function charge(): Key[] {
  const low = P({ hip: [0, -0.38, -0.04], hipRot: [0.75, 0.15, 0], spine: [0.4, -0.05, 0], head: [-1.05, -0.15, 0], handR: [-0.2, 0.27, 0.42] });
  const keys = [key(0, S), key(0.2, low, easeOutCubic)];
  for (let i = 1; i <= 16; i++) {
    const shake = (i % 2 ? 1 : -1) * 0.008 * (i / 16);
    keys.push(key(0.2 + i * 0.05, P({ hip: [shake, -0.38 - i * 0.002, -0.04 - i * 0.004], handL: [0.04 - shake, 0.76, 0.34],
      footR: [-0.12, 0.17 + Math.abs(shake) * 2, -0.52] }, low)));
  }
  return keys;
}

// Off: the first step at full stretch, one line from the back toe to the head.
const off = P({ ...HOLD_L, ...HOLD_R, hip: [0, -0.16, 0.45], hipRot: [0.8, 0, 0], spine: [0.15, 0, 0], head: [-0.75, 0, 0],
  handL: [0.2, 0.9, 0.34], elbowL: [0.5, 0, -1], handR: [-0.2, 1.36, 1.0], elbowR: [-1, -0.5, 0], fingerR: [0, 0.6, 1],
  footL: [0.11, 0.55, 0.78], footLRot: [0, 0.2], kneeL: [0, 0.6, 1], footR: [-0.11, 0.17, -0.3], footRRot: [0, 1.2], kneeR: [0, 0, 1] });

// Both hands put a parcel into their arms, and hold it there.
const reaching = P({ ...FLAT_L, ...FLAT_R, hip: [0, -0.2, 0.1], hipRot: [0.3, 0, 0], head: [-0.3, 0, 0], handL: [0.15, 1.05, 0.35],
  elbowL: [1, -0.5, -0.4], fingerL: [-0.2, 0, 1], thumbL: [0, 1, 0], handR: [-0.15, 1.05, 0.35], elbowR: [-1, -0.5, -0.4],
  fingerR: [0.2, 0, 1], thumbR: [0, 1, 0], footL: [0.14, 0.092, 0.2], footR: [-0.13, 0.17, -0.3], footRRot: [0, 0.9] });
const pressed = P({ hip: [0, -0.24, 0.34], hipRot: [0.45, 0, 0], spine: [0.15, 0, 0], head: [-0.5, 0, 0], handL: [0.14, 0.92, 0.86],
  elbowL: [1, -0.8, 0], handR: [-0.14, 0.92, 0.86], elbowR: [-1, -0.8, 0], footL: [0.14, 0.092, 0.6], footR: [-0.13, 0.19, -0.12] }, reaching);

// Walking off without a look back, one hand up: written facing forward and turned about.
const leaving = placed(P({ ...FLAT_R, ...HOLD_L, hip: [0, -0.05, 0.02], hipRot: [0.12, 0, 0.04], spine: [0.05, 0, 0], head: [0.05, 0, -0.08],
  handR: [-0.46, 1.42, 0.06], elbowR: [-1, -0.5, -0.1], fingerR: [0.2, 1, 0], thumbR: [1, 0, 0], handL: [0.14, 1.04, 0.26],
  elbowL: [1, -0.4, -0.5], fingerL: [-0.8, 0.5, 0.2], footL: [0.1, 0.092, 0.26], footLRot: [0.1, -0.2], footR: [-0.1, 0.17, -0.28],
  footRRot: [-0.1, 0.9] }), 0, 0, Math.PI);

// What Tavi looks like when it is done to them.
const struck = P({ hip: [0, -0.1, -0.2], hipRot: [-0.35, 0.3, -0.2], spine: [-0.3, -0.2, -0.1], head: [0.3, -0.2, -0.3],
  handL: [0.6, 1.4, 0.05], handR: [-0.66, 1.06, 0.1], footL: [0.15, 0.092, -0.3], footR: [-0.2, 0.3, 0.3], footRRot: [0, -0.3] }, loose);
const struck2 = P({ hip: [0.06, -0.26, -0.08], hipRot: [0.35, -0.2, 0.2], spine: [0.38, 0.25, 0.1], head: [-0.2, 0.2, 0.3],
  handL: [0.44, 0.7, 0.34], handR: [-0.5, 1.0, 0.3], footL: [0.24, 0.3, -0.2], footR: [-0.16, 0.092, 0.22] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, -0.3, -0.1], spine: [-0.3, 0.1, 0], head: [-0.2, 0, 0], handL: [0.64, 0.8, -0.1],
  handR: [-0.58, 1.0, -0.14], footL: [0.26, 0.6, 0.6], footR: [-0.24, 0.96, 0.48], footLRot: [0, 0.6], footRRot: [0, 0.6],
  kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const TAVI_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.55, sign, easeOutBack), key(1, P({ hip: [-0.045, -0.065, 0], head: [-0.06, 0, 0.15] }, sign))],
  charge: charge(),
  release: [key(0, P({ hip: [0, -0.42, -0.1] })), key(0.2, P({ hip: [0, -0.44, -0.14], head: [-1.1, -0.1, 0] })), key(0.55, off, easeOutExpo),
    key(1, P({ hip: [0, -0.18, 0.5], footR: [-0.11, 0.3, -0.34] }, off))],
  strike: [key(0, off), key(0.2, foot, easeOutExpo), key(0.32, foot), key(0.55, satchel, easeOutExpo), key(0.66, satchel),
    key(0.88, knee, easeOutExpo), key(1, knee)],
  finish: [key(0, knee), key(0.3, reaching, easeInOutCubic), key(0.55, pressed, easeOutBack), key(1, P({ hip: [0, -0.26, 0.36] }, pressed))],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, -0.3, -0.1] }, airborne))],
  aftermath: [key(0, pressed), key(0.4, placed(leaving, 0, 0.1), easeInOutCubic), key(1, placed(leaving, 0, -0.5), (x) => x)],
};
