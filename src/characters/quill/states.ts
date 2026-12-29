/** What Quill does when they are not striking: guard, the blows they take, the floor, and the start and end of a round. */
import { easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo } from '../../core/math';
import { key } from '../poseParams';
import type { Key } from '../poseParams';
import type { FighterStyle } from '../style';
import { grabKeys } from '../throwPoses';
import { FREE_L, FREE_R, OPEN_L, QUILL_STANCE as S, quillPose as P, REEL_R } from './stance';

const TAU = Math.PI * 2;

/** Open hands with nothing in them, for a body that has lost hold of itself. */
export const loose = P({ curlL: [0.4, 0.35, 0.3], curlR: [0.4, 0.35, 0.3], fingerL: [0, 0, 0], fingerR: [0, 0, 0], thumbL: [0, 0, 0],
  thumbR: [0, 0, 0], elbowL: [1, 0, -0.6], elbowR: [-1, 0, -0.6] });

// Half turned away behind a raised shin and the glove forearm, looking back over the shoulder.
const guard = P({ hip: [0.02, -0.11, -0.08], hipRot: [0.1, 1.2, 0.05], spine: [0.16, 0.2, 0], head: [0.05, -1.3, 0],
  handR: [-0.1, 1.28, 0.28], elbowR: [-0.3, -1, 0.5], fingerR: [0, 1, 0], thumbR: [0, 0, -1], ...REEL_R,
  handL: [0.29, 1.02, 0], elbowL: [1, -0.8, -0.5], fingerL: [-0.22, 0.9, 0.38], thumbL: [0, 0, 1],
  footR: [-0.04, 0.46, 0.27], footRRot: [0.7, 0.7], kneeR: [-0.1, 1, 1], footL: [0.03, 0.085, -0.1], footLRot: [1.9, 0] });
// The blow turns them half a step round on the back foot.
const spun = P({ spin: [0.85], hip: [0.02, -0.15, -0.08], handR: [-0.22, 1.3, 0.2], handL: [0.3, 1.03, -0.2],
  footR: [-0.1, 0.3, 0.2], head: [0.15, -1.6, 0.15] }, guard);

// Both lines pulled home: the glove snapped down to the hip, the other hand up to meet the kites.
const recall = P({ ...OPEN_L, ...REEL_R, hip: [0, -0.02, 0], hipRot: [-0.08, 0.55, 0], spine: [-0.14, 0.1, -0.05], head: [-0.1, -0.6, 0.1],
  handR: [-0.3, 0.86, -0.04], elbowR: [-0.5, 0.2, -1], fingerR: [0, -0.6, 0.8], handL: [0.46, 1.66, 0.12], elbowL: [1, -0.3, 0],
  fingerL: [0.3, 1, 0], thumbL: [-1, 0, 0], footR: [-0.08, 0.14, 0.22], footRRot: [0.1, 0.8], footL: [0.1, 0.13, -0.14], footLRot: [1.0, 0.6] });

/** A kite on a torn line: head, each arm and the hips go their own way, each a beat behind the one before. */
function fluttering(): Key[] {
  const keys = [key(0, P({ fingerL: [-0.27, 0.9, 0.38] }, guard))];
  for (let i = 1; i <= 16; i++) {
    const [a, b, c, d] = [0, 1, 2, 3].map((late) => Math.sin((i - late * 0.8) * 1.25)) as [number, number, number, number];
    keys.push(key(i * 7, P({ hip: [a * 0.13, -0.12 - Math.abs(a) * 0.05, -0.06], hipRot: [-0.05, 0.7 + a * 0.35, -a * 0.14],
      spine: [b * 0.2, b * 0.25, -b * 0.22], head: [c * 0.3 + 0.1, -0.6 - c * 0.3, -c * 0.35],
      handL: [0.5 + c * 0.1, 0.95 + c * 0.34, -0.1 + d * 0.2], handR: [-0.46 - d * 0.1, 0.95 - d * 0.34, 0.12 - c * 0.2],
      footL: [0.14, 0.085 + Math.max(0, d) * 0.16, -0.16], footR: [-0.14, 0.085 + Math.max(0, -d) * 0.2, 0.2], footLRot: [0.9, Math.max(0, d)],
      footRRot: [0, Math.max(0, -d) * 0.8] }, loose)));
  }
  return keys;
}

// Guard broken in the air: the line goes slack and they tumble back.
const dropped = P({ hip: [0, 0.02, -0.04], hipRot: [-0.75, 0.6, -0.2], spine: [-0.3, 0.2, -0.1], head: [-0.1, -0.5, -0.2],
  handL: [0.64, 1.46, 0.02], handR: [-0.56, 1.64, 0.14], footL: [0.18, 0.34, 0.1], footR: [-0.2, 0.62, 0.46], footLRot: [0.5, 0.9],
  footRRot: [-0.3, 0.6] }, loose);
const sinking = P({ hipRot: [-0.2, 0.5, -0.15], spine: [0.2, 0.15, -0.14], head: [0.35, -0.3, -0.25], handL: [0.58, 1.2, 0.08],
  handR: [-0.54, 1.3, 0.12], footL: [0.18, 0.4, -0.12], footR: [-0.16, 0.26, 0.2], footLRot: [0.4, 1.2] }, dropped);

// Flat on the wall as if pasted there, then peeling off it from the top.
const pinned = P({ hip: [0.02, 0.0, -0.2], hipRot: [-0.02, 0.1, 0.12], spine: [-0.06, 0, 0.1], head: [-0.1, 1.15, 0.1],
  handL: [0.5, 1.6, -0.28], elbowL: [1, 0, 0], fingerL: [0.3, 1, 0], thumbL: [0, 0, 1], handR: [-0.62, 1.08, -0.28], elbowR: [-1, -0.2, 0],
  fingerR: [-1, -0.2, 0], thumbR: [0, 0, 1], footL: [0.18, 0.1, -0.22], footR: [-0.44, 0.42, -0.24], footLRot: [1.2, 0.7],
  footRRot: [-1.3, 0.7], kneeL: [0.3, 0, 1], kneeR: [-1, 0.2, 0.3] }, loose);
const peeling = P({ hip: [0.02, -0.02, -0.18], spine: [0.12, 0, 0.1], head: [0.2, 1.15, 0.25], handL: [0.52, 1.4, -0.2] }, pinned);
const slidden = P({ hip: [-0.02, -0.36, -0.12], hipRot: [0.12, 0.2, -0.1], spine: [0.42, 0, -0.16], head: [0.55, 0.6, -0.3],
  handL: [0.44, 0.7, -0.18], fingerL: [0, -1, 0], handR: [-0.46, 0.55, -0.14], fingerR: [0, -1, 0], footL: [0.22, 0.09, 0.08],
  footR: [-0.34, 0.09, -0.02], footLRot: [0.8, 0], footRRot: [-0.8, 0], kneeL: [0.4, 0, 1], kneeR: [-0.6, 0, 1] }, pinned);

// Out of a swirl on one foot, both arms spread like the spars of a kite.
const arrived = P({ ...OPEN_L, hip: [0.04, -0.07, 0], hipRot: [0.12, 0.5, -0.1], spine: [0.05, 0.1, -0.06], head: [-0.15, -0.55, 0.12],
  handL: [0.68, 1.36, -0.14], elbowL: [0.3, -1, -0.2], fingerL: [1, 0.2, -0.1], handR: [-0.66, 1.2, 0.16], elbowR: [-0.3, -1, -0.2],
  fingerR: [-1, -0.1, 0.1], footL: [0.04, 0.1, -0.02], footLRot: [0.8, 0.3], footR: [-0.22, 0.42, -0.24], footRRot: [-0.6, 1.2],
  kneeR: [-0.4, 0, 1] });
const slipping = P({ ...FREE_L, ...FREE_R, spin: [-3.6], hip: [0.04, -0.16, 0], handL: [0.3, 1.1, 0.1], handR: [-0.3, 0.95, 0.2] }, arrived);

// Snatched up after someone by the glove hand, the rest of them hanging below it.
const stoop = P({ hip: [0, -0.3, 0], hipRot: [0.35, 0.6, 0], spine: [0.2, 0.1, 0], head: [-0.7, -0.7, 0], handR: [-0.24, 1.1, 0.34],
  handL: [0.36, 0.7, -0.3], footL: [0.14, 0.1, -0.16], footR: [-0.14, 0.1, 0.14], footLRot: [0.8, 0.5], footRRot: [0, 0.4] });
const tugged = P({ ...OPEN_L, ...REEL_R, hip: [0, 0.1, 0.06], hipRot: [0.12, 0.35, -0.08], spine: [-0.26, 0.1, -0.08], head: [-0.55, -0.45, 0],
  handR: [-0.1, 1.74, 0.34], elbowR: [-1, 0, 0], fingerR: [0, 0.8, 0.6], handL: [0.4, 0.8, -0.3], elbowL: [1, 0, -0.5],
  fingerL: [0.3, -1, -0.3], footL: [0.12, 0.2, -0.46], footR: [-0.1, 0.34, -0.14], footLRot: [0.4, 1.25], footRRot: [0, 1.2],
  kneeL: [0, -0.2, 1], kneeR: [0, 0.3, 1] }, stoop);

// A low skim, one leg left far behind.
const skim = P({ ...OPEN_L, hip: [0.02, -0.34, 0.08], hipRot: [0.72, 0.45, 0], spine: [0.15, 0.1, 0], head: [-0.85, -0.5, 0],
  handR: [-0.44, 0.94, 0.02], elbowR: [-1, 0.3, -0.3], fingerR: [-0.4, -0.2, -1], handL: [0.46, 0.92, -0.3], elbowL: [1, 0.3, -0.3],
  fingerL: [0.4, 0, -1], footR: [-0.1, 0.085, 0.3], footRRot: [0, 0], footL: [0.12, 0.2, -0.74], footLRot: [0.2, 1.35], kneeL: [0, -1, 0.2],
  kneeR: [-0.2, 0, 1] });

// Flat on the back, one knee up and an arm thrown out.
const onBack = P({ hip: [0, -0.77, 0], hipRot: [-1.52, 0.2, 0.08], spine: [0, 0.05, 0], head: [0.15, -0.35, 0.2],
  handL: [0.6, 0.09, -0.5], elbowL: [1, 0.2, 0], handR: [-0.42, 0.13, -0.02], elbowR: [-1, 0.3, 0], footL: [0.3, 0.11, 0.76],
  footR: [-0.22, 0.11, 0.42], footLRot: [0.5, -0.4], footRRot: [-0.2, 0], kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] }, loose);
// The legs swung up and round in a ring, and their weight pulls Quill to their feet.
const gathered = P({ hip: [0, -0.7, -0.05], hipRot: [-1.75, 0.2, 0], spine: [0.4, 0, 0], head: [0.6, -0.2, 0], handL: [0.2, 0.55, -0.3],
  handR: [-0.2, 0.55, -0.25], footL: [0.2, 0.75, -0.2], footR: [-0.18, 0.68, -0.14], footLRot: [0.3, 0.6], footRRot: [-0.3, 0.6],
  kneeL: [0.4, 0.3, 1], kneeR: [-0.4, 0.3, 1] }, onBack);
const flung = P({ spin: [2.6], hip: [0, -0.56, 0.02], hipRot: [-1.2, 0.3, 0], spine: [0.35, 0, 0], head: [0.6, -0.2, 0],
  handL: [0.55, 0.6, 0], handR: [-0.55, 0.6, 0], footL: [0.56, 0.78, 0.5], footR: [-0.46, 0.55, 0.6] }, gathered);
const sprung = P({ spin: [TAU], hip: [0, -0.34, 0.06], hipRot: [0.35, 0.8, 0], spine: [0.2, 0.1, 0], head: [-0.4, -0.85, 0],
  handL: [0.52, 0.95, -0.15], handR: [-0.4, 1.0, 0.36], footL: [0.16, 0.085, -0.2], footR: [-0.14, 0.085, 0.24] });
const settled = P({ spin: [TAU] });

// The reach: the glove hand darts for a wrist.
const gather = P({ ...OPEN_L, hip: [0.02, -0.14, -0.12], hipRot: [0.1, 1.15, 0], head: [-0.15, -1.15, 0], handR: [-0.32, 0.98, 0.14],
  elbowR: [-1, -0.3, -0.5], curlR: [0.15, 0.1, 0.15], handL: [0.3, 1.1, -0.4] });
const reach = P({ hip: [0, -0.14, 0.24], hipRot: [0.22, 0.85, 0], spine: [0.08, 0.15, 0], head: [-0.25, -0.95, 0], handR: [-0.12, 1.16, 0.74],
  elbowR: [-1, -0.6, 0], fingerR: [0.2, 0, 1], thumbR: [0, 1, 0], curlR: [0.1, 0.1, 0.1], handL: [0.36, 1.0, -0.4],
  footR: [-0.08, 0.085, 0.52], footRRot: [0.1, 0], footL: [0.09, 0.17, -0.18], footLRot: [0.9, 0.9] }, gather);
const missed = P({ hip: [0.02, -0.18, 0.3], hipRot: [0.45, 0.4, 0.1], spine: [0.2, -0.1, 0.1], head: [-0.3, -0.4, -0.1],
  handR: [0.02, 0.86, 0.66], fingerR: [0.3, -0.5, 1], handL: [0.56, 1.2, -0.1], footR: [-0.08, 0.085, 0.54], footL: [0.3, 0.3, -0.08],
  footLRot: [0.4, 1.1] }, reach);

// Down the last half metre on a line nobody sees, then the hands shaken out.
const hung = P({ ...REEL_R, hip: [0.02, 0.58, -0.02], hipRot: [-0.04, 0.6, 0.08], spine: [-0.14, 0.1, 0.1], head: [0.15, -0.65, -0.15],
  handR: [-0.1, 2.27, 0.14], elbowR: [-1, 0, 0.2], fingerR: [0, 1, 0.2], handL: [0.3, 1.35, -0.16], fingerL: [0.2, -1, 0],
  footL: [0.07, 0.68, -0.1], footLRot: [0.6, 1.2], footR: [-0.07, 0.65, 0.08], footRRot: [0, 1.25] });
const nearly = P({ hip: [0.02, 0.07, -0.02], head: [-0.05, -0.65, -0.05], handR: [-0.1, 1.76, 0.16], handL: [0.36, 0.95, -0.14],
  footL: [0.07, 0.17, -0.11], footR: [-0.08, 0.16, 0.14] }, hung);
const touched = P({ hip: [0.02, -0.2, -0.04], hipRot: [0.12, 0.75, 0], spine: [0.14, 0.1, 0], head: [-0.1, -0.8, 0],
  handR: [-0.26, 1.28, 0.26], handL: [0.48, 0.96, -0.2], footL: [0.1, 0.085, -0.14], footLRot: [1.1, 0], footR: [-0.1, 0.085, 0.18],
  footRRot: [0.1, 0] });
const shake = (turn: number, lift: number): Float32Array => P({ ...OPEN_L, curlR: [0.15, 0.1, 0.2], hip: [0.02, -0.03, -0.04],
  hipRot: [-0.04, 0.75, 0], head: [-0.1, -0.75, turn * 0.12], handL: [0.36 + turn * 0.03, 1.06 + lift, 0.12], elbowL: [1, -0.7, 0],
  fingerL: [turn * 0.7, -0.6, 0.7], handR: [-0.3 - turn * 0.03, 1.02 - lift, 0.34], elbowR: [-1, -0.7, 0], fingerR: [turn * 0.7, -0.6, 0.7],
  thumbR: [1, 0, 0] });

// Winding the line in: the glove held in front, the other hand turning the crank beside it.
const winding = (angle: number): Float32Array => P({ ...REEL_R, hip: [0.02, -0.04, -0.04], hipRot: [0, 0.6, 0], head: [0.3, -0.45, 0.12],
  handR: [-0.1, 1.08, 0.36], fingerR: [0.5, 0, 1], handL: [0.0 + Math.cos(angle) * 0.05, 1.14 + Math.sin(angle) * 0.07, 0.34],
  elbowL: [1, -0.5, 0], fingerL: [-1, -0.2, 0.5], curlL: [0.7, 0.3, 0.3] });
const bow = P({ ...OPEN_L, hip: [0.02, -0.14, -0.1], hipRot: [0.7, 0.45, 0], spine: [0.25, 0.1, 0], head: [-0.25, -0.5, 0],
  handR: [-0.7, 1.12, -0.12], elbowR: [-0.3, -1, 0], fingerR: [-1, 0.2, -0.2], handL: [0.02, 0.92, 0.32], elbowL: [1, -0.3, 0],
  fingerL: [-1, 0, 0.2], footR: [-0.07, 0.11, 0.32], footRRot: [0.1, -0.35], footL: [0.1, 0.085, -0.18], footLRot: [1.2, 0] });

// Sat on the floor with the legs apart, picking at a tangle.
const sat = P({ hip: [0, -0.73, -0.05], hipRot: [-0.06, 0.1, 0], spine: [0.3, 0, 0], head: [0.5, -0.1, 0.12],
  handL: [0.07, 0.46, 0.34], elbowL: [1, -0.2, 0], fingerL: [-0.6, -0.2, 0.8], curlL: [0.6, 0.25, 0.3],
  handR: [-0.08, 0.42, 0.36], elbowR: [-1, -0.2, 0], fingerR: [0.6, -0.2, 0.8], curlR: [0.6, 0.25, 0.3],
  footL: [0.48, 0.1, 0.6], footR: [-0.46, 0.1, 0.62], footLRot: [0.6, -0.8], footRRot: [-0.6, -0.8], kneeL: [0.2, 1, 0], kneeR: [-0.2, 1, 0] });
const tug = P({ head: [0.35, 0.15, -0.14], handL: [0.3, 0.68, 0.34], handR: [-0.24, 0.5, 0.36] }, sat);
const limp = P({ head: [0.7, -0.1, 0.22], spine: [0.42, 0, 0.06] }, sat);
const plonk = P({ hip: [0, -0.6, -0.1], hipRot: [-0.3, 0.1, 0], handL: [0.5, 0.7, 0.2], handR: [-0.5, 0.7, 0.2], footL: [0.36, 0.3, 0.55],
  footR: [-0.34, 0.34, 0.55] }, sat);

/** Hangs from both hands, the body a long bow, the legs trailing and slowly crossing. */
function gliding(): Key[] {
  const bow = (over: number): Float32Array => P({ ...REEL_R, curlL: [0.75, 0.6, 0.4], hip: [over * 0.03, 0.02, 0.27], hipRot: [0.04, 0, over * 0.04],
    spine: [-0.6, over * 0.08, 0], head: [0.15, 0, over * 0.06], handL: [0.52, 1.66, -0.1], elbowL: [1, -0.2, -0.2], fingerL: [0.2, 1, 0],
    thumbL: [-1, 0, 0], handR: [-0.52, 1.66, -0.1], elbowR: [-1, -0.2, -0.2], fingerR: [-0.2, 1, 0], thumbR: [1, 0, 0],
    footL: [0.09 - over * 0.12, 0.34 + over * 0.04, -0.6 - over * 0.1], footR: [-0.09 - over * 0.12, 0.34 - over * 0.04, -0.6 + over * 0.1],
    footLRot: [0.1, 1.2], footRRot: [-0.1, 1.2], kneeL: [0.2, 0, 1], kneeR: [-0.2, 0, 1] });
  const [one, other] = [bow(1), bow(-1)];
  return Array.from({ length: 25 }, (_, i) => key(i * 40, i % 2 ? other : one));
}

export const QUILL_STATES: FighterStyle['states'] = {
  guard: [key(0, S), key(5, guard, easeOutCubic)],
  guardHit: [key(0, guard), key(5, spun, easeOutCubic), key(15, guard, easeInOutCubic)],
  stagger: fluttering(),
  dropped: [key(0, guard), key(5, dropped, easeOutExpo), key(22, sinking), key(40, sinking)],
  perfectGuard: [key(0, guard), key(4, recall, easeOutExpo), key(20, recall), key(32, S)],
  splat: [key(0, pinned), key(14, pinned), key(24, peeling), key(52, slidden, easeInCubic)],
  slip: [key(0, slipping), key(5, arrived, easeOutCubic), key(8, arrived), key(12, S, easeInOutCubic)],
  chase: [key(0, stoop), key(3, tugged, easeOutExpo), key(12, tugged)],
  dash: [key(0, S), key(4, skim, easeOutCubic), key(11, skim), key(14, S)],
  down: [key(0, onBack)],
  getup: [key(0, onBack), key(5, gathered, easeInOutCubic), key(10, flung), key(16, sprung, easeOutCubic), key(22, settled)],
  grab: grabKeys(S, reach, missed).map((k) => (k.t === 3 ? key(3, gather, easeOutCubic) : k.t === 6 ? key(6, reach, (x) => x) : k)),
  intro: [key(0, hung), key(10, hung), key(34, nearly, easeInOutCubic), key(42, touched, easeOutCubic), key(48, touched), key(56, shake(1, 0.05)), key(61, shake(-1, -0.02)),
    key(66, shake(1, 0.02)), key(71, shake(-1, 0)), key(76, shake(0, 0)), key(92, S)],
  win: [key(0, S), key(12, winding(0), easeOutCubic), ...Array.from({ length: 12 }, (_, i) => key(16 + i * 4, winding(((i + 1) * TAU) / 4), (x) => x)),
    key(70, winding(0)), key(92, bow, easeOutBack), key(400, bow)],
  lose: [key(0, loose), key(14, plonk, easeInCubic), key(24, sat, easeOutBack), key(48, sat), key(60, tug, easeOutCubic), key(70, tug),
    key(86, sat), key(100, sat), key(112, tug, easeOutCubic), key(132, limp), key(400, limp)],
  glide: gliding(),
};
