/** What Marlo does when he is not striking: guard, the blows he takes, the floor, the lamp's ride, and a round's two ends. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { HUNG } from './bigMoves';
import { FIST, FLAT_L, FLAT_R, FLOOR, MARLO_STANCE as S, marloPose as P } from './stance';

/** Slack gloves, for a body that has lost hold of itself. */
export const loose = P({ curlL: [0.4, 0.35, 0.3], curlR: [0.4, 0.35, 0.3], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0],
  thumbR: [0, 0, 0], elbowL: [1, 0, -0.5], elbowR: [-1, 0, -0.5] });

// Turned into it as into spray: both forearms before the chest, one fist above the other, the face free over them.
const guard = P({ hip: [0, -0.22, -0.02], hipRot: [0.1, -0.5, 0], spine: [0.14, -0.12, 0], head: [0.2, 0.6, 0],
  handL: [0.15, 1.05, 0.37], elbowL: [1, -0.7, 0], thumbL: [0, 1, 0], curlL: FIST,
  handR: [-0.13, 1.14, 0.4], elbowR: [-1, -0.7, 0], thumbR: [0, 1, 0], curlR: FIST,
  footL: [0.22, FLOOR, 0.28], footLRot: [-0.25, 0], footR: [-0.24, FLOOR, -0.2], footRRot: [-0.95, 0] });
const shoved = P({ hip: [0, -0.27, -0.16], spine: [0.02, -0.18, 0], head: [0.1, 0.85, 0], handL: [0.13, 1.06, 0.28], handR: [-0.15, 1.18, 0.32] }, guard);

// The arm wipes across and out; the lamp comes over the shoulder, and he turns his face from his own light.
const wiped = P({ hip: [0.02, -0.14, -0.02], hipRot: [0.06, 0.1, 0], spine: [0.08, 0.22, 0.1], head: [0.45, 0.95, 0.1],
  handL: [0.68, 1.46, 0.3], elbowL: [0.4, -1, 0], fingerL: [0.8, 0.5, 0.2], thumbL: [0, 1, 0], ...FLAT_L,
  handR: [-0.3, 0.95, 0.2], elbowR: [-1, -0.4, -0.5], curlR: FIST });
const wiping = P({ hip: [0, -0.15, -0.02], hipRot: [0.08, -0.3, 0], head: [0.3, 0.7, 0], handL: [0.02, 1.56, 0.46], fingerL: [-0.8, 0.4, 0] }, wiped);

// Guard broken: he feels for the rail that ought to be there, on one side and then the other.
const feelL = P({ hip: [0.12, -0.2, -0.04], hipRot: [0.12, 0.15, -0.14], spine: [0.2, 0.2, -0.18], head: [0.5, 0.55, -0.15],
  handL: [0.62, 0.94, 0.28], elbowL: [1, 0, -0.5], fingerL: [0.3, -0.2, 1], thumbL: [-1, 0, 0], ...FLAT_L,
  handR: [-0.38, 1.06, 0.14], footL: [0.36, FLOOR, 0.1], footR: [-0.2, FLOOR, -0.22] }, loose);
const feelR = P({ hip: [-0.11, -0.2, -0.08], hipRot: [0.06, -0.3, 0.14], spine: [0.15, -0.25, 0.18], head: [0.5, -0.45, 0.15],
  handR: [-0.62, 0.94, 0.22], elbowR: [-1, 0, -0.5], fingerR: [-0.3, -0.2, 1], thumbR: [1, 0, 0], ...FLAT_R,
  handL: [0.36, 1.1, 0.2], footL: [0.22, FLOOR, 0.14], footR: [-0.38, FLOOR, -0.14] }, loose);

// Broken in the air: off the light, tipped back, grabbing for it.
const dropped = P({ hip: [0, 0.02, -0.04], hipRot: [-0.65, -0.2, 0.16], spine: [-0.25, 0.1, 0], head: [0.1, 0.2, 0.2], handL: [0.52, 1.66, 0.22],
  handR: [-0.62, 1.4, 0.18], footL: [0.2, 0.55, 0.42], footR: [-0.2, 0.3, 0.12], footLRot: [0.3, 0.6], footRRot: [-0.3, 0.8] }, loose);
const sinking = P({ hipRot: [-0.25, -0.2, 0.12], spine: [0.15, 0.1, 0], head: [0.4, 0.2, 0.25], handL: [0.56, 1.25, 0.16],
  handR: [-0.56, 1.16, 0.14], footL: [0.2, 0.36, -0.08], footR: [-0.2, 0.24, 0.14] }, dropped);

// Flat on his back against the wall, then down it, the cap tipped over his eyes.
const pinned = P({ hip: [0, -0.04, -0.16], hipRot: [-0.04, 0, 0], spine: [-0.08, 0, 0], head: [-0.25, 0, -0.12], handL: [0.66, 1.2, -0.24],
  elbowL: [1, -0.4, 0], fingerL: [1, -0.3, 0], thumbL: [0, 0, 1], ...FLAT_L, handR: [-0.66, 1.14, -0.24], elbowR: [-1, -0.4, 0],
  fingerR: [-1, -0.3, 0], thumbR: [0, 0, 1], ...FLAT_R, footL: [0.36, 0.14, -0.14], footR: [-0.38, FLOOR, -0.12], footLRot: [0.5, 0.3],
  footRRot: [-0.5, 0.3] }, loose);
const slid = P({ hip: [0, -0.48, -0.1], hipRot: [-0.06, 0, -0.05], spine: [0.3, 0, -0.08], head: [0.75, 0, -0.2], handL: [0.46, 0.42, -0.08],
  fingerL: [0.2, -1, 0.2], handR: [-0.48, 0.4, -0.08], fingerR: [-0.2, -1, 0.2], footL: [0.32, FLOOR, 0.42], footR: [-0.34, FLOOR, 0.34],
  kneeL: [0.35, 0, 1], kneeR: [-0.35, 0, 1], footLRot: [0.4, 0], footRRot: [-0.4, 0] }, pinned);

// Out of a flash with a step to the side, the forearm before his eyes.
const flashed = P({ hip: [0.14, -0.2, 0], hipRot: [0.06, -0.35, -0.08], spine: [0.1, -0.1, 0], head: [0.3, 0.45, 0.1], handL: [-0.02, 1.5, 0.42],
  elbowL: [1, -0.4, 0.4], fingerL: [-1, 0.2, 0], thumbL: [0, 0, -1], ...FLAT_L, handR: [-0.4, 0.92, 0.04], curlR: FIST,
  footL: [0.44, FLOOR, 0.14], footR: [-0.14, FLOOR, -0.14] });
const arriving = P({ hip: [-0.02, -0.24, 0], handL: [0.04, 1.46, 0.42], footL: [0.26, 0.2, 0.14], footR: [-0.3, FLOOR, -0.12] }, flashed);

// The fist goes first, straight up, and he follows it.
const coiled = P({ hip: [0, -0.34, 0], hipRot: [0.2, -0.3, 0], spine: [0.15, -0.1, 0], head: [-0.6, 0.35, 0], handR: [-0.28, 1.1, 0.24],
  elbowR: [-1, -0.6, 0], fingerR: [0, 1, 0], curlR: FIST, handL: [0.34, 0.8, 0.14], curlL: FIST });
const fistUp = P({ hip: [0, 0.06, 0], hipRot: [-0.05, 0.15, 0], spine: [-0.1, 0.2, 0], head: [-0.6, -0.3, 0], handR: [-0.16, 2.12, 0.16],
  elbowR: [-1, 0, 0.2], fingerR: [0, 1, 0], thumbR: [1, 0, 0], curlR: FIST, handL: [0.38, 0.92, -0.04], elbowL: [1, -0.2, -0.6], curlL: FIST,
  footL: [0.13, 0.14, 0.04], footR: [-0.14, 0.24, -0.16], footLRot: [0.1, 0.8], footRRot: [-0.1, 1.0] });

// Shoulder first into the wind, chin down, the right fist waiting; the boots close under him.
const charge = P({ hip: [0, -0.2, 0.08], hipRot: [0.45, -1.05, 0], spine: [0.18, -0.2, 0], head: [0.05, 1.1, 0.1], handL: [0.06, 1.12, 0.6],
  elbowL: [0.8, -0.4, 1], fingerL: [0, 0, 0], thumbL: [0, 1, 0], curlL: FIST, handR: [-0.3, 1.04, -0.24], elbowR: [-0.8, 0, -1],
  fingerR: [0, 0, 1], curlR: FIST, footL: [0.1, FLOOR, 0.2], footR: [-0.1, 0.13, -0.14], footLRot: [-0.5, 0.1], footRRot: [-0.8, 0.45] });

// Hanging from the straps and swinging a little, as anything on a rope does.
function hanging(): Key[] {
  const sway = (k: number, lift: number): Float32Array => P({ hip: [k * 0.05, lift * 0.02, 0], hipRot: [lift * 0.03, -0.2 + k * 0.05, -k * 0.07],
    spine: [0, 0, k * 0.03], head: [0.1, 0.22, k * 0.04], footL: [0.17 + k * 0.09, 0.42 + lift * 0.025, 0.14 + lift * 0.04],
    footR: [-0.18 + k * 0.09, 0.16 - lift * 0.02, -0.08 - lift * 0.05], handL: [0.22 + k * 0.035, 1.3 + lift * 0.02, 0.34],
    handR: [-0.24 + k * 0.035, 1.2 - lift * 0.02, 0.28] }, HUNG);
  const around = [sway(0, 1), sway(1, 0), sway(0, -1), sway(-1, 0)];
  return Array.from({ length: 41 }, (_, i) => key(i * 32, around[i % 4]!));
}

// Laid out on his left side, so that the lamp stays off the floor.
const onSide = P({ hip: [0, -0.66, 0], hipRot: [-0.3, 0, -1.36], spine: [0.05, 0, -0.05], head: [0.15, 0, 0.2], handL: [0.3, 0.1, 0.42],
  elbowL: [0.5, 0, -0.6], handR: [0.12, 0.34, 0.36], elbowR: [-0.3, 1, 0], footL: [-0.66, 0.155, 0.06], footR: [-0.56, 0.24, 0.3],
  kneeL: [0, 0, 1], kneeR: [0, 0.4, 1], footLRot: [-0.3, 0.3], footRRot: [-0.3, 0.3] }, loose);
// One knee down, a hand on the other, and up with a grunt.
const onKnee = P({ hip: [0, -0.46, -0.06], hipRot: [0.16, -0.1, 0], spine: [0.34, 0, 0], head: [0.3, 0.1, 0], handL: [0.24, 0.74, 0.36],
  elbowL: [1, 0.2, -0.2], fingerL: [-0.4, -0.7, 0.6], thumbL: [-1, 0, 0], curlL: [0.5, 0.4, 0.3], handR: [-0.3, 0.1, 0.18], elbowR: [-1, 0, -0.3],
  fingerR: [0, -1, 0.2], curlR: FIST, footL: [0.22, FLOOR, 0.3], footR: [-0.2, 0.13, -0.46], footRRot: [-0.1, 1.2], kneeR: [0, -1, 0.5] });
const grunt = P({ hip: [0, -0.32, -0.04], hipRot: [0.35, -0.2, 0], spine: [0.22, 0, 0], head: [0.1, 0.2, 0], handL: [0.24, 0.8, 0.36],
  handR: [-0.34, 0.86, 0.06], fingerR: [0, -0.3, 1], footR: [-0.24, FLOOR, -0.24], footRRot: [-0.45, 0], kneeR: [0, 0, 0] }, onKnee);

// The reach: both gloves out for collar and belt.
const gather = P({ ...FLAT_L, ...FLAT_R, hip: [0, -0.2, -0.1], hipRot: [0.14, -0.15, 0], spine: [0.1, 0, 0], head: [0, 0.15, 0],
  handL: [0.42, 1.2, 0.14], elbowL: [1, -0.4, -0.4], handR: [-0.42, 0.98, 0.1], elbowR: [-1, -0.2, -0.5], fingerL: [0, 0.3, 1],
  fingerR: [0, -0.2, 1] });
const reach = P({ hip: [0, -0.2, 0.26], hipRot: [0.24, -0.05, 0], spine: [0.18, 0, 0], head: [-0.2, 0.05, 0], handL: [0.14, 1.37, 0.94],
  elbowL: [1, -0.5, 0], handR: [-0.14, 0.98, 0.92], elbowR: [-1, -0.3, 0], thumbL: [0, 1, 0], thumbR: [0, 1, 0], footL: [0.26, FLOOR, 0.52],
  footR: [-0.24, 0.16, -0.18], footRRot: [-0.4, 0.6] }, gather);
const missed = P({ hip: [0.03, -0.34, 0.3], hipRot: [0.5, -0.1, 0.05], spine: [0.3, 0, 0], head: [-0.3, 0.1, 0.1], handL: [0.3, 0.72, 0.74],
  handR: [-0.3, 0.55, 0.72], fingerL: [0, -0.5, 1], fingerR: [0, -0.5, 1], footL: [0.26, FLOOR, 0.54], footR: [-0.26, 0.18, -0.1],
  footRRot: [-0.4, 0.7] }, reach);

// Down the last steps: the lower boot feels for the next, the other still on the one above.
const onStep = P({ hip: [0, 0.14, -0.08], hipRot: [0.06, -0.1, 0], spine: [0.04, 0, 0], head: [0.4, 0.1, 0], handL: [0.3, 1.14, 0.18],
  handR: [-0.4, 0.88, 0.04], fingerR: [0, -1, 0], curlR: FIST, footL: [0.2, FLOOR, 0.24], footR: [-0.2, 0.42, -0.14], footLRot: [0.1, 0.2],
  footRRot: [-0.1, 0] });
const between = P({ hip: [0, -0.1, 0.0], head: [0.4, 0.1, 0], handL: [0.3, 1.06, 0.2], handR: [-0.41, 0.85, 0.06], footL: [0.22, FLOOR, 0.1],
  footR: [-0.2, 0.28, 0.06] }, onStep);
const downStep = P({ hip: [0, -0.06, 0], head: [0.3, 0.1, 0], handL: [0.29, 1.02, 0.24], handR: [-0.41, 0.86, 0.06],
  footL: [0.22, FLOOR, -0.02], footR: [-0.22, FLOOR, 0.1], footRRot: [-0.3, 0] }, onStep);
// The oil can set down beside him, with care.
const canDown = P({ hip: [-0.04, -0.46, -0.1], hipRot: [0.38, -0.25, -0.06], spine: [0.2, -0.1, -0.08], head: [0.35, 0.3, 0],
  handR: [-0.56, 0.4, 0.14], elbowR: [-1, 0, -0.4], fingerR: [0, -1, 0], thumbR: [0, 0, 1], curlR: [0.9, 0.8, 0.6], handL: [0.24, 0.72, 0.28],
  elbowL: [1, 0, -0.4], footL: [0.24, FLOOR, 0.18], footR: [-0.24, FLOOR, -0.14] });
const upright = P({ hip: [0, -0.06, 0], hipRot: [0, -0.15, 0], spine: [0, 0, 0], head: [0.1, 0.15, 0], handL: [0.36, 0.92, 0.08],
  handR: [-0.36, 0.92, 0.04] });
const roll1 = P({ spine: [-0.14, 0.18, 0], head: [-0.1, -0.02, 0.1], handL: [0.45, 1.02, -0.1], handR: [-0.38, 0.98, 0.14] }, upright);
const roll2 = P({ spine: [-0.08, -0.18, 0], head: [-0.15, 0.3, -0.1], handL: [0.38, 1.0, 0.16], handR: [-0.4, 1.04, -0.14] }, upright);

// His back to the light, his arms folded along a rail nobody else sees, looking out to sea.
const atRail = P({ spin: [1.9], hip: [0, -0.1, -0.14], hipRot: [0.36, 0, 0], spine: [0.2, 0, 0], head: [-0.55, 0.3, 0],
  handL: [-0.14, 1.12, 0.47], elbowL: [1, -0.25, -0.1], fingerL: [-1, 0, 0.1], thumbL: [0, 0, -1], curlL: [0.35, 0.3, 0.2],
  handR: [0.14, 1.07, 0.53], elbowR: [-1, -0.25, -0.1], fingerR: [1, 0, 0.1], thumbR: [0, 0, -1], curlR: [0.35, 0.3, 0.2],
  footL: [0.2, FLOOR, 0.0], footR: [-0.22, 0.13, -0.24], footLRot: [0.3, 0], footRRot: [-0.3, 0.6] });
const turning = P({ spin: [0.95], hip: [0, -0.1, 0], head: [0, 0.6, 0], handL: [0.3, 1.0, 0.2], handR: [-0.3, 1.0, 0.2],
  footL: [0.22, 0.16, 0.06], footR: [-0.22, FLOOR, -0.08] });
const gazing = P({ head: [-0.6, -0.3, 0.06], hip: [0.05, -0.11, -0.14] }, atRail);

// Sat on a step, he draws the back of his glove across his brow.
const sat = P({ hip: [0, -0.46, -0.24], hipRot: [0.12, -0.2, 0], spine: [0.34, 0, 0], head: [0.42, 0.2, 0], handL: [0.24, 0.66, 0.3],
  elbowL: [1, 0.1, -0.3], fingerL: [-0.4, -0.5, 0.75], thumbL: [-1, 0, -0.5], curlL: [0.45, 0.35, 0.3], handR: [-0.24, 0.66, 0.3],
  elbowR: [-1, 0.1, -0.3], fingerR: [0.4, -0.5, 0.75], thumbR: [1, 0, -0.5], curlR: [0.45, 0.35, 0.3], footL: [0.27, FLOOR, 0.3],
  footR: [-0.27, FLOOR, 0.22], footLRot: [0.3, 0], footRRot: [-0.3, 0] });
const brow = (x: number, z: number, tilt: number): Float32Array => P({ hip: [0, -0.46, -0.24], head: [0.3, 0.2 + tilt, tilt * 0.4],
  handL: [x, 1.175, z], elbowL: [1, -0.6, 0.3], fingerL: [-1, 0.2, -0.15], thumbL: [0, -1, 0], curlL: [0.3, 0.2, 0.2] }, sat);
const spent = P({ spine: [0.5, 0, 0], head: [0.65, 0.2, 0.05] }, sat);
const plonk = P({ hip: [0, -0.3, -0.18], hipRot: [0.4, -0.2, 0], handL: [0.5, 0.9, 0.2], handR: [-0.5, 0.9, 0.2] }, sat);

export const MARLO_STATES: FighterStyle['states'] = {
  guard: [key(0, S), key(5, guard, easeOutCubic)],
  guardHit: [key(0, guard), key(4, shoved, easeOutExpo), key(15, guard, easeInOutCubic)],
  stagger: [key(0, guard), key(6, feelL, easeOutExpo), key(20, P({ handL: [0.66, 0.9, 0.12] }, feelL)), key(36, feelR), key(50, P({ handR: [-0.66, 0.9, 0.38] }, feelR)),
    key(66, feelL), key(80, feelL)],
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
  perfectGuard: [key(0, guard), key(3, wiping, easeInCubic), key(7, wiped, easeOutCubic), key(24, wiped), key(34, S)],
  splat: [key(0, pinned), key(14, pinned), key(18, pinned), key(46, slid, easeInCubic)],
  slip: [key(0, arriving), key(4, flashed, easeOutCubic), key(8, flashed), key(12, S)],
  chase: [key(0, coiled), key(3, fistUp, easeOutExpo), key(12, fistUp)],
  // The right glove goes round the hip, not through it.
  dash: [key(0, S), key(2, P({ handR: [-0.56, 1.12, 0.02] }, charge)), key(4, charge, easeOutCubic), key(11, charge), key(14, S)],
  hover: hanging(),
  down: [key(0, onSide)],
  getup: [key(0, onSide), key(8, onKnee, easeInOutCubic), key(13, onKnee), key(17, grunt, easeInCubic), key(22, S, easeOutCubic)],
  grab: grabKeys(S, reach, missed).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k.t === 6 ? key(6, reach, (x) => x) : k)),
  intro: [key(0, onStep), key(12, between), key(20, downStep), key(26, downStep), key(40, canDown, easeInOutCubic), key(47, canDown),
    key(60, upright), key(66, roll1), key(72, roll2), key(78, roll1), key(92, S)],
  win: [key(0, S), key(14, turning, easeInCubic), key(30, atRail, easeOutBack), key(80, atRail), key(130, gazing), key(400, gazing)],
  lose: [key(0, loose), key(14, plonk, easeInCubic), key(24, sat, easeOutBack), key(42, sat), key(54, brow(0.21, 0.25, 0.18), easeOutCubic),
    key(78, brow(-0.04, 0.26, -0.14)), key(90, brow(-0.04, 0.26, -0.14)), key(106, sat), key(130, spent), key(400, spent)],
};
