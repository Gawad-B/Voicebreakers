// Her head as it is built: sizes, closed locks, springs, covered skin and painted faces. How it looks is judged from pictures.
import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawFaceAtlas, EXPRESSIONS } from '../../src/characters/faceTexture';
import { QUILL_STYLE } from '../../src/characters/quill/style';
import { ADARO } from '../../src/characters/adaro';
import { HEAD } from '../../src/characters/adaro/build';
import { ADARO_FACE } from '../../src/characters/adaro/face';
import { hair, strand } from '../../src/characters/adaro/hair';
import { HANGING, LOCKS } from '../../src/characters/adaro/hairLocks';
import { facePatch, head } from '../../src/characters/adaro/head';
import { jawEdge, place, skull } from '../../src/characters/adaro/headShape';
import { ribbon } from '../../src/characters/adaro/ribbon';
import { MeshBuilder, rigid } from '../../src/characters/meshBuilder';
import type { Expression } from '../../src/core/contracts';
import { fighterBody } from './fighterBody';

const BONE = rigid(0);
const { rig } = fighterBody(QUILL_STYLE, ADARO);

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
  drawFaceAtlas(ADARO_FACE);
  return marks;
}

afterEach(() => vi.unstubAllGlobals());

describe('her head', () => {
  it('keeps to its share of triangles', () => {
    expect(ofHead.triangles + patch.getIndex()!.count / 3).toBeLessThanOrEqual(5000);
    expect(ofHair.triangles).toBeLessThanOrEqual(11_000);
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

describe('her profile', () => {
  /** How far forward the middle line stands. */
  const front = (h: number): number => skull(h, 0).z;

  it('steps in and out from the forehead to the chin', () => {
    const [forehead, eyes, tip, underNose, upper, between, lower, hollow, chin] = [0.56, 0.35, 0.195, 0.15, 0.13, 0.117, 0.102, 0.074, 0.034].map(front) as
      [number, number, number, number, number, number, number, number, number];
    expect(forehead - eyes).toBeGreaterThan(0.025);
    expect(tip - eyes).toBeGreaterThan(0.06);
    expect(tip - underNose).toBeGreaterThan(0.05);
    expect(upper - between).toBeGreaterThan(0.002);
    expect(lower - between).toBeGreaterThan(0.002);
    expect(lower - hollow).toBeGreaterThan(0.015);
    expect(chin - hollow).toBeGreaterThan(0.015);
  });

  it('has a jaw that runs back and up to the ear, and eyes in hollows', () => {
    expect(jawEdge(0.033) - jawEdge(0.18)).toBeGreaterThan(0.2);
    // Where the ball of the eye begins beside the nose lies well behind the bridge.
    const bridge = front(0.35);
    const angle = Array.from({ length: 60 }, (_, i) => i * 0.01).find((a) => skull(0.35, a).x >= 0.07)!;
    expect(bridge - skull(0.35, angle).z).toBeGreaterThan(0.045);
  });
});

describe('her hair', () => {
  const at = ofHair.geometry.getAttribute('position');
  const points = Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i).sub(place(0, 0, 0)).divideScalar(HEAD.height));

  it('has no lock and no ribbon with a hole in it', () => {
    LOCKS.forEach((lock, i) => expect(open(built((b) => strand(b, lock, i + 1, () => BONE)).geometry), `lock ${i + 1}`).toBe(0));
    expect(open(built((b) => { ribbon(b, fighterBody(QUILL_STYLE, ADARO).rig, 1); }).geometry)).toBe(0);
  });

  it('is sixteen to twenty-four broad locks and a few loose ones', () => {
    const broad = LOCKS.filter(({ thin, layer }) => !thin && layer !== 'under');
    expect(broad.length).toBeGreaterThanOrEqual(16);
    expect(broad.length).toBeLessThanOrEqual(24);
  });

  it('swings on two bones for the long lock and two for each tail', () => {
    expect(chains.map(({ bones }) => bones.length)).toEqual([2, 2, 2]);
    expect(rig.skinBones.length - before).toBe(6);
  });

  it('is as wide and as high as the grid asks', () => {
    // Ten squares go from her eyes to her chin.
    const square = 0.035;
    const locks = built((b) => LOCKS.forEach((lock, i) => strand(b, lock, i + 1, () => BONE))).geometry;
    locks.computeBoundingBox();
    const { min, max } = locks.boundingBox!;
    const wide = (max.x - min.x) / HEAD.height / square;
    expect(wide).toBeGreaterThan(28);
    expect(wide).toBeLessThan(31.5);
    expect(Math.max(...points.map(({ y }) => y)) / square).toBeLessThanOrEqual(33);
  });

  it('leaves cheek, eyes and jaw free on both sides, and the shaved side bare', () => {
    // In front of the line from the temple to the corner of the jaw nothing hangs beside the face from the brows down.
    expect(points.filter(({ x, y, z }) => y > 0 && y < 0.42 && z > 0.17 && x < 0.34)).toEqual([]);
    expect(points.filter(({ x, y, z }) => x < -0.1 && y < 0.48 && z > -0.2)).toEqual([]);
    expect(HANGING[HANGING.length - 1]!.x).toBeGreaterThan(skull(HANGING[HANGING.length - 1]!.y, 1.4).x);
  });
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

  it('has a mouth, brows or lids of its own for every expression, open and in a blink', () => {
    const shapes = (expression: Expression, blink: boolean): string => {
      const log: number[] = [];
      const note = (...at: number[]): void => { log.push(...at.map((n) => Math.round(n * 10))); };
      const context = new Proxy({} as Record<string, unknown>, {
        get: (_, name: string) => (['moveTo', 'lineTo', 'quadraticCurveTo', 'ellipse'].includes(name) ? note : () => {}), set: () => true,
      });
      ADARO_FACE.paint!(context as unknown as CanvasRenderingContext2D, expression, blink, 0);
      return log.join();
    };
    const all = EXPRESSIONS.map((one) => shapes(one, false));
    expect(new Set(all).size).toBe(EXPRESSIONS.length);
    EXPRESSIONS.forEach((one, i) => {
      if (one !== 'closed') expect(shapes(one, true), one).not.toBe(all[i]);
    });
  });
});
