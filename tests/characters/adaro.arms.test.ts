// Her arms, the glove and the reel as they are built and move. How they look is judged from pictures.
import { Color, Quaternion, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ADARO } from '../../src/characters/adaro';
import { arms } from '../../src/characters/adaro/arms';
import { C, PROPORTIONS } from '../../src/characters/adaro/build';
import { B, fingerBone, RIG_BONES, SIDES, sideSign } from '../../src/characters/bones';
import type { Side } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { LAYOUT, PARAMS } from '../../src/characters/poseParams';
import { QUILL_STYLE } from '../../src/characters/quill/style';
import { createPose } from '../../src/characters/solver';
import { fighterBody } from './fighterBody';

const keyOf = (hex: number): string => new Color(hex).toArray().map((x) => x.toFixed(3)).join();
const { rig, solver } = fighterBody(QUILL_STYLE, ADARO);
const root = rig.bones[0]!.parent!;
root.updateMatrixWorld(true);
const inverse = rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());
const builder = new MeshBuilder();
arms(builder, rig);
const geometry = builder.build();
const [at, joint, weight, colour] = ['position', 'skinIndex', 'skinWeight', 'color'].map((name) => geometry.getAttribute(name)) as [
  ReturnType<typeof geometry.getAttribute>, ReturnType<typeof geometry.getAttribute>, ReturnType<typeof geometry.getAttribute>, ReturnType<typeof geometry.getAttribute>];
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

/** The triangles that hang on these bones alone. */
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

describe('the arms of Quill Adaro', () => {
  it('keep to their triangles and bones and are built quickly', () => {
    expect(builder.triangles).toBeGreaterThan(6000);
    expect(builder.triangles).toBeLessThanOrEqual(10000);
    expect(rig.skinBones.length).toBe(RIG_BONES);
    const own = new Set<number>([B.spine3, B.upperArmL, B.foreArmL, B.handL, B.upperArmR, B.foreArmR, B.handR, ...Array.from({ length: 30 }, (_, k) => fingerBone('L', 0, 0) + k)]);
    for (const i of all) expect(bonesOf(i).every((bone) => own.has(bone))).toBe(true);
    const took = Array.from({ length: 4 }, () => {
      const b = new MeshBuilder();
      const before = performance.now();
      arms(b, rig);
      b.build();
      return performance.now() - before;
    });
    expect(Math.min(...took)).toBeLessThan(40);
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
        expect(volume, `${side} ${f}`).toBeGreaterThan(0.000005);
      }
    }
  });

  it('are slim, fullest under the shoulder and below the elbow, and narrow to the wrist', () => {
    const skin = all.filter((i) => rest(i).x > 0 && colourOf(i) === keyOf(C.skin) && bonesOf(i).every((bone) => bone === B.upperArmL || bone === B.foreArmL));
    const wide = (x: number): number => {
      const ys = skin.map(rest).filter((p) => Math.abs(p.x - x) < 0.014).map((p) => p.y);
      return Math.max(...ys) - Math.min(...ys);
    };
    const [upper, elbow, fore, wrist] = [wide(0.262), wide(0.385), wide(0.44), wide(0.574)];
    expect(Math.abs(upper - 0.073)).toBeLessThan(0.004);
    expect(Math.abs(fore - 0.067)).toBeLessThan(0.003);
    expect(elbow).toBeLessThan(fore - 0.003);
    expect(wrist).toBeLessThan(fore - 0.017);
  });

  it('come out of the arm hole on the same bones as its edge, so that no gap opens however they move', () => {
    for (const side of SIDES) {
      const [upper, s] = [side === 'L' ? B.upperArmL : B.upperArmR, sideSign(side)];
      const ring = all.filter((i) => bonesOf(i).includes(B.spine3) && rest(i).x * s > 0 && Math.abs(weight.getX(i) - 0.68) < 1e-3 && joint.getY(i) === upper);
      // One row deep inside and one under the cloth.
      expect(ring.length).toBe(48);
      // As high as the hole is, from the armpit over the shoulder.
      const ys = ring.map((i) => rest(i).y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.09);
    }
  });

  it('close to a fist with the thumb across the front of index and middle finger', () => {
    close(1, 1, 1);
    const here = now();
    const face = new Triangle();
    const near = new Vector3();
    const normal = new Vector3();
    for (const side of SIDES) {
      const s = sideSign(side);
      const hand = rig.restPos[handOf(side)]!;
      const place = (v: Vector3): Vector3 => new Vector3((v.x - hand.x) * s, v.y - hand.y, v.z - hand.z);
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
        expect(deepest * 1000, `${side} ${f}`).toBeGreaterThan(-5);
        expect(deepest * 1000, `${side} ${f}`).toBeLessThan(4);
      }
      const seen = skin.map(place);
      const tip = Math.min(...seen.map((p) => p.z));
      // Past the middle of the middle finger, and no further than the ring finger.
      expect(tip).toBeLessThan(0.003);
      expect(tip).toBeGreaterThan(-0.02);
      // Not on top, and not sticking out beside.
      expect(Math.max(...seen.map((p) => p.y))).toBeLessThan(-0.03);
      expect(Math.max(...seen.map((p) => p.z))).toBeLessThan(0.055);
    }
    close(0, 0, 0);
  });

  it('carry a reel about six centimetres across that stays clear of cuff and fingers', () => {
    const brass = new Set([C.brass, C.brassPale, C.brassDeep, C.thread, C.toggle].map(keyOf));
    const wrist = new Vector3(-PROPORTIONS.hand[0], PROPORTIONS.hand[1], PROPORTIONS.hand[2]);
    // The wheel itself, without the eye before it.
    const reel = all.filter((i) => brass.has(colourOf(i)) && bonesOf(i).join() === `${B.handR}` && wrist.x - rest(i).x < 0.09);
    const span = (axis: 'x' | 'y' | 'z'): number => Math.max(...reel.map((i) => rest(i)[axis])) - Math.min(...reel.map((i) => rest(i)[axis]));
    expect(Math.abs(span('x') - 0.058)).toBeLessThan(0.004);
    const bone = rig.bones[B.handR]!;
    const straight = bone.quaternion.clone();
    const above = bone.parent!.getWorldQuaternion(new Quaternion());
    const cloth = all.filter((i) => bonesOf(i).join() === `${B.foreArmR}` && [C.glove, C.gloveDeep, C.coral, C.coralDeep, C.brass, C.brassPale].map(keyOf).includes(colourOf(i)));
    for (const bend of [0, 0.5, 1]) {
      const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, -1), bend);
      bone.quaternion.copy(above.clone().invert().multiply(turn).multiply(rig.restQuat[B.handR]!));
      close(1, 1, 1);
      const here = now();
      const fingers = all.filter((i) => bonesOf(i).every((k) => k >= fingerBone('R', 0, 0)) && !brass.has(colourOf(i)));
      const least = (others: number[]): number => Math.min(...reel.map((i) => Math.min(...others.map((k) => here[k]!.distanceTo(here[i]!)))));
      expect(least(cloth), `cuff, bent ${bend}`).toBeGreaterThan(0.002);
      expect(least(fingers), `fingers, bent ${bend}`).toBeGreaterThan(0.008);
    }
    bone.quaternion.copy(straight);
    close(0, 0, 0);
  });
});
