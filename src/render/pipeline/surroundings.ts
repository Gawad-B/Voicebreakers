import {
  CubeCamera, LinearMipmapLinearFilter, WebGLCubeRenderTarget, type CubeTexture, type Scene, type WebGLRenderer,
} from 'three';
import type { ArenaMood } from '../../core/contracts';
import { LAYER_NOT_MIRRORED, MIRROR, SURROUNDINGS } from '../shared';
import type { HdrFormat } from './targets';

const SIZE = 128;
const HEIGHT = 1.2;

/** One photograph of the arena per mood, taken from its middle, for metal to mirror. */
export class Surroundings {
  private readonly cubes = new Map<ArenaMood, WebGLCubeRenderTarget>();
  private mood: ArenaMood | null = null;
  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.publish();
  }

  capture(scene: Scene, mood: ArenaMood, format: HdrFormat): void {
    let cube = this.cubes.get(mood);
    if (!cube) {
      cube = new WebGLCubeRenderTarget(SIZE, { ...format(0), generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
      this.cubes.set(mood, cube);
    }
    const camera = new CubeCamera(0.1, 900, cube);
    camera.position.set(0, HEIGHT, 0);
    camera.layers.enable(LAYER_NOT_MIRRORED);

    const mirror = MIRROR.uMirror.value;
    const mirrorOn = MIRROR.uMirrorOn.value;
    MIRROR.uMirror.value = null;
    MIRROR.uMirrorOn.value = 0;
    // Black while drawing, so nothing reads what it writes.
    this.show(null);
    this.renderer.shadowMap.needsUpdate = true;
    camera.update(this.renderer, scene);
    MIRROR.uMirror.value = mirror;
    MIRROR.uMirrorOn.value = mirrorOn;
    this.publish();
  }

  set(mood: ArenaMood): void {
    this.mood = mood;
    this.publish();
  }

  /** The photographs went with the old graphics. */
  forget(): void {
    this.cubes.clear();
    this.publish();
  }

  private publish(): void {
    this.show((this.mood && this.cubes.get(this.mood)?.texture) ?? null);
  }

  private show(picture: CubeTexture | null): void {
    SURROUNDINGS.uSurroundings.value = picture;
    // 0 tells materials there is nothing to read, so they keep the sky light.
    SURROUNDINGS.uSurroundingsLod.value = picture ? Math.log2(SIZE) : 0;
  }
}
