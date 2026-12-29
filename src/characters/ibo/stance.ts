/** How Ibo stands, and the hand shapes and places his poses are written with. */
import { easeInOutCubic } from '../../core/math';
import { key, LAYOUT, makePose, mixPose } from '../poseParams';
import type { Key, PoseSpec } from '../poseParams';

// Feet wide and turned out, round shoulders, the heavy forearms hanging in front of the thighs, the left a little ahead.
export const IBO_STANCE = makePose(null, {
  hip: [0, -0.1, 0], hipRot: [0.1, 0.08, 0], spine: [0.22, 0, 0], head: [-0.1, -0.06, 0],
  handL: [0.45, 0.95, 0.43], elbowL: [1, 0, -0.7], fingerL: [-0.1, -1, 0.35], thumbL: [-0.6, 0, 0.8], curlL: [0.45, 0.25, 0.5],
  handR: [-0.45, 0.93, 0.34], elbowR: [-1, 0, -0.7], fingerR: [0.1, -1, 0.35], thumbR: [0.6, 0, 0.8], curlR: [0.45, 0.25, 0.5],
  footL: [0.29, 0.1, 0.09], footR: [-0.29, 0.1, -0.05], footLRot: [0.42, 0], footRRot: [-0.48, 0], weapon: [1],
});

export const iboPose = (spec: PoseSpec, base: Float32Array = IBO_STANCE): Float32Array => makePose(base, spec);

/** An open wooden palm turned to the front, fingers up. */
export const PALM_L = { fingerL: [-0.1, 1, 0.25], thumbL: [-1, 0, 0], curlL: [0.12, 0.08, 0.15] };
export const PALM_R = { fingerR: [0.1, 1, 0.25], thumbR: [1, 0, 0], curlR: [0.12, 0.08, 0.15] };
/** A closed hand that goes where the forearm goes; -1 lays the thumb over the front of it. */
export const FIST_L = { fingerL: [0, 0, 0], thumbL: [0, 0, 0], curlL: [0.95, 0.9, -1] };
export const FIST_R = { fingerR: [0, 0, 0], thumbR: [0, 0, 0], curlR: [0.95, 0.9, -1] };

/** An ankle lower than this is put down on its sole by the floor step however the foot is turned, long toes and all. */
const PUT_DOWN = 0.17;
const FEET = [[LAYOUT.footL[0] + 1, LAYOUT.footLRot[0] + 1], [LAYOUT.footR[0] + 1, LAYOUT.footRRot[0] + 1]] as const;

/** The part of the time after which `ease` has come `k` of the way. */
function timeOf(ease: (x: number) => number, k: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (ease(middle) < k) low = middle;
    else high = middle;
  }
  return high;
}

/** The same keys, with every foot that goes up on its toes or comes down from them flat on the floor while its ankle is that low. */
export function heels(keys: readonly Key[]): Key[] {
  const out = [keys[0]!];
  for (let to of keys.slice(1)) {
    for (;;) {
      const from = out[out.length - 1]!;
      // Of the feet that pass that height here, the one that does so first.
      const passing = FEET.map(([y, pitch]) => ({ y, pitch, k: (PUT_DOWN - from.p[y]!) / (to.p[y]! - from.p[y]!) }))
        .filter(({ pitch, k }) => k > 0.02 && k < 0.98 && Math.max(from.p[pitch]!, to.p[pitch]!) > 0.1).sort((a, b) => a.k - b.k)[0];
      if (!passing) break;
      const { y, pitch, k } = passing;
      const ease = to.ease ?? easeInOutCubic;
      const at = timeOf(ease, k);
      const above = mixPose(from.p, to.p, k);
      above[pitch] = 0;
      const below = above.slice();
      above[y] = PUT_DOWN;
      // On the floor to the last, or the hips would be let down after it.
      below[y] = Math.min(from.p[y]!, to.p[y]!);
      const t = from.t + (to.t - from.t) * at;
      const rises = to.p[y]! > from.p[y]!;
      out.push(key(t, rises ? below : above, (x) => ease(x * at) / k), key(t, rises ? above : below));
      to = key(to.t, to.p, (x) => (ease(at + x * (1 - at)) - k) / (1 - k));
    }
    out.push(to);
  }
  return out;
}
