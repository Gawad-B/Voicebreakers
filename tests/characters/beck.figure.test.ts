// Marlo's body and clothes as they are built: sizes, places, bones and colours. How they look is judged from pictures.
import { Color } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { BECK } from '../../src/characters/beck';
import { C, PROPORTIONS } from '../../src/characters/beck/build';
import { figure } from '../../src/characters/beck/figure';
import { ELBOW } from '../../src/characters/beck/figureForm';
import { B } from '../../src/characters/bones';
import { MARLO_STYLE } from '../../src/characters/marlo/style';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { fighterBody } from './fighterBody';

const { rig } = fighterBody(MARLO_STYLE, BECK);

function build(): { b: MeshBuilder; chains: ReturnType<typeof figure>; geometry: BufferGeometry; took: number } {
  const b = new MeshBuilder();
  const before = performance.now();
  const chains = figure(b, rig);
  const geometry = b.build();
  return { b, chains, geometry, took: performance.now() - before };
}

const bones = rig.skinBones.length;
const first = build();
const added = rig.skinBones.slice(bones);
const { b, chains, geometry, took } = build();

const at = geometry.getAttribute('position');
const color = geometry.getAttribute('color');
const joints = geometry.getAttribute('skinIndex');
const weights = geometry.getAttribute('skinWeight');

const key = (r: number, g: number, bl: number): string => [r, g, bl].map((x) => x.toFixed(3)).join();
const keyOf = (hex: number): string => {
  const c = new Color(hex);
  return key(c.r, c.g, c.b);
};
const colorAt = (i: number): string => key(color.getX(i), color.getY(i), color.getZ(i));
const vertices = Array.from({ length: at.count }, (_, i) => i);
const boneOf = (i: number): number => (weights.getX(i) >= 0.5 ? joints.getX(i) : joints.getY(i));

/** The size of what hangs on some bones, at rest. */
function box(on: (bone: number) => boolean): { min: number[]; max: number[]; count: number } {
  const own = vertices.filter((i) => on(boneOf(i)));
  const places = own.map((i) => [at.getX(i), at.getY(i), at.getZ(i)]);
  return {
    min: [0, 1, 2].map((k) => Math.min(...places.map((p) => p[k]!))), max: [0, 1, 2].map((k) => Math.max(...places.map((p) => p[k]!))), count: own.length,
  };
}

/** Of what has this colour and lies near this place along an axis: its size along another. */
function width(hex: number, near: 0 | 1, place: number, half: number, over: 0 | 1 | 2, leftOnly = false): number {
  const wanted = keyOf(hex);
  const get = (i: number, k: 0 | 1 | 2): number => (k === 0 ? at.getX(i) : k === 1 ? at.getY(i) : at.getZ(i));
  const found = vertices.filter((i) => Math.abs(get(i, near) - place) < half && colorAt(i) === wanted && (!leftOnly || at.getX(i) > 0.002)).map((i) => get(i, over));
  return Math.max(...found) - Math.min(...found);
}

describe('the figure of Marlo Beck', () => {
  it('keeps to its triangles, needs few springs and is built quickly', () => {
    expect(b.triangles).toBeGreaterThan(10000);
    expect(b.triangles).toBeLessThanOrEqual(20000);
    expect(chains.reduce((n, c) => n + c.bones.length, 0)).toBeLessThanOrEqual(4);
    // The quickest of a few: other tests share this machine.
    const quickest = Math.min(took, first.took, ...Array.from({ length: 4 }, () => build().took));
    expect(quickest, `${quickest.toFixed(0)} ms, ${b.triangles} triangles`).toBeLessThan(90);
  });

  it('hangs no chain on the chest: his props look for the lamp there', () => {
    expect(added.length).toBeGreaterThan(0);
    expect(added.filter((bone) => bone.parent === rig.bones[B.spine3])).toEqual([]);
  });

  it('has only real numbers', () => {
    for (const name of Object.keys(geometry.attributes)) {
      expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    }
  });

  it('is built the same each time', () => {
    expect([...first.geometry.getAttribute('position').array]).toEqual([...at.array]);
  });

  it('gives every point bones that add up to one, two at most', () => {
    for (const i of vertices) {
      expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1, 5);
      expect(weights.getZ(i) + weights.getW(i)).toBe(0);
      expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
    }
  });

  it('is drawn in his own colours, each with one for the shade', () => {
    const drawn = new Set(Object.values(C).filter((hex) => SHADES.has(hex)).map(keyOf));
    expect([...new Set(vertices.map(colorAt))].filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('stands with both soles on the floor', () => {
    for (const bone of [B.footL, B.toeL, B.footR, B.toeR]) expect(Math.abs(box((k) => k === bone).min[1]!)).toBeLessThan(0.003);
  });

  it('is as wide as the design says', () => {
    for (const [part, hex, y, told, oneLeg] of [
      ['waist', C.wool, 1.115, 0.41, false], ['hips', C.oilskin, 0.905, 0.41, false], ['mid thigh', C.oilskin, 0.695, 0.21, true],
      ['knee', C.oilskin, 0.51, 0.17, true], ['shaft of the boot', C.rubber, 0.33, 0.17, true], ['ankle', C.rubber, 0.115, 0.125, true], ['boot', C.rubber, 0.012, 0.125, true],
    ] as const) {
      expect(Math.abs(width(hex, 1, y, 0.014, 0, oneLeg) - told), part).toBeLessThan(0.02);
    }
    // At the chest the sleeves are set in: what counts is what hangs on the trunk alone.
    const chest = vertices.filter((i) => colorAt(i) === keyOf(C.wool) && Math.abs(at.getY(i) - 1.32) < 0.03 && [joints.getX(i), joints.getY(i)].every((k) => k <= B.spine3));
    for (const [get, told] of [[(i: number) => at.getX(i), 0.46], [(i: number) => at.getZ(i), 0.32]] as const) {
      expect(Math.abs(Math.max(...chest.map(get)) - Math.min(...chest.map(get)) - told)).toBeLessThan(0.02);
    }
    // His arms are stretched out to the sides: a width of one is a height there.
    expect(Math.abs(width(C.wool, 0, PROPORTIONS.upperArm[0] + 0.12, 0.014, 1) - 0.165), 'upper arm').toBeLessThan(0.015);
    // And the boot is as long as a man of his height needs it.
    const foot = box((k) => k === B.footL || k === B.toeL);
    expect(Math.abs(foot.max[2]! - foot.min[2]! - 0.32)).toBeLessThan(0.012);
  });

  it('has shoulders as broad as its joints and sleeves make them when the arms hang down', () => {
    // The design says 0.60, but its own joint (0.262 from the middle) and its own sleeve (0.165 wide) already make 0.69.
    // One arm is turned straight down about its joint, as the bones would turn it.
    const [x0, y0] = PROPORTIONS.upperArm;
    let half = 0;
    for (const i of vertices) {
      const share = (joints.getX(i) === B.upperArmL ? weights.getX(i) : 0) + (joints.getY(i) === B.upperArmL ? weights.getY(i) : 0);
      if (share === 0 || colorAt(i) !== keyOf(C.wool)) continue;
      const [x, y] = [at.getX(i), at.getY(i)];
      // Above the turns of the sleeve.
      if (x - x0 < 0.13) half = Math.max(half, x + (x0 + (y - y0) - x) * share);
    }
    expect(Math.abs(half * 2 - 0.69), `${(half * 2).toFixed(3)}`).toBeLessThan(0.025);
  });

  it('ends the sleeve above the elbow and the skin at it', () => {
    const elbow = PROPORTIONS.upperArm[0] + ELBOW;
    const reach = (hex: number): number[] => vertices.filter((i) => colorAt(i) === keyOf(hex)).map((i) => Math.abs(at.getX(i)));
    expect(Math.max(...reach(C.wool))).toBeLessThan(elbow);
    expect(Math.max(...reach(C.skin))).toBeCloseTo(elbow, 3);
    // It begins inside the sleeve.
    expect(Math.min(...reach(C.skin))).toBeLessThan(Math.max(...reach(C.wool)) - 0.015);
  });

  it('keeps the back flat where the lamp stands on it', () => {
    // The iron arm leaves the harness 0.23 m behind the middle.
    const back = vertices.filter((i) => Math.abs(at.getX(i) + 0.05) < 0.05 && Math.abs(at.getY(i) - 1.285) < 0.05 && at.getZ(i) < 0).map((i) => at.getZ(i));
    expect(Math.min(...back)).toBeGreaterThan(-0.205);
  });

  it('shows some neck between the roll and the chin', () => {
    const roll = vertices.filter((i) => colorAt(i) === keyOf(C.wool) && Math.abs(at.getX(i)) < 0.02 && at.getZ(i) > 0.02 && at.getY(i) > 1.5).map((i) => at.getY(i));
    expect(Math.abs(Math.max(...roll) - 1.532)).toBeLessThan(0.005);
  });

  it('has the same legs, boots and arms on both sides', () => {
    for (const [l, r] of [[B.shinL, B.shinR], [B.footL, B.footR], [B.toeL, B.toeR], [B.upperArmL, B.upperArmR]] as const) {
      const [left, right] = [box((k) => k === l), box((k) => k === r)];
      expect(left.count).toBeGreaterThan(50);
      // Folds, the patch and turns made by hand differ a little.
      expect(Math.abs(right.min[0]! + left.max[0]!)).toBeLessThan(0.012);
      expect(Math.abs(right.max[1]! - left.max[1]!)).toBeLessThan(0.012);
    }
  });
});
