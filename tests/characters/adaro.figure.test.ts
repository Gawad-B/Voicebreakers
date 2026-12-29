// Quill's body and clothes as they are built: sizes, places, bones and colours. How they look is judged from pictures.
import { Color, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { ADARO } from '../../src/characters/adaro';
import { C, HEAD, PROPORTIONS } from '../../src/characters/adaro/build';
import { figure } from '../../src/characters/adaro/figure';
import { DROP, leg } from '../../src/characters/adaro/figureForm';
import { B } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { QUILL_STYLE } from '../../src/characters/quill/style';
import type { ChainSpec } from '../../src/characters/springs';
import { fighterBody } from './fighterBody';

function build(): { b: MeshBuilder; chains: ChainSpec[]; geometry: BufferGeometry; took: number; bones: number } {
  // Each build adds its own bones to the skeleton.
  const { rig } = fighterBody(QUILL_STYLE, ADARO);
  const b = new MeshBuilder();
  const before = performance.now();
  const chains = figure(b, rig);
  const geometry = b.build();
  return { b, chains, geometry, took: performance.now() - before, bones: rig.skinBones.length };
}

const first = build();
const { b, chains, geometry, took, bones } = build();

const at = geometry.getAttribute('position');
const color = geometry.getAttribute('color');
const joints = geometry.getAttribute('skinIndex');
const weights = geometry.getAttribute('skinWeight');

const key = (r: number, g: number, bl: number): string => [r, g, bl].map((x) => x.toFixed(3)).join();
const keyOf = (hex: number): string => {
  const c = new Color(hex);
  return key(c.r, c.g, c.b);
};
const tones = Array.from({ length: at.count }, (_, i) => key(color.getX(i), color.getY(i), color.getZ(i)));
const vertices = tones.map((_, i) => i);
const of = (...hexes: number[]): number[] => {
  const keys = new Set(hexes.map(keyOf));
  return vertices.filter((i) => keys.has(tones[i]!));
};

/** How wide what has one of these colours is at a height. */
function width(hexes: readonly number[], y: number, half: number, leftOnly: boolean): number {
  const xs = of(...hexes).filter((i) => Math.abs(at.getY(i) - y) < half && (!leftOnly || at.getX(i) > 0.001)).map((i) => at.getX(i));
  return Math.max(...xs) - Math.min(...xs);
}

describe('the figure of Quill Adaro', () => {
  it('keeps to its triangles and is built quickly', () => {
    expect(b.triangles).toBeGreaterThan(12000);
    expect(b.triangles).toBeLessThanOrEqual(22000);
    // The quickest of a few: other tests share this machine.
    expect(Math.min(took, first.took, ...Array.from({ length: 5 }, () => build().took))).toBeLessThan(90);
  });

  it('hangs its tail, sash and ties from ten springs at most, each of bones of its own', () => {
    const all = chains.flatMap((c) => c.bones);
    expect(all.length).toBeLessThanOrEqual(10);
    expect(new Set(all).size).toBe(all.length);
    expect(Math.max(...all)).toBeLessThan(bones);
    const used = new Set(vertices.flatMap((i) => [joints.getX(i), joints.getY(i)]));
    expect(all.filter((bone) => !used.has(bone))).toEqual([]);
    expect(chains.filter((c) => c.cover).length).toBe(1);
  });

  it('has only real numbers, and bones that add up to one', () => {
    for (const name of Object.keys(geometry.attributes)) expect(geometry.getAttribute(name).array.every(Number.isFinite), name).toBe(true);
    const wrong = vertices.filter((i) => Math.abs(weights.getX(i) + weights.getY(i) - 1) > 1e-5 || Math.min(weights.getX(i), weights.getY(i)) < 0 || weights.getZ(i) + weights.getW(i) !== 0);
    expect(wrong).toEqual([]);
  });

  it('is drawn in her own colours, each with one for the shade', () => {
    const drawn = new Set(Object.values(C).filter((hex) => SHADES.has(hex)).map(keyOf));
    expect([...new Set(tones)].filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('is as wide as the design says', () => {
    for (const [part, hexes, y, half, told, oneLeg] of [
      ['waist', [C.teal], 1.01, 0.01, 0.205, false], ['hips', [C.white], 0.86, 0.012, 0.3, false],
      ['trouser leg', [C.white], 0.6, 0.02, 0.23, true], ['tie', [C.tie], 0.431, 0.003, 0.115, true], ['calf', [C.wrap], 0.325, 0.012, 0.105, true],
      ['ankle', [C.wrap], 0.13, 0.012, 0.066, true], ['foot', [C.shoe, C.sole], 0.02, 0.02, 0.085, true],
    ] as const) {
      expect(Math.abs(width(hexes, y, half, oneLeg) - told), part).toBeLessThan(0.01);
    }
  });

  it('has a chest as broad as the design says when the arms hang down', () => {
    // The edges of the arm holes go a little with the arms, which are turned down about their joints as the bones would turn them.
    const [x0, y0] = PROPORTIONS.upperArm;
    const [cos, sin] = [Math.cos(DROP), Math.sin(DROP)];
    let half = 0;
    for (const i of of(C.saffron)) {
      if (joints.getY(i) !== B.upperArmL) continue;
      const [x, y, share] = [at.getX(i), at.getY(i), weights.getY(i)];
      const [dx, dy] = [x - x0, y - y0];
      const down = y + (y0 - sin * dx + cos * dy - y) * share;
      if (Math.abs(down - 1.155) < 0.015) half = Math.max(half, x + (x0 + cos * dx + sin * dy - x) * share);
    }
    expect(Math.abs(half * 2 - 0.27)).toBeLessThan(0.01);
  });

  it('stands with both soles on the floor, each as long as the design says', () => {
    const sole = of(C.sole);
    expect(Math.abs(Math.min(...sole.map((i) => at.getY(i))))).toBeLessThan(0.002);
    const zs = sole.map((i) => at.getZ(i));
    expect(Math.abs(Math.max(...zs) - Math.min(...zs) - 0.235)).toBeLessThan(0.005);
  });

  it('keeps its trousers off the leg under them', () => {
    const close = of(C.white).filter((i) => {
      const [x, y, z] = [Math.abs(at.getX(i)), at.getY(i), at.getZ(i)];
      if (y > 0.7 || y < 0.45) return false;
      const middle = leg(y, 0).add(leg(y, Math.PI)).multiplyScalar(0.5);
      const skin = leg(y, Math.atan2(x - middle.x, z - middle.z));
      return Math.hypot(x - middle.x, z - middle.z) < Math.hypot(skin.x - middle.x, skin.z - middle.z);
    });
    // Only the painted tail is white and no trousers.
    expect(close.filter((i) => at.getZ(i) > -0.11)).toEqual([]);
  });

  it('keeps the tail behind the seat and the wide cloth, and lets it end at mid thigh', () => {
    const own = new Set(chains.filter((c) => c.bones.length === 2).flatMap((c) => c.bones));
    const tail = vertices.filter((i) => own.has(joints.getX(i)));
    expect(tail.length).toBeGreaterThan(200);
    expect(Math.min(...tail.map((i) => at.getY(i)))).toBeGreaterThan(0.58);
    // Seen from the middle of the body, or lower down of the leg, no trouser cloth lies farther out in the same direction.
    const cloth = of(C.white).filter((i) => !own.has(joints.getX(i)) && at.getY(i) > 0.6 && at.getY(i) < 0.96);
    const inside = tail.filter((i) => {
      const y = at.getY(i);
      if (y > 0.95) return false;
      const x0 = y < 0.78 ? 0.088 : 0;
      const turn = (k: number): number => Math.atan2(at.getX(k) - x0, -at.getZ(k));
      const far = (k: number): number => Math.hypot(at.getX(k) - x0, at.getZ(k));
      return cloth.some((k) => at.getX(k) > -0.02 && Math.abs(at.getY(k) - y) < 0.012 && Math.abs(turn(k) - turn(i)) < 0.12 && far(k) > far(i));
    });
    expect(inside).toEqual([]);
  });

  it('leaves chin and jaw free above the collar', () => {
    const cloth = of(C.saffron, C.saffronDeep, C.inner).filter((i) => Math.abs(at.getX(i)) < 0.12);
    expect(Math.max(...cloth.map((i) => at.getY(i)))).toBeLessThan(HEAD.chinY - 0.004);
    const ahead = cloth.filter((i) => at.getZ(i) > 0.03 && at.getY(i) > 1.25);
    // Two squares and a half of her face: the neck is short, and the points stand near the jaw.
    expect(Math.max(...ahead.map((i) => at.getY(i)))).toBeLessThan(HEAD.chinY - 0.018);
  });

  it('has the same legs and shoes on both sides', () => {
    const reach = (bone: number): Vector3 => vertices.filter((i) => joints.getX(i) === bone && weights.getX(i) > 0.5)
      .reduce((most, i) => most.set(Math.max(most.x, Math.abs(at.getX(i))), Math.max(most.y, at.getY(i)), Math.max(most.z, at.getZ(i))), new Vector3());
    for (const [l, r] of [[B.shinL, B.shinR], [B.footL, B.footR], [B.toeL, B.toeR]] as const) expect(reach(l).distanceTo(reach(r))).toBeLessThan(0.012);
  });
});
