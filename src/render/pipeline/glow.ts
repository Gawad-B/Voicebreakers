import { Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import type { Graphics } from '../../core/contracts';
import { passMaterial, type Screen } from './pass';
import { fit, type HdrFormat } from './targets';

/**
 * What glows, by the brightest channel in linear light. Lamps, lit windows and lanterns lie between 1.4 and 3.4; skin,
 * white cloth and the floor in the sun stay below 1, and the boiler hall's hot copper between 1 and 1.6. So the glow
 * begins above the first, rises slowly through the copper and then as the light does.
 */
const FROM = 1.35;
const SLOW = 0.25;
/** Brighter than this counts as this: the sun and a spark on steel shall not blind. */
const MOST = 2.9;
/** Blue counts for less, as it does to the eye: midnight's long lines would drown its floor in haze. */
const BLUE = 0.72;
/**
 * And white counts for less than colour. The effects of a blow are painted as bright as a lamp and are many times its
 * size: their white hearts would lay a pale veil over the fighters.
 */
const WHITE = 0.25;
/** Each picture counts this much more than the one twice as fine: a halo about a lamp, and lines that stay lines. */
const WIDER = 1.3;

/** The first picture's share of the scene's size, and how many halvings follow. */
const CHAINS: Record<Graphics['glow'], { share: number; steps: number }> = {
  off: { share: 0, steps: 0 },
  low: { share: 0.25, steps: 3 },
  high: { share: 0.5, steps: 6 },
};

const DOWN = /* glsl */ `
uniform sampler2D tSource;
uniform vec2 uTexel;
uniform float uFirst;
varying vec2 vUv;

vec3 bright(vec3 c) {
  float peak = max(c.r, max(c.g, c.b * ${BLUE.toFixed(3)}));
  float over = clamp(peak - ${FROM.toFixed(3)}, 0.0, ${(MOST - FROM).toFixed(3)});
  float white = min(c.r, min(c.g, c.b)) / max(peak, 1e-4);
  return c * (over * over / (over + ${SLOW.toFixed(3)}) / max(peak, 1e-4) * mix(1.0, ${WHITE.toFixed(3)}, min(white, 1.0)));
}

/** Bright taps count for less, so that a single sparkling pixel does not flicker as a blob of glow. */
float steady(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }

void main() {
  vec3 a = texture2D(tSource, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  vec3 b = texture2D(tSource, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  vec3 c = texture2D(tSource, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  vec3 d = texture2D(tSource, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  if (uFirst > 0.5) {
    a = bright(a); b = bright(b); c = bright(c); d = bright(d);
    vec4 w = vec4(steady(a), steady(b), steady(c), steady(d));
    gl_FragColor = vec4((a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.0)), 1.0);
  } else {
    gl_FragColor = vec4((a + b + c + d) * 0.25, 1.0);
  }
}`;

const UP = /* glsl */ `
uniform sampler2D tSource;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 sum = texture2D(tSource, vUv + uTexel * vec2(-0.5, -0.5)).rgb
    + texture2D(tSource, vUv + uTexel * vec2(0.5, -0.5)).rgb
    + texture2D(tSource, vUv + uTexel * vec2(-0.5, 0.5)).rgb
    + texture2D(tSource, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  gl_FragColor = vec4(sum * ${(WIDER / 4).toFixed(4)}, 1.0);
}`;

/** The bright parts of the scene, blurred through ever smaller pictures and summed back up. */
export class Glow {
  private readonly levels: WebGLRenderTarget[] = [];
  private readonly down = passMaterial(DOWN, { tSource: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } });
  private readonly up = passMaterial(UP, { tSource: { value: null }, uTexel: { value: new Vector2() } }, true);
  private readonly renderer: WebGLRenderer;
  private readonly screen: Screen;

  constructor(renderer: WebGLRenderer, screen: Screen) {
    this.renderer = renderer;
    this.screen = screen;
  }

  compile(): void {
    this.screen.compile(this.down);
    this.screen.compile(this.up);
  }

  /** `width` and `height` are the scene's. */
  apply(quality: Graphics['glow'], width: number, height: number, format: HdrFormat): void {
    const { share, steps } = CHAINS[quality];
    while (this.levels.length > steps) this.levels.pop()!.dispose();
    let w = width * share;
    let h = height * share;
    for (let i = 0; i < steps; i++, w /= 2, h /= 2) {
      const level = (this.levels[i] ??= new WebGLRenderTarget(1, 1, { ...format(0), depthBuffer: false }));
      fit(this.renderer, level, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    }
  }

  drop(): void {
    this.levels.length = 0;
  }

  /** How many times over the light is in the result, 0 while glow is off. */
  get steps(): number {
    return (WIDER ** this.levels.length - 1) / (WIDER - 1);
  }

  render(scene: WebGLRenderTarget): Texture | null {
    const levels = this.levels;
    if (levels.length === 0) return null;
    let source = scene;
    for (let i = 0; i < levels.length; i++) {
      this.down.uniforms['uFirst']!.value = i === 0 ? 1 : 0;
      this.pass(this.down, source, levels[i]!);
      source = levels[i]!;
    }
    for (let i = levels.length - 1; i > 0; i--) this.pass(this.up, levels[i]!, levels[i - 1]!);
    return levels[0]!.texture;
  }

  private pass(material: ReturnType<typeof passMaterial>, source: WebGLRenderTarget, target: WebGLRenderTarget): void {
    material.uniforms['tSource']!.value = source.texture;
    (material.uniforms['uTexel']!.value as Vector2).set(1 / source.width, 1 / source.height);
    this.screen.draw(material, target);
  }
}
