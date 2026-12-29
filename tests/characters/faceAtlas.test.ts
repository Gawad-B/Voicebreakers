import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ATLAS_COLUMNS, ATLAS_ROWS, drawFaceAtlas, EXPRESSIONS, faceCellOf } from '../../src/characters/faceTexture';
import type { FaceSpec } from '../../src/characters/faceTexture';
import { FIGHTING } from './fighterBody';

/** The atlas's cells are this many pixels. */
const SIZE = 512;

/** How many of a call's first numbers are places, two by two; what follows are sizes. */
const PLACES: Record<string, number> = { moveTo: 2, lineTo: 2, quadraticCurveTo: 4, bezierCurveTo: 6, ellipse: 2, arc: 2, rect: 2, fillRect: 2 };

/** A dot of paint: what drew it and how large, the cell it belongs to and where in that cell it lands. */
interface Mark { name: string; sizes: string; cell: number; spots: [number, number][] }

/** A canvas that only writes down what is drawn, with the transform it was drawn under. */
function recorder(marks: Mark[]) {
  let m = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const by = (a: number, b: number, c: number, d: number, e: number, f: number): void => {
    const [A, B, C, D, E, F] = m as [number, number, number, number, number, number];
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const gradient = { addColorStop: () => {} };
  const own: Record<string, unknown> = {
    save: () => stack.push(m),
    restore: () => { m = stack.pop()!; },
    translate: (x: number, y: number) => by(1, 0, 0, 1, x, y),
    scale: (x: number, y: number) => by(x, 0, 0, y, 0, 0),
    rotate: (a: number) => by(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  const mark = (name: string, args: unknown[]): void => {
    // The atlas sets a cell's corner under the first save; a face may set its origin anywhere from there.
    const [left, top] = [(stack[1] ?? m)[4]!, (stack[1] ?? m)[5]!];
    const places = args.slice(0, PLACES[name] ?? 0) as number[];
    const spots: [number, number][] = [];
    // What names no place of its own, such as a fill, lies where its canvas has been moved to.
    for (let i = 0; i < Math.max(places.length, 1); i += 2) {
      const [x, y] = [places[i] ?? 0, places[i + 1] ?? 0];
      spots.push([m[0]! * x + m[2]! * y + m[4]! - left, m[1]! * x + m[3]! * y + m[5]! - top]);
    }
    marks.push({ name, sizes: JSON.stringify(args.slice(places.length)), cell: (top / SIZE) * ATLAS_COLUMNS + left / SIZE, spots });
  };
  return new Proxy(own, {
    get: (target, name: string) => target[name] ?? ((...args: unknown[]) => mark(name, args)),
    set: () => true,
  });
}

let marks: Mark[];
const canvas = { width: 0, height: 0, getContext: () => recorder(marks) };

beforeEach(() => {
  marks = [];
  vi.stubGlobal('document', { createElement: () => canvas });
});
afterEach(() => vi.unstubAllGlobals());

const cell = (index: number): Mark[] => marks.filter((m) => m.cell === index).map((m) => ({ ...m, cell: 0 }));

describe('the face atlas', () => {
  it('holds sixteen cells: each look with and without a blink, then calm and fierce glancing left and right', () => {
    const drawn: [number, string, boolean, number][] = [];
    const paint: FaceSpec['paint'] = (g, expression, blink, look) => {
      g.fillRect(0, 0, 1, 1);
      drawn.push([marks[marks.length - 1]!.cell, expression, blink, look]);
    };
    drawFaceAtlas({ paint } as FaceSpec);
    expect([ATLAS_COLUMNS, ATLAS_ROWS, canvas.width, canvas.height]).toEqual([4, 4, 2048, 2048]);
    expect(drawn).toEqual([
      ...EXPRESSIONS.flatMap((e, i) => [[i * 2, e, false, 0], [i * 2 + 1, e, true, 0]]),
      [12, 'calm', false, -1], [13, 'calm', false, 1], [14, 'fierce', false, -1], [15, 'fierce', false, 1],
    ]);
  });

  it('names the cell of what is to be shown', () => {
    expect([faceCellOf(0, false, 0), faceCellOf(0, true, 0), faceCellOf(5, true, 0)]).toEqual([0, 1, 11]);
    expect([faceCellOf(0, false, -1), faceCellOf(0, false, 1), faceCellOf(1, false, -1), faceCellOf(1, false, 1)]).toEqual([12, 13, 14, 15]);
    // Shut eyes look nowhere, and only calm and fierce glance.
    expect([faceCellOf(1, true, 1), faceCellOf(2, false, 1), faceCellOf(4, false, -1)]).toEqual([3, 4, 8]);
  });

  it.each(FIGHTING)('%s: a glance moves the eyes to that side and nothing else', (_, __, design) => {
    drawFaceAtlas(design.face);
    for (const [straight, left] of [[0, 12], [2, 14]] as const) {
      const still = cell(straight);
      for (const [glance, side] of [[left, -1], [left + 1, 1]] as const) {
        const looking = cell(glance);
        expect(looking.map((m) => m.name + m.sizes)).toEqual(still.map((m) => m.name + m.sizes));
        const moved = looking.map((m, i) => m.spots.map(([x, y], k) => [x - still[i]!.spots[k]![0], y - still[i]!.spots[k]![1]] as const))
          .filter((spots) => spots.some(([x, y]) => Math.hypot(x, y) > 0.01));
        // Iris, pupil and their lights of both eyes.
        expect(moved.length).toBeGreaterThan(8);
        // The whites, lids, lashes, brows and mouth stay.
        expect(moved.length).toBeLessThan(still.length * 0.8);
        for (const [x, y] of moved.flat()) {
          // About a sixth of an eye's width, on the atlas's own scale.
          expect(x * side).toBeGreaterThan(9);
          expect(x * side).toBeLessThan(22);
          expect(Math.abs(y)).toBeLessThan(2.5);
        }
      }
    }
  });
});
