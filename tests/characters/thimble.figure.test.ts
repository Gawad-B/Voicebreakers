// Nell's body and clothes as they are built: sizes, places, bones and colours. How they look is judged from pictures.
import { Color } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { B } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { NELL_STYLE } from '../../src/characters/nell/style';
import type { ChainSpec } from '../../src/characters/springs';
import { THIMBLE } from '../../src/characters/thimble';
import { C, HEAD } from '../../src/characters/thimble/build';
import { figure } from '../../src/characters/thimble/figure';
import { leg, trunk } from '../../src/characters/thimble/figureForm';
import { fighterBody } from './fighterBody';

function build(): { b: MeshBuilder; chains: ChainSpec[]; geometry: BufferGeometry; took: number; bones: number } {
  // Each build adds its own bones to the skeleton.
  const { rig } = fighterBody(NELL_STYLE, THIMBLE);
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
const swinging = new Set(chains.flatMap((c) => c.bones));

/** How wide what has one of these colours is at a height. */
function width(hexes: readonly number[], y: number, half: number, leftOnly: boolean): number {
  const xs = of(...hexes).filter((i) => Math.abs(at.getY(i) - y) < half && Math.abs(at.getX(i)) < 0.24 && (!leftOnly || at.getX(i) > 0.001)).map((i) => at.getX(i));
  return Math.max(...xs) - Math.min(...xs);
}

describe('the figure of Nell Thimble', () => {
  it('keeps to its triangles and is built quickly', () => {
    expect(b.triangles).toBeGreaterThan(12000);
    expect(b.triangles).toBeLessThanOrEqual(24000);
    // The quickest of a few: other tests share this machine.
    expect(Math.min(took, first.took, ...Array.from({ length: 5 }, () => build().took))).toBeLessThan(90);
  });

  it('hangs its coat and cord from twelve springs at most, each of bones of its own', () => {
    const all = chains.flatMap((c) => c.bones);
    expect(all.length).toBeLessThanOrEqual(12);
    expect(new Set(all).size).toBe(all.length);
    expect(Math.max(...all)).toBeLessThan(bones);
    const used = new Set(vertices.flatMap((i) => [joints.getX(i), joints.getY(i)]));
    expect(all.filter((bone) => !used.has(bone))).toEqual([]);
    expect(chains.filter((c) => c.cover).length).toBe(2);
  });

  it('has only real numbers, and two bones to a point that add up to one', () => {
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
      ['hips', [C.shorts], 0.79, 0.012, 0.27, false], ['mid thigh', [C.shorts], 0.645, 0.01, 0.135, true], ['knee', [C.stripe, C.stripeDeep], 0.45, 0.012, 0.09, true],
      ['calf', [C.stripe, C.stripeDeep], 0.305, 0.012, 0.092, true], ['ankle', [C.stripe, C.stripeDeep], 0.125, 0.01, 0.058, true], ['slipper', [C.felt, C.seam], 0.02, 0.02, 0.08, true],
    ] as const) {
      expect(Math.abs(width(hexes, y, half, oneLeg) - told), part).toBeLessThan(0.011);
    }
    const across = (y: number): number => trunk(y, Math.PI / 2, 0.003).x * 2;
    expect(Math.abs(across(0.94) - 0.185)).toBeLessThan(0.01);
    expect(Math.abs(across(1.066) - 0.25)).toBeLessThan(0.015);
  });

  it('stands with both soles on the floor, each as long as the design says', () => {
    expect(Math.abs(Math.min(...vertices.map((i) => at.getY(i))))).toBeLessThan(0.002);
    const zs = of(C.felt, C.seam).map((i) => at.getZ(i));
    expect(Math.abs(Math.max(...zs) - Math.min(...zs) - 0.22)).toBeLessThan(0.006);
  });

  it('ends the coat at the knee and leaves the legs free in front', () => {
    const skirt = of(C.red, C.redDeep, C.gold, C.goldDeep).filter((i) => swinging.has(joints.getX(i)));
    const low = Math.min(...skirt.map((i) => at.getY(i)));
    expect(low).toBeGreaterThan(0.415);
    expect(low).toBeLessThan(0.455);
    const before = of(C.red, C.redDeep).filter((i) => swinging.has(joints.getX(i)) && at.getZ(i) > 0.02);
    expect(Math.min(...before.map((i) => Math.abs(at.getX(i))))).toBeGreaterThan(0.06);
  });

  it('keeps the coat off the seat and the thighs under it', () => {
    const inside = of(C.red, C.lining).filter((i) => {
      if (!swinging.has(joints.getX(i))) return false;
      const [x, y, z] = [Math.abs(at.getX(i)), at.getY(i), at.getZ(i)];
      if (y > 0.76) {
        const skin = trunk(y, Math.atan2(x, z), 0.002);
        return Math.hypot(x, z) < Math.hypot(skin.x, skin.z) - 0.002;
      }
      if (y > 0.7) return false;
      const middle = leg(y, 0).add(leg(y, Math.PI)).multiplyScalar(0.5);
      const skin = leg(y, Math.atan2(x - middle.x, z - middle.z), 0.007);
      return Math.hypot(x - middle.x, z - middle.z) < Math.hypot(skin.x - middle.x, skin.z - middle.z);
    });
    expect(inside).toEqual([]);
  });

  it('closes the neck with a rolled collar that leaves the chin free', () => {
    const neck = of(C.top).filter((i) => at.getY(i) > 1.155 && Math.abs(at.getX(i)) < 0.07);
    const high = Math.max(...neck.map((i) => at.getY(i)));
    expect(high).toBeGreaterThan(1.19);
    expect(high).toBeLessThan(HEAD.chinY - 0.015);
  });

  it('leaves the wrist free before the cuff', () => {
    const sleeve = vertices.filter((i) => joints.getX(i) === B.foreArmL || joints.getY(i) === B.foreArmL);
    expect(Math.max(...sleeve.map((i) => at.getX(i)))).toBeLessThan(0.548);
    expect(Math.max(...sleeve.map((i) => at.getX(i)))).toBeGreaterThan(0.515);
  });
});
