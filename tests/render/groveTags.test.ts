import { Color, Mesh, PerspectiveCamera, Texture, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import type { FighterState, MatchState } from '../../src/core/types';
import { seeded } from '../../src/render/arena/geometry';
import { placeOf } from '../../src/render/arena/places';
import { GREAT } from '../../src/render/arena/places/groveTrees';
import { CARD } from '../../src/render/arena/places/land';
import { createReveal } from '../../src/render/arena/reveal';
import type { Surfaces } from '../../src/render/arena/surfaces';
import { createWater } from '../../src/render/arena/water';
import { createCameraRig } from '../../src/render/cameraRig';

const scenery = placeOf('grove').build({
  reveal: createReveal(1, { value: -1 }, { value: 0 }, { value: new Color() }),
  ground: { surfaces: { means: {} } as unknown as Surfaces, water: createWater(), time: { value: 0 } },
  time: { value: 0 },
  noise: new Texture(),
}).group.children[2] as Mesh<BufferGeometry, ShaderMaterial>;

/** A paper on its thread: where it hangs, from where to where it reaches, and half its width. */
interface Tag { x: number; z: number; low: number; high: number; half: number }

const TAGS: readonly Tag[] = (() => {
  const { position, aTag, aPivot } = scenery.geometry.attributes;
  const found = new Map<string, Tag>();
  for (let i = 0; i < position!.count; i++) {
    if (aTag!.getX(i) !== CARD) continue;
    const [x, z] = [aPivot!.getX(i), aPivot!.getY(i)];
    const off = Math.hypot(position!.getX(i) - x, position!.getZ(i) - z);
    // The thread's own corners.
    if (off < 0.05) continue;
    const tag = found.get(`${x} ${z}`) ?? { x, z, low: Infinity, high: -Infinity, half: 0 };
    found.set(`${x} ${z}`, tag);
    tag.low = Math.min(tag.low, position!.getY(i));
    tag.high = Math.max(tag.high, position!.getY(i));
    tag.half = Math.max(tag.half, off);
  }
  return [...found.values()];
})();

/** The distances from the camera, along the ground, at which the shader has a card gone and at which it is whole. */
const near = /smoothstep\(([\d.]+), ([\d.]+), distance\(aPivot, cameraPosition\.xz\)\)/.exec(scenery.material.vertexShader);
/** How much of its width a tag has for a camera there: all of it, if the shader does not ask. */
function shown(tag: Tag, camera: Vector3): number {
  if (!near) return 1;
  const [from, to] = [Number(near[1]), Number(near[2])];
  const t = Math.min(1, Math.max(0, (Math.hypot(tag.x - camera.x, tag.z - camera.z) - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** An upright rectangle that faces the camera, as it lies in the picture: how far away, and its edges. */
interface Seen { deep: number; left: number; right: number; foot: number; top: number }
const point = new Vector3();
function seen(camera: PerspectiveCamera, x: number, z: number, low: number, high: number, half: number): Seen {
  point.set(x, low, z).applyMatrix4(camera.matrixWorldInverse);
  const deep = -point.z;
  const [middle, foot] = [point.x / deep, point.y / deep];
  point.set(x, high, z).applyMatrix4(camera.matrixWorldInverse);
  return { deep, left: middle - half / deep, right: middle + half / deep, foot, top: point.y / -point.z };
}

const stand = (x: number, y: number, z: number): FighterState => ({ x, y, z, action: 'idle' }) as FighterState;

/** The fight camera, at once where it settles behind `a`. */
function watching(a: FighterState, b: FighterState): PerspectiveCamera {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
  const state = { phase: 'fight', fighters: [a, b] } as unknown as MatchState;
  createCameraRig(camera).follow(state, state, 1, 1 / 60, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** The share of 4000 moments of a fight, both fighters `lift` high and 3 m apart, in which a tag hides part of one. */
function hidden(lift: number): number {
  const random = seeded(7);
  let count = 0;
  let of = 0;
  while (of < 4000) {
    const [turn, out, way] = [random() * Math.PI * 2, Math.sqrt(random()) * 13, random() * Math.PI * 2];
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
    const both = [stand(x, lift, z), stand(x + Math.sin(way) * 3, lift, z + Math.cos(way) * 3)] as const;
    if (Math.hypot(both[1].x, both[1].z) > 13) continue;
    of++;
    const camera = watching(...both);
    const bodies = both.map((f) => seen(camera, f.x, f.z, f.y, f.y + 1.85, 0.45));
    const covers = TAGS.some((tag) => {
      const share = shown(tag, camera.position);
      if (share === 0) return false;
      const paper = seen(camera, tag.x, tag.z, tag.low, tag.high, tag.half * share);
      return paper.deep > 0.2 && bodies.some((body) => paper.deep < body.deep
        && paper.left < body.right && paper.right > body.left && paper.foot < body.top && paper.top > body.foot);
    });
    if (covers) count++;
  }
  return count / of;
}

describe('the orchard\'s paper tags', () => {
  it('hang by the hundred', () => {
    expect(TAGS.length).toBeGreaterThan(250);
  });

  it.each([0, 0.75, 1.5, 2.5])('hide no fighter from the camera with both %f m up', (lift) => {
    expect(hidden(lift)).toBeLessThan(0.005);
  });

  it('still fill the great tree, from wherever the fight camera sees it behind the two', () => {
    const angle = (GREAT.angle * Math.PI) / 180;
    const tree = new Vector3(Math.sin(angle) * GREAT.radius, 0, Math.cos(angle) * GREAT.radius);
    for (let turn = 0; turn < 360; turn += 20) {
      for (const out of [2, 8, 14, 16]) {
        const far = new Vector3(Math.sin((turn * Math.PI) / 180) * out, 0, Math.cos((turn * Math.PI) / 180) * out);
        const near_ = far.clone().addScaledVector(tree.clone().sub(far).normalize(), -3);
        const camera = watching(stand(near_.x, 0, near_.z), stand(far.x, 0, far.z));
        const there = TAGS.filter((tag) => {
          point.set(tag.x, (tag.low + tag.high) / 2, tag.z).project(camera);
          return point.z < 1 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1;
        });
        const whole = there.filter((tag) => shown(tag, camera.position) > 0.95);
        const where = `${turn} degrees, ${out} m out`;
        expect(whole.length, where).toBeGreaterThanOrEqual(15);
        expect(whole.length / there.length, where).toBeGreaterThan(0.65);
      }
    }
  });
});
