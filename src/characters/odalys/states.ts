/** What Odalys does when they are not striking: guard, the blows they take, the floor, and the two ends of a round. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { Key, PoseSpec } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { FLOOR, HOLD, HOOKED, lean, ODALYS_STANCE as S, odalysPose as P, OPEN } from './stance';

/** Slack open hands, for a body that has lost hold of itself. */
export const loose = P({ curlL: [0.4, 0.35, 0.3], curlR: [0.4, 0.35, 0.3], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0],
  thumbR: [0, 0, 0], elbowL: [1, 0, -0.5], elbowR: [-1, 0, -0.5] });

// Both forearms upright before the face like two doors, one shoulder turned in.
const guard = P({ ...lean(0.16, -0.35), hip: [0, -0.18, -0.02], spine: [0.1, -0.05, 0], head: [-0.05, 0.35, 0], handL: [0.14, 1.25, 0.34],
  elbowL: [0.7, -1, 0], fingerL: [-0.05, 1, 0.05], thumbL: [-1, 0, 0], curlL: OPEN, handR: [-0.18, 1.46, 0.32], elbowR: [-0.5, -1, 0.1],
  fingerR: [0.05, 1, 0.05], thumbR: [1, 0, 0], curlR: OPEN, footL: [0.24, FLOOR, 0.24], footLRot: [0.1, 0], footR: [-0.3, FLOOR, -0.18],
  footRRot: [-0.7, 0] });
// Knocked, and the whole case on their back rattles from side to side.
const rattle = (k: number, back: number): Float32Array => P({ hip: [k * 0.03, -0.2, -back], spine: [0.1 - back, -0.05 + k * 0.12, k * 0.08],
  handL: [0.14, 1.25, 0.34 - back], handR: [-0.16, 1.52, 0.34 - back] }, guard);

// Guard broken: back on the heels, the weight of the organ pulling, both arms going round to stop it.
const windmill = (turn: number, step: number): Float32Array => {
  const arm = (side: number, a: number): [number, number, number] => [side * 0.62, 1.34 + Math.sin(a) * 0.42, Math.cos(a) * 0.4 - 0.04];
  return P({ ...lean(-0.22, -0.1 + step * 0.2), hip: [step * 0.08, -0.14, -0.1], spine: [-0.14, step * 0.1, -step * 0.06],
    head: [0.3, 0.1, step * 0.15], handL: arm(1, turn), elbowL: [1, -0.3, -0.4], fingerL: [0, 0, 0], thumbL: [0, 0, 0], curlL: OPEN,
    handR: arm(-1, turn + Math.PI), elbowR: [-1, -0.3, -0.4], fingerR: [0, 0, 0], thumbR: [0, 0, 0], curlR: OPEN,
    footL: [0.24, FLOOR + Math.max(0, step) * 0.14, -0.1 - step * 0.24], footLRot: [0.3, -0.5], kneeL: [0, 0, 1],
    footR: [-0.24, FLOOR + Math.max(0, -step) * 0.14, -0.1 + step * 0.24], footRRot: [-0.3, -0.5], kneeR: [0, 0, 1] });
};

// Perfect guard: one clap high over the head, chin up.
const wide = P({ hip: [0, -0.08, 0], ...lean(0.08, 0), spine: [0.02, 0, 0], head: [-0.2, 0, 0], handL: [0.66, 1.58, 0.14],
  elbowL: [1, -0.6, 0], fingerL: [0, 1, 0], thumbL: [0, 0, 1], curlL: OPEN, handR: [-0.66, 1.58, 0.14], elbowR: [-1, -0.6, 0],
  fingerR: [0, 1, 0], thumbR: [0, 0, 1], curlR: OPEN, footL: [0.32, FLOOR, 0.06], footR: [-0.32, FLOOR, -0.04] });
const clapped = P({ hip: [0, 0, 0], head: [-0.42, 0, 0], handL: [0.025, 1.93, 0.22], elbowL: [1, 0, 0], handR: [-0.025, 1.93, 0.22],
  elbowR: [-1, 0, 0] }, wide);

// Guard broken in the air: tipped back, legs kicking.
const dropped = P({ hip: [0, 0.02, -0.04], hipRot: [-0.6, -0.3, 0.14], spine: [-0.2, 0.1, 0], head: [0.2, 0.2, 0.2], handL: [0.56, 1.6, 0.2],
  handR: [-0.62, 1.34, 0.16], footL: [0.3, 0.52, 0.44], footR: [-0.28, 0.3, 0.1], footLRot: [0.3, 0.6], footRRot: [-0.3, 0.8] }, loose);
const sinking = P({ hipRot: [-0.2, -0.3, 0.1], spine: [0.16, 0.1, 0], head: [0.4, 0.2, 0.25], handL: [0.6, 1.22, 0.14],
  handR: [-0.6, 1.14, 0.12], footL: [0.28, 0.34, -0.06], footR: [-0.28, 0.22, 0.14] }, dropped);

// The case strikes the wall first: they spring off it, meet it again and slide down.
const hit = P({ hip: [0, -0.04, -0.2], ...lean(-0.1, 0), spine: [-0.2, 0, 0], head: [-0.2, 0, -0.1], handL: [0.64, 1.46, -0.16],
  elbowL: [1, -0.4, 0], handR: [-0.64, 1.4, -0.16], elbowR: [-1, -0.4, 0], footL: [0.34, 0.2, -0.1], footR: [-0.36, FLOOR, -0.06],
  footLRot: [0.5, 0.3], footRRot: [-0.5, 0] }, loose);
const bounced = P({ hip: [0, -0.02, 0.12], ...lean(0.34, 0), spine: [0.14, 0, 0], head: [0.3, 0, 0.1], handL: [0.52, 1.18, 0.5],
  handR: [-0.52, 1.1, 0.5], footL: [0.3, 0.3, 0.2], footR: [-0.34, 0.14, 0] }, hit);
const back = P({ hip: [0, -0.14, -0.16], head: [0.15, 0, -0.15] }, hit);
const slid = P({ hip: [0, -0.54, -0.06], ...lean(0.0, 0), spine: [0.14, 0, -0.08], head: [0.6, 0, -0.2], handL: [0.5, 0.4, 0.06],
  fingerL: [0.2, -1, 0.2], handR: [-0.52, 0.38, 0.06], fingerR: [-0.2, -1, 0.2], footL: [0.46, FLOOR, 0.44], footR: [-0.48, FLOOR, 0.38],
  kneeL: [0.4, 0, 1], kneeR: [-0.4, 0, 1], footLRot: [0.5, 0], footRRot: [-0.5, 0] }, hit);

// Out of a slip like one who has just changed partners: round once and the arm sent out after the old one.
const partner = P({ spin: [-4.4], hip: [0, -0.06, 0], handL: [0.1, 1.2, 0.3], fingerL: [-1, 0, 0], handR: [-0.1, 1.66, 0.14],
  elbowR: [-1, 0, 0], fingerR: [0.3, 1, 0], curlR: OPEN, footL: [0.1, 0.12, 0.08], footR: [-0.1, FLOOR, -0.06] });
const sweeping = P({ spin: [-1.6], hip: [0.04, -0.14, 0], handL: [0.62, 1.34, 0.1], fingerL: [1, 0, 0], handR: [-0.56, 1.5, 0.16],
  footL: [0.3, FLOOR, 0.1], footR: [-0.26, 0.2, -0.1] }, partner);
const presented = P({ spin: [0], ...lean(0.1, -0.5), hip: [0.08, -0.18, 0], head: [0, 0.5, 0.1], handL: [0.68, 1.02, 0.26], elbowL: [1, 0, -0.5],
  fingerL: [0.6, -0.2, 0.6], thumbL: [0, 0, 1], curlL: OPEN, handR: [-0.06, 1.2, 0.3], elbowR: [-1, -0.2, 0], fingerR: [1, 0.2, 0],
  footL: [0.4, FLOOR, 0.16], footR: [-0.24, FLOOR, -0.12] });

// Up after them knees first, the coat left behind.
const coiled = P({ ...lean(0.4, 0), hip: [0, -0.36, 0], head: [-0.6, 0, 0], handL: [0.4, 0.76, -0.14], elbowL: [1, 0, -0.6], curlL: OPEN,
  handR: [-0.42, 0.76, -0.14], elbowR: [-1, 0, -0.6], curlR: OPEN, footL: [0.26, FLOOR, 0.08], footR: [-0.26, FLOOR, -0.1] });
const sprung = P({ ...lean(0.22, 0), hip: [0, 0.06, 0], spine: [0, 0, 0], head: [-0.45, 0, 0], handL: [0.52, 1.02, -0.12], elbowL: [1, 0.3, -0.5],
  fingerL: [0.3, -0.5, -1], thumbL: [0, 0, 0], curlL: OPEN, handR: [-0.52, 1.02, -0.12], elbowR: [-1, 0.3, -0.5], fingerR: [-0.3, -0.5, -1],
  thumbR: [0, 0, 0], curlR: OPEN, footL: [0.16, 0.5, 0.12], footR: [-0.17, 0.46, 0.06], footLRot: [0.1, 1.0], footRRot: [-0.1, 1.0],
  kneeL: [0.1, 0.5, 1], kneeR: [-0.1, 0.5, 1] });

// Hip first, both arms gathered in before the chest.
const gathered = P({ ...lean(-0.3, 1.2), hip: [0, -0.2, 0.16], head: [0, -1.05, -0.15], handL: [0.02, 1.2, 0.26], elbowL: [0.2, -1, 0],
  fingerL: [-0.4, 1, 0], thumbL: [0, 0, 1], curlL: HOOKED, handR: [-0.14, 1.14, 0.3], elbowR: [-0.6, -1, 0], fingerR: [0.4, 1, 0],
  thumbR: [0, 0, 1], curlR: HOOKED, footL: [0.14, FLOOR, -0.36], footLRot: [1.4, 0], footR: [-0.1, 0.2, 0.3], footRRot: [1.2, 0.4] });

// Down: on the round of the case, propped, knees up, one rock and they are over their feet.
const propped = (tip: number, more: PoseSpec = {}): Float32Array => P({ hip: [0, -0.7, 0], hipRot: [tip, 0, 0], spine: [0.14, 0, 0],
  head: [0.1, 0.2, 0.2], handL: [0.66, 0.16, -0.2], elbowL: [1, 0.4, 0], handR: [-0.64, 0.18, -0.14], elbowR: [-1, 0.4, 0],
  footL: [0.34, FLOOR, 0.66], footR: [-0.34, 0.14, 0.6], footLRot: [0.5, 0], footRRot: [-0.5, -0.3], kneeL: [0.3, 1, 0.3],
  kneeR: [-0.3, 1, 0.3], ...more }, loose);
const onCase = propped(-1.05);
const rocked = propped(-1.3, { head: [0.4, 0, 0], footL: [0.3, 0.52, 0.64], footR: [-0.3, 0.6, 0.56], footLRot: [0.3, 0.5],
  footRRot: [-0.3, 0.5], handL: [0.56, 0.3, 0.1], handR: [-0.56, 0.3, 0.1] });
const swung = P({ hip: [0, -0.5, 0.06], hipRot: [0.2, 0, 0], spine: [0.3, 0, 0], head: [-0.2, 0, 0], handL: [0.42, 0.8, 0.66],
  handR: [-0.42, 0.8, 0.66], fingerL: [0, 0, 1], fingerR: [0, 0, 1], footL: [0.32, FLOOR, 0.2], footR: [-0.32, FLOOR, 0.12],
  footLRot: [0.5, 0], footRRot: [-0.5, 0], kneeL: [0.4, 0, 1], kneeR: [-0.4, 0, 1] }, loose);
const popped = P({ hip: [0, -0.02, 0], handL: [0.6, 1.3, 0.2], handR: [-0.6, 1.3, 0.2], curlL: OPEN, curlR: OPEN, fingerL: [0, 1, 0],
  fingerR: [0, 1, 0] });

// The reach: a hand for the hand and a hand for the hip.
const gather = P({ ...lean(0.1, 0), hip: [0, -0.18, -0.08], head: [-0.15, 0, 0.1], handL: [0.6, 1.36, 0.2], elbowL: [1, -0.6, -0.2],
  fingerL: [0.2, 0.3, 1], curlL: OPEN, handR: [-0.56, 0.96, 0.18], elbowR: [-1, -0.2, -0.4], fingerR: [0, 0, 1], curlR: OPEN });
const reach = P({ ...lean(0.32, 0), hip: [0, -0.2, 0.3], head: [-0.3, 0, 0.1], handL: [0.3, 1.24, 0.9], elbowL: [1, -0.7, 0],
  thumbL: [0, 1, 0], handR: [-0.3, 0.96, 0.86], elbowR: [-1, -0.3, 0], thumbR: [0, 1, 0], footL: [0.28, FLOOR, 0.56],
  footR: [-0.3, 0.16, -0.18], footRRot: [-0.4, 0.6] }, gather);
const missed = P({ hip: [0.06, -0.34, 0.32], ...lean(0.6, 0.3), head: [-0.45, -0.2, 0.15], handL: [0.5, 0.9, 0.78], handR: [-0.2, 0.6, 0.74],
  fingerL: [0.3, -0.4, 1], fingerR: [0, -0.6, 1], footL: [0.3, FLOOR, 0.6], footR: [-0.34, 0.26, -0.08], footRRot: [-0.4, 0.7] }, reach);

// In on the beat: four steps, a stamp, and the chest comes up so that every pipe stands.
const march = (z: number, left: number, right: number, sway: number): Float32Array => P({ ...lean(0.2, -0.1 + sway * 0.18),
  hip: [sway * 0.06, -0.1 - (left + right) * -0.04, z], spine: [0.14, 0, 0], head: [-0.1, 0.1 - sway * 0.2, sway * 0.12],
  handL: [0.46, 1.1 + sway * 0.08, z + 0.14 - sway * 0.18], elbowL: [1, -0.2, -0.3], fingerL: [-0.3, -0.6, 0.6], curlL: HOOKED,
  handR: [-0.46, 1.1 - sway * 0.08, z + 0.14 + sway * 0.18], elbowR: [-1, -0.2, -0.3], fingerR: [0.3, -0.6, 0.6], curlR: HOOKED,
  footL: [0.2, FLOOR + left, z + 0.06 + left], footR: [-0.2, FLOOR + right, z - 0.06 + right] });
const lifted = P({ hip: [0, -0.02, 0], ...lean(0.34, 0), footR: [-0.34, 0.52, 0.16], kneeR: [-0.6, 0.3, 1], handL: [0.6, 1.4, 0.3],
  handR: [-0.6, 1.4, 0.3], curlR: OPEN, curlL: OPEN, fingerL: [0, 1, 0], fingerR: [0, 1, 0] });
const stamped = P({ hip: [0, -0.3, 0], ...lean(0.5, 0), spine: [0.2, 0, 0], head: [-0.4, 0, 0], handL: [0.52, 0.86, 0.42], elbowL: [1, 0.2, 0],
  handR: [-0.52, 0.86, 0.42], elbowR: [-1, 0.2, 0], curlR: OPEN, curlL: OPEN, footL: [0.34, FLOOR, 0.14], footR: [-0.36, FLOOR, 0.02] });
const proud = P({ hip: [0, -0.04, 0], ...lean(0.14, 0), spine: [0.04, 0, 0], head: [-0.4, 0, 0], handL: [0.66, 1.3, 0.14], elbowL: [1, -0.4, -0.2],
  fingerL: [0.6, 0.6, 0.3], curlL: OPEN, handR: [-0.66, 1.3, 0.14], elbowR: [-1, -0.4, -0.2], fingerR: [-0.6, 0.6, 0.3], curlR: OPEN,
  thumbL: [0, 0, 1], thumbR: [0, 0, 1], footL: [0.34, FLOOR, 0.14], footR: [-0.36, FLOOR, 0.02] });

// The crank wound round, and then a bow to the front, to one side and to the other.
const winding = (turn: number): Float32Array => P({ ...lean(0.14, -0.35), hip: [Math.cos(turn) * 0.04, -0.12 + Math.sin(turn) * 0.02, 0],
  head: [-0.15, 0.3, Math.cos(turn) * 0.1], handR: [-0.46, 1.02 + Math.sin(turn) * 0.16, 0.16 + Math.cos(turn) * 0.16], elbowR: [-1, 0, -0.4],
  fingerR: [1, 0, 0.3], thumbR: [0, 1, 0], curlR: HOLD, handL: [0.12, 1.16, 0.3] });
const bow = (spin: number, deep: number): Float32Array => P({ spin: [spin], ...lean(0.1 + deep * 0.55, 0), hip: [0, -0.1 - deep * 0.06, -deep * 0.14],
  spine: [0.06 + deep * 0.22, 0, 0], head: [-0.1 - deep * 0.35, 0, 0], handL: [0.72 - deep * 0.12, 1.34 - deep * 0.42, 0.24],
  elbowL: [1, -0.5, -0.2], fingerL: [1, 0.1, 0.3], thumbL: [0, 0, 1], curlL: OPEN, handR: [-0.1, 1.2 - deep * 0.24, 0.3 + deep * 0.18],
  elbowR: [-1, -0.3, 0], fingerR: [1, 0.2, 0], thumbR: [0, 1, 0], curlR: OPEN, footL: [0.14, FLOOR, 0.16], footLRot: [0.5, 0],
  footR: [-0.18, FLOOR, -0.16], footRRot: [-0.7, 0] });

// Sat on the floor: the keys shaken, then an ear to the pipes to hear if anything is left in them.
const sat = P({ hip: [0, -0.6, -0.06], ...lean(0.06, 0), spine: [0.2, 0, 0], head: [0.45, 0, 0], handL: [0.34, 0.34, 0.34], elbowL: [1, 0, -0.4],
  fingerL: [-0.3, -0.5, 0.8], curlL: HOOKED, handR: [-0.34, 0.34, 0.34], elbowR: [-1, 0, -0.4], fingerR: [0.3, -0.5, 0.8], curlR: HOOKED,
  footL: [0.46, FLOOR, 0.58], footR: [-0.46, FLOOR, 0.58], footLRot: [0.6, -0.4], footRRot: [-0.6, -0.4], kneeL: [0.6, 1, 0.3],
  kneeR: [-0.6, 1, 0.3] }, loose);
const plonk = P({ hip: [0, -0.34, -0.16], spine: [0.34, 0, 0], handL: [0.62, 1.1, 0.2], handR: [-0.62, 1.1, 0.2] }, sat);
const shaking = (k: number): Float32Array => P({ spine: [0.14, k * 0.28, k * 0.14], head: [0.2, -k * 0.2, 0], handL: [0.36 + k * 0.05, 0.86, 0.06 - k * 0.14],
  elbowL: [1, 0, -0.2], fingerL: [-0.2, -0.3, -1], curlL: HOLD, handR: [-0.36 + k * 0.05, 0.6, 0.18 + k * 0.14], curlR: HOLD }, sat);
const listening = P({ spine: [-0.02, 0.42, 0.14], head: [0.1, 0.85, 0.45], handL: [0.3, 1.02, -0.08], elbowL: [1, 0.2, 0.2], fingerL: [0, 0.6, -1],
  curlL: HOLD, handR: [-0.3, 0.42, 0.38] }, sat);
const nothing = P({ spine: [0.34, 0.1, 0], head: [0.6, 0.1, 0.1], handL: [0.36, 0.34, 0.34], fingerL: [-0.3, -0.5, 0.8], handR: [-0.3, 0.36, 0.36] }, listening);

export const ODALYS_STATES: FighterStyle['states'] = {
  guard: [key(0, S), key(5, guard, easeOutCubic)],
  guardHit: [key(0, guard), key(3, rattle(1, 0.14), easeOutExpo), key(6, rattle(-1, 0.1)), key(9, rattle(0.6, 0.06)), key(15, guard, easeInOutCubic)],
  stagger: [key(0, guard), ...Array.from({ length: 12 }, (_, i): Key => key(6 + i * 6, windmill(i * 1.57, [0, 1, 0, -1][i % 4]!), (x) => x))],
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
  perfectGuard: [key(0, guard), key(3, wide, easeOutCubic), key(7, clapped, easeInCubic), key(24, clapped), key(34, S)],
  splat: [key(0, hit), key(4, hit), key(10, bounced, easeOutCubic), key(16, back, easeInCubic), key(22, back), key(46, slid, easeInCubic)],
  slip: [key(0, partner), key(4, sweeping, (x) => x), key(8, presented, easeOutCubic), key(10, presented), key(14, S)],
  chase: [key(0, coiled), key(3, sprung, easeOutExpo), key(12, sprung)],
  dash: [key(0, S), key(4, gathered, easeOutCubic), key(11, gathered), key(14, S)],
  down: [key(0, onCase)],
  getup: [key(0, onCase), key(6, rocked, easeInOutCubic), key(12, swung, easeInCubic), key(17, popped, easeOutCubic), key(22, S)],
  grab: grabKeys(S, reach, missed).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k.t === 6 ? key(6, reach, (x) => x) : k)),
  intro: [key(0, march(-0.92, 0, 0, 0)), key(11, march(-0.8, 0.14, 0, 1)), key(23, march(-0.6, 0, 0, 1)), key(34, march(-0.42, 0, 0.14, -1)),
    key(46, march(-0.2, 0, 0, -1)), key(57, lifted, easeOutCubic), key(69, stamped, easeInCubic), key(75, stamped), key(81, proud, easeOutBack),
    key(84, proud), key(90, S)],
  win: [key(0, S), ...Array.from({ length: 9 }, (_, i): Key => key(8 + i * 6, winding(i * 1.57), (x) => x)), key(70, bow(0, 0), easeInOutCubic),
    key(84, bow(0, 1), easeOutCubic), key(98, bow(0, 1)), key(114, bow(1.3, 0), easeInOutCubic), key(128, bow(1.3, 1), easeOutCubic),
    key(142, bow(1.3, 1)), key(164, bow(-1.3, 0), easeInOutCubic), key(178, bow(-1.3, 1), easeOutCubic), key(192, bow(-1.3, 1)),
    key(212, bow(0, 0), easeInOutCubic), key(400, bow(0, 0))],
  lose: [key(0, loose), key(14, plonk, easeInCubic), key(24, sat, easeOutBack), key(34, shaking(1)), key(40, shaking(-1)), key(46, shaking(1)),
    key(52, shaking(-1)), key(58, shaking(0.8)), key(78, listening, easeInOutCubic), key(118, listening), key(140, nothing, easeInOutCubic),
    key(400, nothing)],
};
