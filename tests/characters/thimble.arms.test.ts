// Nell's hands and puppets as they are built and move. How they look is judged from pictures.
import { Color, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { B, fingerBone, SIDES, sideSign } from '../../src/characters/bones';
import type { Side } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { NELL_COLOURS } from '../../src/characters/nell/colours';
import { puppets as before } from '../../src/characters/nell/puppets';
import { NELL_STYLE } from '../../src/characters/nell/style';
import { LAYOUT, PARAMS } from '../../src/characters/poseParams';
import { createPose } from '../../src/characters/solver';
import { THIMBLE } from '../../src/characters/thimble';
import { arms } from '../../src/characters/thimble/arms';
import { C, PROPORTIONS } from '../../src/characters/thimble/build';
import { dog, puppets } from '../../src/characters/thimble/puppets';
import { fighterBody } from './fighterBody';

const { rig, solver } = fighterBody(NELL_STYLE, THIMBLE);
const root = rig.bones[0]!.parent!;
root.updateMatrixWorld(true);
const inverse = rig.skinBones.map((bone) => bone.matrixWorld.clone().invert());

const builder = new MeshBuilder();
arms(builder, rig);
const geometry = builder.build();
const cards = new MeshBuilder();
const chains = puppets(cards, rig);
const cardGeometry = cards.build();
const held = new MeshBuilder();
dog(held);

const keyOf = (hex: number): string => new Color(hex).toArray().map((x) => x.toFixed(3)).join();
const colours = (g: BufferGeometry): string[] => {
  const c = g.getAttribute('color');
  return Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)].map((x) => x.toFixed(3)).join());
};
const [at, joint, weight] = [geometry.getAttribute('position'), geometry.getAttribute('skinIndex'), geometry.getAttribute('skinWeight')];
const tones = colours(geometry);
const all = Array.from({ length: at.count }, (_, i) => i);
const handOf = (side: Side): number => (side === 'L' ? B.handL : B.handR);
const bonesOf = (i: number): number[] => [0, 1].filter((k) => weight.getComponent(i, k) > 0).map((k) => joint.getComponent(i, k));
const on = (bones: readonly number[]): number[] => all.filter((i) => bonesOf(i).every((k) => bones.includes(k)));
const ofFinger = (side: Side, f: number): number[] => [0, 1, 2].map((k) => fingerBone(side, f, k));

/** Closes both hands as the solver does, and tells where every point is then, from the wrist and as on her left. */
function closed(side: Side, curl: readonly [number, number, number]): Vector3[] {
  const [p, pose] = [new Float32Array(PARAMS), createPose()];
  p.set(curl, LAYOUT[side === 'L' ? 'curlL' : 'curlR'][0]);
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

describe('the hands and puppets of Nell Thimble', () => {
  it('keep to their triangles and are built quickly', () => {
    const triangles = builder.triangles + cards.triangles + held.triangles;
    expect(triangles).toBeGreaterThan(4500);
    expect(triangles).toBeLessThanOrEqual(9000);
    const took = Array.from({ length: 4 }, () => {
      const b = new MeshBuilder();
      const start = performance.now();
      arms(b, rig);
      puppets(b, fighterBody(NELL_STYLE, THIMBLE).rig);
      b.build();
      return performance.now() - start;
    });
    expect(Math.min(...took)).toBeLessThan(60);
  });

  it('hold only real numbers and colours that have a shade', () => {
    // The lit eyes are lights and have none.
    const drawn = new Set([...SHADES.keys(), NELL_COLOURS.stageLight].map(keyOf));
    for (const g of [geometry, cardGeometry, held.build()]) {
      for (const name of Object.keys(g.attributes)) expect([...g.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
      expect(colours(g).filter((c) => !drawn.has(c))).toEqual([]);
    }
  });

  it('are the same on both sides and hang on arm, hand and fingers alone', () => {
    const own = new Set([B.foreArmL, B.handL, B.foreArmR, B.handR, B.upperArmL, B.upperArmR, ...SIDES.flatMap((s) => [0, 1, 2, 3, 4].flatMap((f) => ofFinger(s, f)))]);
    expect(all.filter((i) => !bonesOf(i).every((k) => own.has(k)))).toEqual([]);
    const count = (s: 1 | -1): number => all.filter((i) => at.getX(i) * s > 0).length;
    expect(count(1)).toBe(count(-1));
  });

  it('come out of the dark of the cuff on slim wrists', () => {
    const wrist = PROPORTIONS.hand[0];
    const fore = all.filter((i) => at.getX(i) > 0 && bonesOf(i).join() === `${B.foreArmL}`);
    // The mouth of the cuff lies at 0.53: the skin begins well inside.
    expect(Math.min(...fore.map((i) => at.getX(i)))).toBeLessThan(0.45);
    expect(Math.max(...fore.map((i) => at.getX(i)))).toBeGreaterThan(wrist - 0.004);
    const near = fore.filter((i) => Math.abs(at.getX(i) - wrist + 0.022) < 0.004).map((i) => at.getZ(i));
    expect(Math.max(...near) - Math.min(...near)).toBeLessThan(0.048);
  });

  it('have nails and chalk on all ten fingertips', () => {
    for (const side of SIDES) {
      for (let f = 0; f < 5; f++) {
        const last = on(ofFinger(side, f));
        for (const c of [C.nail, C.chalk]) expect(last.some((i) => tones[i] === keyOf(c)), `${side} ${f}`).toBe(true);
      }
    }
  });

  it('close to a fist round the rod with the thumb across the front of the fingers', () => {
    for (const side of SIDES) {
      const here = closed(side, [1, 1, 1]);
      const [rodX, rodY] = [0.075 * PROPORTIONS.handScale, -0.02];
      // Nothing of the fingers is in the rod, and there is something of them on the far side of it.
      for (let f = 1; f < 5; f++) {
        const points = on([handOf(side), ...ofFinger(side, f)]).filter((i) => bonesOf(i).some((k) => k !== handOf(side))).map((i) => here[i]!);
        expect(Math.min(...points.map((p) => Math.hypot(p.x - rodX, p.y - rodY))), `${side} ${f}`).toBeGreaterThan(0.0075);
        expect(points.some((p) => Math.abs(p.x - rodX) < 0.014 && p.y < rodY - 0.012), `${side} ${f}`).toBe(true);
      }
      const thumb = on(ofFinger(side, 0)).map((i) => here[i]!);
      const tip = Math.min(...thumb.map((p) => p.z));
      // It reaches past the first finger onto the second, before them and not on top or beside.
      expect(tip).toBeLessThan(0.003);
      expect(tip).toBeGreaterThan(-0.02);
      // Its root comes up beside the first finger; what lies over the two is beyond the rod.
      const across = thumb.filter((p) => p.z < 0.012);
      const front = Math.min(...on(ofFinger(side, 2)).map((i) => here[i]!.y));
      expect(Math.max(...across.map((p) => p.y))).toBeLessThan(front + 0.006);
      expect(Math.max(...across.map((p) => p.y))).toBeGreaterThan(front - 0.004);
      closed(side, [0, 0, 0]);
    }
  });

  it('carry the puppets where the old ones were, on bones that move alike', () => {
    const { rig: other } = fighterBody(NELL_STYLE, THIMBLE);
    const old = new MeshBuilder();
    const was = before(old, other);
    const { rig: mine } = fighterBody(NELL_STYLE, THIMBLE);
    const now = puppets(new MeshBuilder(), mine);
    const first = was[0]!;
    now.forEach((c, k) => {
      expect({ ...c, end: 0, bones: 0 }).toEqual({ ...first, end: 0, bones: 0 });
      expect(c.bones).toEqual(was[k]!.bones);
      // The new hand is a trifle larger, and the grip with it.
      expect(c.end.distanceTo(was[k]!.end)).toBeLessThan(0.003);
    });
    expect(chains.length).toBe(2);
    const box = (g: BufferGeometry, s: 1 | -1, axis: 'getX' | 'getZ'): [number, number] => {
      const p = g.getAttribute('position');
      const c = colours(g);
      const xs = Array.from({ length: p.count }, (_, i) => i).filter((i) => p.getX(i) * s > 0 && c[i] === keyOf(g === cardGeometry ? C.rim : NELL_COLOURS.rim)).map((i) => p[axis](i));
      return [Math.min(...xs), Math.max(...xs)];
    };
    const oldGeometry = old.build();
    for (const s of [1, -1] as const) {
      const [mineX, wasX] = [box(cardGeometry, s, 'getX'), box(oldGeometry, s, 'getX')];
      mineX.forEach((x, k) => expect(Math.abs(x - wasX[k]!)).toBeLessThan(0.003));
      // Only the top: the new rod is as pale as the rim.
      expect(Math.abs(box(cardGeometry, s, 'getZ')[1] - box(oldGeometry, s, 'getZ')[1])).toBeLessThan(0.003);
    }
  });

  it('leave the whole body within its limits', () => {
    const took: number[] = [];
    let triangles = 0;
    let bones = 0;
    for (let k = 0; k < 4; k++) {
      const { rig: own } = fighterBody(NELL_STYLE, THIMBLE);
      const b = new MeshBuilder();
      const start = performance.now();
      const all = THIMBLE.body(b, own);
      b.build();
      took.push(performance.now() - start);
      triangles = b.triangles + held.triangles;
      bones = all.reduce((n, c) => n + c.bones.length, 0);
    }
    expect(triangles).toBeLessThanOrEqual(50000);
    expect(bones).toBeLessThanOrEqual(16);
    expect(Math.min(...took)).toBeLessThan(200);
  });
});
