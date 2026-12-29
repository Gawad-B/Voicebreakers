/** How Sable stands, and what their poses are written with: where the umbrella points, and where the eyes go. */
import { Euler, Quaternion, Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { LAYOUT, makePose } from '../poseParams';
import type { PoseSpec } from '../poseParams';

type Three = readonly [number, number, number];
export type SableSpec = PoseSpec & {
  /** Where the face looks, in the fighter's own space: pitch (+ down), yaw (+ left), roll. */
  look?: Three;
  /** The left arm hangs loose from the shoulder, wherever hips and spine have taken it, in this pose and those made from it. */
  free?: true;
  /** The umbrella points this way at the end of a straight arm, which hangs along `arm`, given in the space of the turned chest. */
  carry?: Three;
  arm?: Three;
};

/** Where the right shoulder is in most poses: the knuckles point away from it, as far as the shaft lets them. */
const SHOULDER = new Vector3(-0.1, 1.36, 0.08);

const euler = new Euler(0, 0, 0, 'YXZ');
const chest = new Quaternion();
const turned = new Quaternion();

/** The head's own turn that leaves the face looking at `look`, whatever hips and spine do under it. */
function headFor(p: Float32Array, [pitch, yaw, roll]: Three): Three {
  const [hips, spine] = [LAYOUT.hipRot[0], LAYOUT.spine[0]];
  chest.setFromEuler(euler.set(p[hips]!, p[hips + 1]!, p[hips + 2]!, 'YXZ'));
  chest.multiply(turned.setFromEuler(euler.set(p[spine]!, p[spine + 1]!, p[spine + 2]!, 'YXZ')));
  turned.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));
  euler.setFromQuaternion(chest.invert().multiply(turned), 'YXZ');
  return [euler.x, euler.y, euler.z];
}

/** The poses whose left arm hangs loose. */
const hanging = new WeakSet<Float32Array>();
const UPRIGHT = new Quaternion();
const place = new Vector3();
const way = new Vector3();

/** Where the shoulder on side `s` (+1 their left) is in a pose, near enough to hang an arm from; `chest` is left as the chest is turned. */
function shoulderOf(p: Float32Array, s: 1 | -1): Vector3 {
  const [hip, hips, spine] = [LAYOUT.hip[0], LAYOUT.hipRot[0], LAYOUT.spine[0]];
  chest.setFromEuler(euler.set(p[hips]!, p[hips + 1]!, p[hips + 2]!, 'YXZ'));
  place.set(0, 0.15, 0).applyQuaternion(chest);
  chest.multiply(turned.setFromEuler(euler.set(p[spine]!, p[spine + 1]!, p[spine + 2]!, 'YXZ')));
  return place.add(way.set(s * 0.165, 0.24, 0).applyQuaternion(chest)).add(way.set(p[hip]!, p[hip + 1]! + 0.98, p[hip + 2]!));
}

/** Turns `v` as an arm that hangs from this chest is turned: all of its turning, half of its leaning. */
function hung(v: Vector3, p: Float32Array): Vector3 {
  const yaw = p[LAYOUT.hipRot[0] + 1]! + p[LAYOUT.spine[0] + 1]!;
  return v.applyQuaternion(UPRIGHT.setFromEuler(euler.set(0, yaw, 0, 'YXZ')).slerp(chest, 0.5));
}

function write(p: Float32Array, at: number, v: Vector3): void {
  p[at] = v.x;
  p[at + 1] = v.y;
  p[at + 2] = v.z;
}

/** The left arm beside the body, a little bent, the back of the hand outward. */
function letHang(p: Float32Array): void {
  const at = shoulderOf(p, 1).clone();
  // Side on in a lunge the back leg is where the arm would hang: it goes before the thigh.
  const side = smoothstep((p[LAYOUT.hipRot[0] + 1]! - 0.6) / 0.5);
  write(p, LAYOUT.handL[0], at.add(hung(way.set(0.1 + side * 0.02, -0.485 + side * 0.045, 0.045 + side * 0.17), p)));
  write(p, LAYOUT.elbowL[0], hung(way.set(0.45, -0.1, -1), p));
  write(p, LAYOUT.fingerL[0], hung(way.set(0.02, -1, 0.16), p));
  write(p, LAYOUT.thumbL[0], hung(way.set(-0.25, 0.1, 1), p));
}

/** The right arm straight down from its shoulder, the shaft across the fist. */
function letCarry(p: Float32Array, along: Three, arm: Three): void {
  const at = shoulderOf(p, -1).clone();
  const reach = hung(way.set(...arm).normalize(), p).clone();
  write(p, LAYOUT.handR[0], at.addScaledVector(reach, 0.53));
  const aim = new Vector3(...along).normalize();
  write(p, LAYOUT.thumbR[0], aim);
  write(p, LAYOUT.fingerR[0], reach.addScaledVector(aim, -reach.dot(aim)).normalize());
  write(p, LAYOUT.elbowR[0], hung(way.set(-0.3, 0, -1), p));
}

/** A free hand that is given its place stays by the hips when they go somewhere else. */
function follow(spec: PoseSpec, base: Float32Array | null): PoseSpec {
  if (!base || !spec.hip || spec.handL || spec.twoHand || base[LAYOUT.twoHand[0]]! > 0) return spec;
  const [hip, hand] = [LAYOUT.hip[0], LAYOUT.handL[0]];
  const at = spec.hip.map((v, i) => base[hand + i]! + v - base[hip + i]!) as [number, number, number];
  return { ...spec, handL: at };
}

/** Down beside the hip, a little out from it. */
const DOWN: Three = [-0.2, -1, 0.06];

/** A pose over `base`. Unless the head is given, the face is set by `look`, straight ahead when that is not given either. */
export function sablePose({ look, free, carry, arm, ...spec }: SableSpec, base: Float32Array | null = SABLE_STANCE): Float32Array {
  const out = makePose(base, follow(spec, base));
  if (free || (!spec.handL && !spec.twoHand && base && hanging.has(base))) {
    letHang(out);
    hanging.add(out);
  }
  if (carry) letCarry(out, carry, arm ?? DOWN);
  return spec.head ? out : makeHead(out, look ?? [0, 0, 0]);
}

function makeHead(p: Float32Array, look: Three): Float32Array {
  p.set(headFor(p, look), LAYOUT.head[0]);
  return p;
}

/**
 * The umbrella in the right hand: the wrist at `at`, the shaft pointing `along` it. The pose's `grip` lets the shaft win
 * over the fingers, so the fingers only say which way the knuckles go: on from the shoulder, squared off the shaft.
 */
export function hold(at: Three, along: Three): PoseSpec {
  const aim = new Vector3(...along).normalize();
  const fingers = new Vector3(...at).sub(SHOULDER).normalize();
  fingers.y -= 0.35;
  fingers.addScaledVector(aim, -fingers.dot(aim));
  if (fingers.lengthSq() < 0.02) fingers.set(0, -1, 0).addScaledVector(aim, aim.y);
  fingers.normalize();
  return { handR: at, thumbR: [aim.x, aim.y, aim.z], fingerR: [fingers.x, fingers.y, fingers.z], curlR: [1, 1, 1] };
}

/** Both hands on it: the left one `slide` metres along the shaft from the right, behind the crook when negative. */
export function both(at: Three, along: Three, slide = -0.09): PoseSpec {
  // Across the shaft, on from a left shoulder that is an arm's bend behind the hands: else the fist would lie along it and not round it.
  const aim = new Vector3(...along).normalize();
  const fingers = new Vector3(at[0] + aim.x * slide - 0.17, at[1] + aim.y * slide - 1.36, 0.42);
  fingers.addScaledVector(aim, -fingers.dot(aim)).normalize();
  return { ...hold(at, along),
    // Where the left one is on its way to the shaft or from it: round the front of the body and not through it.
    handL: [at[0] + 0.6, at[1] + 0.02, at[2] + 0.1], twoHand: [1, slide], fingerL: [fingers.x, fingers.y, fingers.z], thumbL: along,
    curlL: [1, 1, 1], elbowL: [1, -0.7, -0.2] };
}

/** The hips turned `yaw` and the trunk tipped `by` straight ahead, however far they are turned. */
export const lean = (by: number, yaw: number): PoseSpec => ({ hipRot: [by * Math.cos(yaw), yaw, by * Math.sin(yaw)] });

/** The left arm loose at the side, clear of cape and coat. */
export const LOOSE: SableSpec = { free: true, curlL: [0.3, 0.2, 0.35], twoHand: [0, 0] };

/** Where the umbrella points when it is only carried: ahead and down, like a blade held low. */
export const LOW: Three = [-0.12, -0.42, 0.9];

// Half turned, one line from heel to crown, the weight on the back leg; and the slanting stroke of the umbrella.
export const SABLE_STANCE: Float32Array = sablePose({
  hip: [0.01, -0.03, -0.035], hipRot: [0, 0.55, 0], spine: [0, -0.05, 0], ...LOOSE, curlR: [1, 1, 1], carry: LOW, arm: [-0.39, -1, 0.08], grip: [1],
  footR: [-0.075, 0.085, 0.16], footRRot: [0.05, 0], footL: [0.085, 0.085, -0.13], footLRot: [0.85, 0], weapon: [1],
}, null);
