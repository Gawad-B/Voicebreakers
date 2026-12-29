import { Bone, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { B, FINGERS, PARENT, RIG_BONES, SIDES, fingerBone, sideSign } from './bones';
import type { MotionLibrary } from './motion';

export type V3 = readonly [number, number, number];

/** Joint positions of the standing T-pose in metres, left side only for limbs. */
export interface Proportions {
  hips: V3; spine1: V3; spine2: V3; spine3: V3; neck: V3; head: V3;
  shoulder: V3; upperArm: V3; foreArm: V3; hand: V3;
  thigh: V3; shin: V3; foot: V3; toe: V3;
  handScale: number;
}

export interface Rig {
  /** Posed bones in rig order. Spring bones are only in `skinBones`. */
  bones: Bone[];
  skinBones: Bone[];
  restQuat: Quaternion[];
  restPos: Vector3[];
  /** Constant offset of each bone from its parent, in the parent's frame. */
  localPos: Vector3[];
  /** Fighter leg length over library leg length, to scale hip motion. */
  legScale: number;
}

const mirrored = (v: V3, sign: number): Vector3 => new Vector3(v[0] * sign, v[1], v[2]);

export function buildRig(p: Proportions, lib: MotionLibrary, root: Object3D): Rig {
  const restPos: Vector3[] = new Array<Vector3>(RIG_BONES);
  const trunk: V3[] = [p.hips, p.spine1, p.spine2, p.spine3, p.neck, p.head];
  trunk.forEach((v, i) => { restPos[i] = new Vector3(...v); });
  for (const side of SIDES) {
    const s = sideSign(side);
    const arm = side === 'L' ? B.shoulderL : B.shoulderR;
    const leg = side === 'L' ? B.thighL : B.thighR;
    [p.shoulder, p.upperArm, p.foreArm, p.hand].forEach((v, i) => { restPos[arm + i] = mirrored(v, s); });
    [p.thigh, p.shin, p.foot, p.toe].forEach((v, i) => { restPos[leg + i] = mirrored(v, s); });
    const hand = side === 'L' ? B.handL : B.handR;
    for (let f = 0; f < FINGERS.length; f++) {
      for (let seg = 0; seg < 3; seg++) {
        const i = fingerBone(side, f, seg);
        restPos[i] = lib.restPos[i].clone().sub(lib.restPos[hand]).multiplyScalar(p.handScale).add(restPos[hand]);
      }
    }
  }
  const restQuat = lib.restQuat.map((q) => q.clone());
  const bones: Bone[] = [];
  const localPos: Vector3[] = [];
  for (let i = 0; i < RIG_BONES; i++) {
    const bone = new Bone();
    const parent = PARENT[i];
    if (parent < 0) {
      bone.position.copy(restPos[i]);
      bone.quaternion.copy(restQuat[i]);
      root.add(bone);
    } else {
      const inverse = restQuat[parent].clone().invert();
      bone.position.copy(restPos[i]).sub(restPos[parent]).applyQuaternion(inverse);
      bone.quaternion.copy(inverse).multiply(restQuat[i]);
      bones[parent].add(bone);
    }
    localPos.push(bone.position.clone());
    bones.push(bone);
  }
  const libLeg = lib.restPos[B.thighL].y - lib.restPos[B.footL].y;
  const legScale = (restPos[B.thighL].y - restPos[B.footL].y) / libLeg;
  return { bones, skinBones: [...bones], restQuat, restPos, localPos, legScale };
}

/** Adds a chain of extra bones through `points` for spring motion. Returns their skin indices. */
export function addChain(rig: Rig, parent: number, points: readonly Vector3[]): number[] {
  const indices: number[] = [];
  let parentBone = rig.skinBones[parent];
  let parentQuat = parentBone === rig.bones[parent] ? rig.restQuat[parent] : new Quaternion();
  let parentPos = rig.restPos[parent];
  for (const point of points) {
    const bone = new Bone();
    const inverse = parentQuat.clone().invert();
    bone.position.copy(point).sub(parentPos).applyQuaternion(inverse);
    bone.quaternion.copy(inverse);
    parentBone.add(bone);
    indices.push(rig.skinBones.length);
    rig.skinBones.push(bone);
    parentBone = bone;
    parentQuat = new Quaternion();
    parentPos = point;
  }
  return indices;
}
