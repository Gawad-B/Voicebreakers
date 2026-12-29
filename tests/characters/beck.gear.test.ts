// The harness and the lamp of Marlo Beck as they are built and hang. How they look is judged from pictures.
import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BECK } from '../../src/characters/beck';
import { C } from '../../src/characters/beck/build';
import { gear } from '../../src/characters/beck/gear';
import { B, RIG_BONES } from '../../src/characters/bones';
import { JOINT, LAMP, ROOT } from '../../src/characters/marlo/lamp';
import { LAMP_DOWN } from '../../src/characters/marlo/standing';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { fighterBody } from './fighterBody';

const keyOf = (hex: number): string => new Color(hex).toArray().map((x) => x.toFixed(3)).join();
const { rig } = fighterBody(MARLO_STYLE, BECK);
const builder = new MeshBuilder();
const springs = gear(builder, rig);
const geometry = builder.build();
type Attribute = ReturnType<typeof geometry.getAttribute>;
const [at, joint, weight, colour, surf] = ['position', 'skinIndex', 'skinWeight', 'color', 'aSurf'].map((name) => geometry.getAttribute(name)) as [Attribute, Attribute, Attribute, Attribute, Attribute];
const index = [...geometry.getIndex()!.array];
const all = Array.from({ length: at.count }, (_, i) => i);
const rest = (i: number): Vector3 => new Vector3().fromBufferAttribute(at, i);
const bonesOf = (i: number): number[] => [0, 1].filter((k) => weight.getComponent(i, k) > 0).map((k) => joint.getComponent(i, k));
const colourOf = (i: number): string => [colour.getX(i), colour.getY(i), colour.getZ(i)].map((x) => x.toFixed(3)).join();
const [ARM, HELD] = [RIG_BONES, RIG_BONES + 1];
const AHEAD = new Vector3(0, -0.19, 1).normalize();
const UP = new Vector3(0, 1, 0).addScaledVector(AHEAD, -AHEAD.y).normalize();
/** By the lamp: along where it looks, to his left, and up from its middle. */
const lampward = (i: number): Vector3 => {
  const p = rest(i).sub(LAMP);
  return new Vector3(p.dot(AHEAD), p.x, p.dot(UP));
};

/** The parts that hang together, by the places of their corners. */
function parts(): number[][][] {
  const place = new Map<string, number>();
  const of = all.map((i) => {
    const key = rest(i).toArray().map((x) => Math.round(x * 1e5)).join();
    if (!place.has(key)) place.set(key, place.size);
    return place.get(key)!;
  });
  const parent = [...place.values()];
  const find = (k: number): number => {
    while (parent[k] !== k) k = parent[k] = parent[parent[k]!]!;
    return k;
  };
  const faces = Array.from({ length: index.length / 3 }, (_, k) => index.slice(k * 3, k * 3 + 3));
  for (const [p, q, r] of faces) {
    parent[find(of[p!]!)] = find(of[q!]!);
    parent[find(of[q!]!)] = find(of[r!]!);
  }
  const sorted = new Map<number, number[][]>();
  for (const t of faces) {
    const own = find(of[t[0]!]!);
    if (!sorted.has(own)) sorted.set(own, []);
    sorted.get(own)!.push(t);
  }
  return [...sorted.values()].filter((list) => {
    const edges = new Map<string, number>();
    for (const t of list) for (let k = 0; k < 3; k++) {
      const [p, q] = [of[t[k]!]!, of[t[(k + 1) % 3]!]!];
      if (p !== q) edges.set(`${p},${q}`, (edges.get(`${p},${q}`) ?? 0) + 1);
    }
    // Closed: every edge is met from the other side.
    return [...edges.keys()].every((key) => edges.has(key.split(',').reverse().join()));
  });
}

describe('the harness and lamp of Marlo Beck', () => {
  it('keep to their triangles and are built quickly', () => {
    expect(builder.triangles).toBeGreaterThan(8000);
    expect(builder.triangles).toBeLessThanOrEqual(11000);
    const took = Array.from({ length: 4 }, () => {
      const { rig: own } = fighterBody(MARLO_STYLE, BECK);
      const b = new MeshBuilder();
      const before = performance.now();
      gear(b, own);
      b.build();
      return performance.now() - before;
    });
    expect(Math.min(...took)).toBeLessThan(60);
  });

  it('hang the lamp on two bones of its own, the first on his chest, which no spring touches', () => {
    expect(springs).toEqual([]);
    expect(rig.skinBones.length).toBe(RIG_BONES + 2);
    expect(rig.skinBones[ARM]!.parent).toBe(rig.skinBones[B.spine3]);
    expect(rig.skinBones[HELD]!.parent).toBe(rig.skinBones[ARM]);
    const root = rig.bones[0]!.parent!;
    root.updateMatrixWorld(true);
    expect(rig.skinBones[ARM]!.getWorldPosition(new Vector3()).distanceTo(JOINT)).toBeLessThan(1e-6);
    expect(rig.skinBones[HELD]!.getWorldPosition(new Vector3()).distanceTo(LAMP)).toBeLessThan(1e-6);
  });

  it('hold only real numbers and colours that have a shade, and look outward', () => {
    for (const name of Object.keys(geometry.attributes)) expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    const drawn = new Set([...SHADES.keys()].map(keyOf));
    expect(all.map(colourOf).filter((c) => !drawn.has(c))).toEqual([]);
    const closed = parts();
    expect(closed.length).toBeGreaterThan(15);
    for (const list of closed) {
      const from = rest(list[0]![0]!);
      const volume = list.reduce((sum, t) => {
        const [p, q, r] = t.map((v) => rest(v).sub(from)) as [Vector3, Vector3, Vector3];
        return sum + p.dot(q.cross(r)) / 6;
      }, 0);
      expect(volume, `${colourOf(list[0]![0]!)} at ${from.toArray().map((x) => x.toFixed(3)).join()}`).toBeGreaterThan(0);
    }
  });

  it('leave the lamp its outer sizes, its way and the glow of its bull\'s eye', () => {
    const own = all.filter((i) => bonesOf(i).join() === `${HELD}`).map(lampward);
    const span = (axis: 'x' | 'y' | 'z'): [number, number] => [Math.min(...own.map((p) => p[axis])), Math.max(...own.map((p) => p[axis]))];
    expect(span('x')[0]).toBeCloseTo(-0.262, 2);
    expect(span('x')[1]).toBeCloseTo(0.281, 2);
    expect(span('z')[0]).toBeCloseTo(-0.272, 1);
    expect(span('z')[1]).toBeCloseTo(0.309, 2);
    // His head is on the side where the arm takes hold: it may reach a little farther there, not on the other.
    expect(span('y')[0]).toBeGreaterThan(-0.262);
    expect(span('y')[1]).toBeLessThan(0.3);
    const flaring = all.filter((i) => surf.getY(i) > 0).map(lampward);
    expect(flaring.length).toBeGreaterThan(10);
    for (const p of flaring) {
      expect(p.x).toBeGreaterThan(0.273);
      expect(Math.hypot(p.y, p.z)).toBeLessThan(0.013);
    }
    // The glass is lit from inside.
    const glass = all.filter((i) => [C.glass, C.glassRib].map(keyOf).includes(colourOf(i)));
    expect(glass.every((i) => surf.getY(i) !== 0)).toBe(true);
  });

  it('keep the lamp joined to its arm and hose when it is let down', () => {
    const down = (p: Vector3): Vector3 => p.clone().sub(JOINT).applyQuaternion(LAMP_DOWN).add(JOINT);
    const middle = down(LAMP);
    const place = (i: number): Vector3 => {
      const p = rest(i);
      const by = (bone: number): Vector3 => (bone === HELD ? p.clone().sub(LAMP).add(middle) : bone === ARM ? down(p) : p.clone());
      return by(joint.getX(i)).multiplyScalar(weight.getX(i)).addScaledVector(by(joint.getY(i)), weight.getY(i));
    };
    // No face is drawn out farther than the one long pipe that is made for it.
    let long = 0;
    for (let k = 0; k < index.length; k += 3) {
      const t = index.slice(k, k + 3);
      if (t.some((i) => bonesOf(i).join() === `${ARM}`) && t.some((i) => bonesOf(i).join() === `${HELD}`)) {
        expect(t.map(colourOf).every((c) => c === keyOf(C.iron))).toBe(true);
        long++;
        continue;
      }
      if (!t.some((i) => bonesOf(i).includes(HELD) && bonesOf(i).includes(ARM))) continue;
      const [p, q, r] = t.map(place) as [Vector3, Vector3, Vector3];
      expect(Math.max(p.distanceTo(q), q.distanceTo(r), r.distanceTo(p))).toBeLessThan(0.12);
    }
    expect(long).toBe(20);
  });

  it('keep the arm\'s root and joint where his props look for them', () => {
    const iron = all.filter((i) => colourOf(i) === keyOf(C.iron)).map(rest);
    for (const p of [ROOT, JOINT]) expect(Math.min(...iron.map((q) => q.distanceTo(p)))).toBeLessThan(0.05);
  });

  it('complete a body within its triangles, bones and time', () => {
    const made = Array.from({ length: 4 }, () => {
      const { rig: own } = fighterBody(MARLO_STYLE, BECK);
      const b = new MeshBuilder();
      const before = performance.now();
      const chains = BECK.body(b, own);
      b.build();
      return { took: performance.now() - before, triangles: b.triangles, sprung: chains.flatMap((c) => c.bones), added: own.skinBones.length - RIG_BONES };
    });
    expect(made[0]!.triangles).toBeLessThanOrEqual(52000);
    // The lamp's two come first and hang on no spring; the two others are the loose end of his braces.
    expect(made[0]!.added).toBe(4);
    expect(made[0]!.sprung).toEqual([RIG_BONES + 2, RIG_BONES + 3]);
    expect(Math.min(...made.map((m) => m.took))).toBeLessThan(200);
  });
});
