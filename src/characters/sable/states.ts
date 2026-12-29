/** What Sable does when they are not striking: guard, the blows they take, the floor, and the two ends of a round. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { both, hold, lean, SABLE_STANCE as S, sablePose as P, LOOSE } from './stance';

/** Slack fingers on the free hand; the right one never lets go of the umbrella. */
export const loose = P({ curlL: [0.4, 0.35, 0.3], curlR: [1, 1, 1], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0],
  thumbR: [0, 0, 0], elbowL: [1, 0, -0.5], elbowR: [-1, 0, -0.5] });

// Behind the open umbrella, both hands on the handle and the elbows down before the ribs: only the eyes over the edge.
const ELBOWS = { elbowR: [-0.6, -1, -0.4], elbowL: [0.6, -1, -0.2] } as const;
const guard = P({ hip: [0, -0.07, -0.03], ...lean(0.07, 0.3), ...both([-0.1, 1.03, 0.22], [0.03, 0.07, 1], 0.12), ...ELBOWS,
  footR: [-0.09, 0.085, 0.2], footL: [0.1, 0.085, -0.2], look: [0, 0, 0] });
// The arm coming up with it, so that the canopy never opens where the tip was.
const raising = P({ hip: [0, -0.05, -0.02], ...both([-0.11, 0.98, 0.24], [0.02, -0.16, 0.99], 0.12), ...ELBOWS }, guard);
const rung = P({ hip: [0, -0.11, -0.13], ...lean(-0.04, 0.35), ...both([-0.1, 1.04, 0.1], [0.03, 0.12, 1], 0.12), ...ELBOWS }, guard);
// A quarter turn of the wrist, and the canopy shoved out to throw the blow off.
const thrown = P({ hip: [0, -0.1, 0.12], ...lean(0.16, 0.35), ...both([-0.08, 1.1, 0.44], [0.02, 0.08, 1], 0.12), ...ELBOWS }, guard);
const turnedWrist = P({ fingerR: [1, 0, 0] }, thrown);

// Broken: all their weight on the umbrella as on a stick, and for once every year of it shows.
const leaning = (sway: number, sink: number): Float32Array => P({ hip: [sway * 0.05, -0.2 - sink, -0.06], ...lean(0.62, 0.35),
  spine: [0.12, sway * 0.08, sway * 0.07], ...both([-0.08 + sway * 0.02, 1.02 - sink, 0.6], [0, -1, 0.07]), elbowR: [-1, -0.2, -0.3],
  footR: [-0.13, 0.085, 0.18], footRRot: [-0.1, 0], footL: [0.14, 0.085, -0.16], footLRot: [0.5, 0], kneeR: [-0.1, 0, 1], kneeL: [0.25, 0, 1],
  look: [0.45, 0, sway * 0.12] });

// Guard broken in the air: tipped back, the umbrella flung wide.
const dropped = P({ hip: [0, 0.02, -0.04], hipRot: [-0.6, 0.4, -0.1], spine: [-0.25, 0.1, 0], head: [0.1, -0.2, -0.2], handL: [0.5, 1.6, 0.14],
  ...hold([-0.62, 1.5, 0.14], [-0.5, 0.85, -0.2]), footL: [0.18, 0.5, 0.36], footR: [-0.18, 0.28, 0.1], footLRot: [0.3, 0.6],
  footRRot: [-0.3, 0.8] }, loose);
const sinking = P({ hipRot: [-0.25, 0.4, -0.1], spine: [0.12, 0.1, 0], head: [0.4, -0.2, 0.2], handL: [0.54, 1.22, 0.14],
  ...hold([-0.56, 1.14, 0.2], [-0.4, 0.6, 0.7]), footL: [0.18, 0.34, -0.08], footR: [-0.18, 0.22, 0.14] }, dropped);

// Back flat to the wall, the umbrella held across the chest in both hands; then down it without a bend in them.
const pinned = P({ hip: [0, -0.02, -0.16], hipRot: [-0.03, 0, 0], spine: [-0.06, 0, 0], ...both([-0.27, 1.2, 0.06], [1, 0.06, 0], 0.52),
  elbowR: [-1, -0.5, -0.2], elbowL: [1, -0.5, -0.2], footL: [0.24, 0.12, -0.14], footR: [-0.24, 0.085, -0.12], footLRot: [0.4, 0.3],
  footRRot: [-0.4, 0.2], look: [-0.2, 0, -0.1] });
const slid = P({ hip: [0, -0.5, -0.1], hipRot: [-0.08, 0, 0], spine: [0.22, 0, 0], ...both([-0.27, 0.74, 0.16], [1, 0.06, 0], 0.52),
  footL: [0.26, 0.085, 0.42], footR: [-0.26, 0.085, 0.36], kneeL: [0.35, 0, 1], kneeR: [-0.35, 0, 1], footLRot: [0.3, 0], footRRot: [-0.3, 0],
  look: [0.5, 0, -0.15] }, pinned);

// Not where the rain falls: half a step back, the whole body leaning out of its way and the eyes still on them.
const arriving = P({ hip: [0, -0.1, -0.06], ...lean(0, 1.3), ...hold([-0.14, 1.0, 0.28], [0, -0.9, 0.44]), ...LOOSE });
const aside = P({ hip: [0.03, -0.17, -0.3], ...lean(-0.5, 0.95), spine: [-0.26, 0.08, 0], ...hold([-0.2, 0.98, 0.1], [-0.1, -0.62, 0.78]),
  elbowR: [-0.7, -0.4, -0.6], footL: [0.11, 0.085, -0.52], footLRot: [1.2, 0], footR: [-0.08, 0.085, 0.26], footRRot: [0.1, -0.45], look: [0, 0, 0] });

// Straight up behind the raised tip.
const stoop = P({ hip: [0, -0.3, 0], ...lean(0.25, 0.7), ...hold([-0.16, 1.02, 0.34], [0, 1, 0.1]), elbowR: [-1, -0.6, 0],
  footR: [-0.09, 0.085, 0.16], footL: [0.1, 0.085, -0.14], look: [-0.4, 0, 0] });
const risen = P({ hip: [0, 0.05, 0], ...lean(-0.04, 0.6), ...hold([-0.13, 2.0, 0.2], [0, 1, 0.06]), elbowR: [-1, 0, 0],
  footR: [-0.07, 0.15, 0.02], footRRot: [0.1, 1.1], footL: [0.07, 0.2, -0.08], footLRot: [0.3, 1.2], handL: [0.2, 0.9, -0.05],
  fingerL: [0, -1, -0.1], look: [-0.55, 0, 0] });

// One long gliding step, the umbrella trailing from a straight arm, the coat left flat behind.
const glide = P({ hip: [0, -0.24, 0.12], ...lean(0.42, 0.25), ...hold([-0.42, 0.72, -0.18], [-0.12, 0.12, -1]), fingerR: [0, 0, 0], elbowR: [0.99, 0, -0.12],
  footR: [-0.09, 0.085, 0.74], footRRot: [0, 0], footL: [0.1, 0.215, -0.5], footLRot: [0.2, 1.1], handL: [0.25, 0.86, -0.34],
  elbowL: [1, 0.2, -0.4], fingerL: [0, -0.5, -1], curlL: [0.3, 0.2, 0.2], look: [0, 0, 0] });

// Flat on the back, the umbrella on the floor beside them.
const onBack = P({ hip: [0, -0.76, 0], hipRot: [-1.52, 0, 0], spine: [0, 0, 0], head: [0.12, 0, 0.15], ...hold([-0.4, 0.17, -0.05], [-0.1, 0, 1]),
  handL: [0.44, 0.15, -0.26], elbowL: [1, 0, -0.2], fingerL: [0.35, 0.02, 1], thumbL: [1, 0, -0.35], footL: [0.16, 0.125, 0.8], footR: [-0.14, 0.1, 0.62], footLRot: [0.4, -0.5],
  footRRot: [-0.3, -0.2], kneeL: [0.1, 1, 0], kneeR: [-0.1, 1, 0] }, loose);
// Up along it: the point planted, one knee, both hands climbing to the crook.
const planted = P({ hip: [0, -0.62, -0.1], hipRot: [-0.1, 0.2, 0], spine: [0.4, 0, 0], ...both([-0.2, 0.96, 0.4], [0, -1, 0.05]),
  elbowR: [-1, -0.3, 0], footL: [0.24, 0.085, 0.4], footR: [-0.16, 0.16, -0.3], footRRot: [0, 1.1], kneeR: [-0.2, -1, 0.6],
  look: [0.3, 0, 0] });
const kneeling = P({ hip: [0, -0.42, -0.04], ...lean(0.34, 0.4), ...both([-0.12, 1.02, 0.44], [0, -1, 0.06]), footL: [0.18, 0.085, 0.3],
  footR: [-0.14, 0.16, -0.36], footRRot: [0, 1.1], kneeR: [-0.2, -1, 0.6], look: [0.2, 0, 0] });
// Standing, the free hand runs back over the cape to set it straight.
const brushing = P({ hip: [0, -0.03, 0], ...lean(0, 0.8), ...hold([-0.14, 0.98, 0.4], [0, -0.88, 0.47]), handL: [0.22, 1.36, -0.16],
  elbowL: [1, 0, 0.2], fingerL: [-0.5, -0.3, -0.8], curlL: [0.15, 0.1, 0.2], look: [0.1, -0.2, 0] });
const brushed = P({ handL: [0.28, 1.06, -0.2], fingerL: [-0.2, -1, -0.3] }, brushing);

// The reach: the umbrella low and out past their knees, the free hand for their chest.
const gather = P({ hip: [0, -0.14, -0.06], ...lean(0.1, 0.5), ...hold([-0.42, 0.92, 0.06], [-0.4, -0.2, 0.9]), handL: [0.28, 1.24, 0.22],
  elbowL: [1, -0.5, -0.2], fingerL: [0, 0.2, 1], curlL: [0.1, 0.05, 0.1] });
const reach = P({ hip: [0, -0.36, 0.36], ...lean(0.45, -0.15), ...hold([-0.34, 0.66, 0.84], [0.95, -0.05, 0.3]), handL: [0.1, 1.2, 0.86],
  elbowL: [1, -0.6, 0], fingerL: [0, 0.35, 1], thumbL: [-1, 0, 0], curlL: [0.05, 0, 0.1], footR: [-0.16, 0.085, 0.56],
  footL: [0.2, 0.085, -0.14] });
const missed = P({ hip: [0, -0.42, 0.34], ...lean(0.62, -0.3), ...hold([0.02, 0.56, 0.82], [0.9, -0.2, -0.3]), handL: [0.26, 0.9, 0.74],
  fingerL: [0, -0.3, 1] }, reach);

// Under it in the rain, closing it; two knocks on the floor; only then a look at the other.
const under = P({ hip: [0, -0.02, 0], ...lean(-0.02, 0.45), ...hold([-0.2, 1.17, 0.37], [0.06, 1, -0.12]), elbowR: [-0.5, -1, -0.2],
  footR: [-0.11, 0.085, 0.06], footL: [0.11, 0.085, -0.06], footLRot: [0.6, 0], look: [-0.25, 0.6, 0] });
const knocking = (height: number): Float32Array => P({ hip: [0, -0.025, 0], ...lean(0.03, 0.45), ...hold([-0.19, height, 0.36], [0, -0.99, 0.12]),
  elbowR: [-1, -0.3, -0.4], footR: [-0.11, 0.085, 0.06], footL: [0.11, 0.085, -0.06], footLRot: [0.6, 0], look: [0.32, 0.55, 0] });
const regarding = P({ look: [0, 0, 0] }, knocking(1.02));

// Under an open umbrella although it does not rain, waiting.
const putUp = P({ hip: [0, -0.04, 0], ...lean(0, 0.5), ...hold([-0.18, 1.08, 0.34], [0, 0.6, 0.8]) });
const waiting = P({ hip: [0, -0.015, 0], ...lean(-0.02, 0.4), ...hold([-0.19, 1.18, 0.37], [0.08, 1, -0.14]), elbowR: [-0.5, -1, -0.2],
  footR: [-0.1, 0.085, 0.08], footL: [0.11, 0.085, -0.08], footLRot: [0.7, 0], look: [-0.06, -0.15, 0] });
const still = P({ look: [-0.22, -0.05, 0] }, waiting);

// Down on one knee, the umbrella planted beside it, a hand on the other knee, and the face up into the rain.
const knelt = P({ hip: [0, -0.485, -0.04], hipRot: [0.06, 0.1, 0], spine: [0.12, 0, 0], ...hold([-0.27, 0.95, 0.3], [0, -1, 0.05]), elbowR: [-1, -0.7, 0],
  footL: [0.13, 0.085, 0.36], footLRot: [0.15, 0], kneeL: [0.1, 0.4, 1], footR: [-0.1, 0.15, -0.44], footRRot: [0, 1.1], kneeR: [-0.1, -1, 0.6],
  handL: [0.17, 0.625, 0.29], elbowL: [1, 0.2, -0.4], fingerL: [-0.1, -0.35, 1], thumbL: [-1, 0, 0], curlL: [0.3, 0.2, 0.3], look: [0.3, 0, 0] });
const lifting = P({ spine: [-0.06, 0, 0], look: [-0.75, 0, 0.06] }, knelt);
const sinks = P({ hip: [0, -0.24, -0.02], hipRot: [0.2, 0.2, 0], spine: [0.2, 0, 0], ...hold([-0.25, 0.99, 0.36], [0, -1, 0.05]), elbowR: [-1, -0.5, 0],
  footL: [0.12, 0.085, 0.24], footLRot: [0.3, 0], footR: [-0.09, 0.1, -0.24], footRRot: [0, 0.7], look: [0.4, 0, 0] });

export const SABLE_STATES: FighterStyle['states'] = {
  guard: [key(0, raising), key(4, guard, easeOutCubic)],
  guardHit: [key(0, guard), key(4, rung, easeOutExpo), key(15, guard, easeInOutCubic)],
  stagger: [key(0, guard), key(8, leaning(0, 0.05), easeOutCubic), ...Array.from({ length: 7 }, (_, i): Key =>
    key(20 + i * 11, leaning([0.7, -0.5, 0.45, -0.6, 0.35, -0.3, 0][i]!, [0, 0.03, 0, 0.04, 0, 0.02, 0][i]!)))],
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
  perfectGuard: [key(0, guard), key(3, turnedWrist, easeOutExpo), key(14, thrown), key(22, guard), key(34, S)],
  splat: [key(0, pinned), key(14, pinned), key(20, pinned), key(48, slid, easeInCubic)],
  slip: [key(0, arriving), key(4, aside, easeOutCubic), key(9, aside), key(12, S)],
  chase: [key(0, stoop), key(3, risen, easeOutExpo), key(12, risen)],
  dash: [key(0, S), key(4, glide, easeOutCubic), key(11, glide), key(14, S)],
  down: [key(0, onBack)],
  getup: [key(0, onBack), key(7, planted, easeInOutCubic), key(11, kneeling), key(15, brushing, easeOutCubic), key(19, brushed),
    key(22, S)],
  grab: grabKeys(S, reach, missed).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k.t === 6 ? key(6, reach, (x) => x) : k)),
  intro: [key(0, under), key(14, under), key(20, knocking(1.1), easeInCubic), key(28, knocking(1.11)), key(33, knocking(1.0), easeInCubic),
    key(37, knocking(1.1), easeOutCubic), key(43, knocking(1.0), easeInCubic), key(50, knocking(1.02)), key(64, knocking(1.02)),
    key(72, regarding, easeInOutCubic), key(80, regarding), key(90, S)],
  win: [key(0, S), key(12, putUp, easeInOutCubic), key(18, waiting, easeOutBack), key(120, waiting), key(160, still), key(400, still)],
  lose: [key(0, loose), key(14, sinks, easeInOutCubic), key(28, knelt, easeOutCubic), key(52, knelt), key(88, lifting), key(400, lifting)],
};
