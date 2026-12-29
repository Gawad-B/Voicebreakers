import { BoxGeometry, Color, Mesh, PerspectiveCamera, Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { occluder, STAND_INS } from '../../src/render/occluders';
import { Occlusion } from '../../src/render/pipeline/occlusion';
import { Screen } from '../../src/render/pipeline/pass';
import { LAYER_OCCLUDERS, OCCLUSION } from '../../src/render/shared';

function setUp() {
  const made = new Set<WebGLRenderTarget>();
  const seen: unknown[] = [];
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const renderer = {
    shadowMap: { needsUpdate: true },
    autoClear: true,
    compile: vi.fn(),
    initRenderTarget: (target: WebGLRenderTarget) => made.add(target),
    setRenderTarget: vi.fn(),
    getClearColor: (color: Color) => color.set(0x123456),
    getClearAlpha: () => 1,
    setClearColor: vi.fn(),
    render: vi.fn((drawn: Scene) => {
      if (drawn === scene) seen.push(camera.layers.mask, renderer.shadowMap.needsUpdate, scene.background);
    }),
  };
  const screen = new Screen(renderer as unknown as WebGLRenderer);
  const occlusion = new Occlusion(renderer as unknown as WebGLRenderer, screen);
  return { occlusion, renderer, made, seen, scene, camera };
}

/** Bytes a pixel of each target takes on the chip, a depth buffer with it. */
const bytes = (t: WebGLRenderTarget): number => t.width * t.height * (t.depthBuffer ? 8 + 4 : 1);

describe('the occlusion pass', () => {
  it('takes at most 8 MB at 1920x1080, at half size, and frees it when switched off', () => {
    const { occlusion, made } = setUp();
    occlusion.apply('high', 1920, 1080);
    expect([...made].map((t) => `${t.width}x${t.height}`)).toEqual(['960x540', '960x540', '960x540']);
    expect([...made].reduce((sum, t) => sum + bytes(t), 0)).toBeLessThanOrEqual(8e6);
    expect(OCCLUSION.uOcclusion.value).not.toBeNull();
    expect(OCCLUSION.uOcclusionTexel.value.toArray()).toEqual([1 / 1920, 1 / 1080]);
    const freed = vi.fn();
    for (const target of made) target.addEventListener('dispose', freed);
    occlusion.apply('off', 1920, 1080);
    expect(freed).toHaveBeenCalledTimes(3);
    expect(OCCLUSION.uOcclusion.value).toBeNull();
  });

  it('draws the stand-ins with the scene bare and the shadow map untouched, and leaves all as it was', () => {
    const { occlusion, renderer, seen, scene, camera } = setUp();
    const sky = new Color(0x010203);
    scene.background = sky;
    camera.layers.enable(1);
    occlusion.apply('low', 100, 50);
    occlusion.render(scene, camera);
    expect(seen).toEqual([1 << LAYER_OCCLUDERS, false, null]);
    expect(camera.layers.mask).toBe(0b11);
    expect(renderer.shadowMap.needsUpdate).toBe(true);
    expect(scene.background).toBe(sky);
    expect(renderer.setClearColor.mock.calls.at(-1)).toEqual([new Color(0x123456), 1]);
  });

  it('compiles every stand-in once, also while it is off, and again after a loss', () => {
    const { occlusion, renderer, seen, scene, camera } = setUp();
    occluder(new Mesh(new BoxGeometry()));
    occlusion.apply('off', 100, 50);
    occlusion.render(scene, camera);
    occlusion.render(scene, camera);
    expect(renderer.compile.mock.calls.filter(([what]) => STAND_INS.includes(what as Mesh))).toHaveLength(STAND_INS.length);
    expect(seen).toEqual([]);
    occlusion.restore();
    occlusion.render(scene, camera);
    expect(renderer.compile.mock.calls.filter(([what]) => STAND_INS.includes(what as Mesh))).toHaveLength(2 * STAND_INS.length);
  });

  it('compiles the stand-in that came for one that went, though there are no more than before', () => {
    const { occlusion, renderer, scene, camera } = setUp();
    const gone = occluder(new Mesh(new BoxGeometry()));
    occlusion.render(scene, camera);
    STAND_INS.splice(STAND_INS.indexOf(gone), 1);
    const come = occluder(new Mesh(new BoxGeometry()));
    occlusion.render(scene, camera);
    expect(renderer.compile.mock.calls.filter(([what]) => what === come)).toHaveLength(1);
  });
});
