/** Marlo's finishers, what he strikes hanging from the lamp, the two out of a run, the beam and the hand on a chest. */
import { easeInOutCubic } from '../../core/math';
import type { MoveDef } from '../../core/types';
import { key } from '../poseParams';
import type { Key, PoseSpec } from '../poseParams';
import type { FighterStyle } from '../style';
import { releaseTick, strikeKeys } from '../style';
import { FIST, FLAT_R, FLOOR, JAB_L, LONG_R, MARLO_STANCE as S, marloPose as P } from './stance';

/** Off the floor he hangs: upright, the legs loose, one knee higher than the other. */
export const HUNG = P({ hip: [0, 0, 0], hipRot: [0, -0.2, 0], spine: [0, 0, 0], handL: [0.22, 1.3, 0.34], curlL: FIST, handR: [-0.24, 1.2, 0.28],
  curlR: FIST, footL: [0.17, 0.42, 0.14], footLRot: [0.15, 0.55], footR: [-0.18, 0.16, -0.08], footRRot: [-0.25, 0.75] });
const AIR = (spec: PoseSpec): Float32Array => P(spec, HUNG);

/** Both gloves on the lamp before the right hip: the right on its handle, the left against its side. */
export const HELD = P({ hip: [-0.02, -0.22, 0.02], hipRot: [0.16, -0.12, 0], spine: [0.1, -0.06, 0], head: [-0.05, 0.18, 0],
  handR: [-0.16, 1.235, 0.58], elbowR: [-1, 0.35, -0.2], fingerR: [0.35, 0, 1], thumbR: [0, 1, 0], curlR: FIST,
  handL: [0.1, 1.0, 0.44], elbowL: [1, -0.4, -0.3], fingerL: [-0.7, 0, 0.7], thumbL: [0, 1, 0], curlL: FIST,
  footL: [0.34, FLOOR, 0.28], footLRot: [0.25, 0], footR: [-0.34, FLOOR, -0.32], footRRot: [-0.6, 0] });

/** The right hand far out before him: the lamp comes over the shoulder behind it and drops into it, clear of the arm. */
const REACHING = P({ hip: [0, -0.1, -0.02], hipRot: [-0.02, 0.35, 0], spine: [-0.04, 0.35, 0], head: [0.12, -0.65, 0],
  handR: [-0.5, 1.4, 0.36], elbowR: [0.1, -0.1, 1], fingerR: [-0.8, 0.4, 0.3], thumbR: [1, 0, 0], curlR: [0.3, 0.25, 0.2],
  handL: [0.18, 1.05, 0.34], footL: [0.3, FLOOR, 0.24], footR: [-0.3, 0.16, -0.24], footRRot: [-0.55, 0.2] });
const GRIPPED = P({ handR: [-0.5, 1.4, 0.36], handL: [0.1, 1.05, 0.4] }, REACHING);

/** The lamp is brought over, held against its own push, and let swing back. */
function beam(def: MoveDef): Key[] {
  const { startup, active, recovery } = def;
  const release = releaseTick(def);
  const end = startup + active;
  // Never still: the push works at him, harder on some ticks than others.
  const jolt = (k: number, amount: number): Float32Array => P({ hip: [-0.02, -0.22 - amount * 0.012, 0.02 - amount * 0.02],
    spine: [0.1 - amount * 0.03, -0.06, amount * k * 0.012], head: [-0.05 + amount * 0.03, 0.18, 0],
    handR: [-0.16 + k * amount * 0.012, 1.235 + amount * 0.028, 0.58 - amount * 0.012],
    handL: [0.13 + k * amount * 0.01, 1.0 + amount * 0.02, 0.44 - amount * 0.012] }, HELD);
  const keys = [
    key(0, S), key(release * 0.62, REACHING, (x) => x * (2 - x)), key(release - 2, GRIPPED), key(release, P({ handR: [-0.5, 1.41, 0.37] }, GRIPPED)),
    key((release + startup) / 2, P({ hip: [-0.02, -0.16, 0], handR: [-0.5, 1.4, 0.52], elbowR: [-0.1, 1, 0.5], fingerR: [0, 0.2, 1],
      handL: [0.06, 1.05, 0.4] }, HELD), (x) => x * x),
    key(startup, HELD),
  ];
  for (let t = startup + 3, i = 0; t < end; t += 3, i++) keys.push(key(t, jolt(i % 2 ? -1 : 1, i % 3 === 0 ? 1 : i % 3 === 1 ? -0.3 : 0.55)));
  keys.push(
    key(end, HELD),
    key(end + recovery * 0.08, P({ handR: [-0.42, 1.34, 0.54], elbowR: [-0.1, 1, 0.5], handL: [0.12, 1.03, 0.42] }, HELD)),
    key(end + recovery * 0.2, REACHING),
    key(end + recovery * 0.55, P({ handR: [-0.5, 1.4, 0.37], handL: [0.22, 1.0, 0.3] }, REACHING), easeInOutCubic),
    key(end + recovery * 0.7, REACHING),
    key(end + recovery, S),
  );
  return keys;
}

export const BIG_MOVES: FighterStyle['moves'] = {
  // One full step and the right straight through: back heel, hip, shoulder and fist in one line.
  smash: (def) => strikeKeys(def, S, {
    wind: P({ hip: [-0.05, -0.15, -0.17], hipRot: [0.0, -0.9, 0], spine: [-0.02, -0.4, 0], head: [0.08, 1.3, 0], handR: [-0.44, 1.34, -0.24],
      elbowR: [-1, 0.15, -0.8], curlR: FIST, handL: [0.24, 1.28, 0.56], elbowL: [1, -0.8, 0], curlL: [0.3, 0.3, 0.3],
      footL: [0.24, 0.16, 0.25], footLRot: [0.1, -0.2], footRRot: [-0.9, 0] }),
    strike: P({ ...LONG_R, hip: [0, -0.22, 0.4], hipRot: [0.24, 0.65, 0], spine: [0.02, 0.38, 0], head: [-0.05, -1.05, 0],
      handR: [-0.03, 1.36, 1.7], elbowR: [-1, -0.2, 0], handL: [0.34, 1.02, 0.14], elbowL: [1, -0.1, -0.8], curlL: FIST,
      footL: [0.22, FLOOR, 0.84], footR: [-0.22, FLOOR, -0.28], footLRot: [0.05, 0], footRRot: [-0.2, 0.55] }),
    through: P({ ...LONG_R, hip: [0, -0.25, 0.45], hipRot: [0.28, 0.72, 0], spine: [0.04, 0.42, 0], head: [-0.08, -1.15, 0],
      handR: [-0.03, 1.32, 1.75], elbowR: [-1, -0.2, 0], handL: [0.34, 1.0, 0.12], elbowL: [1, -0.1, -0.8], curlL: FIST,
      footL: [0.22, FLOOR, 0.84], footR: [-0.22, FLOOR, -0.26], footLRot: [0.05, 0], footRRot: [-0.2, 0.65] }),
    follow: P({ ...LONG_R, hip: [0, -0.26, 0.34], hipRot: [0.22, 0.55, 0], spine: [0.04, 0.3, 0], head: [0.0, -0.85, 0], handR: [-0.1, 1.24, 0.95],
      handL: [0.42, 1.02, 0.14], elbowL: [0.5, -0.3, -1], curlL: FIST, footL: [0.22, FLOOR, 0.82], footR: [-0.23, FLOOR, -0.2], footRRot: [-0.4, 0.3] }),
  }),
  // The right fist cocked beside the cap and brought down on it like on a stuck bolt, the left hand braced on the thigh.
  hammer: (def) => {
    const fist = { thumbR: [0, 1, 0], curlR: FIST };
    const braced = { handL: [0.33, 0.85, 0.37], elbowL: [1, 0.3, -0.3], fingerL: [-0.3, -1, 0.2], thumbL: [-1, 0, 0.3] };
    return strikeKeys(def, S, {
      wind: P({ ...fist, hip: [0, -0.04, -0.06], hipRot: [-0.1, -0.35, 0], spine: [-0.16, -0.2, 0], head: [-0.1, 0.55, 0],
        handR: [-0.36, 1.66, 0.08], elbowR: [-1, 0.2, 0], handL: [0.14, 1.3, 0.5], curlL: [0.3, 0.3, 0.3] }),
      via: P({ ...fist, hip: [0, -0.03, 0.05], hipRot: [-0.05, -0.05, 0], spine: [-0.1, 0, 0], head: [-0.1, 0, 0], handR: [-0.26, 2.02, 0.36],
        elbowR: [-1, 0.1, 0], fingerR: [0, 0.6, 0.8], handL: [0.36, 1.0, 0.44] }),
      strike: P({ ...fist, ...braced, hip: [0, -0.3, 0.19], hipRot: [0.42, 0.15, 0], spine: [0.26, 0.18, 0], head: [-0.25, -0.35, 0],
        handR: [-0.08, 1.04, 0.82], elbowR: [-1, 0.25, 0], fingerR: [0, -0.3, 1], curlL: [0.4, 0.3, 0.3] }),
      through: P({ ...fist, ...braced, hip: [0, -0.42, 0.14], hipRot: [0.55, 0.2, 0], spine: [0.35, 0.2, 0], head: [-0.6, -0.4, 0],
        handR: [-0.1, 0.56, 0.66], elbowR: [-1, 0.2, 0], fingerR: [0, -0.8, 0.6], handL: [0.34, 0.76, 0.37], curlL: [0.4, 0.3, 0.3] }),
      follow: P({ ...fist, ...braced, hip: [0, -0.4, 0.1], hipRot: [0.5, 0.15, 0], spine: [0.3, 0.15, 0], head: [-0.55, -0.3, 0],
        handR: [-0.14, 0.6, 0.55], elbowR: [-1, 0.1, -0.2], fingerR: [0, -0.8, 0.6], handL: [0.34, 0.77, 0.36], curlL: [0.4, 0.3, 0.3] }),
    });
  },
  // Hanging, a left straight down and forward, both legs left behind it; the right is drawn up high.
  air1: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ hipRot: [-0.05, 0.05, 0], head: [0.1, -0.05, 0], handL: [0.3, 1.46, 0.1], elbowL: [1, -0.3, -0.6], handR: [-0.3, 1.4, 0.25] }),
    strike: AIR({ ...JAB_L, hip: [0, 0, 0.1], hipRot: [0.36, -0.65, 0], spine: [0.12, -0.3, 0], head: [-0.05, 0.95, 0], handL: [0.06, 1.0, 1.1],
      elbowL: [1, 0, 0], handR: [-0.36, 1.6, 0.04], elbowR: [-1, -0.2, -0.4], footL: [0.18, 0.34, -0.26], footLRot: [0.1, 0.9],
      footR: [-0.18, 0.42, -0.44], footRRot: [-0.3, 1.0] }),
    follow: AIR({ hipRot: [0.2, -0.45, 0], spine: [0.08, -0.2, 0], head: [0.05, 0.65, 0], handL: [0.18, 1.2, 0.55], handR: [-0.38, 1.62, 0.06],
      footL: [0.18, 0.34, -0.1], footR: [-0.18, 0.28, -0.3] }),
  }),
  // The right comes over the top from where it waited, the elbow above the fist.
  air2: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ hipRot: [-0.1, -0.55, 0], spine: [-0.1, -0.3, 0], head: [0.1, 0.8, 0], handR: [-0.46, 1.66, 0.02], elbowR: [-1, 0.3, -0.3],
      handL: [0.18, 1.3, 0.45] }),
    via: AIR({ hipRot: [0.05, -0.05, 0], spine: [-0.02, 0, 0], handR: [-0.34, 1.82, 0.46], elbowR: [-1, 0.6, 0], handL: [0.24, 1.3, 0.3] }),
    strike: AIR({ hip: [0, 0, 0.1], hipRot: [0.26, 0.55, 0], spine: [0.22, 0.42, -0.1], head: [0.0, -0.95, 0], handR: [0.03, 1.36, 0.78],
      elbowR: [-1, 0.9, 0], fingerR: [0.35, -0.6, 0.8], thumbR: [0.3, -0.7, -0.4], handL: [0.43, 1.16, -0.06], elbowL: [0.5, -0.3, -1],
      footL: [0.19, 0.46, 0.28], footR: [-0.18, 0.24, -0.34], footRRot: [-0.3, 1.0] }),
    follow: AIR({ hipRot: [0.2, 0.4, 0], spine: [0.15, 0.3, 0], head: [0.05, -0.65, 0], handR: [-0.08, 1.14, 0.55], fingerR: [0.3, -0.7, 0.6],
      handL: [0.42, 1.18, 0.0], elbowL: [0.5, -0.3, -1], footL: [0.18, 0.4, 0.18], footR: [-0.18, 0.2, -0.2] }),
  }),
  // Forearms level and both elbows out, a half turn that brings the right one round first.
  air3: (def) => {
    const out = { handL: [0.13, 1.4, 0.32], elbowL: [1, 0.25, 0], fingerL: [-1, 0, 0], thumbL: [0, 0, 1], handR: [-0.13, 1.4, 0.32],
      elbowR: [-1, 0.25, 0], fingerR: [1, 0, 0], thumbR: [0, 0, 1], footL: [0.12, 0.3, 0.06], footR: [-0.12, 0.18, -0.06] };
    return strikeKeys(def, HUNG, {
      wind: AIR({ ...out, spin: [-0.5], spine: [0.05, -0.25, 0], head: [0.05, 0.6, 0], handL: [0.14, 1.36, 0.3], handR: [0.0, 1.34, 0.46] }),
      strike: AIR({ ...out, spin: [1.05], hipRot: [0, -0.1, 0.06], head: [0.05, -0.85, 0] }),
      through: AIR({ ...out, spin: [1.6], head: [0.05, -1.2, 0], handR: [-0.44, 1.4, 0.12], elbowR: [-1, 0, 0], fingerR: [0, 0, 0] }),
      follow: AIR({ ...out, spin: [1.1], head: [0.1, -0.85, 0], handL: [0.2, 1.34, 0.32], handR: [-0.2, 1.34, 0.32] }),
    });
  },
  // Knees drawn up, then both boots driven down together, the arms flung wide to load them.
  slam: (def) => strikeKeys(def, HUNG, {
    wind: AIR({ hip: [0, 0.06, -0.06], hipRot: [0.16, -0.1, 0], spine: [0.14, 0, 0], head: [0.05, 0.1, 0], handL: [0.26, 1.52, 0.44],
      elbowL: [1, -0.6, 0], handR: [-0.26, 1.52, 0.44], elbowR: [-1, -0.6, 0], footL: [0.17, 0.52, 0.2], footR: [-0.17, 0.48, 0.14],
      footLRot: [0.1, 0], footRRot: [-0.1, 0] }),
    strike: AIR({ hip: [0, 0.02, -0.04], hipRot: [-0.28, -0.1, 0], spine: [0.12, 0, 0], head: [0.4, 0.1, 0], handL: [0.62, 1.2, 0.26],
      elbowL: [1, 0, -0.4], handR: [-0.62, 1.2, 0.26], elbowR: [-1, 0, -0.4], footL: [0.13, 0.11, 0.36], footR: [-0.13, 0.11, 0.3],
      footLRot: [0.1, -0.35], footRRot: [-0.1, -0.35] }),
    follow: AIR({ hip: [0, -0.04, 0], hipRot: [-0.1, -0.15, 0], spine: [0.1, 0, 0], head: [0.3, 0.15, 0], handL: [0.45, 1.15, 0.3],
      handR: [-0.45, 1.15, 0.3], footL: [0.17, 0.18, 0.22], footR: [-0.17, 0.2, 0.04], footLRot: [0.1, 0], footRRot: [-0.1, 0.2] }),
  }),
  // Head down and the left shoulder first, the right fist waiting at the hip.
  dash: (def) => strikeKeys(def, S, {
    wind: P({ hip: [0, -0.24, -0.05], hipRot: [0.25, -0.65, 0], spine: [0.2, -0.15, 0], head: [0.0, 0.8, 0], handL: [0.02, 1.2, 0.58], elbowL: [1, -0.4, 0.4],
      curlL: FIST, handR: [-0.42, 1.0, -0.18], elbowR: [-0.5, -0.2, -1], curlR: FIST }),
    strike: P({ hip: [0, -0.27, 0.3], hipRot: [0.42, -1.2, 0], spine: [0.2, -0.2, 0.05], head: [0.0, 1.25, 0.1], handL: [0.12, 1.04, 0.56],
      elbowL: [0.7, -0.5, 1], thumbL: [0, 1, 0], curlL: FIST, handR: [-0.44, 1.04, -0.28], elbowR: [-0.5, -0.2, -1],
      curlR: FIST, footL: [0.16, FLOOR, 0.66], footR: [-0.2, FLOOR, -0.3], footLRot: [-0.5, 0], footRRot: [-1.0, 0.45] }),
    follow: P({ hip: [0, -0.22, 0.22], hipRot: [0.25, -0.85, 0], spine: [0.1, -0.15, 0], head: [0.08, 0.95, 0], handL: [0.18, 1.14, 0.6], elbowL: [1, -0.6, 0.3],
      curlL: FIST, handR: [-0.4, 1.0, -0.14], elbowR: [-0.5, -0.2, -1], curlR: FIST, footL: [0.18, FLOOR, 0.6], footR: [-0.22, FLOOR, -0.22], footRRot: [-0.75, 0.2] }),
  }),
  // Still running: the body thrown flat out behind the right, the back boot clear of the floor.
  dashHeavy: (def) => strikeKeys(def, S, {
    wind: P({ curlR: FIST, hip: [0, -0.26, -0.06], hipRot: [0.35, -0.7, 0], spine: [0.1, -0.35, 0], head: [-0.2, 1.0, 0], handR: [-0.42, 1.14, -0.24],
      elbowR: [-1, 0, -0.8], handL: [0.14, 1.2, 0.5], curlL: FIST, footL: [0.2, FLOOR, 0.3], footR: [-0.2, 0.2, -0.3], footRRot: [-0.3, 0.6] }),
    strike: P({ ...LONG_R, hip: [0, -0.14, 0.46], hipRot: [0.78, 0.55, 0], spine: [0.08, 0.4, 0], head: [-0.6, -0.9, 0], handR: [-0.04, 1.2, 1.8],
      elbowR: [-1, -0.2, 0], handL: [0.42, 1.08, -0.18], elbowL: [1, 0.3, -0.8], fingerL: [0, -0.3, -1], curlL: FIST,
      footL: [0.2, FLOOR, 0.76], footR: [-0.16, 0.6, -0.6], footRRot: [-0.1, 1.2], footLRot: [0.05, 0] }),
    through: P({ ...LONG_R, hip: [0, -0.2, 0.52], hipRot: [0.8, 0.6, 0], spine: [0.08, 0.42, 0], head: [-0.6, -0.95, 0], handR: [-0.04, 1.14, 1.85],
      elbowR: [-1, -0.2, 0], handL: [0.42, 1.06, -0.2], elbowL: [1, 0.3, -0.8], fingerL: [0, -0.3, -1], curlL: FIST,
      footL: [0.2, FLOOR, 0.76], footR: [-0.16, 0.46, -0.45], footRRot: [-0.1, 1.1] }),
    follow: P({ ...LONG_R, hip: [0, -0.28, 0.3], hipRot: [0.4, 0.4, 0], spine: [0.08, 0.25, 0], head: [-0.2, -0.65, 0], handR: [-0.12, 1.1, 0.8],
      handL: [0.44, 1.04, 0.0], elbowL: [0.5, -0.3, -1], curlL: FIST, footL: [0.22, FLOOR, 0.7], footR: [-0.2, FLOOR, 0.0], footRRot: [-0.4, 0.3] }),
  }),
  special: beam,
  // A long step, and the open glove laid on a chest. It stays there.
  ultOpener: (def) => strikeKeys(def, S, {
    wind: P({ ...FLAT_R, hip: [0, -0.16, -0.12], hipRot: [0.02, -0.55, 0], spine: [0, -0.25, 0], head: [0.15, 0.8, 0], handR: [-0.36, 1.3, 0.2],
      elbowR: [-1, -0.7, -0.4], fingerR: [0, 1, 0.3], thumbR: [1, 0, 0], handL: [0.4, 1.02, 0.2], elbowL: [1, -0.3, -0.7], footL: [0.24, 0.18, 0.24] }),
    strike: P({ ...FLAT_R, hip: [0, -0.16, 0.34], hipRot: [0.12, 0.42, 0], spine: [0.02, 0.32, 0], head: [0.06, -0.75, 0], handR: [-0.06, 1.34, 1.03],
      elbowR: [-1, -0.7, 0], fingerR: [0.25, 1, 0.25], thumbR: [1, -0.2, 0], handL: [0.43, 0.96, 0.0], elbowL: [0.5, -0.3, -1],
      footL: [0.22, FLOOR, 0.66], footR: [-0.22, FLOOR, -0.18], footRRot: [-0.35, 0.35] }),
    follow: P({ ...FLAT_R, hip: [0, -0.15, 0.3], hipRot: [0.1, 0.38, 0], spine: [0.02, 0.28, 0], head: [0.08, -0.65, 0], handR: [-0.08, 1.33, 0.96],
      elbowR: [-1, -0.7, 0], fingerR: [0.25, 1, 0.25], thumbR: [1, -0.2, 0], handL: [0.42, 0.96, 0.04], elbowL: [0.5, -0.3, -1], footL: [0.22, FLOOR, 0.64],
      footR: [-0.22, FLOOR, -0.16], footRRot: [-0.35, 0.3] }),
  }),
};
