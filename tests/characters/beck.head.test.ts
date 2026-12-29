// His head as it is built: sizes, closed forms, profile, the free face, the cap on the skull and the painted faces.
// How it looks is judged from pictures.
import { Ray, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { C, HEAD } from '../../src/characters/beck/build';
import { burns, mass, strand } from '../../src/characters/beck/burns';
import { BROWS, BURNS, NAPE } from '../../src/characters/beck/burnsLocks';
import { cap } from '../../src/characters/beck/cap';
import { brim, top } from '../../src/characters/beck/capKnit';
import { BECK_FACE, MOUTHS } from '../../src/characters/beck/face';
import { facePatch, head } from '../../src/characters/beck/head';
import { EYES, faceAt, place, skull } from '../../src/characters/beck/headShape';
import { B } from '../../src/characters/bones';
import { drawFaceAtlas, EXPRESSIONS } from '../../src/characters/faceTexture';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';

function built(make: (b: MeshBuilder) => void): { geometry: BufferGeometry; triangles: number } {
  const b = new MeshBuilder();
  make(b);
  return { geometry: b.build(), triangles: b.triangles };
}

const ofHead = built(head);
const ofCap = built(cap);
const wool = built((b) => { brim(b); top(b); });
const patch = facePatch();
/** Ten of these go from his eyes to his chin. */
const SQUARE = EYES / 10;

const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);
/** Every vertex, in shares of the head. */
function points(g: BufferGeometry): Vector3[] {
  const at = g.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new Vector3(at.getX(i), at.getY(i) - HEAD.chinY, at.getZ(i)).divideScalar(HEAD.height));
}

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

interface Triangle { a: Vector3; b: Vector3; c: Vector3 }
function triangles(g: BufferGeometry): Triangle[] {
  const at = g.getAttribute('position');
  const index = g.getIndex()!;
  return Array.from({ length: index.count / 3 }, (_, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(at, index.getX(i * 3 + k))) as [Vector3, Vector3, Vector3];
    return { a, b, c };
  });
}

const hitAt = new Vector3();
/** Whether anything of `of` stands between a place and someone who looks at it from `way`. */
function covered(of: readonly Triangle[], at: Vector3, way: Vector3): boolean {
  const ray = new Ray(at.clone().addScaledVector(way, 1), way.clone().negate());
  return of.some(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, hitAt) !== null && hitAt.distanceTo(ray.origin) < 0.999);
}

/** The outline of his face in profile: how far forward the middle line stands, in shares of the head. */
const front = (h: number): number => skull(h, 0).z;
const most = (low: number, high: number): number => Math.max(...Array.from({ length: 21 }, (_, i) => front(low + ((high - low) * i) / 20)));
const least = (low: number, high: number): number => Math.min(...Array.from({ length: 21 }, (_, i) => front(low + ((high - low) * i) / 20)));

afterEach(() => vi.unstubAllGlobals());

describe('his head', () => {
  it('keeps to its share of triangles', () => {
    expect(ofHead.triangles + patch.getIndex()!.count / 3).toBeLessThanOrEqual(5000);
    expect(ofCap.triangles).toBeLessThanOrEqual(8000);
  });

  it('is made of numbers only, hangs on his own bones, and has a colour for the shade everywhere', () => {
    const own = new Set<number>([B.spine3, B.neck, B.head]);
    for (const color of [C.skin, C.ruddy, C.hair, C.hairDeep, C.grey, C.cap, C.capDeep, C.brass]) expect(SHADES.has(color)).toBe(true);
    for (const g of [ofHead.geometry, ofCap.geometry, patch]) {
      for (const [name, attribute] of Object.entries(g.attributes)) {
        expect(Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite), name).toBe(true);
      }
      const [joints, weights, shade] = [g.getAttribute('skinIndex'), g.getAttribute('skinWeight'), g.getAttribute('aShade')];
      let [other, off, bare] = [0, 0, 0];
      for (let i = 0; i < joints.count; i++) {
        if (!own.has(joints.getX(i)) || !own.has(joints.getY(i))) other++;
        if (Math.abs(weights.getX(i) + weights.getY(i) - 1) > 1e-5) off++;
        if (shade.getX(i) + shade.getY(i) + shade.getZ(i) <= 0) bare++;
      }
      expect([other, off, bare]).toEqual([0, 0, 0]);
    }
  });

  it('stands on the measures of the build', () => {
    const highest = Math.max(...points(ofHead.geometry).map((p) => p.y));
    expect(Math.abs(highest - 1)).toBeLessThan(0.01);
    expect(Math.abs(Math.min(...points(patch).map((p) => p.y)))).toBeLessThan(0.01);
  });

  it('has a profile: a ridge over the eyes, eyes in their hollow, a long nose with a break, lips and a cleft chin', () => {
    const [ridge, dip, tip] = [most(0.41, 0.46), least(0.34, 0.39), most(0.17, 0.22)];
    expect(ridge - dip).toBeGreaterThan(0.015);
    expect(tip - dip).toBeGreaterThan(0.08);
    expect(tip - most(0.105, 0.13)).toBeGreaterThan(0.07);
    expect(most(0.075, 0.095) - least(0.05, 0.07)).toBeGreaterThan(0.008);
    expect(most(0.015, 0.045)).toBeGreaterThan(least(0.05, 0.07));
    // The bump stands before the straight line from the tip to the bridge.
    expect(front(0.286) - (front(0.206) + front(0.36)) / 2).toBeGreaterThan(0.01);
    expect(faceAt(0.035, 0.028).z).toBeGreaterThan(front(0.028));
    for (const side of [-1, 1]) {
      expect(faceAt(side * 0.146, EYES).z - faceAt(side * 0.075, EYES).z).toBeGreaterThan(-0.005);
      expect(faceAt(side * 0.146, 0.43).z - faceAt(side * 0.146, EYES).z).toBeGreaterThan(0.04);
    }
  });

  it('keeps the painted face inside its own cell of the sheet', () => {
    const uv = patch.getAttribute('uv');
    const index = patch.getIndex()!;
    const all = Array.from({ length: index.count }, (_, i) => [uv.getX(index.getX(i)), uv.getY(index.getX(i))]).flat();
    expect(Math.min(...all)).toBeGreaterThan(0);
    expect(Math.max(...all)).toBeLessThan(1);
  });
});

describe('his cap, sideburns and brows', () => {
  it('have no hole in them', () => {
    [...BURNS, ...NAPE, ...BROWS].forEach((lock, i) => expect(open(built((b) => strand(b, lock, i + 1)).geometry), `lock ${i + 1}`).toBe(0));
    for (const part of [brim, top, (b: MeshBuilder) => mass(b, 1), (b: MeshBuilder) => mass(b, -1)]) expect(open(built(part).geometry)).toBe(0);
  });

  it('are six to eight broad locks a side in two layers, and three to a brow', () => {
    for (const side of [-1, 1]) {
      const own = BURNS.filter((lock) => !lock.thin && lock.path[0]!.x * side > 0);
      expect(own.length).toBeGreaterThanOrEqual(6);
      expect(own.length).toBeLessThanOrEqual(8);
      expect(own.filter((lock) => lock.low).length).toBeGreaterThanOrEqual(2);
    }
    expect(BROWS).toHaveLength(6);
  });

  // 27 to 30 wide was the first brief, with sideburns that stood off; laid on cheek and jaw it is the cap and the ears that count.
  it('fit the grid: 22 to 25 squares wide, at most 31 high, the brim 8 to 9 above the eyes', () => {
    const all = points(ofCap.geometry);
    const wide = (Math.max(...all.map((p) => p.x)) - Math.min(...all.map((p) => p.x))) / SQUARE;
    const high = Math.max(...all.map((p) => p.y)) / SQUARE;
    const edge = (Math.min(...points(wool.geometry).filter((p) => Math.abs(p.x) < 0.05 && p.z > 0.2).map((p) => p.y)) - EYES) / SQUARE;
    const measured = `wide ${wide.toFixed(1)}, high ${high.toFixed(1)}, brim ${edge.toFixed(1)}`;
    expect(wide, measured).toBeGreaterThanOrEqual(22);
    expect(wide, measured).toBeLessThanOrEqual(25);
    expect(high, measured).toBeLessThanOrEqual(31);
    expect(edge, measured).toBeGreaterThanOrEqual(8);
    expect(edge, measured).toBeLessThanOrEqual(9);
  });

  it('the cap lets no skin through', () => {
    const cloth = triangles(wool.geometry);
    const bare: string[] = [];
    for (const h of [0.72, 0.78, 0.84, 0.9, 0.95, 0.99]) {
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * k) / 8;
        const from = metres(skull(h, a));
        const way = from.clone().sub(place(0, 0.55, -0.03)).normalize();
        if (!covered(cloth, from, way)) bare.push(`${h} ${k}`);
      }
    }
    expect(bare).toEqual([]);
  });

  it('leave the face wide: nothing hangs before eyes, cheeks, jaw or chin', () => {
    const hair = triangles(built(burns).geometry);
    const free = (h: number): number => {
      let wide = 0;
      for (const side of [-1, 1]) {
        let x = 0;
        while (x < 0.32 && !covered(hair, metres(faceAt(side * x, h)), new Vector3(0, 0, 1))) x += 0.004;
        wide += x;
      }
      return wide / SQUARE;
    };
    expect(free(EYES)).toBeGreaterThan(15);
    expect(free(EYES - 3 * SQUARE)).toBeGreaterThan(13);
    expect(free(EYES - 7 * SQUARE)).toBeGreaterThan(12);
    for (const side of [-1, 1]) {
      for (const [x, h] of [[0.18, 0.352], [0.2, 0.28], [0.15, 0.2], [0.15, 0.1], [0.1, 0.03]] as const) {
        expect(covered(hair, metres(faceAt(side * x, h, 0.004)), new Vector3(side, 0, 0)), `${side * x} ${h}`).toBe(false);
      }
    }
  });

  it('cover no mouth, whatever it does', () => {
    const hair = triangles(ofCap.geometry);
    for (const name of EXPRESSIONS) {
      const [wide, high, low] = MOUTHS[name];
      const hidden = [-1, -0.5, 0, 0.5, 1].flatMap((x) => [high, (high + low) / 2, low].map((h) => [x * wide, h] as const))
        .filter(([x, h]) => covered(hair, metres(faceAt(x, h)), new Vector3(0, 0, 1)));
      expect(hidden, name).toEqual([]);
    }
  });
});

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
  drawFaceAtlas(BECK_FACE);
  return marks;
}

describe('his painted face', () => {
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
