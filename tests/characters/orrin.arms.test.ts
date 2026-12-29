// Sable's hands and umbrella as they are built and move. How they look is judged from pictures.
import { Color, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { B, fingerBone, SIDES, sideSign } from '../../src/characters/bones';
import type { Side } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { ORRIN } from '../../src/characters/orrin';
import { arms } from '../../src/characters/orrin/arms';
import { C, PROPORTIONS } from '../../src/characters/orrin/build';
import { openUmbrella, umbrella } from '../../src/characters/orrin/umbrella';
import { LAYOUT, PARAMS } from '../../src/characters/poseParams';
import { SABLE_STYLE } from '../../src/characters/sable';
import { openUmbrella as openBefore, umbrella as before } from '../../src/characters/sable/umbrella';
import { createPose } from '../../src/characters/solver';
import { fighterBody } from './fighterBody';

const { rig, solver } = fighterBody(SABLE_STYLE, ORRIN);
const root = rig.bones[0]!.parent!;
root.updateMatrixWorld(true);
const inverse = rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());

const made = (build: (b: MeshBuilder) => void): { triangles: number; geometry: BufferGeometry } => {
  const b = new MeshBuilder();
  build(b);
  return { triangles: b.triangles, geometry: b.build() };
};
const hands = made((b) => arms(b, rig));
const closed = made(umbrella);
const open = made(openUmbrella);

const keyOf = (hex: number): string => new Color(hex).toArray().map((x) => x.toFixed(3)).join();
const colours = (g: BufferGeometry): string[] => {
  const c = g.getAttribute('color');
  return Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)].map((x) => x.toFixed(3)).join());
};
const { geometry } = hands;
const [at, joint, weight] = [geometry.getAttribute('position'), geometry.getAttribute('skinIndex'), geometry.getAttribute('skinWeight')];
const all = Array.from({ length: at.count }, (_, i) => i);
const handOf = (side: Side): number => (side === 'L' ? B.handL : B.handR);
const bonesOf = (i: number): number[] => [0, 1].filter((k) => weight.getComponent(i, k) > 0).map((k) => joint.getComponent(i, k));
const ofFinger = (side: Side, f: number): number[] => [0, 1, 2].map((k) => fingerBone(side, f, k));
/** What moves with a finger at all. */
const finger = (side: Side, f: number): number[] => all.filter((i) => bonesOf(i).some((k) => ofFinger(side, f).includes(k)));

/** Closes a hand as the solver does, and tells where every point is then, from the wrist and as on the left. */
function posed(side: Side, curl: readonly [number, number, number], little = 0): Vector3[] {
  const [p, pose] = [new Float32Array(PARAMS), createPose()];
  p.set(curl, LAYOUT[side === 'L' ? 'curlL' : 'curlR'][0]);
  p[LAYOUT.little[0] + (side === 'L' ? 0 : 1)] = little;
  rig.restQuat.forEach((q, i) => solver.world[i]!.copy(q));
  solver.fingers(p, pose, side, 1);
  for (let k = 0; k < 15; k++) {
    const bone = fingerBone(side, Math.floor(k / 3), k % 3);
    rig.bones[bone]!.quaternion.fromArray(pose.q, bone * 4);
  }
  root.updateMatrixWorld(true);
  const turned = rig.skinBones.slice(0, inverse.length).map((bone, k) => bone.matrixWorld.clone().multiply(inverse[k]!));
  const wrist = rig.restPos[handOf(side)]!;
  return all.map((i) => {
    const p0 = new Vector3().fromBufferAttribute(at, i);
    const q = p0.clone().applyMatrix4(turned[joint.getX(i)]!).multiplyScalar(weight.getX(i)).addScaledVector(p0.applyMatrix4(turned[joint.getY(i)]!), weight.getY(i)).sub(wrist);
    return q.setX(q.x * sideSign(side));
  });
}

describe('the hands and the umbrella of Sable Orrin', () => {
  it('keep to their triangles', () => {
    expect(hands.triangles + closed.triangles).toBeLessThanOrEqual(10000);
    expect(open.triangles).toBeLessThanOrEqual(5000);
  });

  it('hold only real numbers and their own colours, each with one for the shade', () => {
    const drawn = new Set(Object.values(C).filter((hex) => SHADES.has(hex)).map(keyOf));
    for (const g of [geometry, closed.geometry, open.geometry]) {
      for (const name of Object.keys(g.attributes)) expect([...g.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
      expect(colours(g).filter((c) => !drawn.has(c))).toEqual([]);
    }
  });

  it('are the same on both sides, and the gloves begin well inside the cuffs', () => {
    const count = (s: 1 | -1): number => all.filter((i) => at.getX(i) * s > 0).length;
    expect(count(1)).toBe(count(-1));
    // The mouth of the cuff lies 0.504 from the shoulder.
    expect(Math.min(...all.map((i) => Math.abs(at.getX(i))))).toBeLessThan(PROPORTIONS.upperArm[0] + 0.46);
  });

  it('close round the grip, with the thumb across the front of the fingers', () => {
    for (const side of SIDES) {
      const here = posed(side, [1, 1, 1]);
      const [gripX, gripY] = [0.075 * PROPORTIONS.handScale, -0.02];
      for (let f = 1; f < 5; f++) {
        const points = finger(side, f).map((i) => here[i]!);
        // Close to the leather, and on the far side of it.
        const near = Math.min(...points.map((p) => Math.hypot(p.x - gripX, p.y - gripY)));
        expect(near, `${side} ${f}`).toBeGreaterThan(0.013);
        expect(near, `${side} ${f}`).toBeLessThan(0.021);
        expect(points.some((p) => Math.abs(p.x - gripX) < 0.016 && p.y < gripY - 0.0162), `${side} ${f}`).toBe(true);
      }
      const thumb = finger(side, 0).map((i) => here[i]!);
      expect(Math.min(...thumb.map((p) => p.z))).toBeLessThan(0.004);
      const front = Math.min(...finger(side, 2).map((i) => here[i]!.y));
      expect(Math.min(...thumb.map((p) => p.y))).toBeLessThan(front + 0.002);
      posed(side, [0, 0, 0]);
    }
  });

  it('shows three fingers in the sign, the thumb and the little one folded', () => {
    const here = posed('L', [0, 0, 1], 1);
    const reach = (f: number): number => Math.max(...finger('L', f).map((i) => here[i]!.x));
    for (const f of [1, 2, 3]) expect(reach(f)).toBeGreaterThan(0.19);
    for (const f of [0, 4]) expect(reach(f)).toBeLessThan(0.14);
    posed('L', [0, 0, 0]);
  });

  it('keeps the point, the crook and the width of the old umbrella', () => {
    const box = (g: BufferGeometry): number[] => {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      return [...min.toArray(), ...max.toArray()];
    };
    for (const [now, was] of [[closed.geometry, made(before).geometry], [open.geometry, made(openBefore).geometry]] as const) {
      const old = box(was);
      box(now).forEach((x, k) => expect(Math.abs(x - old[k]!), `${k}`).toBeLessThan(0.006));
    }
    expect(box(closed.geometry)[5]).toBeCloseTo(0.99, 3);
  });
});
