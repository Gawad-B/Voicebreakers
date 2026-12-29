/**
 * How open each place of the picture is, worked out before the scene is drawn: the stand-ins at half size, then a few
 * looks around every pixel for what rises above its surface, then a blur that stays on one surface.
 */
import {
  Color, HalfFloatType, LinearFilter, NearestFilter, RedFormat, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget,
  type Mesh, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import type { Graphics } from '../../core/contracts';
import { STAND_INS } from '../occluders';
import { LAYER_OCCLUDERS, OCCLUSION } from '../shared';
import { passMaterial, type Screen } from './pass';
import { fit } from './targets';

const LOOKS: Readonly<Record<Graphics['occlusion'], number>> = { off: 0, low: 6, high: 12 };
/** How far in the world a thing still shuts out light, in metres. */
const REACH = 0.35;
/** The most of the picture's height a look may go, so that close views stay cheap and local. */
const WIDEST = 0.07;
/** The distance along the view where it begins to fade, and where it is gone. */
const FADE_FROM = 18;
const FADE_TO = 26;
/** What one look that sees a wall right beside it takes away, and the least that is ever left. */
const STRENGTH = 3.2;
const DARKEST = 0.4;

const SHARED = /* glsl */ `
uniform sampler2D tSolid;
uniform vec2 uSize;
/** From a texel to where its ray is one metre along the view: a scale and an offset. */
uniform vec4 uRay;

vec3 place(vec2 texel, float depth) { return vec3(texel * uRay.xy + uRay.zw, -1.0) * depth; }
`;

const LOOK = /* glsl */ `
${SHARED}
/** Texels that one metre covers at one metre from the camera. */
uniform float uPerMetre;
uniform int uLooks;

/** What the thing that far from here takes of the light on a surface here. */
float shutBy(vec2 way, vec3 from, vec3 up) {
  ivec2 to = ivec2(gl_FragCoord.xy + way);
  float there = texelFetch(tSolid, to, 0).w;
  vec3 v = place(vec2(to) + 0.5, there) - from;
  float d2 = dot(v, v) + 1e-5;
  // The margins keep flat and gently curved surfaces from shading themselves.
  float rise = dot(v, up) - 0.004 + 0.001 * from.z;
  // Distance 0 is the sky, which shuts out nothing.
  return there > 0.0 ? max(rise * inversesqrt(d2) - 0.08, 0.0) * max(1.0 - d2 * ${(1 / (REACH * REACH)).toFixed(4)}, 0.0) : 0.0;
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 here = texelFetch(tSolid, at, 0);
  float depth = here.w;
  if (depth <= 0.0 || depth >= ${FADE_TO.toFixed(1)}) {
    gl_FragColor = vec4(1.0);
    return;
  }
  vec3 from = place(gl_FragCoord.xy, depth);
  float radius = min(${REACH.toFixed(3)} * uPerMetre / depth, ${WIDEST.toFixed(3)} * uSize.y) / float(uLooks);
  // Turned and stepped differently in each pixel of a block of 4 by 4, which the blur brings together again.
  float turn = float((((at.x + at.y) & 3) << 2) | (at.x & 3)) * ${(Math.PI / 8).toFixed(6)};
  float step = float((at.y - at.x) & 3) * 0.25 + 0.125;
  vec2 way = vec2(cos(turn), sin(turn));
  float shut = 0.0;
  // Twelve looks a golden angle apart are two times six, twice that apart. Where the first six meet nothing, as on most
  // of the open floor, the others are spared.
  float apart = uLooks > 6 ? 2.0 : 1.0;
  vec2 on = uLooks > 6 ? vec2(0.087426, -0.996171) : vec2(-0.737369, 0.675490);
  for (int i = 0; i < 6; i++) {
    shut += shutBy(way * max((float(i) * apart + step) * radius, 1.0), from, here.xyz);
    way = vec2(on.x * way.x - on.y * way.y, on.y * way.x + on.x * way.y);
  }
  if (uLooks > 6 && shut > 0.0) {
    way = vec2(cos(turn + 2.399963), sin(turn + 2.399963));
    for (int i = 0; i < 6; i++) {
      shut += shutBy(way * max((float(i) * 2.0 + 1.0 + step) * radius, 1.0), from, here.xyz);
      way = vec2(on.x * way.x - on.y * way.y, on.y * way.x + on.x * way.y);
    }
  }
  float open_ = max(1.0 - ${STRENGTH.toFixed(3)} * shut / float(uLooks), ${DARKEST.toFixed(3)});
  gl_FragColor = vec4(mix(open_, 1.0, smoothstep(${FADE_FROM.toFixed(1)}, ${FADE_TO.toFixed(1)}, depth)));
}`;

/**
 * Five pixels in a row with half weight at the ends: exactly one turn of the pattern, centred. One linear read a third
 * past the near pixel of each side gives both of that side's, so the whole of it takes three reads.
 */
const BLUR = /* glsl */ `
${SHARED}
uniform sampler2D tOpen;
uniform ivec2 uWay;

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 here = texelFetch(tSolid, at, 0);
  vec3 from = place(gl_FragCoord.xy, here.w);
  float sum = texelFetch(tOpen, at, 0).r;
  float weight = 1.0;
  for (int side = -1; side <= 1; side += 2) {
    ivec2 to = at + uWay * side;
    float there = texelFetch(tSolid, to, 0).w;
    // On the same surface: close to the plane that goes through this place.
    float off = abs(dot(place(vec2(to) + 0.5, there) - from, here.xyz));
    float w = there > 0.0 ? 1.5 * max(1.0 - off / (0.03 + 0.008 * here.w), 0.0) : 0.0;
    sum += texture2D(tOpen, (gl_FragCoord.xy + vec2(uWay * side) * ${(4 / 3).toFixed(6)}) / uSize).r * w;
    weight += w;
  }
  gl_FragColor = vec4(sum / weight);
}`;

export class Occlusion {
  /** Normal and distance of what the stand-ins show, at half size. */
  private solid: WebGLRenderTarget | null = null;
  /** The looks, and the blur's first half. `open` ends up as the finished picture. */
  private open: WebGLRenderTarget | null = null;
  private across: WebGLRenderTarget | null = null;
  private looks = 0;
  /** The stand-ins that have their programs. Not counted: a place's stand-ins go and others come. */
  private built = new WeakSet<Mesh>();
  private readonly clear = new Color();
  private readonly size = { value: new Vector2(1, 1) };
  private readonly ray = { value: new Vector4(1, 1, 0, 0) };
  private readonly look = passMaterial(LOOK, {
    tSolid: { value: null }, uSize: this.size, uRay: this.ray, uPerMetre: { value: 1 }, uLooks: { value: 6 },
  });
  private readonly blur = passMaterial(BLUR, {
    tSolid: { value: null }, uSize: this.size, uRay: this.ray, tOpen: { value: null }, uWay: { value: new Vector2(1, 0) },
  });
  private readonly renderer: WebGLRenderer;
  private readonly screen: Screen;

  constructor(renderer: WebGLRenderer, screen: Screen) {
    this.renderer = renderer;
    this.screen = screen;
  }

  compile(): void {
    this.screen.compile(this.look);
    this.screen.compile(this.blur);
  }

  /** `width` and `height` are the scene's. Frees everything when it is switched off. */
  apply(quality: Graphics['occlusion'], width: number, height: number): void {
    this.looks = LOOKS[quality];
    OCCLUSION.uOcclusionTexel.value.set(1 / width, 1 / height);
    if (this.looks === 0) {
      this.solid?.dispose();
      this.open?.dispose();
      this.across?.dispose();
      this.drop();
      return;
    }
    const w = Math.max(1, Math.ceil(width / 2));
    const h = Math.max(1, Math.ceil(height / 2));
    this.solid ??= new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter });
    this.open ??= picture(w, h);
    this.across ??= picture(w, h);
    for (const target of [this.solid, this.open, this.across]) fit(this.renderer, target, w, h);
    this.size.value.set(w, h);
    OCCLUSION.uOcclusion.value = this.open.texture;
  }

  /** Forgets the pictures without freeing them: they went with the old graphics. */
  drop(): void {
    this.solid = this.open = this.across = null;
    OCCLUSION.uOcclusion.value = null;
  }

  /** The graphics came back empty: the stand-ins' programs are to be built again. */
  restore(): void {
    this.drop();
    this.built = new WeakSet();
  }

  render(scene: Scene, camera: PerspectiveCamera): void {
    const mask = camera.layers.mask;
    camera.layers.set(LAYER_OCCLUDERS);
    // Whatever the setting is, so that switching it on compiles nothing.
    for (const stand of STAND_INS) {
      if (this.built.has(stand)) continue;
      this.renderer.compile(stand, camera, scene);
      this.built.add(stand);
    }
    const { solid, open, across, renderer } = this;
    if (solid && open && across) this.drawSolid(scene, camera, solid);
    camera.layers.mask = mask;
    if (!solid || !open || !across) return;

    const e = camera.projectionMatrix.elements;
    const { x: w, y: h } = this.size.value;
    this.ray.value.set(2 / (w * e[0]!), 2 / (h * e[5]!), (e[8]! - 1) / e[0]!, (e[9]! - 1) / e[5]!);
    const look = this.look.uniforms;
    look['tSolid']!.value = solid.texture;
    look['uPerMetre']!.value = 0.5 * this.size.value.y * e[5]!;
    look['uLooks']!.value = this.looks;
    this.screen.draw(this.look, open);
    this.smooth(solid.texture, open, across, 1, 0);
    this.smooth(solid.texture, across, open, 0, 1);
    renderer.setRenderTarget(null);
  }

  private drawSolid(scene: Scene, camera: PerspectiveCamera, target: WebGLRenderTarget): void {
    const { renderer, clear } = this;
    const { background } = scene;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    // This pass must not be the one that draws the shadow map: its camera sees no caster.
    const shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    scene.background = null;
    // Distance 0 is "nothing here".
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setClearColor(clear, alpha);
    scene.background = background;
    renderer.shadowMap.needsUpdate = shadows;
  }

  private smooth(solid: Texture, from: WebGLRenderTarget, to: WebGLRenderTarget, x: number, y: number): void {
    const u = this.blur.uniforms;
    u['tSolid']!.value = solid;
    u['tOpen']!.value = from.texture;
    (u['uWay']!.value as Vector2).set(x, y);
    this.screen.draw(this.blur, to);
  }
}

function picture(width: number, height: number): WebGLRenderTarget {
  return new WebGLRenderTarget(width, height, {
    type: UnsignedByteType, format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false,
  });
}
