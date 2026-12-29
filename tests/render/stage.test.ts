import { DirectionalLight, WebGLRenderTarget } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShaderMaterial } from 'three';
import type { GraphicsState } from '../../src/core/contracts';
import { PRESETS } from '../../src/core/settings';
import { CAUSTICS, DETAIL, MIRROR, OCCLUSION, SCATTERING, SOFT_SHADOW, SURROUNDINGS } from '../../src/render/shared';
import { createStage } from '../../src/render/stage';
import { SUN_LIGHT } from '../../src/render/sun';
import { outlineMaterial } from '../../src/render/toon';

const { gl, draw, init } = vi.hoisted(() => {
  const nanos = { next: 0 };
  return {
    gl: {
      nanos,
      RENDERBUFFER: 1,
      R11F_G11F_B10F: 2,
      SAMPLES: 3,
      QUERY_RESULT_AVAILABLE: 4,
      QUERY_RESULT: 5,
      getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }),
      getInternalformatParameter: () => new Int32Array([4, 2]),
      getParameter: () => false,
      createQuery: vi.fn(() => ({})),
      beginQuery: vi.fn((_target: number, _query: object) => {}),
      endQuery: () => {},
      /** A reading is ready as soon as one has been set. */
      getQueryParameter: (_query: object, what: number): number | boolean => (what === 4 ? nanos.next > 0 : nanos.next),
    },
    draw: vi.fn((_scene: object, _camera: object) => {}),
    init: vi.fn((_target: object) => {}),
  };
});

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {};
    info = { autoReset: true, reset: () => {}, render: { calls: 0, triangles: 0 } };
    xr = { enabled: false };
    coordinateSystem = 2000;
    render = draw;
    initRenderTarget = init;
    getContext = () => gl;
    setSize = () => {};
    compile = () => {};
    setRenderTarget = () => {};
    getClearColor = () => {};
    getClearAlpha = () => 1;
    setClearColor = () => {};
    getRenderTarget = () => null;
    getActiveCubeFace = () => 0;
    getActiveMipmapLevel = () => 0;
  },
}));

const page = { hidden: false };
const QUERIES = 4;

function setUp(width = 1280, height = 720) {
  const canvas = Object.assign(new EventTarget(), { clientWidth: width, clientHeight: height });
  const stage = createStage(canvas as unknown as HTMLCanvasElement);
  const seen: GraphicsState[] = [];
  return {
    stage,
    seen,
    watch: () => stage.onGraphics((state) => seen.push(state)),
    lose: () => canvas.dispatchEvent(new Event('webglcontextlost')),
    restore: () => canvas.dispatchEvent(new Event('webglcontextrestored')),
    /** Passes that drew the game's own scene, rather than one of the pipeline's own. */
    sceneDraws: () => draw.mock.calls.filter(([scene]) => scene === stage.scene).length,
    sun: () => stage.scene.children.find((child): child is DirectionalLight => child instanceof DirectionalLight)!,
  };
}

const disposed = new Set<WebGLRenderTarget>();
const dispose = WebGLRenderTarget.prototype.dispose;

/** Every target the stage has made and not freed. */
function targets(): WebGLRenderTarget[] {
  const made = new Set(init.mock.calls.map(([target]) => target as WebGLRenderTarget));
  return [...made].filter((target) => !disposed.has(target));
}
const sizes = () => targets().map((t) => `${t.width}x${t.height}${t.samples ? ` x${t.samples}` : ''}`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  page.hidden = false;
  gl.nanos.next = 0;
  disposed.clear();
  vi.spyOn(WebGLRenderTarget.prototype, 'dispose').mockImplementation(function (this: WebGLRenderTarget) {
    // three.js also calls it from `setSize`, which goes on using the target.
    if (!new Error().stack!.includes('setSize')) disposed.add(this);
    dispose.call(this);
  });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('graphics that the browser takes away', () => {
  it('are not drawn with until they are back, and then with new timer queries', () => {
    const { stage, seen, watch, lose, restore, sceneDraws } = setUp();
    watch();
    stage.render(16);
    // The mirrored picture, the stand-ins and the scene itself.
    expect(sceneDraws()).toBe(3);
    lose();
    const passes = draw.mock.calls.length;
    stage.render(16);
    stage.captureSurroundings('dusk');
    expect(draw.mock.calls.length).toBe(passes);
    restore();
    expect(seen).toEqual(['lost', 'back']);
    expect(vi.getTimerCount()).toBe(0);

    stage.render(16);
    expect(sceneDraws()).toBe(6);
    const made = gl.createQuery.mock.results.map((result) => result.value);
    expect(made).toHaveLength(2 * QUERIES);
    expect(made.indexOf(gl.beginQuery.mock.lastCall![1])).toBeGreaterThanOrEqual(QUERIES);
  });

  it('are given up after 5 s', () => {
    const { seen, watch, lose } = setUp();
    watch();
    lose();
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual(['lost']);
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual(['lost', 'gone']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('are waited for as long as the page is hidden', () => {
    const { seen, watch, lose } = setUp();
    watch();
    lose();
    page.hidden = true;
    vi.advanceTimersByTime(60_000);
    expect(seen).toEqual(['lost']);
    page.hidden = false;
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual(['lost', 'gone']);
  });

  it('are reported to a listener that comes later', () => {
    const { seen, watch, lose } = setUp();
    lose();
    watch();
    expect(seen).toEqual(['lost']);
  });
});

describe('the targets', () => {
  it('are those of preset High in a canvas of at most 1920x1080, and follow the settings', () => {
    const { stage } = setUp(2560, 1440);
    const ink = outlineMaterial({ color: 0, widthPx: 2, surface: true }) as ShaderMaterial;
    // The scene, the mirror, the three of the occlusion at half size, and the glow.
    expect(sizes()).toEqual(['1920x1080 x2', '960x540', '960x540', '960x540', '960x540', '960x540', '480x270', '240x135', '120x68', '60x34', '30x17']);

    stage.setGraphics(PRESETS.low);
    stage.render(16);
    // The scene and the picture the filter reads.
    expect(sizes()).toEqual(['1440x810', '1440x810']);
    expect(stage.stats.renderScale).toBe(0.75);
    // The fighters' outline counts drawn pixels too.
    expect(ink.uniforms.uPixel!.value).toBeCloseTo(1 / 0.75);
    expect(MIRROR.uMirrorOn.value).toBe(0);
    expect(DETAIL.uDetail.value).toBe(0);

    stage.setGraphics({ ...PRESETS.ultra, resolution: 0.5 });
    stage.render(16);
    expect(sizes()).toEqual(['960x540 x4', '720x405', '480x270', '480x270', '480x270', '480x270', '240x135', '120x68', '60x34', '30x17', '15x8']);
    expect(MIRROR.uMirrorOn.value).toBe(1);
    expect(DETAIL.uDetail.value).toBe(1);
  });

  it('switch what the materials read of the settings, without a new program', () => {
    const { stage } = setUp();
    const switches = () => [SCATTERING.uScattering.value, CAUSTICS.uCausticOn.value, SOFT_SHADOW.uSoftShadow.value];
    expect(switches()).toEqual([1, 1, 1]);
    stage.setGraphics(PRESETS.low);
    stage.render(16);
    expect(switches()).toEqual([0, 0, 0]);
    expect(OCCLUSION.uOcclusion.value).toBeNull();
    stage.setGraphics(PRESETS.medium);
    stage.render(16);
    expect(switches()).toEqual([1, 1, 0]);
    expect(OCCLUSION.uOcclusion.value).not.toBeNull();
  });

  it('let the materials read the openness in the main picture only', () => {
    const { stage } = setUp();
    const on: number[] = [];
    draw.mockImplementation((scene) => {
      if (scene === stage.scene) on.push(OCCLUSION.uOcclusionOn.value);
    });
    stage.render(16);
    // The mirrored picture, the stand-ins, the scene.
    expect(on).toEqual([0, 0, 1]);
    on.length = 0;
    stage.captureSurroundings('dusk');
    expect(on.every((v) => v === 0)).toBe(true);
    expect(OCCLUSION.uOcclusionOn.value).toBe(0);
  });

  it('are left alone by settings that are the same', () => {
    const { stage } = setUp();
    stage.render(16);
    const built = init.mock.calls.length;
    stage.setGraphics({ ...PRESETS.high });
    stage.render(16);
    expect(init.mock.calls.length).toBe(built);
  });
});

describe('the time of the graphics chip', () => {
  it('is the median, unknown until there are ten readings and again after a change', () => {
    const { stage } = setUp();
    for (const ms of [9, 1, 8, 2, 7, 3, 6, 4, 5]) {
      gl.nanos.next = ms * 1e6;
      stage.render(16);
    }
    expect(stage.stats.gpuMs).toBe(-1);
    gl.nanos.next = 100e6;
    stage.render(16);
    expect(stage.stats.gpuMs).toBe(5.5);

    stage.setGraphics(PRESETS.medium);
    stage.render(16);
    expect(stage.stats.gpuMs).toBe(-1);
  });
});

describe('the scale', () => {
  /** Late frames on a chip that is what makes them late. */
  const run = (stage: ReturnType<typeof setUp>['stage'], frames: number) => {
    gl.nanos.next = 25e6;
    for (let i = 0; i < frames; i++) stage.render(30);
  };

  it('goes down when frames come late, and the targets with it', () => {
    const { stage } = setUp();
    run(stage, 40);
    expect(stage.stats.renderScale).toBe(0.9);
    expect(sizes()[0]).toBe('1152x648 x2');
  });

  it('returns to the chosen resolution when the settings stop it, and starts from the top when they let it again', () => {
    const { stage } = setUp();
    run(stage, 40);
    expect(stage.stats.renderScale).toBe(0.9);
    stage.setGraphics({ ...PRESETS.high, adaptive: false });
    run(stage, 1);
    expect(stage.stats.renderScale).toBe(1);
    expect(sizes()[0]).toBe('1280x720 x2');
    run(stage, 120);
    expect(stage.stats.renderScale).toBe(1);
    stage.setGraphics(PRESETS.high);
    run(stage, 1);
    expect(stage.stats.renderScale).toBe(1);
  });

  it('starts at the full size of another preset, also of one with the same resolution', () => {
    const { stage } = setUp();
    stage.setGraphics(PRESETS.ultra);
    run(stage, 40);
    expect(stage.stats.renderScale).toBe(0.9);
    // One effect more or less is no other preset.
    stage.setGraphics({ ...PRESETS.ultra, caustics: false });
    run(stage, 1);
    expect(stage.stats.renderScale).toBe(0.9);
    stage.setGraphics(PRESETS.high);
    run(stage, 1);
    expect(stage.stats.renderScale).toBe(1);
  });

  it('stays while an idle chip gets its frames late, and the screen may be that slow', () => {
    const { stage } = setUp();
    gl.nanos.next = 5e6;
    for (let i = 0; i < 120; i++) stage.render(1000 / 30);
    expect(stage.stats.renderScale).toBe(1);
    expect(stage.stats.rhythmMs).toBeCloseTo(1000 / 30, 0);
  });

  it('is held where it is by the game', () => {
    const { stage } = setUp();
    run(stage, 40);
    stage.setAutoScale(false);
    run(stage, 120);
    expect(stage.stats.renderScale).toBe(0.9);
  });
});

describe('the sun and the surroundings', () => {
  it('give each mood its sun, and a photograph only once it was taken', () => {
    const { stage, sun } = setUp();
    const light = () => [sun().color.getHex(), sun().intensity];
    const of = (mood: 'dusk' | 'midnight' | 'boiler') => [SUN_LIGHT[mood].color, SUN_LIGHT[mood].strength];
    expect(light()).toEqual(of('dusk'));

    stage.setSurroundings('boiler');
    expect(light()).toEqual(of('boiler'));
    expect(SURROUNDINGS.uSurroundings.value).toBeNull();
    expect(SURROUNDINGS.uSurroundingsLod.value).toBe(0);

    const during: unknown[] = [];
    draw.mockImplementationOnce(() => during.push(...light(), SURROUNDINGS.uSurroundingsLod.value));
    stage.captureSurroundings('midnight');
    expect(during).toEqual([...of('midnight'), 0]);
    expect(light()).toEqual(of('boiler'));
    expect(SURROUNDINGS.uSurroundings.value).toBeNull();

    stage.setSurroundings('midnight');
    expect(SURROUNDINGS.uSurroundings.value).not.toBeNull();
    expect(SURROUNDINGS.uSurroundingsLod.value).toBe(7);
  });

  it('forget the photographs with the graphics, but not whose sun is up', () => {
    const { stage, sun, lose, restore } = setUp();
    stage.captureSurroundings('dusk');
    stage.setSurroundings('dusk');
    lose();
    stage.setSurroundings('boiler');
    expect(sun().intensity).toBe(SUN_LIGHT.boiler.strength);
    restore();
    stage.setSurroundings('dusk');
    expect(SURROUNDINGS.uSurroundings.value).toBeNull();
    expect(SURROUNDINGS.uSurroundingsLod.value).toBe(0);
  });
});
