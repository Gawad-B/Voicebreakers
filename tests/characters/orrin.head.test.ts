// Their head as it is built: sizes, springs, room for collar and cape, and painted faces. How it looks is judged from pictures.
import { Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { EXPRESSIONS } from '../../src/characters/faceTexture';
import { MeshBuilder } from '../../src/characters/meshBuilder';
import { ORRIN } from '../../src/characters/orrin';
import { HEAD } from '../../src/characters/orrin/build';
import { ORRIN_FACE } from '../../src/characters/orrin/face';
import { hair } from '../../src/characters/orrin/hair';
import { rows } from '../../src/characters/orrin/hairShape';
import { facePatch, head } from '../../src/characters/orrin/head';
import { EYES, jawEdge, place, skull } from '../../src/characters/orrin/headShape';
import { SABLE_STYLE } from '../../src/characters/sable';
import type { Expression } from '../../src/core/contracts';
import { fighterBody } from './fighterBody';

const { rig } = fighterBody(SABLE_STYLE, ORRIN);
const before = rig.skinBones.length;

const start = performance.now();
const [skin, locks] = [new MeshBuilder(), new MeshBuilder()];
head(skin);
const chains = hair(locks, rig);
const [ofHead, ofHair, patch] = [skin.build(), locks.build(), facePatch()];
const took = performance.now() - start;

const points = (g: BufferGeometry): Vector3[] => {
  const at = g.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i));
};
const hairs = points(ofHair);
/** The same in shares of the head, from the chin. */
const shares = hairs.map((p) => p.clone().sub(place(0, 0, 0)).divideScalar(HEAD.height));
/** Ten squares go from the eyes to the chin. */
const square = EYES / 10;

describe('their head', () => {
  it('keeps to its share of triangles and time', () => {
    expect(skin.triangles + patch.getIndex()!.count / 3).toBeLessThanOrEqual(5000);
    expect(locks.triangles).toBeLessThanOrEqual(12_000);
    // Far under this alone; the tests share the laptop.
    expect(took).toBeLessThan(400);
  });

  it('is made of numbers only, in drawn colours', () => {
    for (const g of [ofHead, ofHair, patch]) {
      for (const [name, attribute] of Object.entries(g.attributes)) {
        expect(Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite), name).toBe(true);
      }
      const shade = g.getAttribute('aShade');
      for (let i = 0; i < shade.count; i++) expect(shade.getX(i) + shade.getY(i) + shade.getZ(i)).toBeGreaterThan(0);
    }
  });

  it('hangs on bones they have, two to a vertex, with weights that add up to one', () => {
    for (const g of [ofHead, ofHair]) {
      const joints = g.getAttribute('skinIndex');
      const weights = g.getAttribute('skinWeight');
      for (let i = 0; i < joints.count; i++) {
        expect(Math.max(joints.getX(i), joints.getY(i))).toBeLessThan(rig.skinBones.length);
        expect(Math.min(weights.getX(i), weights.getY(i))).toBeGreaterThanOrEqual(0);
        expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1, 5);
      }
    }
  });

  it('is as tall as the build says, and the painted face stays inside its cell', () => {
    expect(Math.abs(Math.max(...points(ofHead).map(({ y }) => y)) - HEAD.chinY - HEAD.height)).toBeLessThan(0.01);
    expect(Math.abs(Math.min(...points(patch).map(({ y }) => y)) - HEAD.chinY)).toBeLessThan(0.01);
    const uv = patch.getAttribute('uv');
    const index = patch.getIndex()!;
    for (let i = 0; i < index.count; i++) {
      for (const at of [uv.getX(index.getX(i)), uv.getY(index.getX(i))]) {
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThan(1);
      }
    }
  });
});

describe('their profile', () => {
  const front = (h: number): number => skull(h, 0).z;

  it('steps in and out from the forehead to the chin', () => {
    const [forehead, bridge, tip, underNose, upper, between, lower, hollow, chin] = [0.56, 0.42, 0.2, 0.155, 0.132, 0.118, 0.104, 0.074, 0.034].map(front) as
      [number, number, number, number, number, number, number, number, number];
    expect(forehead - bridge).toBeGreaterThan(0.01);
    expect(tip - bridge).toBeGreaterThan(0.06);
    expect(tip - underNose).toBeGreaterThan(0.06);
    expect(upper - between).toBeGreaterThan(0.002);
    expect(lower - between).toBeGreaterThan(0.002);
    expect(lower - hollow).toBeGreaterThan(0.015);
    expect(chin - hollow).toBeGreaterThan(0.015);
  });

  it('has a straight nose, no beak', () => {
    // The ridge never stands out before the line from the bridge to the tip by more than a hair.
    for (const h of [0.25, 0.3, 0.35]) {
      const line = front(0.4) + ((0.4 - h) / (0.4 - 0.215)) * (front(0.215) - front(0.4));
      expect(Math.abs(front(h) - line), `${h}`).toBeLessThan(0.012);
    }
  });

  it('has a jaw that runs back and up to the ear, and eyes in hollows', () => {
    expect(jawEdge(0.033) - jawEdge(0.18)).toBeGreaterThan(0.2);
    const angle = Array.from({ length: 60 }, (_, i) => i * 0.01).find((a) => skull(EYES, a).x >= 0.07)!;
    expect(front(EYES) - skull(EYES, angle).z).toBeGreaterThan(0.045);
  });
});

describe('their hair', () => {
  it('is twelve to sixteen rows on the head, and swings on six bones of the chest at most', () => {
    expect(rows().length).toBeGreaterThanOrEqual(12);
    expect(rows().length).toBeLessThanOrEqual(16);
    const bones = chains.flatMap((chain) => chain.bones);
    expect(bones.length).toBeLessThanOrEqual(6);
    expect(rig.skinBones.length - before).toBe(bones.length);
  });

  it('is no higher than the grid allows, and as tall as the design', () => {
    const top = Math.max(...shares.map(({ y }) => y));
    expect(top / square).toBeLessThanOrEqual(31);
    expect(top).toBeGreaterThan(1.05);
  });

  it('leaves cheek, eyes and jaw free on both sides', () => {
    expect(shares.filter(({ y, z }) => y > -0.1 && y < 0.45 && z > 0.12)).toEqual([]);
  });

  it('keeps clear of the collar and hangs outside the cape', () => {
    // The collar stands to 1.45 round the neck, the cape lies to 0.15 behind the axis and is 1.5 cm thick.
    for (const { x, y, z } of hairs) {
      if (y < 1.45) expect(z, `${x} ${y}`).toBeLessThan(y < 1.34 ? -0.165 : -0.12);
    }
  });
});

describe('their painted face', () => {
  const drawn = (expression: Expression, blink: boolean, look: -1 | 0 | 1 = 0): string => {
    const log: number[] = [];
    const note = (...at: number[]): void => { log.push(...at.map((n) => Math.round(n * 10))); };
    const context = new Proxy({} as Record<string, unknown>, {
      get: (_, name: string) => (['moveTo', 'lineTo', 'quadraticCurveTo', 'ellipse'].includes(name) ? note : () => {}), set: () => true,
    });
    ORRIN_FACE.paint!(context as unknown as CanvasRenderingContext2D, expression, blink, look);
    return log.join();
  };

  it('is another one for every expression, in a blink and in a glance', () => {
    const all = EXPRESSIONS.map((one) => drawn(one, false));
    expect(new Set(all).size).toBe(EXPRESSIONS.length);
    EXPRESSIONS.forEach((one, i) => {
      if (one !== 'closed') expect(drawn(one, true), one).not.toBe(all[i]);
    });
    for (const one of ['calm', 'fierce'] as const) expect(new Set([-1, 0, 1].map((look) => drawn(one, false, look as -1 | 0 | 1))).size).toBe(3);
  });
});
