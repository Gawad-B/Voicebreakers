// His head as it is built: sizes, closed locks, springs, profile, the free face and what the beard does when he moves his head.
// How it looks is judged from pictures.
import { Matrix4, Quaternion, Ray, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { B } from '../../src/characters/bones';
import { drawFaceAtlas, EXPRESSIONS } from '../../src/characters/faceTexture';
import { IBO_STYLE } from '../../src/characters/ibo/style';
import { MARROW } from '../../src/characters/marrow';
import { beard, mass, strand } from '../../src/characters/marrow/beard';
import { BEARD, FACE_HAIR } from '../../src/characters/marrow/beardLocks';
import { C, HEAD } from '../../src/characters/marrow/build';
import { MARROW_FACE, MOUTHS } from '../../src/characters/marrow/face';
import { onShirt } from '../../src/characters/marrow/figureShirt';
import { facePatch, head } from '../../src/characters/marrow/head';
import { EYES, faceAt, place, skull } from '../../src/characters/marrow/headShape';
import { ring } from '../../src/characters/marrow/ring';
import { SHADES } from '../../src/characters/materials';
import { MeshBuilder, rigid } from '../../src/characters/meshBuilder';
import { Springs } from '../../src/characters/springs';
import { fighterBody } from './fighterBody';

const BONE = rigid(0);
const { rig } = fighterBody(IBO_STYLE, MARROW);

function built(make: (b: MeshBuilder) => void): { geometry: BufferGeometry; triangles: number } {
  const b = new MeshBuilder();
  make(b);
  return { geometry: b.build(), triangles: b.triangles };
}

const ofHead = built(head);
const before = rig.skinBones.length;
const builder = new MeshBuilder();
const chains = beard(builder, rig);
const ofBeard = { geometry: builder.build(), triangles: builder.triangles };
const patch = facePatch();
const ALL = [...BEARD, ...FACE_HAIR];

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

/** Poses his head, neck and head bone sharing the turn as the studio does, lets the beard come to rest, and returns every vertex. */
function posed(turn: number, bow: number): { hair: Vector3[]; move: (bone: number, p: Vector3) => Vector3 } {
  const rest = rig.skinBones.map((b) => b.quaternion.clone());
  const root = rig.skinBones[B.hips]!.parent!;
  root.updateMatrixWorld(true);
  const inverse = rig.skinBones.map((b) => b.matrixWorld.clone().invert());
  const springs = new Springs(chains, rig.skinBones);
  const turned = (bone: number, share: number): void => {
    const at = rig.skinBones[bone]!;
    const above = at.parent!.getWorldQuaternion(new Quaternion());
    const by = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn * share).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), bow * share));
    at.quaternion.premultiply(above.clone().invert().multiply(by).multiply(above));
    root.updateMatrixWorld(true);
  };
  for (let i = 1; i <= 20; i++) {
    rig.skinBones.forEach((b, k) => { if (k === B.neck || k === B.head) b.quaternion.copy(rest[k]!); });
    root.updateMatrixWorld(true);
    // `turned` takes the whole of it in twenty steps, so that nothing is thrown about.
    const [t, w] = [turn, bow];
    turn = (t * i) / 20;
    bow = (w * i) / 20;
    turned(B.neck, 0.4);
    turned(B.head, 0.6);
    turn = t;
    bow = w;
    springs.update(1 / 60, 0);
    root.updateMatrixWorld(true);
  }
  for (let i = 0; i < 120; i++) {
    springs.update(1 / 60, 0);
    root.updateMatrixWorld(true);
  }
  const now = rig.skinBones.map((b, i) => new Matrix4().multiplyMatrices(b.matrixWorld, inverse[i]!));
  const move = (bone: number, p: Vector3): Vector3 => p.clone().applyMatrix4(now[bone]!);
  const g = ofBeard.geometry;
  const [at, joints, weights] = [g.getAttribute('position'), g.getAttribute('skinIndex'), g.getAttribute('skinWeight')];
  const hair = Array.from({ length: at.count }, (_, i) => {
    const p = new Vector3().fromBufferAttribute(at, i);
    return move(joints.getX(i), p).multiplyScalar(weights.getX(i)).addScaledVector(move(joints.getY(i), p), weights.getY(i));
  });
  rig.skinBones.forEach((b, k) => b.quaternion.copy(rest[k]!));
  root.updateMatrixWorld(true);
  return { hair, move };
}

afterEach(() => vi.unstubAllGlobals());

describe('his head', () => {
  it('keeps to its share of triangles', () => {
    expect(ofHead.triangles + patch.getIndex()!.count / 3).toBeLessThanOrEqual(5000);
    expect(ofBeard.triangles).toBeLessThanOrEqual(12_000);
  });

  it('is made of numbers only', () => {
    for (const g of [ofHead.geometry, ofBeard.geometry, patch]) {
      for (const [name, attribute] of Object.entries(g.attributes)) {
        expect(Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite), name).toBe(true);
      }
    }
  });

  it('hangs on bones he has, with weights that add up to one', () => {
    for (const g of [ofHead.geometry, ofBeard.geometry]) {
      const joints = g.getAttribute('skinIndex');
      const weights = g.getAttribute('skinWeight');
      for (let i = 0; i < joints.count; i++) {
        expect(Math.max(joints.getX(i), joints.getY(i))).toBeLessThan(rig.skinBones.length);
        expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
        expect(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i)).toBeCloseTo(1, 5);
      }
    }
  });

  it('is as tall as the build says, its face begins at the chin and its neck in the shirt', () => {
    expect(Math.abs(Math.max(...heights(ofHead.geometry)) - HEAD.chinY - HEAD.height)).toBeLessThan(0.01);
    expect(Math.abs(Math.min(...heights(patch)) - HEAD.chinY)).toBeLessThan(0.01);
    expect(Math.min(...heights(ofHead.geometry))).toBeLessThan(1.58);
  });

  it('has a profile: a brow that stands out, eyes in their hollow, a nose, lips and a chin', () => {
    const [ridge, dip, tip] = [most(0.47, 0.53), least(0.38, 0.46), most(0.22, 0.29)];
    expect(ridge - dip).toBeGreaterThan(0.03);
    expect(tip - dip).toBeGreaterThan(0.09);
    expect(tip - most(0.13, 0.16)).toBeGreaterThan(0.07);
    expect(most(0.095, 0.12) - least(0.07, 0.09)).toBeGreaterThan(0.008);
    expect(most(0.02, 0.05)).toBeGreaterThan(least(0.07, 0.085));
    // Beside the nose the socket lies behind the ball, and that behind the brow.
    for (const side of [-1, 1]) {
      expect(faceAt(side * 0.15, EYES).z - faceAt(side * 0.08, EYES).z).toBeGreaterThan(-0.005);
      expect(faceAt(side * 0.15, 0.495).z - faceAt(side * 0.15, EYES).z).toBeGreaterThan(0.045);
    }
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

  it('has only his own colours, each with one for the shade', () => {
    for (const color of [C.skin, C.nail, C.beard, C.beardDeep, C.twig, C.twigDeep, C.leaf, C.leafPale]) expect(SHADES.has(color)).toBe(true);
    for (const g of [ofHead.geometry, ofBeard.geometry, patch]) {
      const shade = g.getAttribute('aShade');
      for (let i = 0; i < shade.count; i++) expect(shade.getX(i) + shade.getY(i) + shade.getZ(i)).toBeGreaterThan(0);
    }
  });
});

describe('his beard, brows and wreath', () => {
  it('have no hole in them', () => {
    ALL.forEach((lock, i) => expect(open(built((b) => strand(b, lock, i + 1, () => BONE)).geometry), `lock ${i + 1}`).toBe(0));
    expect(open(built(mass).geometry)).toBe(0);
  });

  it('are fourteen to twenty broad locks, two for the moustache and three or four for each brow', () => {
    const broad = BEARD.filter((lock) => !lock.thin);
    expect(broad.length).toBeGreaterThanOrEqual(14);
    expect(broad.length).toBeLessThanOrEqual(20);
    // 8 of these are the brows.
    expect(FACE_HAIR).toHaveLength(2 + 8);
  });

  it('swing on two bones at the front and no more', () => {
    expect(chains.map(({ bones }) => bones.length)).toEqual([2]);
    expect(rig.skinBones.length - before).toBe(2);
  });

  it('leave the face wide: from the front nothing hangs before it between the eyes and the mouth', () => {
    const hair = triangles(ofBeard.geometry);
    // Ten squares go from his eyes to his chin.
    const square = EYES / 10;
    const free = (h: number): number => {
      let wide = 0;
      for (const side of [-1, 1]) {
        let x = 0;
        while (x < 0.36 && !covered(hair, metres(faceAt(side * x, h)), new Vector3(0, 0, 1))) x += 0.004;
        wide += x;
      }
      return wide / square;
    };
    expect(free(EYES)).toBeGreaterThan(15);
    expect(free(EYES - 2.5 * square)).toBeGreaterThan(13);
    expect(free(EYES - 4 * square)).toBeGreaterThan(11);
  });

  it('leave the cheek free in profile, from the nose back to the sideburn', () => {
    const hair = triangles(ofBeard.geometry);
    for (const side of [-1, 1]) {
      for (const [x, h] of [[0.2, 0.33], [0.25, 0.36], [0.28, 0.4], [0.22, 0.28]] as const) {
        expect(covered(hair, metres(faceAt(side * x, h, 0.004)), new Vector3(side, 0, 0.0)), `${side * x} ${h}`).toBe(false);
      }
    }
  });

  it('cover no mouth, whatever it does', () => {
    const hair = triangles(ofBeard.geometry);
    for (const name of EXPRESSIONS) {
      const [wide, top, bottom] = MOUTHS[name];
      const hidden: string[] = [];
      for (let i = -4; i <= 4; i++) {
        for (let j = 0; j <= 6; j++) {
          const [x, h] = [(i / 4) * wide, bottom + ((top - bottom) * j) / 6];
          // The corners of the box are not mouth.
          if ((i / 4) ** 2 + ((j - 3) / 3) ** 2 > 1.05) continue;
          if (covered(hair, metres(faceAt(x, h)), new Vector3(0, 0, 1))) hidden.push(`${x.toFixed(3)} ${h.toFixed(3)}`);
        }
      }
      expect(hidden, name).toEqual([]);
    }
  });

  it('stand out before the forehead in profile', () => {
    const at = built((b) => FACE_HAIR.slice(2).forEach((lock, i) => strand(b, lock, i + 1, () => BONE))).geometry.getAttribute('position');
    const furthest = Math.max(...Array.from({ length: at.count }, (_, i) => at.getZ(i)));
    expect(furthest / HEAD.height - front(0.5)).toBeGreaterThan(0.01);
  });

  it('the wreath is a loose one, three to four centimetres high, and goes round the head without cutting into the skin', () => {
    const at = built(ring).geometry.getAttribute('position');
    const p = new Vector3();
    let deepest = Infinity;
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      const h = (p.y - HEAD.chinY) / HEAD.height;
      const a = Math.atan2(p.x, p.z);
      // The skin at that height, in the same direction from the middle.
      let skin = 0;
      for (let k = -0.3; k <= 0.3; k += 0.02) {
        const q = metres(skull(h, a + k));
        if (Math.abs(Math.atan2(q.x, q.z) - a) < 0.02) skin = Math.max(skin, Math.hypot(q.x, q.z));
      }
      if (skin > 0) deepest = Math.min(deepest, Math.hypot(p.x, p.z) - skin);
    }
    expect(deepest).toBeGreaterThan(-0.004);
  });
});

/** His neck and what of the shirt is known so far: the opening at 1.58 and the chest that slopes forward below it. */
function into(p: Vector3, move: (bone: number, p: Vector3) => Vector3): number {
  // Each slice of the neck is moved by the bone that carries most of it.
  let deep = 0;
  for (const [y, rx, rz, z, bone] of [[1.536, 0.099, 0.088, -0.046, B.spine3], [1.558, 0.093, 0.087, -0.041, B.spine3], [1.583, 0.09, 0.085, -0.035, B.neck],
    [1.608, 0.089, 0.083, -0.03, B.neck], [1.633, 0.088, 0.081, -0.026, B.neck], [1.658, 0.087, 0.08, -0.024, B.head]] as const) {
    const at = move(bone, new Vector3(0, y, z));
    if (Math.abs(p.y - at.y) > 0.018) continue;
    const r = Math.hypot((p.x - at.x) / rx, (p.z - at.z) / rz);
    deep = Math.max(deep, (1 - r) * Math.min(rx, rz));
  }
  return deep;
}

/** How far forward his shirt lies at a place on his breast. Above the chest the way up the shirt is not a height: it is looked for. */
function linenAt(x: number, y: number): number {
  let way = y;
  let at = onShirt(way, 0).p;
  for (let k = 0; k < 6; k++) {
    let [low, high] = [-1.5, 1.5];
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2;
      if (onShirt(way, middle).p.x < x) low = middle;
      else high = middle;
    }
    at = onShirt(way, low).p;
    way = Math.min(1.61, way + y - at.y);
  }
  // Beside the shirt or over its edge there is none.
  return Math.hypot(at.x - x, at.y - y) < 0.006 ? at.z : -Infinity;
}

describe('his beard when he moves his head', () => {
  for (const [name, turn, bow] of [['at rest', 0, 0], ['turned to his left', 40, 0], ['turned to his right', -40, 0], ['bowed', 0, 25]] as const) {
    it(`goes through neither throat nor shirt, ${name}`, () => {
      const { hair, move } = posed((turn * Math.PI) / 180, (bow * Math.PI) / 180);
      const g = ofBeard.geometry;
      const at = g.getAttribute('position');
      let throat = 0;
      let shirt = 0;
      hair.forEach((p, i) => {
        // What lies on the jaw and under it is rooted in the skin; what hangs below that is free.
        if (at.getY(i) > HEAD.chinY - 0.03) return;
        throat = Math.max(throat, into(p, move));
        if (p.y < 1.58) shirt = Math.max(shirt, linenAt(p.x, p.y) - p.z);
      });
      expect(throat, 'throat').toBeLessThan(0.004);
      expect(shirt, 'shirt').toBeLessThan(0.004);
    });
  }
});

function metres(p: Vector3): Vector3 {
  return place(p.x, p.y, p.z);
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
  drawFaceAtlas(MARROW_FACE);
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
