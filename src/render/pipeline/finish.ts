import { UnsignedByteType, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { passMaterial, type Screen } from './pass';
import { fit } from './targets';

/** How much of the glow is added to the scene. The film curve bends what is added to a bright place, so it takes a lot to show. */
const GLOW_STRENGTH = 4;
/** Linear light below this is left as it is. Above it the curve bends towards 1 and never reaches it. */
const SHOULDER = 0.7;
/**
 * The film curve: Stephen Hill's fit of ACES (MIT licence), with its two colour matrices as three.js carries it, given
 * here column by column. Exposure and lifted toe are set so that skin and middle tones stay as bright as without it.
 */
const ACES_IN = [[0.59719, 0.07600, 0.02840], [0.35458, 0.90834, 0.13383], [0.04823, 0.01566, 0.83777]] as const;
const ACES_OUT = [[1.60475, -0.10208, -0.00327], [-0.53108, 1.10813, -0.07276], [-0.07367, -0.00605, 1.07602]] as const;
const RRT = { a: 0.0245786, b: 0.000090537, c: 0.983729, d: 0.4329510, e: 0.238081 };
const EXPOSURE = 1.32;
/** Light added before the curve to all but the darkest, which would otherwise turn black, and how soon it is all there. */
const TOE = 0.026;
const TOE_WIDTH = 0.01;
const CONTRAST = 1.04;
const SATURATION = 1.08;
/** Multiplied into dark and into light colours: cooler shadows, warmer lights. */
const SHADOW_TINT = 'vec3(0.98, 0.995, 1.03)';
const LIGHT_TINT = 'vec3(1.015, 1.0, 0.98)';
/** How much the corners are darkened. */
const VIGNETTE = 0.15;

type Rgb = readonly [number, number, number];

const apply = (m: readonly Rgb[], [r, g, b]: Rgb): Rgb =>
  [m[0]![0] * r + m[1]![0] * g + m[2]![0] * b, m[0]![1] * r + m[1]![1] * g + m[2]![1] * b, m[0]![2] * r + m[1]![2] * g + m[2]![2] * b];

/** The film curve as the shader works it out, linear light in and out, for the tests to hold it to its numbers. */
export function filmCurve(light: Rgb): Rgb {
  const fitted = apply(ACES_IN, light).map((m) => {
    const v = EXPOSURE * m + (TOE * m) / (m + TOE_WIDTH);
    return (v * (v + RRT.a) - RRT.b) / (v * (RRT.c * v + RRT.d) + RRT.e);
  });
  return apply(ACES_OUT, fitted as unknown as Rgb).map((c) => Math.min(1, Math.max(0, c))) as unknown as Rgb;
}

const mat3 = (m: readonly Rgb[]): string => `mat3(${m.flat().map((x) => x.toFixed(5)).join(', ')})`;

const FINISH = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tGlow;
uniform float uGlow;
uniform float uFilm;
varying vec2 vUv;

vec3 shoulder(vec3 c) {
  vec3 over = max(c - ${SHOULDER.toFixed(3)}, 0.0);
  return min(c, ${SHOULDER.toFixed(3)}) + ${(1 - SHOULDER).toFixed(3)} * (1.0 - exp(-over / ${(1 - SHOULDER).toFixed(3)}));
}

vec3 film(vec3 c) {
  vec3 m = ${mat3(ACES_IN)} * c;
  vec3 v = ${EXPOSURE.toFixed(3)} * m + ${TOE.toFixed(4)} * m / (m + ${TOE_WIDTH.toFixed(4)});
  vec3 a = v * (v + ${RRT.a}) - ${RRT.b.toFixed(9)};
  vec3 b = v * (${RRT.c} * v + ${RRT.d.toFixed(7)}) + ${RRT.e};
  return clamp(${mat3(ACES_OUT)} * (a / b), 0.0, 1.0);
}

void main() {
  vec3 light = texture2D(tScene, vUv).rgb;
  if (uGlow > 0.0) light += texture2D(tGlow, vUv).rgb * uGlow;
  vec3 col = sRGBTransferOETF(vec4(uFilm > 0.5 ? film(light) : shoulder(light), 1.0)).rgb;

  // The film curve has a contrast of its own.
  if (uFilm < 0.5) col = (col - 0.5) * ${CONTRAST.toFixed(3)} + 0.5;
  float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(grey), col, ${SATURATION.toFixed(3)});
  col *= mix(${SHADOW_TINT}, ${LIGHT_TINT}, smoothstep(0.15, 0.85, grey));
  col *= 1.0 - ${VIGNETTE.toFixed(3)} * smoothstep(0.35, 1.0, length(vUv - 0.5) * 1.4142);

  // Half a step of noise either way hides the bands of smooth gradients.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(col + (noise - 0.5) / 255.0, 1.0);
}`;

/** Turns the linear HDR scene into the picture on the canvas, with a smoothing filter after it if asked. */
export class Finish {
  private filtered: WebGLRenderTarget | null = null;
  private readonly grade = passMaterial(FINISH, {
    tScene: { value: null }, tGlow: { value: null }, uGlow: { value: 0 }, uFilm: { value: 1 },
  });
  private readonly fxaa = passMaterial(FXAAShader.fragmentShader, { tDiffuse: { value: null }, resolution: { value: new Vector2() } });
  private readonly renderer: WebGLRenderer;
  private readonly screen: Screen;

  constructor(renderer: WebGLRenderer, screen: Screen) {
    this.renderer = renderer;
    this.screen = screen;
  }

  compile(): void {
    this.screen.compile(this.grade);
    this.screen.compile(this.fxaa);
  }

  /** `width` and `height` are the scene's: the filter works on the picture before it is stretched. */
  apply(filter: boolean, film: boolean, width: number, height: number): void {
    this.grade.uniforms['uFilm']!.value = film ? 1 : 0;
    if (!filter) {
      this.filtered?.dispose();
      this.filtered = null;
      return;
    }
    this.filtered ??= new WebGLRenderTarget(width, height, { type: UnsignedByteType, depthBuffer: false });
    fit(this.renderer, this.filtered, width, height);
  }

  drop(): void {
    this.filtered = null;
  }

  render(scene: Texture, glow: Texture | null, steps: number): void {
    const u = this.grade.uniforms;
    u['tScene']!.value = scene;
    u['tGlow']!.value = glow;
    u['uGlow']!.value = glow ? GLOW_STRENGTH / steps : 0;
    const filtered = this.filtered;
    this.screen.draw(this.grade, filtered);
    if (!filtered) return;
    this.fxaa.uniforms['tDiffuse']!.value = filtered.texture;
    (this.fxaa.uniforms['resolution']!.value as Vector2).set(1 / filtered.width, 1 / filtered.height);
    this.screen.draw(this.fxaa, null);
  }
}
