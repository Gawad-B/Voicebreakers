/** The hand without its thumb: a palm with volume, and four fingers, each one root that runs from the wrist over its knuckle to the tip. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B, fingerBone } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { shade, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { sewn } from './figureFittings';

/** From the wrist along the hand: its middle toward the thumb, half the width, thickness to the back and to the palm. */
const PALM = curves([
  [-0.05, 0.002, 0.051, 0.048, 0.048], [0.01, 0.002, 0.0525, 0.046, 0.047], [0.04, 0.003, 0.059, 0.042, 0.048], [0.08, 0.001, 0.066, 0.037, 0.049],
  [0.12, -0.004, 0.07, 0.032, 0.044], [0.15, -0.0065, 0.0715, 0.027, 0.034], [0.17, -0.007, 0.069, 0.019, 0.022], [0.183, -0.007, 0.063, 0.01, 0.011], [0.188, -0.007, 0.055, 0.002, 0.002],
]);
/** Up to here the hand is a ball in the end of the forearm, so that it can turn there without a pinch. */
const BALL = 0.008;
const BALL_LONG = 0.062;
const PALM_ROWS = [-0.054, -0.047, -0.03, -0.004, 0.018, 0.04, 0.062, 0.084, 0.106, 0.128, 0.148, 0.165, 0.178, 0.188];
const ROUND = 20;

/** The palm by the way along it and the angle from the thumb's side (0) to the back of the hand (90 degrees), from the wrist. */
function palmAt(x: number, a: number, off = 0): Vector3 {
  const ball = x < BALL ? Math.sqrt(Math.max(0, 1 - ((BALL - x) / BALL_LONG) ** 2)) : 1;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const z = PALM(x, 1) + Math.sign(c) * Math.abs(c) ** 0.84 * (PALM(x, 2) * ball + off);
  let y = s > 0 ? s * (PALM(x, 3) * ball + off) : -(Math.abs(s) ** 0.8) * (PALM(x, 4) * ball + off);
  // The ball of the thumb, the heel of the hand, the pads under the fingers and the hollow between them.
  if (s < 0) {
    y += s * (0.026 * bell(z - 0.04, 0.03) * bell(x - 0.074, 0.048) + 0.0085 * bell(z + 0.04, 0.024) * bell(x - 0.06, 0.05) + 0.005 * bell(x - 0.145, 0.018));
    y += 0.006 * bell(z + 0.003, 0.02) * bell(x - 0.1, 0.034);
  }
  // It is shorter toward the little finger.
  return new Vector3(x - smoothstep((x - 0.07) / 0.1) * 0.019 * smoothstep((-0.02 - z) / 0.05), y, z);
}

/** How high the back of the hand lies over a place. */
function backAt(x: number, z: number): number {
  const c = clamp01(Math.abs(z - PALM(x, 1)) / PALM(x, 2)) ** (1 / 0.84);
  return Math.sqrt(1 - c * c) * PALM(x, 3);
}

function palm(b: MeshBuilder, wrist: Vector3): void {
  const skin = rigid(B.handL);
  sheet(b, {
    nu: ROUND, nv: PALM_ROWS.length - 1, closed: true, flip: true, color: (i) => (i > 0 && i < ROUND / 2 - 1 ? C.bark : C.barkPale),
    at: (i, j) => {
      const a = (i * Math.PI * 2) / ROUND;
      const x = PALM_ROWS[j]!;
      // Between the roots on the back it is dark; on the palm the hollow and the way to the wrist lie in shade.
      const back = Math.sin(a) > 0.2 ? -1 : 1;
      const p = palmAt(x, a);
      const hollow = back > 0 ? 0.026 * (1 - 1.7 * bell(p.z + 0.004, 0.02) * bell(x - 0.092, 0.034)) : -1;
      return { p: p.add(wrist), paint: shade(Math.min(hollow, x - 0.004)), skin };
    },
  });
  const on: Surface = (x, a, off = 0) => palmAt(x, a, off).add(wrist);
  // The line round the ball of the thumb and the one under the fingers.
  const lines = [[[0.03, -1.62], [0.055, -1.68], [0.08, -1.6], [0.102, -1.4], [0.118, -1.05], [0.126, -0.72]], [[0.122, -2.55], [0.128, -2.25], [0.129, -1.9], [0.133, -1.55], [0.142, -1.25]]] as const;
  for (const line of lines) sewn(b, on, line, 0.0032, () => skin, 0.0014, C.barkDeep);
}

/** Half the thickness of each finger, first to last, how long its last joint is, and how far its tip stands out to the side. */
const FINGERS = [[0.0184, 0.045, 0.006], [0.0188, 0.044, 0.001], [0.018, 0.04, -0.004], [0.016, 0.035, -0.008]] as const;

/**
 * Rings along a finger, by its joints: 0 the knuckle, 1 and 2 the joints after it, 3 the tip; below 0 the way over the back of
 * the hand. Then the thickness and how far the ring already goes with the bone beyond the nearest joint. Knots at each joint.
 */
const CUTS: readonly (readonly [at: number, thick: number, share: number])[] = [
  [-1, 0.8, 0], [-0.75, 0.96, 0], [-0.45, 0.93, 0], [-0.2, 0.99, 0], [-0.07, 1.13, 0.18], [0.02, 1.2, 0.5], [0.15, 1.12, 0.85], [0.42, 0.97, 1],
  [0.76, 0.98, 0.06], [0.91, 1.12, 0.28], [1.05, 1.13, 0.68], [1.2, 1.0, 0.95], [1.5, 0.86, 1], [1.78, 0.9, 0.06], [1.92, 1.07, 0.3], [2.07, 1.05, 0.7], [2.22, 0.9, 0.95],
  [2.5, 0.84, 1], [2.76, 0.76, 1], [2.93, 0.5, 1], [3, 0, 1],
];
const SIDES_OF_FINGER = 9;

function finger(b: MeshBuilder, rig: Rig, wrist: Vector3, f: number): void {
  const [r, last, fan] = FINGERS[f - 1]!;
  const bones = [B.handL, ...[0, 1, 2].map((k) => fingerBone('L', f, k))];
  const [j0, j1, j2] = [1, 2, 3].map((k) => rig.restPos[bones[k]!]!) as [Vector3, Vector3, Vector3];
  const tip = j2.clone().addScaledVector(j2.clone().sub(j1).normalize(), last);
  const joints = [j0, j1, j2, tip];
  const middle = (at: number): Vector3 => {
    if (at < 0) {
      // Over the back of the hand, drawn together toward the wrist.
      const x = lerp(j0.x - wrist.x, -0.012, -at);
      const z = (j0.z - wrist.z) * lerp(1, 0.62, smoothstep(-at)) + 0.002;
      return new Vector3(x, lerp(j0.y - wrist.y, backAt(x, z) - 0.3 * r, smoothstep(-at * 3.2)), z).add(wrist);
    }
    const k = Math.min(2, Math.floor(at));
    const p = joints[k]!.clone().lerp(joints[k + 1]!, at - k);
    p.z += (fan * at) / 3;
    return p;
  };
  const skinOf = (at: number, share: number): Skin => {
    if (at < -0.1) return rigid(B.handL);
    const k = Math.min(2, Math.round(at - 0.01 + (share === 1 ? -0.5 + 0.01 : 0)));
    return [bones[Math.max(0, k)]!, bones[Math.max(0, k) + 1]!, share];
  };
  const thickAt = curves(CUTS.map(([at, thick]) => [at, thick]));
  const on = (at: number, a: number, off = 0, thick = thickAt(at, 1)): Vector3 => {
    const p = middle(at);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    // A knot stands out most on the back; toward the tip the pad is fuller.
    const high = s > 0 ? 1 + 0.12 * Math.max(0, thick - 1) * 4 - (at > 2.4 ? 0.1 : 0) : 0.96;
    p.y += s * (r * thick * high + off);
    p.z += c * (r * thick * (at < 0 ? 0.98 - 0.14 * Math.max(-1, at) : 0.98) + off);
    return p;
  };
  sheet(b, {
    nu: SIDES_OF_FINGER, nv: CUTS.length - 1, closed: true, flip: true, color: C.barkPale,
    at: (i, j) => {
      const [at, thick, share] = CUTS[j]!;
      const a = (i * Math.PI * 2) / SIDES_OF_FINGER + Math.PI / 2;
      // The side toward the little finger and the underside lie in shade.
      return { p: on(at, a, 0, thick), paint: shade((Math.sin(a) * 0.75 + Math.cos(a) * 0.65 + 0.42) * r), skin: skinOf(at, share) };
    },
  });
  // One long line down the back, two short ones over the middle joint.
  const shareAt = (at: number): Skin => {
    const near = CUTS.reduce((x, y) => (Math.abs(y[0] - at) < Math.abs(x[0] - at) ? y : x));
    return skinOf(near[0], near[2]);
  };
  const back: Surface = (at, a, off = 0) => on(at, a, off);
  sewn(b, back, [-0.75, -0.45, -0.2].map((at, k) => [at, 1.35 - 0.12 * k] as const), 0.0026, () => rigid(B.handL), 0.0016, C.barkDeep);
  for (const at of [0.91, 1.05]) sewn(b, back, [0.95, 1.25, 1.6, 1.95, 2.25].map((a) => [at, a] as const), 0.0022, () => shareAt(at), 0.0016, C.barkDeep);
}

export function hand(b: MeshBuilder, rig: Rig): void {
  const wrist = rig.restPos[B.handL]!;
  palm(b, wrist);
  for (let f = 1; f < 5; f++) finger(b, rig, wrist, f);
}
