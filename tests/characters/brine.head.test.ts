// Their head as it is built: sizes, springs, room before the organ pipes, and painted faces. How it looks is judged from pictures.
import { Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { BRINE } from '../../src/characters/brine';
import { C, HEAD, PROPORTIONS } from '../../src/characters/brine/build';
import { BRINE_FACE } from '../../src/characters/brine/face';
import { hair } from '../../src/characters/brine/hair';
import { CURLS } from '../../src/characters/brine/hairShape';
import { facePatch, head } from '../../src/characters/brine/head';
import { EYES, jawEdge, place, skull } from '../../src/characters/brine/headShape';
import { EXPRESSIONS } from '../../src/characters/faceTexture';
import { MeshBuilder, tint } from '../../src/characters/meshBuilder';
import { PIPE_RADII, pipeAt } from '../../src/characters/odalys/pipes';
import { ODALYS_STYLE } from '../../src/characters/odalys/style';
import type { Expression } from '../../src/core/contracts';
import { fighterBody } from './fighterBody';

const { rig } = fighterBody(ODALYS_STYLE, BRINE);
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
const all = points(ofHair);
const brass = tint(C.brass).r;
/** Without the two tuning forks, in shares of the head from the chin. */
const shares = all.filter((_, i) => Math.abs(ofHair.getAttribute('color').getX(i) - brass) > 1e-4).map((p) => p.clone().sub(place(0, 0, 0)).divideScalar(HEAD.height));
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
    const [forehead, bridge, tip, underNose, upper, between, lower, hollow, chin] = [0.56, 0.42, 0.2, 0.155, 0.133, 0.118, 0.103, 0.074, 0.034].map(front) as
      [number, number, number, number, number, number, number, number, number];
    expect(forehead - bridge).toBeGreaterThan(0.01);
    expect(tip - bridge).toBeGreaterThan(0.055);
    expect(tip - underNose).toBeGreaterThan(0.055);
    expect(upper - between).toBeGreaterThan(0.002);
    expect(lower - between).toBeGreaterThan(0.002);
    expect(lower - hollow).toBeGreaterThan(0.015);
    expect(chin - hollow).toBeGreaterThan(0.015);
  });

  it('has a round jaw that runs back and up to the ear, and eyes in hollows', () => {
    expect(jawEdge(0.033) - jawEdge(0.18)).toBeGreaterThan(0.2);
    // Neither a point nor a ball.
    const wide = (h: number): number => skull(h, Math.PI / 2).x;
    expect(wide(0.065) / wide(0.392)).toBeGreaterThan(0.55);
    expect(wide(0.065) / wide(0.392)).toBeLessThan(0.75);
    const angle = Array.from({ length: 60 }, (_, i) => i * 0.01).find((a) => skull(EYES, a).x >= 0.07)!;
    expect(front(EYES) - skull(EYES, angle).z).toBeGreaterThan(0.045);
  });
});

describe('their hair', () => {
  it('is twenty-two to thirty great curls, and swings on four bones at most', () => {
    expect(CURLS.length).toBeGreaterThanOrEqual(22);
    expect(CURLS.length).toBeLessThanOrEqual(30);
    const bones = chains.flatMap((chain) => chain.bones);
    expect(bones.length).toBeLessThanOrEqual(4);
    expect(rig.skinBones.length - before).toBe(bones.length);
  });

  it('is as wide and as high as the grid asks', () => {
    const xs = shares.map(({ x }) => x);
    const wide = (Math.max(...xs) - Math.min(...xs)) / square;
    const high = Math.max(...shares.map(({ y }) => y)) / square;
    expect(wide).toBeGreaterThan(33);
    expect(wide).toBeLessThan(36);
    expect(high).toBeGreaterThan(32);
    expect(high).toBeLessThanOrEqual(35);
  });

  it('leaves forehead, cheeks, eyes and jaw free', () => {
    expect(shares.filter(({ y, z }) => y < 0.47 && z > 0.02)).toEqual([]);
    // Only the short curls reach down on the brow, and none to the eyebrows.
    expect(shares.filter(({ x, y, z }) => y < 0.56 && z > 0.2 && Math.abs(x) < 0.3)).toEqual([]);
  });

  it('ends a centimetre and a half before the organ pipes, however the head turns', () => {
    /** The smallest room between a point and the walls of the seven pipes. */
    const pipes = [-3, -2, -1, 0, 1, 2, 3].map((k) => ({ foot: pipeAt(k, 1.222), way: pipeAt(k, 1.9).sub(pipeAt(k, 1.222)).normalize() }));
    // Each is taken for as thick as the thickest and as tall as the tallest.
    const wall = Math.max(...PIPE_RADII);
    const room = (p: Vector3): number => Math.min(...pipes.map(({ foot, way }) => {
      const off = p.clone().sub(foot);
      return off.addScaledVector(way, -off.dot(way)).length() - wall;
    }));
    const turns = [[0, 0], [40, 0], [-40, 0], [0, -20], [20, 0], [-20, 0]] as const;
    for (const pivot of [PROPORTIONS.head, PROPORTIONS.neck]) {
      const joint = new Vector3(...pivot);
      for (const [yaw, tip] of turns) {
        const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (yaw * Math.PI) / 180)
          .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (tip * Math.PI) / 180));
        const least = Math.min(...all.map((p) => room(p.clone().sub(joint).applyQuaternion(turn).add(joint))));
        expect(least, `${yaw} ${tip}`).toBeGreaterThan(0.015);
      }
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
    BRINE_FACE.paint!(context as unknown as CanvasRenderingContext2D, expression, blink, look);
    return log.join();
  };

  it('is another one for every expression, in a blink and in a glance', () => {
    const faces = EXPRESSIONS.map((one) => drawn(one, false));
    expect(new Set(faces).size).toBe(EXPRESSIONS.length);
    for (const one of ['calm', 'fierce', 'shout', 'hurt'] as const) expect(drawn(one, true), one).not.toBe(drawn(one, false));
    for (const one of ['calm', 'fierce'] as const) expect(new Set(([-1, 0, 1] as const).map((look) => drawn(one, false, look))).size).toBe(3);
  });
});
