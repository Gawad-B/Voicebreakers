// Her head as it is built: sizes, closed locks, springs and drawn colours. How it looks is judged from pictures.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { MeshBuilder, rigid } from '../../src/characters/meshBuilder';
import { rod, v } from '../../src/characters/shapes';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';
import { VOSS } from '../../src/characters/voss';
import { HEAD } from '../../src/characters/voss/build';
import { hair, strand } from '../../src/characters/voss/hair';
import { LOCKS } from '../../src/characters/voss/hairLocks';
import { worn } from '../../src/characters/voss/hairWorn';
import { facePatch, head } from '../../src/characters/voss/head';
import { fighterBody } from './fighterBody';

const BONE = rigid(0);
const { rig } = fighterBody(TAMSIN_STYLE, VOSS);

function built(make: (b: MeshBuilder) => void): { geometry: BufferGeometry; triangles: number } {
  const b = new MeshBuilder();
  make(b);
  return { geometry: b.build(), triangles: b.triangles };
}

const ofHead = built(head);
const ofWorn = built(worn);
const builder = new MeshBuilder();
const chains = hair(builder, rig);
const ofHair = { geometry: builder.build(), triangles: builder.triangles - ofWorn.triangles };

const heights = (g: BufferGeometry): number[] => {
  const at = g.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => at.getY(i));
};

/** Edges that only one side of the surface has, by where their ends are. */
function open(g: BufferGeometry): number {
  const at = g.getAttribute('position');
  const key = (i: number): string => [at.getX(i), at.getY(i), at.getZ(i)].map((x) => x.toFixed(6)).join();
  const index = g.getIndex()!;
  const seen = new Map<string, number>();
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => key(index.getX(i + k)));
    corners.forEach((from, k) => {
      const to = corners[(k + 1) % 3]!;
      if (from === to) return;
      const [name, way] = from < to ? [`${from}|${to}`, 1] : [`${to}|${from}`, -1];
      seen.set(name, (seen.get(name) ?? 0) + way);
    });
  }
  return [...seen.values()].filter((n) => n !== 0).length;
}

describe('her head', () => {
  it('keeps to its share of triangles', () => {
    expect(ofHead.triangles).toBeLessThanOrEqual(5000);
    expect(ofHair.triangles).toBeLessThanOrEqual(15000);
    expect(ofWorn.triangles).toBeLessThanOrEqual(1500);
  });

  it('is made of numbers only', () => {
    for (const g of [ofHead.geometry, ofHair.geometry, ofWorn.geometry, facePatch()]) {
      for (const [name, attribute] of Object.entries(g.attributes)) {
        expect(Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite), name).toBe(true);
      }
    }
  });

  it('is as tall as the build says, and its face begins at the chin', () => {
    expect(Math.abs(Math.max(...heights(ofHead.geometry)) - HEAD.chinY - HEAD.height)).toBeLessThan(0.01);
    expect(Math.abs(Math.min(...heights(facePatch())) - HEAD.chinY)).toBeLessThan(0.01);
  });

  it('lays the painted face on the skin itself', () => {
    const skin = new Set(Array.from({ length: ofHead.geometry.getAttribute('position').count }, (_, i) => {
      const at = ofHead.geometry.getAttribute('position');
      return [at.getX(i), at.getY(i), at.getZ(i)].join();
    }));
    const patch = facePatch();
    const at = patch.getAttribute('position');
    const index = patch.getIndex()!;
    for (let i = 0; i < index.count; i++) {
      const k = index.getX(i);
      expect(skin.has([at.getX(k), at.getY(k), at.getZ(k)].join())).toBe(true);
      // Outside its own cell of the sheet it would show the next face.
      for (const uv of [patch.getAttribute('uv').getX(k), patch.getAttribute('uv').getY(k)]) {
        expect(uv).toBeGreaterThan(0);
        expect(uv).toBeLessThan(1);
      }
    }
  });
});

describe('her hair', () => {
  it('has no lock with a hole in it', () => {
    LOCKS.forEach((lock, i) => expect(open(built((b) => strand(b, lock, i + 1, () => BONE)).geometry), `lock ${i + 1}`).toBe(0));
  });

  it('swings on three short chains at most', () => {
    expect(chains.length).toBeLessThanOrEqual(3);
    for (const { bones } of chains) expect(bones).toHaveLength(3);
  });

  it('stands no higher over the crown than nine centimetres', () => {
    expect(Math.max(...heights(ofHair.geometry)) - HEAD.chinY - HEAD.height).toBeLessThan(0.09);
  });
});

describe('drawn colours', () => {
  it('all have their shade', () => {
    for (const g of [ofHead.geometry, ofHair.geometry, ofWorn.geometry, facePatch()]) {
      const shade = g.getAttribute('aShade');
      expect(shade).toBeDefined();
      for (let i = 0; i < shade.count; i++) expect(shade.getX(i) + shade.getY(i) + shade.getZ(i)).toBeGreaterThan(0);
    }
  });

  it('leave a body without them as it was', () => {
    const plain = built((b) => rod(b, v(0, 0, 0), v(0, 1, 0), 0.1, 0.1, 0x123456, BONE)).geometry;
    expect(plain.getAttribute('aShade')).toBeUndefined();
  });
});
