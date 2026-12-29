import { LinearSRGBColorSpace, NoToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { ArenaMood, Graphics, GraphicsState, Stage, StageStats } from '../core/contracts';
import { presetOf, PRESETS } from '../core/settings';
import { BASE_MS, FrameStats, Rhythm, RollingMedian } from './frameStats';
import { GpuTimer } from './gpuTimer';
import { markGround } from './ground';
import { sameGraphics } from './pipeline/graphics';
import { Pipeline } from './pipeline/pipeline';
import { Sunlight } from './pipeline/sunlight';
import { Surroundings } from './pipeline/surroundings';
import { RenderScale } from './renderScale';
import { CASTERS, CAUSTICS, CONTACTS, DETAIL, LAYER_NOT_MIRRORED, SCATTERING, SOFT_SHADOW } from './shared';
import { setOutlineResolution } from './toon';

const GIVE_UP_AFTER_S = 5;
/** Readings of the graphics chip's time that the median is taken over, and how many it needs. */
const GPU_SAMPLES = 60;
const GPU_ENOUGH = 10;

export function createStage(canvas: HTMLCanvasElement): Stage {
  // The scene is smoothed in its own target, so the canvas needs no antialiasing.
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  // Every material writes linear light, so one program serves the canvas and every target. The last pass encodes.
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Drawn once a frame, by whichever pass comes first.
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 16 / 9, 0.2, 900);
  camera.position.set(0, 3, -9);
  camera.lookAt(0, 1, 0);
  camera.layers.enable(LAYER_NOT_MIRRORED);

  const sunlight = new Sunlight(scene);
  const pipeline = new Pipeline(renderer);
  const surroundings = new Surroundings(renderer);

  const gl = renderer.getContext() as WebGL2RenderingContext;
  let timer = new GpuTimer(gl);
  const scaler = new RenderScale(timer.supported);
  const frames = new FrameStats();
  const chip = new RollingMedian(GPU_SAMPLES);
  const rhythm = new Rhythm();
  const stats: StageStats = { fps: 0, frameMs: 0, onePercentLowFps: 0, gpuMs: -1, rhythmMs: BASE_MS, renderScale: 1, drawCalls: 0, triangles: 0 };
  const inForce: Graphics = { ...PRESETS.high };
  const wanted: Graphics = { ...PRESETS.high };
  const size = { width: 1, height: 1 };
  let autoScale = true;
  /** Whose sun is up. */
  let mood: ArenaMood = 'dusk';
  let frame = 0;

  let graphics: GraphicsState = 'back';
  let tell: (state: GraphicsState) => void = () => {};
  let wait: ReturnType<typeof setInterval> | undefined;

  /** Brings every target and the shadow map to the settings and sizes in force. */
  function rebuild(): void {
    const { scale } = scaler;
    stats.renderScale = scale;
    setOutlineResolution(size.width, size.height, scale);
    if (graphics !== 'back') return;
    pipeline.apply(inForce, Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale)));
    sunlight.setQuality(inForce.shadows);
  }

  /** Readings taken before a change say nothing about what comes after it. */
  function forgetChipTime(): void {
    chip.clear();
    timer.discard();
    stats.gpuMs = -1;
  }

  function change(state: GraphicsState): void {
    graphics = state;
    tell(state);
  }

  // three.js asks the browser to bring the graphics back, and then loads everything into them again by itself.
  canvas.addEventListener('webglcontextlost', () => {
    let left = GIVE_UP_AFTER_S;
    // Only seconds in view count: a hidden page may have to wait until it is shown.
    wait = setInterval(() => {
      if (document.hidden || --left > 0) return;
      clearInterval(wait);
      change('gone');
    }, 1000);
    change('lost');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearInterval(wait);
    graphics = 'back';
    // Its queries went with the old graphics, and so did the targets and photographs.
    timer = new GpuTimer(gl);
    forgetChipTime();
    pipeline.restore();
    sunlight.drop();
    surroundings.forget();
    rebuild();
    change('back');
  });

  function resize(): void {
    const cssWidth = canvas.clientWidth || window.innerWidth;
    const cssHeight = canvas.clientHeight || window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const factor = dpr * Math.min(1, 1920 / (cssWidth * dpr), 1080 / (cssHeight * dpr));
    size.width = Math.max(1, Math.round(cssWidth * factor));
    size.height = Math.max(1, Math.round(cssHeight * factor));
    renderer.setSize(size.width, size.height, false);
    camera.aspect = cssWidth / cssHeight;
    camera.updateProjectionMatrix();
    rebuild();
  }

  /** What the materials read of the settings: uniforms, so that a change compiles nothing. */
  function switches(): void {
    DETAIL.uDetail.value = inForce.materials === 'detailed' ? 1 : 0;
    SCATTERING.uScattering.value = inForce.scattering ? 1 : 0;
    CAUSTICS.uCausticOn.value = inForce.caustics ? 1 : 0;
    SOFT_SHADOW.uSoftShadow.value = inForce.shadows === 'high' ? 1 : 0;
  }

  function applyWanted(): void {
    if (sameGraphics(inForce, wanted)) return;
    // Switched off, the chosen resolution is back at once. Switched on, it starts from the top. So does another preset:
    // what the last one was too slow for says nothing about it.
    if (inForce.adaptive !== wanted.adaptive || presetOf(wanted) !== 'custom') scaler.restart();
    Object.assign(inForce, wanted);
    switches();
    scaler.setResolution(inForce.resolution);
    rebuild();
    forgetChipTime();
  }

  function render(frameMs: number): void {
    if (graphics !== 'back') return;
    applyWanted();
    // Long gaps come from a hidden tab or a stall in loading, not from drawing.
    if (frameMs > 0 && frameMs < 250) {
      frames.push(frameMs);
      rhythm.push(frameMs);
      stats.rhythmMs = rhythm.judge(stats.gpuMs);
      if (autoScale && inForce.adaptive && scaler.update(frameMs, stats.rhythmMs)) {
        if (scaler.undone) rhythm.accept();
        rebuild();
        forgetChipTime();
      }
    }
    const focus: unknown = camera.userData['focus'];
    sunlight.follow(focus instanceof Vector3 ? focus : scene.position);
    markGround();
    renderer.info.reset();
    renderer.shadowMap.needsUpdate = true;
    timer.begin();
    // Once for all passes.
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    pipeline.render(scene, camera);
    scene.matrixWorldAutoUpdate = true;
    timer.end();
    const gpuMs = timer.poll();
    if (gpuMs >= 0) {
      scaler.pushGpu(gpuMs);
      chip.push(gpuMs);
      if (chip.count >= GPU_ENOUGH) stats.gpuMs = chip.median;
    }

    stats.frameMs = frameMs;
    stats.fps = frames.fps;
    if (frame++ % 20 === 0) stats.onePercentLowFps = frames.onePercentLowFps();
    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  }

  switches();
  resize();
  return {
    renderer, scene, camera, stats, resize, render,
    contacts: CONTACTS.uContacts.value,
    casters: CASTERS.uCasters.value,
    setAutoScale(on) {
      autoScale = on;
    },
    setGraphics(g) {
      Object.assign(wanted, g);
    },
    captureSurroundings(of) {
      if (graphics !== 'back') return;
      sunlight.follow(scene.position);
      markGround();
      sunlight.setMood(of);
      surroundings.capture(scene, of, pipeline.format);
      sunlight.setMood(mood);
    },
    setSurroundings(next) {
      mood = next;
      sunlight.setMood(next);
      surroundings.set(next);
    },
    onGraphics(cb) {
      tell = cb;
      if (graphics !== 'back') cb(graphics);
    },
  };
}
