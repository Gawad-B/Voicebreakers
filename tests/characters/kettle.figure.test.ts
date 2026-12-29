// Juno's body and clothes as they are built: sizes, places, bones and colours. How they look is judged from pictures.
import { Color } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { B } from '../../src/characters/bones';
import { JUNO_STYLE } from '../../src/characters/junoStyle';
import { KETTLE } from '../../src/characters/kettle';
import { C, PROPORTIONS } from '../../src/characters/kettle/build';
import { figure } from '../../src/characters/kettle/figure';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { fighterBody } from './fighterBody';

const { rig } = fighterBody(JUNO_STYLE, KETTLE);

function build(): { b: MeshBuilder; chains: ReturnType<typeof figure>; geometry: BufferGeometry; took: number } {
  const b = new MeshBuilder();
  const before = performance.now();
  const chains = figure(b, rig);
  const geometry = b.build();
  return { b, chains, geometry, took: performance.now() - before };
}

const first = build();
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

/** Of what has one of these colours and lies near this place along an axis: its size along another. */
function width(hexes: readonly number[], near: 0 | 1, place: number, half: number, over: 0 | 1, leftOnly = false): number {
  const keys = hexes.map(keyOf);
  const get = (i: number, k: 0 | 1): number => (k === 0 ? at.getX(i) : at.getY(i));
  const found = vertices.filter((i) => Math.abs(get(i, near) - place) < half && keys.includes(colorAt(i)) && (!leftOnly || at.getX(i) > 0.002)).map((i) => get(i, over));
  return Math.max(...found) - Math.min(...found);
}

describe('the figure of Juno Kettle', () => {
  it('keeps to its triangles, needs few springs and is built quickly', () => {
    expect(b.triangles).toBeGreaterThan(12000);
    expect(b.triangles).toBeLessThanOrEqual(24000);
    expect(chains.reduce((n, c) => n + c.bones.length, 0)).toBeLessThanOrEqual(6);
    // The quickest of a few: other tests share this machine.
    expect(Math.min(took, first.took, ...Array.from({ length: 4 }, () => build().took))).toBeLessThan(200);
  });

  it('has only real numbers', () => {
    for (const name of Object.keys(geometry.attributes)) {
      expect([...geometry.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    }
  });

  it('gives every point bones that add up to one', () => {
    for (const i of vertices) {
      expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1, 5);
      expect(weights.getZ(i) + weights.getW(i)).toBe(0);
      expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
    }
  });

  it('is drawn in her own colours, each with one for the shade', () => {
    const drawn = new Set(Object.values(C).filter((hex) => SHADES.has(hex)).map(keyOf));
    expect([...new Set(vertices.map(colorAt))].filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('stands with both soles on the floor', () => {
    for (const bone of [B.footL, B.toeL, B.footR, B.toeR]) expect(Math.abs(box((k) => k === bone).min[1]!)).toBeLessThan(0.003);
  });

  it('is as wide as the design says', () => {
    const jacket = [C.cream, C.red];
    for (const [part, hexes, y, told, oneLeg] of [
      ['bust', jacket, 1.13, 0.29, false], ['waist', [C.trousers], 1.015, 0.215, false], ['hips', [C.trousers], 0.86, 0.33, false],
      ['mid thigh', [C.trousers], 0.69, 0.185, true], ['knee', [C.trousers], 0.49, 0.12, true], ['calf', [C.trousers], 0.385, 0.125, true],
      ['top of the boot', [C.boot, C.belt], 0.245, 0.12, true], ['ankle', [C.boot], 0.12, 0.1, true],
    ] as const) {
      expect(Math.abs(width(hexes, 1, y, 0.012, 0, oneLeg) - told), part).toBeLessThan(0.01);
    }
    // Her arms are stretched out to the sides: a width of one is a height there.
    const [shoulder, elbow] = [PROPORTIONS.upperArm[0], PROPORTIONS.foreArm[0]];
    expect(Math.abs(width(jacket, 0, shoulder + 0.12, 0.014, 1) - 0.115), 'upper arm').toBeLessThan(0.01);
    expect(Math.abs(width(jacket, 0, elbow, 0.006, 1) - 0.085), 'elbow').toBeLessThan(0.01);
  });

  it('has shoulders as broad as the design says when the arms hang down', () => {
    // One arm is turned straight down about its joint, as the bones would turn it.
    const [x0, y0] = PROPORTIONS.upperArm;
    const arm: readonly number[] = [B.upperArmL, B.foreArmL];
    let half = 0;
    for (const i of vertices) {
      const share = (arm.includes(joints.getX(i)) ? weights.getX(i) : 0) + (arm.includes(joints.getY(i)) ? weights.getY(i) : 0);
      if (share === 0 || (colorAt(i) !== keyOf(C.cream) && colorAt(i) !== keyOf(C.red))) continue;
      const [x, y] = [at.getX(i), at.getY(i)];
      if (y + (y0 - (x - x0) - y) * share > 1.18) half = Math.max(half, x + (x0 + (y - y0) - x) * share);
    }
    expect(Math.abs(half * 2 - 0.43)).toBeLessThan(0.01);
  });

  it('leaves the forearm bare from the cuff to the wrist, and builds no hand', () => {
    const [elbow, wrist] = [PROPORTIONS.foreArm[0], PROPORTIONS.hand[0]];
    const bare = vertices.filter((i) => colorAt(i) === keyOf(C.skin)).map((i) => Math.abs(at.getX(i)));
    expect(Math.min(...bare)).toBeLessThan(elbow + 0.05);
    expect(Math.max(...bare)).toBeCloseTo(wrist, 3);
    const sleeve = vertices.filter((i) => colorAt(i) !== keyOf(C.skin) && boneOf(i) === B.foreArmL).map((i) => at.getX(i));
    expect(Math.max(...sleeve)).toBeLessThan(elbow + 0.3 * (wrist - elbow));
    expect(box((k) => k >= B.handL && k !== B.handR).max[0]!).toBeLessThanOrEqual(wrist + 0.001);
  });

  it('has the same legs, boots and arms on both sides', () => {
    for (const [l, r] of [[B.footL, B.footR], [B.toeL, B.toeR], [B.upperArmL, B.upperArmR], [B.foreArmL, B.foreArmR]] as const) {
      const [left, right] = [box((k) => k === l), box((k) => k === r)];
      expect(left.count).toBeGreaterThan(50);
      // Folds and hand-cut edges differ a little.
      expect(Math.abs(right.min[0]! + left.max[0]!)).toBeLessThan(0.004);
      expect(Math.abs(right.max[0]! + left.min[0]!)).toBeLessThan(0.004);
      expect(Math.abs(right.max[1]! - left.max[1]!)).toBeLessThan(0.004);
    }
  });
});
