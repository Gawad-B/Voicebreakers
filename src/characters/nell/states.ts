/** What Nell does when she is not striking: hidden behind her cards, struck, flat on the wall, and a round's two ends. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { FLAT } from './bigMoves';
import { FIST, FLOOR, NELL_STANCE as S, nellPose as P } from './stance';

const TURN = Math.PI * 2;

/** Fists that keep their rods while the rest of her has lost hold of itself. */
export const loose = P({ fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 1, 0], thumbR: [0, 1, 0], elbowL: [1, 0, -0.5],
  elbowR: [-1, 0, -0.5], curlL: FIST, curlR: FIST });

// Both cards aslant before her like the leaves of a folding screen, and her face in the gap between them.
const guard = P({ hip: [0.03, -0.2, -0.06], hipRot: [0.2, 0.2, 0.06], spine: [0.2, 0, -0.1], head: [0.02, -0.15, -0.2],
  handR: [-0.3, 0.7, 0.34], elbowR: [-1, -0.5, -0.5], handL: [0.34, 0.76, 0.3], elbowL: [1, -0.5, -0.5],
  footR: [-0.11, FLOOR, 0.19], footRRot: [-0.25, 0], footL: [0.12, 0.14, -0.15], footLRot: [0.7, 0.6] });
const shoved = P({ hip: [0, -0.36, -0.2], spine: [0.06, 0, 0], head: [-0.15, -0.15, -0.1], handR: [-0.3, 0.72, 0.24], handL: [0.33, 0.78, 0.2] }, guard);

// The spectacles slip and she goes after them, nose first and fingers under them.
const afterL = P({ hip: [0.08, -0.3, 0.06], hipRot: [0.45, 0.1, -0.1], spine: [0.36, 0.1, -0.12], head: [0.15, 0.3, -0.25],
  handL: [0.42, 0.66, 0.48], elbowL: [1, -0.2, -0.3], handR: [-0.52, 0.86, 0.02], footR: [-0.2, FLOOR, 0.3],
  footRRot: [-0.2, 0], footL: [0.22, FLOOR, -0.2], footLRot: [0.5, 0] }, loose);
const afterR = P({ hip: [-0.08, -0.34, 0.02], hipRot: [0.5, -0.2, 0.12], spine: [0.4, -0.15, 0.14], head: [0.1, -0.35, 0.3],
  handR: [-0.42, 0.56, 0.46], elbowR: [-1, -0.2, -0.3], handL: [0.52, 0.9, 0.02], footR: [-0.24, FLOOR, 0.2],
  footL: [0.18, FLOOR, -0.28] }, afterL);

// Struck off her feet: the puppets fly up over her.
const dropped = P({ hip: [0, 0.02, -0.04], hipRot: [-0.6, 0.2, 0.18], spine: [-0.24, 0.1, 0], head: [0.3, -0.2, 0.2], handL: [0.52, 1.44, 0.14],
  handR: [-0.56, 1.3, 0.1], footL: [0.16, 0.5, 0.36], footR: [-0.14, 0.3, 0.12], footLRot: [0.3, 0.6], footRRot: [-0.3, 0.8] }, loose);
const sinking = P({ hipRot: [-0.22, 0.2, 0.12], spine: [0.2, 0.1, 0], head: [0.4, -0.2, 0.25], handL: [0.5, 1.2, 0.1],
  handR: [-0.54, 1.08, 0.1], footL: [0.16, 0.34, -0.08], footR: [-0.14, 0.22, 0.14] }, dropped);

// Spread on the wall like a cut-out pasted to it, and down it without bending.
const pinned = P({ hip: [0, -0.02, -0.18], hipRot: [0, 0, 0], spine: [-0.04, 0, 0], head: [-0.1, 0, -0.35], handL: [0.62, 1.18, -0.2],
  elbowL: [0.3, -1, 0], fingerL: [1, 0, 0], thumbL: [0, 1, 0], handR: [-0.62, 1.02, -0.2], elbowR: [-0.3, -1, 0], fingerR: [-1, 0, 0],
  thumbR: [0, 1, 0], footL: [0.34, 0.14, -0.16], footR: [-0.34, 0.12, -0.16], footLRot: [1.2, 0.2], footRRot: [-1.2, 0.2] }, loose);
const slid = P({ hip: [0, -0.34, -0.18], handL: [0.62, 0.88, -0.2], handR: [-0.62, 0.72, -0.2], footL: [0.44, FLOOR, -0.14],
  footR: [-0.44, FLOOR, -0.14], head: [0.1, 0, -0.5], kneeL: [1, 0, 0.25], kneeR: [-1, 0, 0.25] }, pinned);

// Out of nowhere, still edge on and as flat as she went, then round and open.
const edge = P({ spin: [1.57], hip: [0, -0.04, 0], handR: [-0.34, 0.62, 0.08], fingerR: [0, 0, 0], handL: [0.24, 0.68, 0.06], fingerL: [0, 0, 0] }, FLAT);
const opening = P({ spin: [0.5], hip: [0, -0.16, 0], handR: [-0.44, 0.8, 0.1] }, FLAT);

// The heron takes off and takes her by the arm.
const hauled = P({ hip: [0, -0.02, 0], hipRot: [0.06, 0.2, -0.12], spine: [-0.1, 0, -0.12], head: [-0.5, -0.2, 0.1], handL: [0.13, 1.56, 0.1],
  elbowL: [1, 0, 0], handR: [-0.3, 0.72, 0.0], footR: [-0.1, 0.24, 0.06], footRRot: [0, 1.1], footL: [0.1, 0.34, -0.2],
  footLRot: [0.2, 1.1] });
const coiled = P({ hip: [0, -0.38, 0], hipRot: [0.3, 0.2, 0], spine: [0.2, 0, 0], head: [-0.5, -0.2, 0], handL: [0.2, 0.9, 0.24],
  handR: [-0.3, 0.6, 0.1] });

// Sliding on her slippers, the coat left behind her.
const sliding = P({ hip: [0, -0.3, 0.04], hipRot: [0.38, 1.25, 0], spine: [0.18, 0.15, 0], head: [-0.45, -1.3, 0], handR: [-0.1, 0.82, 0.5],
  handL: [0.2, 0.94, -0.4], elbowL: [1, 0, -0.5], footR: [-0.08, FLOOR, 0.4], footRRot: [1.1, 0], footL: [0.1, FLOOR, -0.34],
  footLRot: [1.4, 0] });

// Lying on her side, both fists by her chest so that the cards lie along the floor.
const onSide = P({ hip: [0, -0.64, 0], hipRot: [-0.2, 0, -1.4], spine: [0.1, 0, -0.05], head: [0.2, 0, 0.3], handL: [0.2, 0.16, 0.42],
  elbowL: [0.5, 0, -0.6], handR: [-0.06, 0.1, 0.46], elbowR: [-0.3, 1, 0], footL: [-0.6, 0.12, 0.06], footR: [-0.5, 0.2, 0.3],
  kneeL: [0, 0, 1], kneeR: [0, 0.4, 1], footLRot: [-0.3, 0.3], footRRot: [-0.3, 0.3] }, loose);
// The puppets get up first and pull her after them, as two friends would.
const tugged = P({ hip: [0, -0.56, -0.04], hipRot: [-0.2, 0.3, -0.35], spine: [0.1, 0, -0.1], head: [0.3, -0.2, 0.2], handL: [0.34, 0.9, 0.36],
  elbowL: [1, -0.5, 0], handR: [-0.34, 0.86, 0.44], elbowR: [-1, -0.5, 0], footL: [0.1, FLOOR, -0.2], footR: [-0.3, FLOOR, 0.3],
  kneeL: [0.3, 0, 1], kneeR: [-0.2, 0.3, 1] }, loose);
const swung = P({ hip: [0, -0.16, 0.06], hipRot: [0.2, 0.5, 0], spine: [0, 0, 0], head: [-0.3, -0.5, 0], handL: [0.34, 1.34, 0.34],
  handR: [-0.3, 1.24, 0.44], footL: [0.15, FLOOR, -0.22], footR: [-0.12, 0.12, 0.3], kneeL: [0, 0, 0], kneeR: [0, 0, 0] });

// The rods go out to hook two elbows.
const gather = P({ hip: [0, -0.24, 0], hipRot: [0.24, 0.45, 0], spine: [0.2, 0.06, 0], head: [-0.3, -0.5, 0], handL: [0.4, 1.12, 0.3],
  elbowL: [1, -0.4, -0.3], handR: [-0.38, 0.86, 0.42], elbowR: [-1, -0.4, -0.3] });
const reach = P({ hip: [0, -0.2, 0.24], hipRot: [0.3, 0.1, 0], spine: [0.18, 0, 0], head: [-0.4, -0.1, 0], handL: [0.26, 0.98, 0.8],
  elbowL: [1, -0.5, 0], handR: [-0.26, 0.98, 0.8], elbowR: [-1, -0.5, 0], footR: [-0.14, FLOOR, 0.46], footRRot: [-0.1, 0],
  footL: [0.16, 0.14, -0.2], footLRot: [0.5, 0.6] });
const missed = P({ hip: [0, -0.34, 0.3], hipRot: [0.6, 0.15, 0], spine: [0.3, 0, 0], head: [-0.5, -0.2, 0.2], handL: [0.4, 0.66, 0.72],
  handR: [-0.4, 0.6, 0.72] }, reach);

// Behind her own coat held up like a curtain, then out from it.
const hidden = P({ hip: [0, -0.4, 0], hipRot: [0.25, 0, 0], spine: [0.2, 0, 0], head: [0.4, 0, 0], handR: [-0.25, 0.84, 0.3],
  elbowR: [-1, -0.2, -0.2], handL: [0.25, 0.84, 0.3], elbowL: [1, -0.2, -0.2],
  footR: [-0.09, FLOOR, 0.02], footRRot: [-0.3, 0], footL: [0.09, FLOOR, -0.04], footLRot: [0.3, 0] });
const peeking = P({ hip: [0.14, -0.3, 0], hipRot: [0.2, 0, -0.18], spine: [0.1, 0, -0.2], head: [-0.15, 0, -0.3], handR: [-0.3, 0.86, 0.3],
  handL: [0.5, 0.86, 0.16] }, hidden);
// The dog counts the house, one seat after another.
const count = (turn: number, dip: number): Float32Array => P({ hip: [0, -0.16, 0], hipRot: [0.12, turn * 0.5, 0], spine: [0.08, turn * 0.4, 0],
  head: [-0.2, turn * 0.5, 0], handR: [-0.24 + turn * 0.4, 0.96 - dip, 0.52], elbowR: [-1, -0.5, 0],
  handL: [0.37, 1.0, 0.06], footR: [-0.14, FLOOR, 0.2], footRRot: [-0.2, 0], footL: [0.14, FLOOR, -0.12],
  footLRot: [0.6, 0] });

// Three bows: the dog, the heron, then she herself.
const call = P({ hip: [0, -0.05, 0], hipRot: [0, 0, 0], spine: [-0.04, 0, 0], head: [-0.1, 0, 0], handR: [-0.46, 0.92, 0.22],
  elbowR: [-1, -0.6, -0.2], handL: [0.46, 0.92, 0.22], elbowL: [1, -0.6, -0.2], fingerR: [-0.7, 0, 0.7], fingerL: [0.7, 0, 0.7],
  footR: [-0.07, FLOOR, 0.06], footRRot: [-0.5, 0], footL: [0.08, FLOOR, -0.04], footLRot: [0.5, 0] });
const dogBows = P({ handR: [-0.42, 0.5, 0.42], fingerR: [-0.4, -0.5, 0.75], head: [0.2, -0.7, 0.2], hip: [-0.05, -0.16, 0] }, call);
const heronBows = P({ handL: [0.42, 0.5, 0.42], fingerL: [0.4, -0.5, 0.75], head: [0.2, 0.7, -0.2], hip: [0.05, -0.16, 0] }, call);
const sheBows = P({ hip: [0, -0.16, -0.14], hipRot: [0.85, 0, 0], spine: [0.4, 0, 0], head: [-0.25, 0, 0], handR: [-0.54, 0.74, 0.1],
  handL: [0.54, 0.74, 0.1], footR: [-0.06, FLOOR, 0.14], footL: [0.1, 0.12, -0.2], footLRot: [0.5, 0.7] }, call);

// Sat down in the coat, one of them on each knee.
const sat = P({ hip: [0, -0.54, -0.12], hipRot: [-0.04, 0, 0], spine: [0.3, 0, 0], head: [0.5, 0.1, 0.12], handR: [-0.38, 0.46, 0.22],
  elbowR: [-1, 0, -0.6], handL: [0.38, 0.46, 0.22], elbowL: [1, 0, -0.6], footR: [-0.34, FLOOR, 0.36], footL: [0.34, FLOOR, 0.36], footRRot: [0.5, 0], footLRot: [-0.5, 0],
  kneeR: [-0.8, 0, 0.6], kneeL: [0.8, 0, 0.6] });
const plonk = P({ hip: [0, -0.4, -0.16], spine: [0, 0, 0], head: [-0.2, 0, 0], handR: [-0.5, 0.86, 0.2], handL: [0.5, 0.86, 0.2] }, sat);
const slumped = P({ spine: [0.46, 0, 0.04], head: [0.62, -0.15, -0.1] }, sat);

export const NELL_STATES: FighterStyle['states'] = {
  guard: [key(0, S), key(4, guard, easeOutCubic)],
  guardHit: [key(0, guard), key(4, shoved, easeOutExpo), key(15, guard, easeInOutCubic)],
  stagger: [key(0, guard), key(7, afterL, easeOutExpo), key(18, P({ handL: [0.36, 0.52, 0.52] }, afterL)), key(32, afterR),
    key(44, P({ handR: [-0.36, 0.68, 0.5] }, afterR)), key(60, afterL), key(80, afterL)],
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
  // A half turn on her toes, the chin over the shoulder, and on round to face the back of whoever struck.
  perfectGuard: [key(0, guard), key(4, P({ spin: [1.7], head: [-0.2, -0.9, 0] }, FLAT), easeOutCubic),
    key(9, P({ spin: [3.1], head: [-0.15, 1.35, 0.15], spine: [-0.08, 0.5, 0] }, FLAT), easeOutCubic),
    key(22, P({ spin: [3.3], head: [-0.15, 1.35, 0.15], spine: [-0.08, 0.5, 0] }, FLAT)), key(34, P({ spin: [TURN] }))],
  splat: [key(0, pinned), key(14, pinned), key(18, pinned), key(46, slid, easeInCubic)],
  slip: [key(0, edge), key(4, opening, easeOutCubic), key(7, FLAT, easeOutBack), key(9, FLAT), key(12, S)],
  chase: [key(0, coiled), key(3, hauled, easeOutExpo), key(12, hauled)],
  dash: [key(0, S), key(4, sliding, easeOutExpo), key(11, sliding), key(14, S)],
  down: [key(0, onSide)],
  getup: [key(0, onSide), key(8, tugged, easeInOutCubic), key(16, swung, easeInCubic), key(22, S, easeOutCubic)],
  grab: grabKeys(S, reach, missed).map((k) => (k.t === 3 ? key(3, gather) : k.t === 6 ? key(6, reach, (x) => x) : k)),
  intro: [key(0, hidden), key(14, hidden), key(24, peeking, easeOutBack), key(36, peeking), key(46, count(-0.6, 0), easeInOutCubic),
    key(50, count(-0.6, 0.1)), key(56, count(-0.1, 0)), key(60, count(-0.1, 0.1)), key(66, count(0.4, 0)), key(70, count(0.4, 0.1)),
    key(78, count(0.4, 0)), key(92, S)],
  win: [key(0, S), key(14, call, easeOutBack), key(24, call), key(34, dogBows, easeOutCubic), key(46, call), key(58, heronBows, easeOutCubic),
    key(70, call), key(92, sheBows, easeInOutCubic), key(130, sheBows), key(160, call), key(400, call)],
  lose: [key(0, loose), key(14, plonk, easeInCubic), key(26, sat, easeOutBack), key(60, sat), key(100, slumped), key(400, slumped)],
};
