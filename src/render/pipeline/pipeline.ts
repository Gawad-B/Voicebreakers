import { WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Graphics } from '../../core/contracts';
import { Finish } from './finish';
import { Glow } from './glow';
import { Mirror } from './mirror';
import { Occlusion } from './occlusion';
import { Screen } from './pass';
import { fit, hdrFormat, type HdrFormat } from './targets';
import { OCCLUSION } from '../shared';

const SAMPLES: Record<Graphics['smoothing'], number> = { off: 0, filter: 0, x2: 2, x4: 4 };

/** The passes of one frame and the targets between them. */
export class Pipeline {
  private target: WebGLRenderTarget | null = null;
  /** For pictures of the same kind as the scene's. */
  format: HdrFormat;
  private readonly mirror: Mirror;
  private readonly occlusion: Occlusion;
  private readonly glow: Glow;
  private readonly finish: Finish;
  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.format = hdrFormat(renderer.getContext() as WebGL2RenderingContext);
    const screen = new Screen(renderer);
    this.mirror = new Mirror(renderer);
    this.occlusion = new Occlusion(renderer, screen);
    this.glow = new Glow(renderer, screen);
    this.finish = new Finish(renderer, screen);
    this.compile();
  }

  /** Builds, resizes or frees targets until they match. What matches already is left alone. */
  apply(g: Readonly<Graphics>, width: number, height: number): void {
    const samples = SAMPLES[g.smoothing];
    if (this.target && this.target.samples !== samples) {
      this.target.dispose();
      this.target = null;
    }
    this.target ??= new WebGLRenderTarget(width, height, { ...this.format(samples), samples, resolveDepthBuffer: false });
    fit(this.renderer, this.target, width, height);
    this.mirror.apply(g.reflections, width, height, this.format);
    this.occlusion.apply(g.occlusion, width, height);
    this.glow.apply(g.glow, width, height, this.format);
    this.finish.apply(g.smoothing === 'filter', g.film, width, height);
  }

  render(scene: Scene, camera: PerspectiveCamera): void {
    const target = this.target;
    if (!target) return;
    this.mirror.render(scene, camera);
    this.occlusion.render(scene, camera);
    this.renderer.setRenderTarget(target);
    // Only this picture is seen from where the openness was worked out.
    OCCLUSION.uOcclusionOn.value = OCCLUSION.uOcclusion.value ? 1 : 0;
    this.renderer.render(scene, camera);
    OCCLUSION.uOcclusionOn.value = 0;
    this.finish.render(target.texture, this.glow.render(target), this.glow.steps);
    this.renderer.setRenderTarget(null);
  }

  /** The graphics came back empty: the targets are gone and the programs have to be built again. */
  restore(): void {
    this.target = null;
    this.mirror.drop();
    this.occlusion.restore();
    this.glow.drop();
    this.finish.drop();
    this.format = hdrFormat(this.renderer.getContext() as WebGL2RenderingContext);
    this.compile();
  }

  private compile(): void {
    this.occlusion.compile();
    this.glow.compile();
    this.finish.compile();
  }
}
