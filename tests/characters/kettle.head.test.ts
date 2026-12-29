// Her head as it is built: sizes, closed locks, springs, covered skin and painted faces. How it looks is judged from pictures.
import { Ray, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawFaceAtlas } from '../../src/characters/faceTexture';
import { JUNO_STYLE } from '../../src/characters/junoStyle';
import { KETTLE } from '../../src/characters/kettle';
import { HEAD } from '../../src/characters/kettle/build';
import { KETTLE_FACE } from '../../src/characters/kettle/face';
import { hair, strand } from '../../src/characters/kettle/hair';
import { LOCKS } from '../../src/characters/kettle/hairLocks';
import { facePatch, head } from '../../src/characters/kettle/head';
import { place, skull } from '../../src/characters/kettle/headShape';
import { MATERIAL } from '../../src/characters/materials';
import { MeshBuilder, rigid } from '../../src/characters/meshBuilder';
import { fighterBody } from './fighterBody';

const BONE = rigid(0);
const { rig } = fighterBody(JUNO_STYLE, KETTLE);

function built(make: (b: MeshBuilder) => void): { geometry: BufferGeometry; triangles: number } {
  const b = new MeshBuilder();
  make(b);
  return { geometry: b.build(), triangles: b.triangles };
}

const ofHead = built(head);
const before = rig.skinBones.length;
const builder = new MeshBuilder();
const chains = hair(builder, rig);
const ofHair = { geometry: builder.build(), triangles: builder.triangles };
const patch = facePatch();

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

function corners(g: BufferGeometry): { a: Vector3; b: Vector3; c: Vector3; skin: boolean }[] {
  const at = g.getAttribute('position');
  const surf = g.getAttribute('aSurf');
  const index = g.getIndex()!;
  return Array.from({ length: index.count / 3 }, (_, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(at, index.getX(i * 3 + k))) as [Vector3, Vector3, Vector3];
    const material = surf.getX(index.getX(i * 3));
    return { a, b, c, skin: material === MATERIAL.skin || material === MATERIAL.face };
  });
}

/** How far across its cell each filled shape and each round of a face was set down. Only scalings and moves of the canvas are followed. */
function drawn(): Map<number, { x: number; round: boolean }[]> {
  const marks = new Map<number, { x: number; round: boolean }[]>();
  const stack: { x: number; flip: number }[] = [];
  let now = { x: 0, flip: 1 };
  let cell = 0;
  const mark = (x: number, round: boolean): void => {
    marks.set(cell, [...(marks.get(cell) ?? []), { x: now.x + x * now.flip - (cell % 4) * 512, round }]);
  };
  const own: Record<string, unknown> = {
    save: () => stack.push({ ...now }),
    restore: () => { now = stack.pop()!; },
    translate: (x: number, y: number) => {
      // The first move under the first save is to the cell's corner.
      if (stack.length === 1 && now.x === 0) cell = (y / 512) * 4 + x / 512;
      now.x += x * now.flip;
    },
    scale: (x: number) => { now.flip *= x; },
    fill: () => mark(0, false),
    ellipse: (x: number) => mark(x, true),
  };
  const context = new Proxy(own, { get: (target, name: string) => target[name] ?? (() => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  drawFaceAtlas(KETTLE_FACE);
  return marks;
}

afterEach(() => vi.unstubAllGlobals());

describe('her head', () => {
  it('keeps to its share of triangles', () => {
    expect(ofHead.triangles + patch.getIndex()!.count / 3).toBeLessThanOrEqual(5000);
    expect(ofHair.triangles).toBeLessThanOrEqual(14_000);
  });

  it('is made of numbers only', () => {
    for (const g of [ofHead.geometry, ofHair.geometry, patch]) {
      for (const [name, attribute] of Object.entries(g.attributes)) {
        expect(Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite), name).toBe(true);
      }
    }
  });

  it('hangs on bones she has, with weights that add up to one', () => {
    for (const g of [ofHead.geometry, ofHair.geometry]) {
      const joints = g.getAttribute('skinIndex');
      const weights = g.getAttribute('skinWeight');
      for (let i = 0; i < joints.count; i++) {
        expect(Math.max(joints.getX(i), joints.getY(i))).toBeLessThan(rig.skinBones.length);
        expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
        expect(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i)).toBeCloseTo(1, 5);
      }
    }
  });

  it('is as tall as the build says, and its face begins at the chin', () => {
    expect(Math.abs(Math.max(...heights(ofHead.geometry)) - HEAD.chinY - HEAD.height)).toBeLessThan(0.01);
    expect(Math.abs(Math.min(...heights(patch)) - HEAD.chinY)).toBeLessThan(0.01);
  });

  it('keeps the painted face inside its own cell of the sheet', () => {
    const uv = patch.getAttribute('uv');
    const index = patch.getIndex()!;
    for (let i = 0; i < index.count; i++) {
      for (const at of [uv.getX(index.getX(i)), uv.getY(index.getX(i))]) {
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThan(1);
      }
    }
  });

  it('has only drawn colours', () => {
    for (const g of [ofHead.geometry, ofHair.geometry, patch]) {
      const shade = g.getAttribute('aShade');
      for (let i = 0; i < shade.count; i++) expect(shade.getX(i) + shade.getY(i) + shade.getZ(i)).toBeGreaterThan(0);
    }
  });
});

describe('her hair', () => {
  it('has no lock with a hole in it', () => {
    LOCKS.forEach((lock, i) => expect(open(built((b) => strand(b, lock, i + 1, () => BONE)).geometry), `lock ${i + 1}`).toBe(0));
  });

  it('swings on one bone for the bun and two for each side lock and band end', () => {
    expect(chains.map(({ bones }) => bones.length)).toEqual([1, 2, 2, 2, 2]);
    expect(rig.skinBones.length - before).toBe(9);
  });

  it('is as wide as the grid asks at the ears and temples: twenty-eight squares and more', () => {
    const at = ofHair.geometry.getAttribute('position');
    // Ten squares go from her eyes to her chin.
    const square = 0.0335 * HEAD.height;
    const wide = (low: number, high: number): number => {
      const across = heights(ofHair.geometry).flatMap((y, i) => (y > HEAD.chinY + low * HEAD.height && y < HEAD.chinY + high * HEAD.height ? [at.getX(i)] : []));
      return (Math.max(...across) - Math.min(...across)) / square;
    };
    for (const [low, high] of [[0.4, 0.5], [0.5, 0.6], [0.6, 0.7]] as const) {
      expect(wide(low, high), `from ${low} to ${high}`).toBeGreaterThan(28);
      expect(wide(low, high), `from ${low} to ${high}`).toBeLessThan(34);
    }
  });

  it('lies within four centimetres on the crown, and with the bun rises no more than three centimetres above it', () => {
    expect(Math.max(...heights(ofHair.geometry)) - HEAD.chinY - HEAD.height).toBeLessThan(0.03);
    const bare: Vector3[] = [];
    for (let h = 0.7; h <= 1; h += 0.01) {
      for (let a = -Math.PI; a < Math.PI; a += 0.06) {
        const p = skull(h, a);
        bare.push(place(p.x, p.y, p.z));
      }
    }
    const p = new Vector3();
    const high = new Map<string, number>();
    LOCKS.forEach((lock, i) => {
      if (lock.bun || lock.thin) return;
      const at = built((b) => strand(b, lock, i + 1, () => BONE)).geometry.getAttribute('position');
      for (let k = 0; k < at.count; k++) {
        p.fromBufferAttribute(at, k);
        if (p.y < HEAD.chinY + 0.85 * HEAD.height) continue;
        const over = Math.min(...bare.map((q) => q.distanceTo(p))) - 0.041;
        if (over > 0) high.set(`lock ${i + 1}`, Math.max(over, high.get(`lock ${i + 1}`) ?? 0));
      }
    });
    expect([...high]).toEqual([]);
  });

  it('has a bun ten to twelve centimetres across', () => {
    const coils = built((b) => LOCKS.forEach((lock, i) => {
      if (lock.bun && !lock.thin && !lock.plain) strand(b, lock, i + 1, () => BONE);
    })).geometry;
    coils.computeBoundingBox();
    const wide = coils.boundingBox!.max.x - coils.boundingBox!.min.x;
    expect(wide).toBeGreaterThan(0.1);
    expect(wide).toBeLessThan(0.12);
  });

  it('shows no skin from sixteen sides', () => {
    const all = [...corners(ofHead.geometry), ...corners(ofHair.geometry)];
    // Where the hair must cover, whatever its cut: the top, and everything behind the ears.
    const covered: Vector3[] = [];
    for (let h = 0.24; h < 0.99; h += 0.045) {
      for (let a = -Math.PI; a < Math.PI; a += 0.16) {
        if (h <= 0.8 && (Math.abs(a) <= 2.25 || h <= 0.3)) continue;
        const p = skull(h, a);
        covered.push(place(p.x, p.y, p.z));
      }
    }
    const centre = place(0, 0.55, 0);
    const [ray, hit, way, out] = [new Ray(), new Vector3(), new Vector3(), new Vector3()];
    const seen: string[] = [];
    let looked = 0;
    for (let side = 0; side < 16; side++) {
      for (const lift of [-0.15, 0.25, 0.8]) {
        way.set(Math.sin((side * Math.PI) / 8), lift, Math.cos((side * Math.PI) / 8)).normalize();
        for (const p of covered) {
          if (out.subVectors(p, centre).normalize().dot(way) < 0.35) continue;
          looked++;
          ray.set(out.copy(p).addScaledVector(way, 0.8), hit.copy(way).negate());
          let nearest = Infinity;
          let skin = false;
          for (const t of all) {
            if (!ray.intersectTriangle(t.a, t.b, t.c, false, hit)) continue;
            const d = hit.distanceToSquared(ray.origin);
            if (d < nearest) {
              nearest = d;
              skin = t.skin;
            }
          }
          if (skin) seen.push(`side ${side} lift ${lift} at ${p.toArray().map((n) => n.toFixed(3)).join(' ')}`);
        }
      }
    }
    expect(looked).toBeGreaterThan(900);
    expect(seen).toEqual([]);
  }, 60_000);
});

describe('her painted face', () => {
  it('is drawn sixteen times, and a glance moves only the irises, to its side', () => {
    const marks = drawn();
    expect(marks.size).toBe(16);
    for (const [straight, left] of [[0, 12], [2, 14]] as const) {
      const still = marks.get(straight)!;
      for (const [cell, side] of [[left, -1], [left + 1, 1]] as const) {
        const looking = marks.get(cell)!;
        expect(looking).toHaveLength(still.length);
        const moved = looking.map(({ x, round }, i) => ({ by: x - still[i]!.x, round })).filter(({ by }) => Math.abs(by) > 0.01);
        // Each eye: the iris three times, for its colour, what is cut to it and its ring; the pupil; two lights.
        expect(moved).toHaveLength(12);
        for (const { by, round } of moved) {
          expect(round).toBe(true);
          expect(by * side).toBeGreaterThan(9);
          expect(by * side).toBeLessThan(22);
        }
      }
    }
  });
});
