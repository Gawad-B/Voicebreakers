/** What Tavi does when they are not striking: guard, the blows they take, the floor, and the start and end of a round. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { FLAT_L, HOLD_L, HOLD_R, placed, TAVI_STANCE as S, taviPose as P } from './stance';

/** Open hands with nothing in them, for a body that has lost hold of itself. */
export const loose = P({ curlL: [0.4, 0.35, 0.3], curlR: [0.4, 0.35, 0.3], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0],
  thumbR: [0, 0, 0], elbowL: [1, 0, -0.6], elbowR: [-1, 0, -0.6] });

// The satchel brought round to the front, both hands behind it, the head down and aside: one eye past the edge.
const guard = P({ ...HOLD_R, ...HOLD_L, hip: [0.02, -0.26, -0.04], hipRot: [0.25, 0.45, 0], spine: [0.35, 0.1, 0], head: [0.05, -0.5, 0.35],
  handL: [0.16, 0.95, 0.4], elbowL: [1, -1, 0], fingerL: [-0.7, 0.7, 0.1], handR: [-0.13, 0.89, 0.4], elbowR: [-1, -1, 0],
  fingerR: [0.7, 0.7, 0.1], footL: [0.17, 0.092, 0.2], footLRot: [0.25, 0], footR: [-0.16, 0.17, -0.3], footRRot: [-0.4, 0.75] });
// Shoved back onto both heels behind it.
const shoved = P({ hip: [0.02, -0.22, -0.18], hipRot: [-0.05, 0.5, 0], spine: [0.3, 0.1, 0], handL: [0.15, 1.08, 0.22], handR: [-0.13, 1.02, 0.24],
  footL: [0.17, 0.092, 0.14], footLRot: [0.25, -0.3], footR: [-0.16, 0.092, -0.26], footRRot: [-0.4, -0.3] }, guard);

// Stamped like a letter: the bag shoved up into their blow and down on it, the eyes already on the next address.
const lifted = P({ hip: [0, -0.14, 0.02], hipRot: [0.05, 0.2, 0], spine: [0.1, 0, 0], head: [-0.1, -0.2, 0.2], handL: [0.15, 1.34, 0.46],
  handR: [-0.13, 1.3, 0.46] }, guard);
const stamped = P({ hip: [0, -0.3, 0.14], hipRot: [0.35, 0.35, 0], spine: [0.2, 0.1, 0], head: [-0.4, -1.2, 0], handL: [0.15, 1.02, 0.56],
  handR: [-0.13, 0.96, 0.56] }, guard);

/** Backward on both heels, the arms rowing a full turn each, one half a turn behind the other. */
function rowing(): Key[] {
  const keys = [key(0, guard)];
  for (let i = 1; i <= 22; i++) {
    const a = i * 0.9;
    const wob = Math.sin(i * 0.55);
    keys.push(key(i * 5, P({ hip: [wob * 0.06, -0.2, -0.16], hipRot: [-0.35 + wob * 0.1, 0.15 + wob * 0.15, wob * 0.08],
      spine: [-0.15, wob * 0.2, 0], head: [0.4, -0.15 - wob * 0.2, 0], handL: [0.5, 1.16 + Math.sin(a) * 0.34, -0.02 + Math.cos(a) * 0.34],
      elbowL: [1, -0.2, -0.3], handR: [-0.5, 1.16 - Math.sin(a) * 0.34, -0.02 - Math.cos(a) * 0.34], elbowR: [-1, -0.2, -0.3],
      footL: [0.14, 0.092, 0.26 + wob * 0.05], footLRot: [0.15, -0.3], footR: [-0.14, 0.092, -0.02 - wob * 0.05],
      footRRot: [-0.2, -0.3] }, loose)));
  }
  return keys;
}

// Guard broken in the air: the satchel flies up and they go over backward after it.
const dropped = P({ hip: [0, 0.04, -0.06], hipRot: [-0.85, 0.3, 0.2], spine: [-0.25, 0.1, 0], head: [0.1, -0.2, 0.2],
  handL: [0.5, 1.68, -0.1], handR: [-0.62, 1.3, 0.24], footL: [0.16, 0.66, 0.5], footR: [-0.18, 0.3, -0.04], footLRot: [0.2, 0.4],
  footRRot: [-0.3, 1] }, loose);
const sinking = P({ hipRot: [-0.45, 0.3, 0.15], spine: [0.25, 0.1, 0], head: [0.4, -0.2, 0.1], handL: [0.55, 1.32, 0.06],
  handR: [-0.58, 1.1, 0.18], footL: [0.16, 0.34, 0.2], footR: [-0.18, 0.24, -0.1] }, dropped);

// Flat into the wall, spread like a parcel thrown at it, then off it from the top.
const pinned = P({ hip: [0, 0.02, -0.22], hipRot: [0, 0, -0.14], spine: [-0.08, 0, -0.06], head: [-0.15, -1.2, -0.1],
  handL: [0.56, 1.66, -0.28], elbowL: [1, -0.3, 0], fingerL: [0.2, 1, 0], thumbL: [0, 0, 1], handR: [-0.6, 0.86, -0.28], elbowR: [-1, 0.3, 0],
  fingerR: [-0.2, -1, 0], thumbR: [0, 0, 1], footL: [0.2, 0.46, -0.24], footR: [-0.24, 0.1, -0.22], footLRot: [1.3, 0.6],
  footRRot: [-1.3, 0], kneeL: [1, 0.3, 0.3], kneeR: [-1, 0, 0.3] }, loose);
const peeling = P({ hip: [0, -0.04, -0.18], spine: [0.18, 0, -0.06], head: [0.3, -1.1, -0.25], handL: [0.5, 1.4, -0.2] }, pinned);
const slidden = P({ hip: [0.02, -0.52, -0.1], hipRot: [0.3, 0.1, 0.1], spine: [0.45, 0, 0.14], head: [0.55, -0.5, 0.3],
  handL: [0.4, 0.5, -0.14], fingerL: [0, -1, 0], handR: [-0.44, 0.45, -0.1], fingerR: [0, -1, 0], footL: [0.28, 0.092, 0.14],
  footR: [-0.26, 0.092, 0.02], footLRot: [0.7, 0], footRRot: [-0.7, 0], kneeL: [0.4, 0, 1], kneeR: [-0.6, 0, 1] }, pinned);

// Simply there: out of a skid on the heels, sideways to where they were.
const arrived = P({ ...HOLD_R, hip: [0, -0.3, 0], hipRot: [0.1, 0.7, -0.2], spine: [0.25, 0.1, -0.1], head: [-0.25, -0.75, 0.15],
  handL: [0.4, 0.8, -0.1], elbowL: [1, 0, -0.6], handR: [-0.14, 1.04, 0.36], footL: [0.2, 0.092, -0.14], footLRot: [1.1, 0],
  footR: [-0.2, 0.092, 0.34], footRRot: [0.4, -0.3] });
const slipping = P({ spin: [-2.4], hip: [0, -0.4, 0], handL: [0.3, 0.9, 0.1] }, arrived);

// Up after them: three steps climbed on the air, one leg after the other.
const step = (side: 1 | -1, high: number): Float32Array => {
  const up = side > 0 ? 'L' : 'R';
  return P({ ...HOLD_R, ...HOLD_L, hip: [0, high, 0.02], hipRot: [0.15, side * 0.2, 0], spine: [0.1, -side * 0.25, 0], head: [-0.6, 0, 0],
    handL: side > 0 ? [0.22, 0.95, -0.08] : [0.2, 1.34, 0.36], elbowL: [1, -0.3, -0.6],
    handR: side > 0 ? [-0.2, 1.34, 0.36] : [-0.22, 0.95, -0.08], elbowR: [-1, -0.3, -0.6],
    [`foot${up}`]: [side * 0.11, 0.6, 0.32], [`foot${up}Rot`]: [0, 0], [`knee${up}`]: [0, 0.4, 1],
    [`foot${up === 'L' ? 'R' : 'L'}`]: [-side * 0.11, 0.16, -0.18], [`foot${up === 'L' ? 'R' : 'L'}Rot`]: [0, 1.3],
    [`knee${up === 'L' ? 'R' : 'L'}`]: [0, 0, 1] });
};

// On both heel wheels, toes up, sat back as on a sledge with the hands tight in front.
const sledge = P({ ...HOLD_R, ...HOLD_L, hip: [0, -0.34, -0.26], hipRot: [-0.66, 0.25, 0], spine: [0.22, -0.1, 0], head: [0.34, -0.2, 0],
  handL: [0.18, 0.9, 0.3], elbowL: [1, -0.3, -0.7], fingerL: [-0.2, 0.2, 1], handR: [-0.2, 0.84, 0.26], elbowR: [-1, -0.3, -0.7],
  fingerR: [0.2, 0.1, 1], footL: [0.12, 0.092, 0.42], footLRot: [0.08, -0.32], footR: [-0.13, 0.092, 0.12], footRRot: [-0.15, -0.32] });

// Flat on the back, a knee up and one hand on the satchel strap. It breathes, and the other hand stirs.
const onBack = P({ hip: [0, -0.77, 0], hipRot: [-1.52, -0.1, -0.05], spine: [0, 0, 0], head: [0.2, 0.3, -0.15],
  handL: [0.04, 0.3, -0.26], elbowL: [1, 0, 0], fingerL: [-1, 0, -0.2], handR: [-0.62, 0.1, -0.16], elbowR: [-1, 0.2, 0],
  fingerR: [-0.4, 0, 1], footL: [0.22, 0.11, 0.76], footR: [-0.26, 0.11, 0.4], footLRot: [0.6, -0.5], footRRot: [-0.3, 0],
  kneeL: [0.2, 1, 0], kneeR: [-0.3, 1, 0] }, loose);
const inhale = P({ spine: [-0.09, 0, 0], head: [0.3, 0.2, -0.1], handL: [0.04, 0.34, -0.26] }, onBack);
const stir = P({ head: [0.1, 0.5, -0.2], handR: [-0.6, 0.22, -0.02] }, onBack);
// Legs drawn in and kicked out, and they spring straight into the start.
const curled = P({ hip: [0, -0.66, -0.02], hipRot: [-1.8, 0, 0], spine: [0.55, 0, 0], head: [0.6, 0, 0], handL: [0.3, 0.1, -0.5],
  elbowL: [1, 1, 0], handR: [-0.3, 0.1, -0.5], elbowR: [-1, 1, 0], footL: [0.14, 0.9, -0.05], footR: [-0.14, 0.84, 0],
  footLRot: [0, 0.6], footRRot: [0, 0.6], kneeL: [0.2, 0, 1], kneeR: [-0.2, 0, 1] }, onBack);
const sprung = P({ hip: [0, 0.14, 0.02], hipRot: [-0.1, 0.1, 0], spine: [-0.2, 0, 0], head: [0.1, 0, 0], handL: [0.3, 1.2, 0.3],
  elbowL: [1, -0.4, -0.5], handR: [-0.3, 1.2, 0.3], elbowR: [-1, -0.4, -0.5], footL: [0.13, 0.24, 0.16], footR: [-0.13, 0.34, -0.12],
  footLRot: [0, 0.7], footRRot: [0, 1], kneeL: [0.2, 0.3, 1], kneeR: [-0.2, 0.3, 1] });

// The hook for their arm, taken in passing.
const gather = P({ ...HOLD_L, hip: [0, -0.24, -0.08], hipRot: [0.35, -0.35, 0], head: [-0.45, 0.4, 0], handR: [-0.24, 0.82, 0.46],
  elbowR: [-1, -0.2, -0.5], curlR: [0.3, 0.2, 0.2] });
const reach = P({ hip: [0, -0.24, 0.32], hipRot: [0.45, 0.5, 0], spine: [0.15, 0.15, 0], head: [-0.6, -0.55, 0], handR: [-0.06, 1.1, 0.86],
  elbowR: [-1, 0, 0], fingerR: [0.6, 0, 0.8], thumbR: [0, 1, 0], curlR: [0.4, 0.3, 0.2], handL: [0.3, 0.86, 0.02], elbowL: [1, 0, -0.8],
  footL: [0.13, 0.092, 0.62], footR: [-0.12, 0.2, -0.2], footRRot: [0, 1] }, gather);
const missed = P({ hip: [0.04, -0.3, 0.34], hipRot: [0.55, 1.1, -0.1], spine: [0.2, 0.3, 0], head: [-0.5, -1.2, 0], handR: [0.3, 0.9, 0.55],
  elbowR: [-0.3, -1, 0], handL: [0.4, 0.9, -0.2], footL: [0.2, 0.092, 0.5], footLRot: [0.8, -0.3], footR: [0.02, 0.2, 0.26],
  footRRot: [0.8, 0.9] }, reach);

// Coming in far too fast: running from well behind the mark, then both heels out and the brakes on.
const running = (turn: number): Float32Array => {
  const s = turn % 2 ? -1 : 1;
  return P({ ...HOLD_R, ...HOLD_L, hip: [0, -0.24, 0.06], hipRot: [0.75, -s * 0.18, 0], spine: [0.3, s * 0.2, 0], head: [-0.9, 0, 0],
    handL: [0.22, 0.86, s > 0 ? -0.06 : 0.46], elbowL: [1, 0, -0.8], handR: [-0.22, 0.86, s > 0 ? 0.46 : -0.06], elbowR: [-1, 0, -0.8],
    footL: [0.11, s > 0 ? 0.11 : 0.45, s > 0 ? 0.45 : -0.45], footLRot: [0, s > 0 ? -0.2 : 1.2],
    footR: [-0.11, s > 0 ? 0.45 : 0.11, s > 0 ? -0.45 : 0.45], footRRot: [0, s > 0 ? 1.2 : -0.2] });
};
const braking = P({ hip: [0, -0.36, -0.22], hipRot: [-0.4, 0.3, 0], spine: [0.2, -0.1, 0], head: [0.15, -0.25, 0], handL: [0.5, 1.2, 0.2],
  elbowL: [1, -0.5, -0.2], handR: [-0.52, 1.02, -0.1], elbowR: [-1, -0.3, -0.4], curlL: [0.3, 0.2, 0.2], curlR: [0.3, 0.2, 0.2],
  footL: [0.13, 0.092, 0.34], footLRot: [0.1, -0.32], footR: [-0.14, 0.092, 0.04], footRRot: [-0.25, -0.32] });
const rocked = P({ hip: [0, -0.2, 0.14], hipRot: [0.5, 0.2, 0], spine: [0.3, 0, 0], head: [-0.6, -0.15, 0] }, braking);
const intro = (): Key[] => [
  ...[0, 1, 2, 3].map((i) => key(i * 7, placed(running(i), 0, -3.4 + i * 0.62), (x) => x)),
  key(27, placed(braking, 0, -1.25), easeOutCubic),
  key(48, braking, easeOutCubic),
  key(56, rocked, easeInOutCubic),
  key(64, P({ hip: [0, -0.3, -0.04] }), easeInOutCubic),
  key(74, S),
];

// The watch on the left wrist, then the pad held out for a signature and the wait for it.
const watch = P({ ...HOLD_L, hip: [0.02, -0.06, 0], hipRot: [-0.02, 0.3, 0.06], spine: [0.08, 0, 0], head: [0.5, 0.1, 0.1],
  handL: [0.04, 1.18, 0.34], elbowL: [1, -0.3, 0], fingerL: [-1, 0, 0.1], thumbL: [0, 0, 1], handR: [-0.22, 0.96, 0.12],
  elbowR: [-1, 0, -0.6], fingerR: [0.4, -0.6, 0.4], ...HOLD_R, footL: [0.11, 0.092, 0.04], footLRot: [0.25, 0],
  footR: [-0.14, 0.092, -0.06], footRRot: [-0.35, 0] });
const offered = P({ ...FLAT_L, hip: [0, -0.1, 0.04], hipRot: [0.14, 0.1, 0], head: [-0.1, -0.05, 0.14], handL: [0.1, 1.08, 0.52],
  elbowL: [1, -0.8, 0], fingerL: [-0.3, 0, 1], thumbL: [1, 0, 0], handR: [-0.14, 1.2, 0.42], elbowR: [-1, -0.8, 0], fingerR: [0.3, -0.4, 1],
  curlR: [0.9, 0, 0.8] }, watch);
const signing = P({ handR: [-0.02, 1.13, 0.5] }, offered);
const thanks = P({ ...HOLD_R, hip: [0, -0.05, 0], hipRot: [0.05, 0.25, 0.08], head: [0.05, -0.2, -0.16], handL: [0.06, 1.22, 0.22],
  handR: [-0.3, 1.55, 0.16], elbowR: [-1, -0.2, 0.2], fingerR: [0.2, 1, 0], thumbR: [1, 0, 0] }, watch);

// Sat on the floor with the parcel on the knees, looking at the address.
const sat = P({ ...HOLD_R, ...HOLD_L, hip: [0, -0.73, -0.12], hipRot: [-0.05, 0, 0], spine: [0.3, 0, 0], head: [0.55, 0, 0.12],
  handL: [0.19, 0.5, 0.3], elbowL: [1, -0.2, 0], fingerL: [-0.4, 0, 1], thumbL: [0, 1, 0], handR: [-0.19, 0.5, 0.3], elbowR: [-1, -0.2, 0],
  fingerR: [0.4, 0, 1], thumbR: [0, 1, 0], footL: [0.1, 0.092, 0.5], footR: [-0.1, 0.092, 0.5], footLRot: [-0.35, 0],
  footRRot: [0.35, 0], kneeL: [0.35, 1, 0], kneeR: [-0.35, 1, 0] });
const turnedOver = P({ head: [0.5, -0.1, -0.22], handL: [0.19, 0.6, 0.3], handR: [-0.19, 0.44, 0.33] }, sat);
const sagged = P({ head: [0.75, 0, 0.2], spine: [0.45, 0, 0.05] }, sat);
const plonk = P({ hip: [0, -0.56, -0.12], hipRot: [-0.3, 0, 0], handL: [0.44, 0.8, 0.2], handR: [-0.44, 0.8, 0.2] }, sat);

export const TAVI_STATES: FighterStyle['states'] = {
  guard: [key(0, S), key(5, guard, easeOutCubic)],
  guardHit: [key(0, guard), key(4, shoved, easeOutCubic), key(15, guard, easeInOutCubic)],
  stagger: rowing(),
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(24, sinking), key(40, sinking)],
  perfectGuard: [key(0, guard), key(3, lifted, easeOutCubic), key(6, stamped, easeInCubic), key(18, stamped), key(32, S)],
  splat: [key(0, pinned), key(14, pinned), key(24, peeling), key(52, slidden, easeInCubic)],
  slip: [key(0, slipping), key(4, arrived, easeOutCubic), key(8, arrived), key(12, S, easeInOutCubic)],
  chase: [key(0, P({ hip: [0, -0.44, 0], head: [-1.1, 0, 0] })), key(3, step(1, 0.02), easeOutExpo), key(6, step(-1, 0.06)),
    key(9, step(1, 0.08)), key(12, step(-1, 0.08))],
  dash: [key(0, S), key(3, sledge, easeOutCubic), key(11, sledge), key(14, S)],
  down: [key(0, onBack), key(16, onBack), key(28, inhale), key(38, onBack), key(46, stir), key(56, onBack), key(68, inhale), key(80, onBack)],
  getup: [key(0, onBack), key(6, curled, easeInOutCubic), key(12, sprung, easeOutCubic), key(17, P({ hip: [0, -0.42, 0] }), easeInCubic),
    key(22, S, easeOutBack)],
  grab: grabKeys(S, reach, missed).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k)),
  intro: intro(),
  win: [key(0, S), key(14, watch, easeOutCubic), key(46, watch), key(58, offered, easeOutBack), key(66, signing), key(72, offered),
    key(78, signing), key(90, offered), key(108, thanks, easeOutBack), key(400, thanks)],
  lose: [key(0, loose), key(14, plonk, easeInCubic), key(24, sat, easeOutBack), key(54, sat), key(68, turnedOver, easeInOutCubic),
    key(96, turnedOver), key(112, sat), key(150, sagged), key(400, sagged)],
};
