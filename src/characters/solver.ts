import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, lerp } from '../core/math';
import { B, PARENT, RIG_BONES, fingerBone, sideSign } from './bones';
import type { Side } from './bones';
import { LAYOUT } from './poseParams';
import type { PoseField } from './poseParams';
import type { Rig } from './rig';

export interface PoseBuffer {
  /** Local rotations of every rig bone. */
  q: Float32Array;
  hips: Vector3;
}
export const createPose = (): PoseBuffer => ({ q: new Float32Array(RIG_BONES * 4), hips: new Vector3() });

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const IDENTITY = new Quaternion();
const SHOULDERS = [B.shoulderL, B.shoulderR] as const;
/** Cumulative bend of each finger segment at full curl. */
const FOLD = [1.35, 2.7, 3.7];
/** A thumb curled past closed goes round a shaft in the hand: from the first of these amounts on, and all the way at the second. */
const ROUND_FROM = 1.5;
const ROUND_AT = 2;
/** The left thumb's way at rest, and that of its joints round a shaft: down past the palm, under it, and up beside the first finger. */
const THUMB = new Vector3(0.795, -0.445, 0.41).normalize();
const ROUND = [[0.61, -0.68, 0.28], [0.97, -0.24, -0.02], [0.62, 0.72, -0.3]] as const;
/** A thumb curled below open closes over the front of a fist of root, whose thumb is long: from the first of these on, all the way at the second. */
const OVER_FROM = -0.25;
const OVER_AT = -1;
/** The ways of its joints there: forward beside the fingers, in before them, and back across the first two. */
const OVER = [[0.778, -0.537, 0.326], [0.827, -0.561, -0.038], [0.252, -0.292, -0.923]] as const;
const turnTo = ([x, y, z]: readonly [number, number, number], s: number): Quaternion =>
  new Quaternion().setFromUnitVectors(new Vector3(THUMB.x * s, THUMB.y, THUMB.z), new Vector3(x * s, y, z).normalize());
const roundness = (thumb: number): number => clamp((thumb - ROUND_FROM) / (ROUND_AT - ROUND_FROM), 0, 1);
const overness = (thumb: number): number => clamp((thumb - OVER_FROM) / (OVER_AT - OVER_FROM), 0, 1);
/** Where a shaft lies in a closed hand: the part of the way to the knuckles, and metres below and toward the thumb. */
const HOLLOW = [0.617, -0.02, 0.012] as const;
const THUMB_ROUND = { L: ROUND.map((way) => turnTo(way, 1)), R: ROUND.map((way) => turnTo(way, -1)) };
const THUMB_OVER = { L: OVER.map((way) => turnTo(way, 1)), R: OVER.map((way) => turnTo(way, -1)) };
/** The part of a head tilt that the neck takes. */
const NECK_SHARE = 0.4;

export class Solver {
  readonly world = Array.from({ length: RIG_BONES }, () => new Quaternion());
  readonly pos = Array.from({ length: RIG_BONES }, () => new Vector3());
  private readonly restInverse: Quaternion[];

  private readonly spin = new Quaternion();
  private readonly hipQ = new Quaternion();
  private readonly chestQ = new Quaternion();
  private readonly qa = new Quaternion();
  private readonly qb = new Quaternion();
  private readonly qc = new Quaternion();
  private readonly local = new Quaternion();
  private readonly old = new Quaternion();
  private readonly footQ = new Quaternion();
  private readonly m0 = new Matrix4();
  private readonly m1 = new Matrix4();
  private readonly bx = new Vector3();
  private readonly by = new Vector3();
  private readonly bz = new Vector3();
  private readonly target = new Vector3();
  private readonly hint = new Vector3();
  private readonly dir = new Vector3();
  private readonly perp = new Vector3();
  private readonly mid = new Vector3();
  private readonly end = new Vector3();
  private readonly restDir = new Vector3();
  private readonly restNormal = new Vector3();
  private readonly normal = new Vector3();
  private readonly finger = new Vector3();
  private readonly thumb = new Vector3();
  private readonly restFinger = new Vector3();
  private readonly shaft = new Vector3();
  private readonly wrist = new Vector3();

  constructor(private readonly rig: Rig) {
    this.restInverse = rig.restQuat.map((q) => q.clone().invert());
  }

  /** Forward kinematics: fills `world` and `pos` from a pose. */
  fk(pose: PoseBuffer): void {
    for (let i = 0; i < RIG_BONES; i++) {
      this.local.fromArray(pose.q, i * 4);
      const parent = PARENT[i];
      if (parent < 0) {
        this.world[i].copy(this.local);
        this.pos[i].copy(pose.hips);
      } else {
        this.world[i].copy(this.world[parent]).multiply(this.local);
        this.place(i);
      }
    }
  }

  private place(i: number): Vector3 {
    const parent = PARENT[i];
    return this.pos[i].copy(this.rig.localPos[i]).applyQuaternion(this.world[parent]).add(this.pos[parent]);
  }

  /** Sets a bone's world rotation, mixed with what the pose already holds by `weight`. */
  private set(pose: PoseBuffer, i: number, world: Quaternion, weight: number): void {
    const parent = PARENT[i];
    this.local.copy(world);
    if (parent >= 0) this.local.premultiply(this.qc.copy(this.world[parent]).invert());
    if (weight < 1) {
      this.old.fromArray(pose.q, i * 4).slerp(this.local, weight);
      this.local.copy(this.old);
    }
    this.local.toArray(pose.q, i * 4);
    this.world[i].copy(this.local);
    if (parent >= 0) this.world[i].premultiply(this.world[parent]);
  }

  private read(p: Float32Array, field: PoseField, out: Vector3): Vector3 {
    const o = LAYOUT[field][0];
    return out.set(p[o], p[o + 1], p[o + 2]);
  }

  private euler(p: Float32Array, field: PoseField, out: Quaternion): Quaternion {
    const o = LAYOUT[field][0];
    // Yaw first, then pitch, then roll.
    out.setFromAxisAngle(Y, p[o + 1]);
    out.multiply(this.qc.setFromAxisAngle(X, p[o]));
    return out.multiply(this.qc.setFromAxisAngle(Z, p[o + 2]));
  }

  /** Poses the whole body from the parameters alone. */
  solve(p: Float32Array, pose: PoseBuffer): void {
    const rest = this.rig.restQuat;
    this.spin.setFromAxisAngle(Y, p[LAYOUT.spin[0]]);
    this.read(p, 'hip', pose.hips).add(this.rig.restPos[B.hips]).applyQuaternion(this.spin);
    this.pos[B.hips].copy(pose.hips);
    this.euler(p, 'hipRot', this.hipQ).premultiply(this.spin);
    this.chestQ.copy(this.hipQ).multiply(this.euler(p, 'spine', this.qa));
    this.set(pose, B.hips, this.qb.copy(this.hipQ).multiply(rest[B.hips]), 1);
    for (let k = 1; k <= 3; k++) {
      this.set(pose, k, this.qb.copy(this.hipQ).slerp(this.chestQ, k / 3).multiply(rest[k]), 1);
      this.place(k);
    }
    this.euler(p, 'head', this.qa);
    this.qb.copy(IDENTITY).slerp(this.qa, 0.5).premultiply(this.chestQ).multiply(rest[B.neck]);
    this.set(pose, B.neck, this.qb, 1);
    this.place(B.neck);
    this.set(pose, B.head, this.qb.copy(this.chestQ).multiply(this.qa).multiply(rest[B.head]), 1);
    this.place(B.head);
    for (const shoulder of SHOULDERS) {
      this.set(pose, shoulder, this.qb.copy(this.chestQ).multiply(rest[shoulder]), 1);
      this.place(shoulder);
    }
    // The right arm first: a two-handed left hand hangs off the right grip.
    this.arm(p, pose, 'R', 1);
    this.arm(p, pose, 'L', 1);
    this.leg(p, pose, 'L', 1);
    this.leg(p, pose, 'R', 1);
  }

  /** Writes into `bx/by/bz` the frame with y along `primary` and x toward `secondary`. */
  private basis(primary: Vector3, secondary: Vector3, out: Matrix4): Matrix4 {
    this.by.copy(primary).normalize();
    this.bx.copy(secondary).addScaledVector(this.by, -secondary.dot(this.by));
    if (this.bx.lengthSq() < 1e-6) this.bx.set(this.by.y, this.by.z, this.by.x).cross(this.by);
    this.bx.normalize();
    this.bz.crossVectors(this.bx, this.by);
    return out.makeBasis(this.bx, this.by, this.bz);
  }

  /** World rotation that carries the rest frame (a0, b0) onto (a1, b1), applied to a rest rotation. */
  private aim(a0: Vector3, b0: Vector3, a1: Vector3, b1: Vector3, rest: Quaternion, out: Quaternion): Quaternion {
    this.basis(a0, b0, this.m0).transpose();
    this.basis(a1, b1, this.m1).multiply(this.m0);
    return out.setFromRotationMatrix(this.m1).multiply(rest);
  }

  /** Two-bone IK from `upper` to `this.target`, bending toward `this.hint`. */
  private limb(pose: PoseBuffer, upper: number, restHint: Vector3, weight: number): void {
    const lower = upper + 1;
    const tip = upper + 2;
    const { restPos, restQuat } = this.rig;
    const start = this.pos[upper];
    const l1 = restPos[lower].distanceTo(restPos[upper]);
    const l2 = restPos[tip].distanceTo(restPos[lower]);
    this.dir.copy(this.target).sub(start);
    const d = clamp(this.dir.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.002);
    if (this.dir.lengthSq() < 1e-8) this.dir.set(0, -1, 0);
    this.dir.normalize();
    this.perp.copy(this.hint).addScaledVector(this.dir, -this.hint.dot(this.dir));
    if (this.perp.lengthSq() < 1e-4) this.perp.set(this.dir.y, -this.dir.x, 0.3).addScaledVector(this.dir, -this.dir.z * 0.3);
    this.perp.normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    this.mid.copy(start).addScaledVector(this.dir, l1 * cos).addScaledVector(this.perp, l1 * Math.sqrt(1 - cos * cos));
    this.end.copy(start).addScaledVector(this.dir, d);
    this.normal.crossVectors(this.perp, this.dir);

    this.restDir.copy(restPos[lower]).sub(restPos[upper]);
    this.restNormal.crossVectors(restHint, this.restDir);
    this.dir.copy(this.mid).sub(start);
    this.set(pose, upper, this.aim(this.restDir, this.restNormal, this.dir, this.normal, restQuat[upper], this.qa), weight);
    this.place(lower);
    this.restDir.copy(restPos[tip]).sub(restPos[lower]);
    this.restNormal.crossVectors(restHint, this.restDir);
    this.dir.copy(this.end).sub(this.pos[lower]);
    this.set(pose, lower, this.aim(this.restDir, this.restNormal, this.dir, this.normal, restQuat[lower], this.qa), weight);
    this.place(tip);
  }

  /** Arm, hand and fingers of one side. The shoulder must be current in `world` and `pos`. */
  arm(p: Float32Array, pose: PoseBuffer, side: Side, weight: number): void {
    const s = sideSign(side);
    const upper = side === 'L' ? B.upperArmL : B.upperArmR;
    const hand = upper + 2;
    this.place(upper);
    this.spin.setFromAxisAngle(Y, p[LAYOUT.spin[0]]);
    this.read(p, side === 'L' ? 'handL' : 'handR', this.target).applyQuaternion(this.spin);
    const two = p[LAYOUT.twoHand[0]];
    if (side === 'L' && two > 0) {
      this.thumb.set(0, 0, 1).applyQuaternion(this.qa.copy(this.world[B.handR]).multiply(this.restInverse[B.handR]));
      this.finger.set(-1, 0, 0).applyQuaternion(this.qa);
      this.mid.copy(this.pos[B.handR]).addScaledVector(this.finger, 0.07)
        .addScaledVector(this.thumb, p[LAYOUT.twoHand[0] + 1]);
      this.finger.copy(this.mid).sub(this.pos[upper]).normalize();
      this.target.lerp(this.mid.addScaledVector(this.finger, -0.07), two);
    }
    this.read(p, side === 'L' ? 'elbowL' : 'elbowR', this.hint).applyQuaternion(this.spin);
    if (this.hint.lengthSq() < 0.01) this.hint.set(s * 0.4, -0.4, -1);
    this.restFinger.set(0, 0, -1);
    this.limb(pose, upper, this.restFinger, weight);
    // A thumb round the shaft needs it in the hollow of the hand. How that lies follows from the arm, so the arm is placed again.
    const round = side === 'L' && two > 0 && weight === 1 ? roundness(p[LAYOUT.curlL[0] + 2]) : 0;
    if (round > 0) {
      this.hollow('R', this.shaft).applyQuaternion(this.qa.copy(this.world[B.handR]).multiply(this.restInverse[B.handR])).add(this.pos[B.handR]);
      this.shaft.addScaledVector(this.thumb.set(0, 0, 1).applyQuaternion(this.qa), p[LAYOUT.twoHand[0] + 1]);
      for (let pass = 0; pass < 3; pass++) {
        this.palm(p, side);
        this.hollow('L', this.wrist).applyQuaternion(this.qa.multiply(this.restInverse[hand])).negate().add(this.shaft);
        this.target.lerp(this.wrist, two * round);
        this.restFinger.set(0, 0, -1);
        this.limb(pose, upper, this.restFinger, weight);
      }
    }
    this.palm(p, side);
    this.set(pose, hand, this.qa, weight);
    this.fingers(p, pose, side, weight);
  }

  private hollow(side: Side, out: Vector3): Vector3 {
    const { restPos } = this.rig;
    const knuckle = restPos[fingerBone(side, 2, 0)]!.x - restPos[side === 'L' ? B.handL : B.handR]!.x;
    return out.set(knuckle * HOLLOW[0], HOLLOW[1], HOLLOW[2]);
  }

  /** Writes into `qa` how the hand is turned in the world, with the forearm where it is. */
  private palm(p: Float32Array, side: Side): void {
    const s = sideSign(side);
    const hand = side === 'L' ? B.handL : B.handR;
    const fore = hand - 1;
    const delta = this.qb.copy(this.world[fore]).multiply(this.restInverse[fore]);
    this.read(p, side === 'L' ? 'fingerL' : 'fingerR', this.finger).applyQuaternion(this.spin);
    if (this.finger.lengthSq() < 0.04) this.finger.set(s, 0, 0).applyQuaternion(delta);
    this.read(p, side === 'L' ? 'thumbL' : 'thumbR', this.thumb).applyQuaternion(this.spin);
    if (this.thumb.lengthSq() < 0.04) this.thumb.set(0, 0, 1).applyQuaternion(delta);
    this.restFinger.set(s, 0, 0);
    const thumbWins = side === 'R' && p[LAYOUT.grip[0]] > 0.5;
    if (thumbWins) this.aim(Z, this.restFinger, this.thumb, this.finger, this.rig.restQuat[hand], this.qa);
    else this.aim(this.restFinger, Z, this.finger, this.thumb, this.rig.restQuat[hand], this.qa);
  }

  /** Curls one hand's fingers. The hand bone must be current in `world`. */
  fingers(p: Float32Array, pose: PoseBuffer, side: Side, weight: number): void {
    const s = sideSign(side);
    const hand = side === 'L' ? B.handL : B.handR;
    const offset = LAYOUT[side === 'L' ? 'curlL' : 'curlR'][0];
    const own = side === 'L' ? 0 : 1;
    const middle = lerp(p[offset], p[offset + 1], p[LAYOUT.middle[0] + own]);
    const little = clamp(p[offset] + p[LAYOUT.little[0] + own], 0, 1);
    const delta = this.qb.copy(this.world[hand]).multiply(this.restInverse[hand]);
    for (let f = 0; f < 5; f++) {
      const amount = f === 2 ? middle : f === 4 ? little : p[offset + (f === 0 ? 2 : f === 1 ? 1 : 0)];
      for (let seg = 0; seg < 3; seg++) {
        const i = fingerBone(side, f, seg);
        this.restDir.set(0, 0, -s);
        if (f === 0) {
          this.qa.setFromAxisAngle(Y, s * amount * (0.35 + seg * 0.35));
          this.qa.multiply(this.old.setFromAxisAngle(this.restDir, amount * (0.25 + seg * 0.2)));
          if (amount > ROUND_FROM) this.qa.slerp(THUMB_ROUND[side][seg]!, roundness(amount));
          else if (amount < OVER_FROM) this.qa.slerp(THUMB_OVER[side][seg]!, overness(amount));
        } else {
          this.qa.setFromAxisAngle(this.restDir, amount * FOLD[seg]);
        }
        this.set(pose, i, this.qa.premultiply(delta).multiply(this.rig.restQuat[i]), weight);
      }
    }
  }

  /** Leg and foot of one side. The hips must be current in `world` and `pos`. */
  leg(p: Float32Array, pose: PoseBuffer, side: Side, weight: number): void {
    const thigh = side === 'L' ? B.thighL : B.thighR;
    this.place(thigh);
    const spin = p[LAYOUT.spin[0]];
    this.spin.setFromAxisAngle(Y, spin);
    this.read(p, side === 'L' ? 'footL' : 'footR', this.target).applyQuaternion(this.spin);
    this.legTo(p, pose, side, this.target, weight);
  }

  /** As `leg`, but to an ankle position that is already in the posed space. */
  legTo(p: Float32Array, pose: PoseBuffer, side: Side, ankle: Vector3, weight: number): void {
    const thigh = side === 'L' ? B.thighL : B.thighR;
    const foot = thigh + 2;
    const spin = p[LAYOUT.spin[0]];
    const o = LAYOUT[side === 'L' ? 'footLRot' : 'footRRot'][0];
    const yaw = p[o] + spin;
    this.target.copy(ankle);
    this.spin.setFromAxisAngle(Y, spin);
    this.read(p, side === 'L' ? 'kneeL' : 'kneeR', this.hint).applyQuaternion(this.spin);
    if (this.hint.lengthSq() < 0.01) this.hint.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.limb(pose, thigh, Z, weight);
    this.qa.setFromAxisAngle(Y, yaw).multiply(this.old.setFromAxisAngle(X, p[o + 1]));
    this.qb.copy(this.qa).multiply(this.rig.restQuat[foot]);
    this.set(pose, foot, this.qb, weight);
    this.set(pose, foot + 1, this.qb.copy(this.world[foot]).multiply(this.restInverse[foot]).multiply(this.rig.restQuat[foot + 1]), weight);
  }

  /** Moves an ankle to height `y`, keeping the knee's side and the foot's angle. */
  plantFoot(pose: PoseBuffer, side: Side, y: number): void {
    const thigh = side === 'L' ? B.thighL : B.thighR;
    const foot = thigh + 2;
    this.target.copy(this.pos[foot]);
    this.hint.copy(this.pos[thigh]).add(this.target).multiplyScalar(-0.5).add(this.pos[thigh + 1]);
    if (this.hint.lengthSq() < 1e-5) this.hint.set(0, 0, 1);
    this.target.y = y;
    this.footQ.copy(this.world[foot]);
    this.limb(pose, thigh, Z, 1);
    this.set(pose, foot, this.footQ, 1);
  }

  /** Moves an ankle to `ankle` and turns the foot to `turn`, keeping the knee's side: a step. `fk` must be current. */
  stepFoot(pose: PoseBuffer, side: Side, ankle: Vector3, turn: Quaternion): void {
    const thigh = side === 'L' ? B.thighL : B.thighR;
    const foot = thigh + 2;
    this.hint.copy(this.pos[thigh]).add(this.pos[foot]).multiplyScalar(-0.5).add(this.pos[thigh + 1]);
    if (this.hint.lengthSq() < 1e-5) this.hint.set(0, 0, 1);
    this.target.copy(ankle);
    this.footQ.copy(turn);
    this.limb(pose, thigh, Z, 1);
    this.set(pose, foot, this.footQ, 1);
  }

  /** Holds the eyes along the facing direction whatever the body is doing, `weight` of `tilt` (pitch, yaw, roll) on top. */
  gaze(pose: PoseBuffer, pitch: number, tilt?: readonly [number, number, number], weight = 1): void {
    const rest = this.rig.restQuat;
    this.qa.setFromAxisAngle(X, pitch * 0.5).multiply(rest[B.neck]);
    this.set(pose, B.neck, this.qa, 0.6);
    if (tilt) {
      const share = weight * NECK_SHARE;
      this.set(pose, B.neck, this.tilted(tilt, share, 0, this.qa).multiply(this.world[B.neck]), 1);
      this.set(pose, B.head, this.tilted(tilt, weight, pitch, this.qa).multiply(rest[B.head]), 1);
      return;
    }
    this.qa.setFromAxisAngle(X, pitch).multiply(rest[B.head]);
    this.set(pose, B.head, this.qa, 1);
  }

  /** `k` of a tilt as a rotation in the fighter's space, over `pitch`. */
  private tilted(tilt: readonly [number, number, number], k: number, pitch: number, out: Quaternion): Quaternion {
    out.setFromAxisAngle(Y, tilt[1] * k);
    out.multiply(this.qb.setFromAxisAngle(X, pitch + tilt[0] * k));
    return out.multiply(this.qb.setFromAxisAngle(Z, tilt[2] * k));
  }

  /**
   * Turns a bone so that `local`, a direction in its own space, comes to lie along `wanted` in the fighter's space,
   * `weight` of the way. `fk` must be current; `local` is used up.
   */
  point(pose: PoseBuffer, bone: number, local: Vector3, wanted: Vector3, weight: number): void {
    local.applyQuaternion(this.world[bone]);
    this.qa.setFromUnitVectors(local, wanted).multiply(this.world[bone]);
    this.set(pose, bone, this.qa, weight);
  }

  /** Turns one bone, and everything below it, in the fighter's space. Run `fk` again afterwards. */
  turn(pose: PoseBuffer, bone: number, pitch: number, yaw: number): void {
    this.qa.setFromAxisAngle(Y, yaw).multiply(this.qb.setFromAxisAngle(X, pitch));
    this.set(pose, bone, this.qa.multiply(this.world[bone]), 1);
  }
}
