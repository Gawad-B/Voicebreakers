// His forearms and gloves as they are built and move. How they look is judged from pictures.
import { Color, Quaternion, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BECK } from '../../src/characters/beck';
import { arms } from '../../src/characters/beck/arms';
import { C, PROPORTIONS } from '../../src/characters/beck/build';
import { ELBOW, arm } from '../../src/characters/beck/figureForm';
import { B, fingerBone, RIG_BONES, SIDES, sideSign } from '../../src/characters/bones';
import type { Side } from '../../src/characters/bones';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { LAYOUT, PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import { fighterBody } from './fighterBody';

const keyOf = (hex: number): string => new Color(hex).toArray().map((x) => x.toFixed(3)).join();
const { rig, solver } = fighterBody(MARLO_STYLE, BECK);
const root = rig.bones[0]!.parent!;
root.updateMatrixWorld(true);
const inverse = rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());
const builder = new MeshBuilder();
arms(builder, rig);
const geometry = builder.build();
type Attribute = ReturnType<typeof geometry.getAttribute>;
const [at, joint, weight, colour] = ['position', 'skinIndex', 'skinWeight', 'color'].map((name) => geometry.getAttribute(name)) as [Attribute, Attribute, Attribute, Attribute];
const index = [...geometry.getIndex()!.array];
const all = Array.from({ length: at.count }, (_, i) => i);
const rest = (i: number): Vector3 => new Vector3().fromBufferAttribute(at, i);
const bonesOf = (i: number): number[] => [0, 1].filter((k) => weight.getComponent(i, k) > 0).map((k) => joint.getComponent(i, k));
const colourOf = (i: number): string => [colour.getX(i), colour.getY(i), colour.getZ(i)].map((x) => x.toFixed(3)).join();
const handOf = (side: Side): number => (side === 'L' ? B.handL : B.handR);

/** Where all of it is now. */
function now(): Vector3[] {
  root.updateMatrixWorld(true);
  const turned = rig.skinBones.map((bone, k) => bone.matrixWorld.clone().multiply(inverse[k]!));
  return all.map((i) => {
    const p = rest(i);
    return p.clone().applyMatrix4(turned[joint.getX(i)]!).multiplyScalar(weight.getX(i)).addScaledVector(p.applyMatrix4(turned[joint.getY(i)]!), weight.getY(i));
  });
}

/** The triangles that hang on these bones, at least one corner on one of `own`. */
const facesOn = (own: readonly number[], over: readonly number[] = own): number[][] => Array.from({ length: index.length / 3 }, (_, k) => index.slice(k * 3, k * 3 + 3))
  .filter((t) => t.every((v) => bonesOf(v).every((bone) => over.includes(bone))) && t.some((v) => bonesOf(v).some((bone) => own.includes(bone))));

/** Closes both hands as the solver does. */
function close(...curl: [number, number, number]): void {
  const [p, pose] = [new Float32Array(PARAMS), createPose()];
  for (const field of ['curlL', 'curlR'] as const) p.set(curl, LAYOUT[field][0]);
  rig.restQuat.forEach((q, i) => solver.world[i]!.copy(q));
  for (const side of SIDES) {
    solver.fingers(p, pose, side, 1);
    for (let k = 0; k < 15; k++) {
      const bone = fingerBone(side, Math.floor(k / 3), k % 3);
      rig.bones[bone]!.quaternion.fromArray(pose.q, bone * 4);
    }
  }
}

describe('the forearms and gloves of Marlo Beck', () => {
  it('keep to their triangles and bones and are built quickly', () => {
    expect(builder.triangles).toBeGreaterThan(5000);
    expect(builder.triangles).toBeLessThanOrEqual(8000);
    expect(rig.skinBones.length).toBe(RIG_BONES);
    const own = new Set<number>([B.upperArmL, B.foreArmL, B.handL, B.upperArmR, B.foreArmR, B.handR, ...Array.from({ length: 30 }, (_, k) => fingerBone('L', 0, 0) + k)]);
    for (const i of all) expect(bonesOf(i).every((bone) => own.has(bone))).toBe(true);
    const took = Array.from({ length: 4 }, () => {
      const b = new MeshBuilder();
      const before = performance.now();
      arms(b, rig);
      b.build();
      return performance.now() - before;
    });
    expect(Math.min(...took)).toBeLessThan(50);
  });

  it('hold only real numbers and colours that have a shade', () => {
    for (const name of Object.keys(geometry.attributes)) expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    const drawn = new Set([...SHADES.keys()].map(keyOf));
    expect(all.map(colourOf).filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('look outward on both sides', () => {
    // The volume a closed skin holds is positive only if its faces do.
    for (const side of SIDES) {
      for (let f = 0; f < 5; f++) {
        const bones = [0, 1, 2].map((k) => fingerBone(side, f, k));
        const faces = facesOn(bones, [handOf(side), ...bones]);
        const from = rest(faces[0]![0]!);
        const volume = faces.reduce((sum, t) => {
          const [p, q, r] = t.map((v) => rest(v).sub(from)) as [Vector3, Vector3, Vector3];
          return sum + p.dot(q.cross(r)) / 6;
        }, 0);
        expect(volume, `${side} ${f}`).toBeGreaterThan(0.00001);
      }
    }
  });

  it('go on from the ring at the elbow without a gap, on the same bones', () => {
    for (const side of SIDES) {
      const s = sideSign(side);
      const skin = all.filter((i) => colourOf(i) === keyOf(C.skin) && rest(i).x * s > 0);
      for (let k = 0; k < 20; k++) {
        const p = arm(ELBOW, (k * Math.PI) / 10);
        p.x *= s;
        const met = skin.find((i) => rest(i).distanceTo(p) < 1e-6);
        expect(met, `${side} ${k}`).toBeDefined();
        expect(weight.getX(met!)).toBeCloseTo(0.5, 5);
      }
    }
  });

  it('are bare forearms about ten centimetres and a half across that narrow to the wrist', () => {
    const ys = (from: number, to: number): number => {
      const row = all.filter((i) => colourOf(i) === keyOf(C.skin) && rest(i).x > PROPORTIONS.upperArm[0] + from && rest(i).x < PROPORTIONS.upperArm[0] + to).map((i) => rest(i).y);
      return Math.max(...row) - Math.min(...row);
    };
    expect(Math.abs(ys(0.37, 0.42) - 0.105)).toBeLessThan(0.004);
    expect(ys(0.5, 0.51)).toBeLessThan(0.087);
  });

  it('close to a fist with the thumb across the front of index and middle finger, at a thumb curl of -1', () => {
    close(1, 1, -1);
    const here = now();
    const face = new Triangle();
    const near = new Vector3();
    const normal = new Vector3();
    for (const side of SIDES) {
      const s = sideSign(side);
      const hand = rig.restPos[handOf(side)]!;
      const last = [fingerBone(side, 0, 1), fingerBone(side, 0, 2)];
      const skin = facesOn([last[1]!], last).flatMap((t) => {
        const [p, q, r] = t.map((v) => here[v]!) as [Vector3, Vector3, Vector3];
        return [p, p.clone().add(q).multiplyScalar(0.5), p.clone().add(q).add(r).divideScalar(3)];
      });
      for (const f of [1, 2]) {
        const bones = [0, 1, 2].map((k) => fingerBone(side, f, k));
        const faces = facesOn([bones[1]!], bones);
        let deepest = -Infinity;
        for (const p of skin) {
          let [least, inside] = [Infinity, 0];
          for (const t of faces) {
            face.set(here[t[0]!]!, here[t[1]!]!, here[t[2]!]!);
            const d = face.closestPointToPoint(p, near).distanceTo(p);
            if (d < least) [least, inside] = [d, near.sub(p).dot(face.getNormal(normal))];
          }
          deepest = Math.max(deepest, inside > 0 ? least : -least);
        }
        // It lies on them: hardly a gap, and not cut in.
        expect(deepest * 1000, `${side} ${f}`).toBeGreaterThan(-6);
        expect(deepest * 1000, `${side} ${f}`).toBeLessThan(5);
      }
      const seen = skin.map((v) => new Vector3((v.x - hand.x) * s, v.y - hand.y, v.z - hand.z));
      // Past the middle of the index finger, not on top, and not sticking out beside.
      expect(Math.min(...seen.map((p) => p.z))).toBeLessThan(0.012);
      expect(Math.max(...seen.map((p) => p.y))).toBeLessThan(-0.035);
      expect(Math.max(...seen.map((p) => p.z))).toBeLessThan(0.085);
    }
    close(0, 0, 0);
  });

  it('stand the thumb well clear of the closed fingers for the sign, at a thumb curl of 0', () => {
    close(1, 1, 0);
    const here = now();
    for (const side of SIDES) {
      const own = (bones: number[]): number[] => all.filter((i) => bonesOf(i).every((bone) => bones.includes(bone)));
      const tip = own([fingerBone(side, 0, 2)]).map((i) => here[i]!);
      const others = own([1, 2, 3, 4].flatMap((f) => [0, 1, 2].map((k) => fingerBone(side, f, k)))).map((i) => here[i]!);
      expect(Math.min(...tip.map((p) => Math.min(...others.map((q) => p.distanceTo(q)))))).toBeGreaterThan(0.015);
      expect(Math.max(...tip.map((p) => p.z)) - Math.max(...others.map((p) => p.z))).toBeGreaterThan(0.05);
    }
    close(0, 0, 0);
  });

  it('keep the hand in the end of its cuff however the wrist bends', () => {
    const bone = rig.bones[B.handL]!;
    const straight = bone.quaternion.clone();
    const above = bone.parent!.getWorldQuaternion(new Quaternion());
    const wrist = rig.restPos[B.handL]!;
    for (const bend of [-0.7, 0.7]) {
      const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), bend);
      bone.quaternion.copy(above.clone().invert().multiply(turn).multiply(rig.restQuat[B.handL]!));
      const here = now();
      // The first rows of the hand stay inside the ring of the cuff, about 45 millimetres round the wrist.
      const ball = all.filter((i) => bonesOf(i).join() === `${B.handL}` && rest(i).x < wrist.x - 0.005);
      expect(ball.length).toBeGreaterThan(20);
      expect(Math.max(...ball.map((i) => here[i]!.distanceTo(wrist)))).toBeLessThan(0.047);
    }
    bone.quaternion.copy(straight);
    root.updateMatrixWorld(true);
  });
});
