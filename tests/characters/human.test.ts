/** The new Tamsin: she is the one the game builds, the others are as they were, and what is built is a sound grown person. */
import { Group, Ray, Triangle, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { designOf } from '../../src/characters';
import { drawFaceAtlas } from '../../src/characters/faceTexture';
import { human } from '../../src/characters/human';
import { ADARO } from '../../src/characters/adaro';
import { BECK } from '../../src/characters/beck';
import { MARROW } from '../../src/characters/marrow';
import { THIMBLE } from '../../src/characters/thimble';
import { KETTLE } from '../../src/characters/kettle';
import { MATERIAL } from '../../src/characters/materials';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import type { FighterDesign } from '../../src/characters/model';
import { buildRig } from '../../src/characters/rig';
import { TAMSIN_STYLE } from '../../src/characters/tamsinStyle';
import { VOSS } from '../../src/characters/voss';
import { HEAD } from '../../src/characters/voss/build';
import { skull } from '../../src/characters/voss/headShape';
import { fighterBody, FIGHTING } from './fighterBody';
import { hashOf } from './human.hash';

afterEach(() => {
  human.on.clear();
  vi.unstubAllGlobals();
});

/** Every vertex, index and bone place of each design that is not drawn anew yet. */
const BEFORE: Record<string, string> = {
  sable: 'eec00a79',
  odalys: '87c2677c', tavi: '699226f',
};

function build(design: FighterDesign) {
  const { lib } = fighterBody(TAMSIN_STYLE, design);
  const rig = buildRig(design.proportions, lib, new Group());
  const body = new MeshBuilder();
  design.body(body, rig);
  const geometry = body.build();
  const weapon = new MeshBuilder();
  design.weapon!(weapon);
  const face = design.facePatch!();
  return { rig, geometry, triangles: body.triangles + weapon.triangles + face.index!.count / 3 };
}

function triangles(g: BufferGeometry): { face: Triangle; skin: boolean }[] {
  const at = g.getAttribute('position');
  const surf = g.getAttribute('aSurf');
  const index = g.getIndex()!;
  return Array.from({ length: index.count / 3 }, (_, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => index.getX(i * 3 + k)) as [number, number, number];
    const material = surf.getX(a);
    return {
      face: new Triangle(...[a, b, c].map((v) => new Vector3().fromBufferAttribute(at, v)) as [Vector3, Vector3, Vector3]),
      skin: material === MATERIAL.skin || material === MATERIAL.face,
    };
  });
}

/** How far across its cell each filled shape and each round of a face was set down. Only scalings and moves of the canvas are followed. */
function drawn(design: FighterDesign): Map<number, number[]> {
  const marks = new Map<number, number[]>();
  const stack: { x: number; flip: number }[] = [];
  let now = { x: 0, flip: 1 };
  let cell = 0;
  const mark = (x: number): void => { marks.set(cell, [...(marks.get(cell) ?? []), now.x + x * now.flip - (cell % 4) * 512]); };
  const own: Record<string, unknown> = {
    save: () => stack.push({ ...now }),
    restore: () => { now = stack.pop()!; },
    translate: (x: number, y: number) => {
      // The first move under the first save is to the cell's corner.
      if (stack.length === 1 && now.x === 0) cell = (y / 512) * 4 + x / 512;
      now.x += x * now.flip;
    },
    scale: (x: number) => { now.flip *= x; },
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fill: () => mark(0),
    ellipse: (x: number) => mark(x),
  };
  const context = new Proxy(own, { get: (target, name: string) => target[name] ?? (() => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  drawFaceAtlas(design.face);
  return marks;
}

describe('the switch', () => {
  it('is empty in the game, where those not yet drawn anew build as before', () => {
    expect(human.on.size).toBe(0);
    for (const [id, , design] of FIGHTING) {
      expect(designOf(id)).toBe(design);
      if (BEFORE[id]) expect(`${id} ${hashOf(design)}`).toBe(`${id} ${BEFORE[id]}`);
    }
  });

  it('gives the game those who are drawn anew', () => {
    expect(designOf('tamsin')).toBe(VOSS);
    expect(designOf('juno')).toBe(KETTLE);
    expect(designOf('ibo')).toBe(MARROW);
    expect(designOf('quill')).toBe(ADARO);
    expect(designOf('marlo')).toBe(BECK);
    expect(designOf('nell')).toBe(THIMBLE);
  });
});

describe('the grown Tamsin', () => {
  const made = build(VOSS);

  it('is about eight heads tall, and 1.73 m', () => {
    const crown = HEAD.chinY + HEAD.height;
    expect(crown / HEAD.height).toBeGreaterThan(7.6);
    expect(crown / HEAD.height).toBeLessThan(8.2);
    expect(crown).toBeGreaterThan(1.71);
    expect(crown).toBeLessThan(1.77);
  });

  it('stays whole within the triangle limit, each point on bones she has', () => {
    expect(made.triangles).toBeLessThanOrEqual(60_000);
    const joints = made.geometry.getAttribute('skinIndex');
    for (let i = 0; i < joints.count; i++) expect(Math.max(joints.getX(i), joints.getY(i))).toBeLessThan(made.rig.skinBones.length);
  });

  it('shows no skin through her hair from sixteen sides', () => {
    const head = triangles(made.geometry).filter((t) => t.face.a.y > HEAD.chinY - 0.06);
    // Where the hair must cover, whatever its cut: the top, and everything behind the ears.
    const covered: Vector3[] = [];
    for (let h = 0.24; h < 0.99; h += 0.045) {
      for (let a = -Math.PI; a < Math.PI; a += 0.16) {
        if (h > 0.93 || (Math.abs(a) > 1.9 && h > 0.3)) covered.push(skull(h, a));
      }
    }
    const centre = new Vector3(0, HEAD.chinY + 0.55 * HEAD.height, 0);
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
          for (const t of head) {
            if (!ray.intersectTriangle(t.face.a, t.face.b, t.face.c, false, hit)) continue;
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

  it('draws all sixteen faces, and a glance moves the eyes to its side', () => {
    const marks = drawn(VOSS);
    expect(marks.size).toBe(16);
    for (const [straight, left] of [[0, 12], [2, 14]] as const) {
      for (const [cell, side] of [[left, -1], [left + 1, 1]] as const) {
        const moved = marks.get(cell)!.map((x, i) => x - marks.get(straight)![i]!).filter((x) => Math.abs(x) > 0.01);
        expect(moved.length).toBeGreaterThan(6);
        for (const x of moved) expect(x * side).toBeGreaterThan(6);
      }
    }
  });
});
