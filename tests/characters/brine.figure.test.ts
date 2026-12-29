// Odalys's body and clothes as they are built: sizes, places, bones and colours. How they look is judged from pictures.
import { Color } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { B } from '../../src/characters/bones';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { ODALYS_STYLE } from '../../src/characters/odalys/style';
import type { ChainSpec } from '../../src/characters/springs';
import { BRINE } from '../../src/characters/brine';
import { C, HEAD } from '../../src/characters/brine/build';
import { figure } from '../../src/characters/brine/figure';
import { leg, trunk } from '../../src/characters/brine/figureForm';
import { fighterBody } from './fighterBody';

function build(): { b: MeshBuilder; chains: ChainSpec[]; geometry: BufferGeometry; took: number; bones: number } {
  // Each build adds its own bones to the skeleton.
  const { rig } = fighterBody(ODALYS_STYLE, BRINE);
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

describe('the figure of Odalys Brine', () => {
  it('keeps to its triangles and is built quickly', () => {
    expect(b.triangles).toBeGreaterThan(12_000);
    expect(b.triangles).toBeLessThanOrEqual(20_000);
    // The quickest of a few: other tests share this machine.
    expect(Math.min(took, first.took, ...Array.from({ length: 5 }, () => build().took))).toBeLessThan(100);
  });

  it('hangs its coat from eight springs, each of bones of its own', () => {
    const all = chains.flatMap((c) => c.bones);
    expect(all.length).toBe(8);
    expect(chains.length).toBe(4);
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

  it('is drawn in their own colours, each with one for the shade', () => {
    const drawn = new Set(Object.values(C).filter((hex) => SHADES.has(hex)).map(keyOf));
    expect([...new Set(tones)].filter((c) => !drawn.has(c))).toEqual([]);
  });

  it('is as wide as the design says', () => {
    for (const [part, hexes, y, half, told, oneLeg] of [
      ['mid thigh', [C.plum], 0.65, 0.02, 0.225, true], ['calf', [C.cream, C.velvet], 0.34, 0.02, 0.155, true], ['ankle', [C.cream, C.velvet], 0.13, 0.02, 0.09, true], ['shoe', [C.shoe, C.sole], 0.02, 0.02, 0.105, true],
    ] as const) {
      const xs = of(...hexes).filter((i) => Math.abs(at.getY(i) - y) < half && Math.abs(at.getX(i)) < 0.26 && (!oneLeg || at.getX(i) > 0.001) && !swinging.has(joints.getX(i))).map((i) => at.getX(i));
      expect(Math.abs(Math.max(...xs) - Math.min(...xs) - told), part).toBeLessThan(0.013);
    }
    const across = (y: number, off: number): number => trunk(y, Math.PI / 2, off).x * 2;
    expect(Math.abs(across(1.21, 0.0145) - 0.43)).toBeLessThan(0.008);
    expect(Math.abs(across(1.06, 0.0145) - 0.36)).toBeLessThan(0.008);
    expect(Math.abs(across(0.865, 0.0055) - 0.45)).toBeLessThan(0.008);
    const deep = trunk(1.19, 0.35, 0.0145).z - trunk(1.19, Math.PI - 0.35, 0.0145).z;
    expect(Math.abs(deep - 0.31)).toBeLessThan(0.02);
  });

  it('stands with both soles on the floor, each as long as the design says', () => {
    expect(Math.abs(Math.min(...vertices.map((i) => at.getY(i))))).toBeLessThan(0.002);
    const zs = of(C.shoe, C.sole).filter((i) => at.getY(i) < 0.08).map((i) => at.getZ(i));
    expect(Math.abs(Math.max(...zs) - Math.min(...zs) - 0.27)).toBeLessThan(0.006);
  });

  it('ends the tails under the knee, behind the legs and apart from each other', () => {
    const cloth = vertices.filter((i) => swinging.has(joints.getX(i)));
    expect(Math.min(...cloth.map((i) => at.getY(i)))).toBeGreaterThan(0.405);
    expect(Math.min(...cloth.map((i) => at.getY(i)))).toBeLessThan(0.43);
    expect(Math.max(...cloth.filter((i) => at.getY(i) < 0.7).map((i) => at.getZ(i)))).toBeLessThan(0.01);
    expect(Math.min(...cloth.filter((i) => at.getY(i) < 0.5).map((i) => Math.abs(at.getX(i))))).toBeGreaterThan(0.004);
  });

  it('keeps the tails off the seat and the legs under them', () => {
    const inside = of(C.velvet, C.velvetDeep, C.lining).filter((i) => {
      if (!swinging.has(joints.getX(i))) return false;
      const [x, y, z] = [Math.abs(at.getX(i)), at.getY(i), at.getZ(i)];
      if (y > 0.8) {
        const skin = trunk(y, Math.atan2(x, z), 0.004);
        return Math.hypot(x, z) < Math.hypot(skin.x, skin.z) - 0.002;
      }
      if (y > 0.74) return false;
      const middle = leg(y, 0).add(leg(y, Math.PI)).multiplyScalar(0.5);
      const skin = leg(y, Math.atan2(x - middle.x, z - middle.z), 0.006);
      return Math.hypot(x - middle.x, z - middle.z) < Math.hypot(skin.x - middle.x, skin.z - middle.z);
    });
    expect(inside).toEqual([]);
  });

  it('leaves the organ its room: nothing of the cloth reaches the case or the music roll', () => {
    const cloth = of(C.velvet, C.velvetDeep, C.lining);
    const inCase = cloth.filter((i) => Math.abs(at.getX(i)) < 0.19 && at.getY(i) > 0.985 && at.getY(i) < 1.224 && at.getZ(i) < -0.176);
    const inRoll = cloth.filter((i) => Math.abs(at.getX(i)) < 0.14 && Math.hypot(at.getY(i) - 0.953, at.getZ(i) + 0.232) < 0.034);
    expect([...inCase, ...inRoll]).toEqual([]);
  });

  it('brings four strap ends and the pad to the case', () => {
    const leather = of(C.strap, C.strapDeep).filter((i) => at.getZ(i) < -0.174 && Math.abs(at.getX(i)) < 0.2 && at.getY(i) > 0.985 && at.getY(i) < 1.224);
    for (const s of [1, -1]) for (const [low, high] of [[0.99, 1.08], [1.15, 1.224]] as const) {
      expect(leather.some((i) => at.getX(i) * s > 0.1 && at.getY(i) > low && at.getY(i) < high)).toBe(true);
    }
    expect(leather.some((i) => Math.abs(at.getX(i)) < 0.09)).toBe(true);
  });

  it('leaves the jaw free of the collars, and covers the end of the neck', () => {
    const neck = of(C.velvet, C.velvetDeep, C.cream).filter((i) => at.getY(i) > 1.3 && Math.abs(at.getX(i)) < 0.1);
    expect(Math.max(...neck.map((i) => at.getY(i)))).toBeLessThan(HEAD.chinY - 0.012);
    expect(Math.max(...neck.map((i) => at.getY(i)))).toBeGreaterThan(1.36);
  });

  it('leaves the left hand free before the cuff and the right arm bare below the rolled sleeve', () => {
    const reach = (upper: number, fore: number): number => Math.max(...vertices.filter((i) => [upper, fore].includes(joints.getX(i))).map((i) => Math.abs(at.getX(i))));
    expect(reach(B.upperArmL, B.foreArmL)).toBeGreaterThan(0.73);
    expect(reach(B.upperArmL, B.foreArmL)).toBeLessThan(0.76);
    expect(reach(B.upperArmR, B.foreArmR)).toBeLessThan(0.5);
  });
});
