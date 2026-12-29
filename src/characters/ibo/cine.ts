/** The poses of the Harvest: the sign at the camera, the orchard called up, and the hands that close it. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { IBO_MOVES } from './moves';
import { heels, IBO_STANCE as S, iboPose as P, PALM_R } from './stance';
import { loose } from './states';
import { FIGHTERS } from '../../sim/fighters';
import type { MoveSlot } from '../../core/types';

/** The contact of one of his own blows: the three of the strike are the ones he knows. */
const blow = (slot: MoveSlot): Float32Array => {
  const def = FIGHTERS.ibo.moves[slot]!;
  return IBO_MOVES[slot]!(def).find((k) => k.t === def.startup)!.p;
};
const palm = blow('light1');
const forearm = blow('heavy2');
const heave = blow('heavy3');

// The open hand beside the face, fingers up, the other arm left hanging.
const sign = P({ ...PALM_R, hip: [0, -0.08, 0], hipRot: [0.02, 0.08, 0], spine: [0.08, 0, 0], head: [0, -0.08, -0.06],
  handR: [-0.48, 1.7, 0.42], elbowR: [-0.8, -1, 0], fingerR: [0, 1, 0.05], curlR: [0, 0, 0],
  handL: [0.52, 0.86, 0.12], elbowL: [1, 0, -0.6], fingerL: [0, -1, 0.1], footL: [0.3, 0.1, 0.06], footR: [-0.3, 0.1, -0.06] });
// On his knees with both palms on the floor, the back round, an ear to the ground.
const listen = P({ hip: [0, -0.49, 0.16], hipRot: [0.64, 0, 0], spine: [0.62, 0, 0.1], head: [-1.0, 0.2, 0.35],
  handL: [0.36, 0.1, 0.74], elbowL: [1, 0.5, 0], fingerL: [0.2, -0.3, 1], thumbL: [-1, 0, 0], curlL: [0.08, 0, 0.1],
  handR: [-0.36, 0.1, 0.74], elbowR: [-1, 0.5, 0], fingerR: [-0.2, -0.3, 1], thumbR: [1, 0, 0], curlR: [0.08, 0, 0.1],
  footL: [0.27, 0.27, -0.04], footR: [-0.27, 0.27, -0.08], footLRot: [0.2, 1.2], footRRot: [-0.2, 1.2], kneeL: [0.2, -1, 0.7], kneeR: [-0.2, -1, 0.7] });
// On the way down there and up from it: the right knee goes first.
const genuflect = P({ hip: [0, -0.46, 0.1], hipRot: [0.2, 0, 0], spine: [0.6, 0, 0.05], head: [-0.6, 0.1, 0.2],
  handL: [0.46, 0.7, 0.5], handR: [-0.46, 0.7, 0.5], footL: [0.36, 0.1, 0.3], footR: [-0.3, 0.215, -0.1], footLRot: [0.3, 0], footRRot: [-0.3, 0.7], kneeL: [0.3, 0, 0.95] }, listen);
// Up again with both arms opening into a crown of branches.
const rise = P({ hip: [0, -0.24, -0.04], hipRot: [0.2, 0, 0], spine: [0.2, 0, 0], head: [-0.3, 0, 0],
  handL: [0.62, 1.05, 0.5], elbowL: [1, -0.4, -0.2], fingerL: [0.4, 0.5, 0.8], handR: [-0.62, 1.05, 0.5], elbowR: [-1, -0.4, -0.2],
  fingerR: [-0.4, 0.5, 0.8], thumbL: [0, 0, -1], thumbR: [0, 0, -1], curlL: [0.1, 0, 0.1], curlR: [0.1, 0, 0.1],
  footL: [0.4, 0.1, 0.08], footR: [-0.4, 0.1, -0.08], footLRot: [0.42, 0], footRRot: [-0.48, 0], kneeL: [0, 0, 0], kneeR: [0, 0, 0] }, listen);
const crown = P({ hip: [0, -0.02, 0], hipRot: [-0.06, 0, 0], spine: [-0.2, 0, 0], head: [-0.35, 0, 0],
  handL: [0.82, 2.04, 0.06], elbowL: [1, -0.7, 0], fingerL: [0.35, 1, 0], handR: [-0.82, 2.04, 0.06], elbowR: [-1, -0.7, 0], fingerR: [-0.35, 1, 0],
  footL: [0.32, 0.1, 0.06], footR: [-0.32, 0.1, -0.06] }, rise);
// Arms wide, then one clap, and the hands stay shut.
const wide = P({ hip: [0, -0.14, -0.06], hipRot: [0, 0, 0], spine: [-0.14, 0, 0], head: [-0.15, 0, 0],
  handL: [1.05, 1.48, 0.08], elbowL: [0.4, -1, -0.3], fingerL: [0.6, 0, 1], thumbL: [0, 1, 0], curlL: [0.08, 0, 0.1],
  handR: [-1.05, 1.48, 0.08], elbowR: [-0.4, -1, -0.3], fingerR: [-0.6, 0, 1], thumbR: [0, 1, 0], curlR: [0.08, 0, 0.1],
  footL: [0.34, 0.1, 0.06], footR: [-0.34, 0.1, -0.08] });
const shut = P({ hip: [0, -0.22, 0.08], hipRot: [0.14, 0, 0], spine: [0.22, 0, 0], head: [-0.25, 0, 0],
  handL: [0.05, 1.38, 0.72], elbowL: [1, -0.5, 0], fingerL: [-0.05, 0.75, 0.7], handR: [-0.05, 1.38, 0.72], elbowR: [-1, -0.5, 0],
  fingerR: [0.05, 0.75, 0.7] }, wide);
// Bent, breathing out, both arms hanging beside the apron.
const spent = P({ hip: [0, -0.16, -0.1], hipRot: [0.24, 0, 0], spine: [0.58, 0, 0], head: [-0.5, 0, 0.1],
  handL: [0.6, 0.72, 0.3], elbowL: [1, 0, -0.5], fingerL: [0, -1, 0.15], thumbL: [-0.5, 0, 0.85], curlL: [0.35, 0.3, 0.3],
  handR: [-0.6, 0.72, 0.3], elbowR: [-1, 0, -0.5], fingerR: [0, -1, 0.15], thumbR: [0.5, 0, 0.85], curlR: [0.35, 0.3, 0.3],
  footL: [0.32, 0.1, 0.06], footR: [-0.32, 0.1, -0.06] });

// What he looks like when it is done to him.
const struck = P({ hip: [0, -0.12, -0.18], hipRot: [-0.26, 0.2, -0.1], spine: [-0.3, -0.2, -0.1], head: [0.35, 0.2, -0.2],
  handL: [0.74, 1.25, 0.1], handR: [-0.8, 1.05, 0.04], footL: [0.32, 0.1, -0.24], footR: [-0.34, 0.1, 0.04] }, loose);
const struck2 = P({ hip: [0.06, -0.26, -0.08], hipRot: [0.26, -0.3, 0.14], spine: [0.34, 0.25, 0.1], head: [-0.2, 0.45, 0.2],
  handL: [0.52, 0.78, 0.4], handR: [-0.55, 0.7, 0.42] }, struck);
const airborne = P({ hip: [0, 0.1, 0], hipRot: [-1.3, 0.1, 0], spine: [-0.28, 0, 0], head: [-0.2, 0, 0], handL: [0.85, 0.85, -0.1], handR: [-0.85, 0.8, -0.1],
  footL: [0.36, 0.8, 0.5], footR: [-0.34, 0.6, 0.56], footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);

export const IBO_CINE: FighterStyle['cine'] = {
  sign: [key(0, S), key(0.55, sign, easeInOutCubic), key(1, P({ hip: [0, -0.11, 0], head: [0.04, -0.08, -0.08] }, sign))],
  charge: heels([key(0, S), key(0.13, genuflect), key(0.32, listen, easeInOutCubic), key(1, P({ hip: [0, -0.495, 0.14], head: [-0.95, 0.2, 0.42] }, listen))]),
  release: heels([key(0, listen), key(0.28, genuflect), key(0.45, rise), key(0.9, crown, easeOutCubic), key(1, crown)]),
  strike: [key(0, rise), key(0.2, palm, easeOutExpo), key(0.3, palm), key(0.38, P({ hipRot: [0.14, 0.6, 0], spine: [0.2, 0.6, -0.1],
    handL: [0.82, 1.08, -0.1] }, forearm), easeInOutCubic), key(0.55, forearm, easeOutExpo), key(0.66, forearm),
    key(0.76, P({ hip: [-0.06, -0.42, -0.06], handR: [-0.38, 0.45, 0.45] }, heave), easeInOutCubic), key(0.9, heave, easeOutExpo), key(1, heave)],
  finish: [key(0, heave), key(0.35, wide, easeOutCubic), key(0.55, wide), key(0.66, shut, easeInCubic), key(0.78, P({ hip: [0, -0.24, 0.1] }, shut), easeOutBack), key(1, shut)],
  victim: [key(0, S), key(0.08, struck, easeOutExpo), key(0.3, struck2), key(0.52, struck), key(0.74, struck2), key(1, struck)],
  victimAir: [key(0, struck), key(0.3, airborne, easeOutCubic), key(1, P({ hipRot: [-1.55, 0.1, 0] }, airborne))],
  aftermath: [key(0, shut), key(0.4, spent), key(0.7, P({ hip: [0, -0.19, -0.1], spine: [0.64, 0, 0] }, spent)), key(1, spent)],
};
