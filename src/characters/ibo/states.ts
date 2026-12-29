/** What Ibo does when he is not striking: guard, the blows he takes, the floor, and the start and end of a round. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { FIST_R, heels, IBO_STANCE as S, iboPose as P, PALM_L } from './stance';

/** Open hands with nothing in them, for a body that has lost hold of itself. */
export const loose = P({ curlL: [0.4, 0.4, 0.3], curlR: [0.4, 0.4, 0.3], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0], thumbR: [0, 0, 0],
  elbowL: [1, 0, -0.6], elbowR: [-1, 0, -0.6] });

// Two planks: both forearms upright side by side before the face, the backs of the hands to the foe.
const guard = P({ hip: [0, -0.2, -0.04], hipRot: [0.12, 0, 0], spine: [0.2, 0, 0], head: [0, 0, 0],
  handL: [0.13, 1.23, 0.34], elbowL: [0.25, -1, 0.1], fingerL: [0, 1, 0.05], thumbL: [0, 0, -1], curlL: [0.95, 0.9, -1],
  handR: [-0.13, 1.23, 0.34], elbowR: [-0.25, -1, 0.1], fingerR: [0, 1, 0.05], thumbR: [0, 0, -1], curlR: [0.95, 0.9, -1],
  footL: [0.3, 0.1, 0.14], footR: [-0.32, 0.1, -0.18] });
// The planks creak back and his weight goes onto the back foot.
const creak = P({ hip: [0, -0.26, -0.18], hipRot: [-0.02, 0, 0], spine: [0.04, 0, 0], head: [0.15, 0, 0],
  handL: [0.15, 1.21, 0.24], handR: [-0.15, 1.21, 0.24], fingerL: [0, 0.9, -0.4], fingerR: [0, 0.9, -0.4] }, guard);

// A seed pressed into earth: the blow caught in one palm, the other laid over it, both put down.
const caught = P({ ...PALM_L, hip: [0, -0.18, 0], hipRot: [0.08, -0.3, 0], spine: [0.14, -0.25, 0], head: [-0.05, 0.4, 0],
  handL: [0.04, 1.4, 0.72], elbowL: [1, -0.6, 0], handR: [-0.55, 1.1, 0.25] });
const covered = P({ hip: [0, -0.2, 0], hipRot: [0.12, 0, 0], spine: [0.24, 0, 0], head: [0.2, 0, 0],
  handL: [0.09, 1.2, 0.66], elbowL: [1, -0.5, 0], fingerL: [-0.8, 0, 0.6], thumbL: [0, 1, 0], curlL: [0.35, 0.3, 0.3],
  handR: [-0.07, 1.37, 0.66], elbowR: [-1, 0.2, 0], fingerR: [0.8, -0.3, 0.6], thumbR: [0, 0, -1], curlR: [0.55, 0.5, 0.4] });
const pressed = P({ hip: [0, -0.34, 0.04], hipRot: [0.36, 0, 0], spine: [0.36, 0, 0], head: [0.05, 0, 0],
  handL: [0.09, 0.78, 0.7], handR: [-0.07, 0.93, 0.7], elbowL: [1, 0.2, -0.2], elbowR: [-1, 0.3, -0.2] }, covered);

// A felled tree that has not decided yet which way to go.
const heel = P({ hip: [0, -0.1, -0.2], hipRot: [-0.26, 0, 0], spine: [-0.22, 0, 0], head: [-0.3, 0, 0.1],
  handL: [0.72, 1.12, 0.05], handR: [-0.72, 1.05, 0.02], footL: [0.34, 0.1, 0.12], footR: [-0.32, 0.1, -0.22] }, loose);
const tipL = P({ hip: [0.14, -0.14, -0.04], hipRot: [0.04, 0.1, -0.2], spine: [0.1, 0, -0.22], head: [0.15, 0, -0.3],
  handL: [0.82, 0.82, 0.15], handR: [-0.42, 1.0, 0.3] }, heel);
const toe = P({ hip: [0, -0.2, 0.14], hipRot: [0.3, 0, 0], spine: [0.34, 0, 0], head: [0.35, 0, 0],
  handL: [0.5, 0.62, 0.48], handR: [-0.5, 0.64, 0.46] }, heel);
const tipR = P({ hip: [-0.14, -0.14, -0.04], hipRot: [0.04, -0.1, 0.2], spine: [0.1, 0, 0.22], head: [0.15, 0, 0.3],
  handL: [0.42, 1.0, 0.3], handR: [-0.82, 0.82, 0.15] }, heel);
// Guard broken in the air: over backwards, arms thrown up.
const dropped = P({ hip: [0, 0.02, -0.04], hipRot: [-0.55, 0.15, -0.14], spine: [-0.3, 0.15, -0.1], head: [-0.1, -0.2, -0.2],
  handL: [0.82, 1.6, 0.05], handR: [-0.82, 1.52, 0.02], footL: [0.32, 0.34, 0.2], footR: [-0.32, 0.5, 0.34], footLRot: [0.3, 0.9], footRRot: [-0.3, 0.6] }, loose);
const sinking = P({ hipRot: [-0.1, 0.15, -0.1], spine: [0.15, 0.1, -0.12], head: [0.3, -0.1, -0.25], handL: [0.75, 1.15, 0.1], handR: [-0.75, 1.25, 0.1],
  footL: [0.32, 0.4, -0.1], footR: [-0.3, 0.28, 0.18], footLRot: [0.3, 1.2] }, dropped);

// Flung flat on the wall, then sliding down it to a seat.
const pinned = P({ hip: [0, -0.02, -0.06], hipRot: [-0.04, 0, 0], spine: [-0.12, 0, 0], head: [-0.2, -0.15, -0.2],
  handL: [0.9, 1.6, -0.22], elbowL: [1, -0.4, 0.3], fingerL: [0.6, 0.8, 0], handR: [-0.92, 1.5, -0.22], elbowR: [-1, -0.4, 0.3], fingerR: [-0.6, 0.8, 0],
  footL: [0.52, 0.18, -0.1], footR: [-0.54, 0.1, -0.1], footLRot: [0.6, 0.3], footRRot: [-0.6, 0.3], kneeL: [0.6, 0, 1], kneeR: [-0.6, 0, 1] }, loose);
const rebound = P({ hip: [0, -0.04, 0.05], spine: [0.06, 0, 0], head: [0.15, -0.1, -0.15], handL: [0.85, 1.5, -0.08], handR: [-0.87, 1.4, -0.08] }, pinned);
const seated = P({ hip: [0, -0.77, 0.02], hipRot: [-0.2, 0, -0.05], spine: [0.3, 0, -0.08], head: [0.55, -0.1, -0.3],
  handL: [0.6, 0.15, 0.08], elbowL: [1, 0, -0.4], fingerL: [0.4, -0.05, 1], handR: [-0.62, 0.15, 0.04], elbowR: [-1, 0, -0.4], fingerR: [-0.4, -0.05, 1],
  footL: [0.42, 0.11, 0.8], footR: [-0.46, 0.11, 0.78], footLRot: [0.45, -0.9], footRRot: [-0.45, -0.9], kneeL: [0.5, 1, 0], kneeR: [-0.5, 1, 0] }, loose);

// Out of the drift of leaves, sunk low and to one side, a hand on the floor.
const surfaced = P({ hip: [0.12, -0.32, -0.06], hipRot: [0.28, 0.3, -0.1], spine: [0.56, 0, -0.1], head: [-0.85, -0.25, 0],
  handL: [0.6, 0.4, 0.5], elbowL: [1, 0.3, -0.3], fingerL: [0.1, -0.4, 0.9], thumbL: [-1, 0, 0], curlL: [0.15, 0.1, 0.2],
  handR: [-0.58, 0.82, -0.05], elbowR: [-1, 0.2, -0.6], footL: [0.48, 0.19, -0.16], footR: [-0.3, 0.1, 0.22], footLRot: [0.6, 0.5] });
const rising = P({ hip: [0.06, -0.26, -0.02], hipRot: [0.3, 0.2, 0], spine: [0.26, 0, 0], head: [-0.4, -0.2, 0], handL: [0.5, 0.7, 0.42],
  handR: [-0.48, 0.9, 0.28], footL: [0.34, 0.1, 0], footR: [-0.3, 0.1, 0.08], footLRot: [0.42, 0] }, surfaced);

// Up after someone, one long arm stretched out for them.
const stoop = P({ hip: [0, -0.34, 0], hipRot: [0.42, 0, 0], spine: [0.26, 0, 0], head: [-0.75, 0, 0],
  handL: [0.58, 0.82, -0.05], elbowL: [1, 0, -0.7], handR: [-0.55, 0.8, 0.1], elbowR: [-1, 0, -0.5], footL: [0.3, 0.1, -0.12], footR: [-0.3, 0.1, 0.14] });
const soar = P({ hip: [0, 0.08, 0.06], hipRot: [0.3, 0.25, 0], spine: [-0.12, 0.3, -0.1], head: [-0.7, -0.45, 0],
  handR: [-0.16, 2.12, 0.62], elbowR: [-1, -0.2, 0], fingerR: [0.1, 0.5, 1], thumbR: [1, 0, 0], curlR: [0.15, 0.1, 0.2],
  handL: [0.72, 0.92, -0.3], elbowL: [1, 0.2, -0.3], footL: [0.3, 0.26, -0.5], footR: [-0.3, 0.42, -0.05], footLRot: [0.2, 1.1], footRRot: [-0.2, 0.9] }, stoop);

// Shoulder first, as the blow of the run.
const shoulder = P({ ...FIST_R, hip: [0, -0.27, 0.18], hipRot: [0.32, 0.7, 0], spine: [0.36, 0.4, 0.1], head: [-0.55, -1.0, 0],
  handR: [0.24, 0.95, 0.88], elbowR: [-0.5, -1, 0.4], handL: [0.6, 0.95, -0.2], elbowL: [1, 0, -0.6],
  footL: [0.34, 0.19, -0.34], footR: [-0.2, 0.1, 0.46], footLRot: [0.6, 0.5], footRRot: [-0.1, 0] });

// Down on his side, then pushing himself up with one hand.
const onSide = P({ hip: [0, -0.6, 0], hipRot: [-0.35, 0.1, 1.32], spine: [0.08, 0, 0.08], head: [0.2, 0, -0.1],
  handR: [-0.62, 0.23, 0.52], elbowR: [-0.5, 0, -0.6], fingerR: [-0.3, 0.05, 1], handL: [-0.12, 0.46, 0.55], elbowL: [0.4, 1, 0],
  footR: [0.66, 0.27, -0.06], footL: [0.56, 0.38, 0.26], kneeR: [0, 0, 1], kneeL: [0, 0.4, 1], footLRot: [0.3, 0.4], footRRot: [0.3, 0.15] }, loose);
const propped = P({ hip: [-0.02, -0.44, -0.06], hipRot: [0, 0.3, 0.3], spine: [0.5, 0, 0.3], head: [-0.3, -0.2, -0.3],
  handR: [-0.66, 0.12, 0.32], elbowR: [-1, 0, -0.4], fingerR: [-0.4, -0.15, 0.9], handL: [0.36, 0.7, 0.28], fingerL: [0, -0.35, 1], thumbL: [-1, 0, 0], elbowL: [1, 0, 0],
  footL: [0.42, 0.1, 0.46], footR: [-0.16, 0.25, -0.44], footRRot: [-0.2, 1.2], kneeR: [-0.2, -1, 0.8] }, loose);
const kneeling = P({ hip: [0, -0.28, -0.04], hipRot: [0.24, 0, 0], spine: [0.5, 0, 0], head: [-0.5, 0, 0], handL: [0.54, 0.84, 0.36],
  handR: [-0.54, 0.8, 0.36], footL: [0.34, 0.1, 0.18], footR: [-0.32, 0.1, -0.14] });

// The reach: arms opened wide to take someone round the middle.
const gather = P({ hip: [0, -0.22, -0.1], hipRot: [0.14, 0, 0], spine: [0.16, 0, 0], head: [-0.25, 0, 0],
  handL: [0.72, 1.14, 0.4], elbowL: [0.6, -0.4, -1], handR: [-0.72, 1.14, 0.4], elbowR: [-0.6, -0.4, -1],
  fingerL: [0.3, 0, 1], fingerR: [-0.3, 0, 1], thumbL: [0, 1, 0], thumbR: [0, 1, 0], curlL: [0.15, 0.1, 0.2], curlR: [0.15, 0.1, 0.2] });
const reach = P({ hip: [0, -0.24, 0.26], hipRot: [0.3, 0, 0], spine: [0.22, 0, 0], head: [-0.45, 0, 0],
  handL: [0.34, 1.26, 1.02], elbowL: [1, -0.2, 0], handR: [-0.34, 1.26, 1.02], elbowR: [-1, -0.2, 0], fingerL: [-0.6, 0, 1], fingerR: [0.6, 0, 1],
  footL: [0.3, 0.1, 0.46], footR: [-0.3, 0.2, -0.18], footRRot: [-0.3, 0.6] }, gather);
const empty = P({ hip: [0.04, -0.34, 0.3], hipRot: [0.5, 0.08, 0.05], spine: [0.34, 0, 0], head: [-0.25, 0, 0.1],
  handL: [0.08, 1.02, 0.78], handR: [-0.08, 0.92, 0.82], fingerL: [-1, 0, 0.3], fingerR: [1, 0, 0.3], curlL: [0.3, 0.3, 0.3], curlR: [0.3, 0.3, 0.3],
  footL: [0.3, 0.1, 0.5], footR: [-0.3, 0.215, -0.14], footRRot: [-0.3, 0.7] }, reach);

// The start of a round: asleep against a tree nobody sees, awake, a long stretch, and there he is.
const leaning = P({ hip: [0.12, -0.07, 0], hipRot: [-0.05, 0, -0.14], spine: [0.1, 0, -0.14], head: [0.4, -0.1, -0.3],
  handL: [0.64, 1.0, 0.06], elbowL: [1, 0, -0.6], fingerL: [0, -1, 0.15], thumbL: [-0.4, 0, 1], handR: [-0.02, 1.16, 0.44], elbowR: [-1, -0.3, 0], fingerR: [1, 0, 0.2], thumbR: [0, 1, 0],
  footL: [0.14, 0.1, 0.02], footR: [-0.34, 0.1, 0.12] }, loose);
const woken = P({ head: [-0.15, -0.05, -0.05], hipRot: [0, 0, -0.08], spine: [0.08, 0, -0.06] }, leaning);
const stretch = P({ hip: [0, -0.02, -0.04], hipRot: [-0.1, 0, 0], spine: [-0.3, 0, 0], head: [-0.4, 0, 0.1],
  handL: [0.72, 2.02, -0.05], elbowL: [1, 0, -0.2], handR: [-0.72, 2.02, -0.05], elbowR: [-1, 0, -0.2],
  fingerL: [0.3, 1, 0], fingerR: [-0.3, 1, 0], curlL: [0.2, 0.1, 0.1], curlR: [0.2, 0.1, 0.1], footL: [0.3, 0.1, 0.08], footR: [-0.3, 0.1, -0.04] }, loose);

// An apple off the belt, polished on the apron, held up and looked at.
const pick = P({ hip: [0, -0.08, 0], hipRot: [0.08, -0.2, 0], spine: [0.2, -0.25, 0.06], head: [0.4, 0.55, 0],
  handR: [-0.46, 1.04, 0.3], elbowR: [-1, 0, -0.8], fingerR: [0.2, -1, 0.2], thumbR: [1, 0, 0.3], curlR: [0.9, 0.4, 0.4],
  handL: [0.5, 0.92, 0.2] });
const rub = P({ hipRot: [0.06, 0, 0], spine: [0.2, 0, 0], head: [0.45, 0.1, 0], handR: [-0.16, 1.1, 0.48], elbowR: [-1, -0.2, -0.4],
  fingerR: [1, 0, 0.3], thumbR: [0, 1, 0] }, pick);
const rubbed = P({ handR: [-0.02, 1.2, 0.48] }, rub);
const admire = P({ hip: [0, -0.06, 0], hipRot: [0, -0.1, 0], spine: [0.06, -0.1, 0], head: [0.05, -0.3, 0.14],
  handR: [-0.28, 1.56, 0.6], elbowR: [-1, -1, 0], fingerR: [0.2, 1, 0.3], thumbR: [1, 0, -0.3], handL: [0.5, 0.94, 0.16] }, pick);

// The knees give, the legs go out from under him: down with a bump, and asleep.
const sagging = P({ hip: [0, -0.4, -0.16], hipRot: [0.04, 0, 0], spine: [0.2, 0, 0], head: [0.1, 0, 0],
  handL: [0.74, 0.7, 0.08], handR: [-0.74, 0.7, 0.08], footL: [0.4, 0.1, 0.34], footR: [-0.42, 0.1, 0.28] }, heel);
const bump = P({ hip: [0, -0.77, -0.08], hipRot: [-0.24, 0, 0], spine: [-0.1, 0, 0], head: [-0.2, 0, 0],
  handL: [0.68, 0.34, 0.06], handR: [-0.68, 0.34, 0.06], footL: [0.44, 0.15, 0.76], footR: [-0.46, 0.15, 0.72] }, seated);
const asleep = P({ hip: [0, -0.77, -0.06], hipRot: [-0.12, 0, 0.04], spine: [0.5, 0, 0.12], head: [0.55, 0, 0.35],
  handL: [0.32, 0.45, 0.3], fingerL: [0, -0.3, 1], thumbL: [-1, 0, 0], handR: [-0.32, 0.47, 0.28], fingerR: [0, -0.3, 1], thumbR: [1, 0, 0] }, seated);

export const IBO_STATES: FighterStyle['states'] = {
  guard: [key(0, S), key(6, guard)],
  guardHit: [key(0, creak), key(5, creak), key(14, guard, easeOutBack)],
  stagger: [key(0, guard), key(6, heel, easeOutCubic), key(20, tipL), key(36, toe), key(52, tipR), key(68, heel), key(84, tipL)],
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
  perfectGuard: [key(0, guard), key(4, caught, easeOutExpo), key(10, covered, easeOutCubic), key(13, covered), key(21, pressed, easeInOutCubic),
    key(26, pressed), key(34, S)],
  splat: [key(0, pinned), key(4, rebound, easeOutCubic), key(9, pinned), key(14, pinned), key(34, seated, easeInCubic)],
  slip: heels([key(0, surfaced), key(5, surfaced), key(9, rising), key(12, S)]),
  chase: [key(0, stoop), key(3, soar, easeOutExpo), key(12, soar)],
  dash: [key(0, S), key(4, shoulder, easeOutCubic), key(11, shoulder), key(14, S)],
  down: [key(0, onSide)],
  getup: [key(0, onSide), key(8, propped), key(15, kneeling), key(22, S)],
  grab: heels(grabKeys(S, reach, empty).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k.t === 6 ? key(6, reach, (x) => x) : k))),
  intro: [key(0, leaning), key(26, leaning), key(38, woken, easeOutCubic), key(58, stretch), key(72, stretch), key(92, S)],
  win: [key(0, S), key(16, pick), key(26, pick), key(36, rub), key(43, rubbed), key(50, rub), key(57, rubbed), key(64, rub), key(84, admire), key(200, admire)],
  lose: [key(0, heel), key(17, toe), key(30, sagging), key(40, bump, easeInCubic), key(48, P({ hip: [0, -0.71, -0.07] }, bump), easeOutCubic),
    key(56, bump, easeInCubic), key(92, asleep), key(200, asleep)],
};
