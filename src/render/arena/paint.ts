import { AdditiveBlending, Color, FrontSide, ShaderMaterial, type IUniform, type Side } from 'three';
import { FLASH, FLASH_GLSL, SURROUNDINGS } from '../shared';
import { SUN_DIR } from '../sun';
import { cuttable, nearClear, REVEAL_PARS, wallClear, type Reveal } from './reveal';

export interface PaintOptions {
  reveal: Reveal;
  uniforms?: Record<string, IUniform>;
  vertexColors?: boolean;
  side?: Side;
  additive?: boolean;
  /** Drops fragments close to a camera that stands behind the wall, so scenery never hides a fighter. */
  nearClear?: boolean;
  /**
   * Mirrors the surroundings on top of the colour. The fragment snippet sets `gloss` (reflectance seen
   * straight on, black is matt) and may set `rough` (0 polished to 1).
   */
  metal?: boolean;
  /** Stands near the court, so the flash of a blow lights it. */
  flash?: boolean;
  /** The ring wall's own version of `nearClear`. */
  isWall?: boolean;
  /** GLSL world position the ring wall's version is asked about: a thing that goes or stays as a whole gives its own. */
  wallAt?: string;
  /** GLSL distance the mood circle is compared with. */
  metric?: string;
  vertexPars?: string;
  /** Runs after `wp` (world position) and `ph` (per-instance phase) are set. */
  vertex?: string;
  fragmentPars?: string;
  /** Starts with `col` as the vertex colour times the tint and `alpha` as 1. */
  fragment?: string;
}

const SUN = `vec3(${SUN_DIR.x}, ${SUN_DIR.y}, ${SUN_DIR.z})`;

/**
 * GLSL: the photograph of the surroundings as a surface mirrors it along `way`, for shaders that have its two uniforms.
 * Never sharper than one pixel can show: on something small, far or strongly bent the next pixel looks at quite another
 * place in it, and would sparkle with every move of the camera.
 */
export const PHOTOGRAPH_GLSL = /* glsl */ `
vec3 photograph(vec3 way, float lod) {
  vec3 right = dFdx(way);
  vec3 up = dFdy(way);
  // Its smallest size is one texel, so it is 2 to the uSurroundingsLod wide and shows two units of the way across.
  float covered = 0.5 * log2(max(max(dot(right, right), dot(up, up)), 1e-8)) + uSurroundingsLod - 1.0;
  return textureLod(uSurroundings, way, max(lod, covered)).rgb;
}
`;

const METAL_PARS = /* glsl */ `
uniform samplerCube uSurroundings;
uniform float uSurroundingsLod;
${PHOTOGRAPH_GLSL}`;

/** Polished metal shows its surroundings and a glint of the sun; rough metal a blurred picture and a wide sheen. */
const METAL = /* glsl */ `
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 ray = normalize(vWorld - cameraPosition);
  vec3 back = reflect(ray, n);
  vec3 bounce = gloss + (1.0 - gloss) * pow(1.0 - max(-dot(ray, n), 0.0), 5.0) * step(0.001, gloss.r) * (1.0 - rough);
  if (uSurroundingsLod > 0.0) col += bounce * photograph(back, rough * uSurroundingsLod);
  col += bounce * vec3(1.0, 0.62, 0.3) * pow(max(dot(back, ${SUN}), 0.0), mix(400.0, 6.0, sqrt(rough))) * (1.0 - rough) * 4.0;`;

/** The flash lights the surface's own colour, and finds a highlight on metal. */
const flash = (metal: boolean): string => /* glsl */ `
  if (uFlashColor.r + uFlashColor.g + uFlashColor.b > 0.0) {
    vec3 lit = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
    col += vColor * uTint * flashLight(vWorld, lit);
    ${metal ? 'col += bounce * uFlashColor * pow(max(dot(back, normalize(uFlashPlace - vWorld)), 0.0), mix(80.0, 6.0, rough)) * 0.6;' : ''}
  }`;

/** Unlit hand-painted material: flat colour plus whatever the snippets draw on top. */
export function paintMaterial(o: PaintOptions): ShaderMaterial {
  return new ShaderMaterial({
    defines: cuttable(o.nearClear === true || o.isWall === true),
    uniforms: { uTint: { value: new Color(0xffffff) }, ...o.uniforms, ...o.reveal, ...(o.metal ? SURROUNDINGS : {}), ...(o.flash ? FLASH : {}) },
    vertexColors: o.vertexColors ?? false,
    side: o.side ?? FrontSide,
    transparent: o.additive ?? false,
    depthWrite: !o.additive,
    ...(o.additive ? { blending: AdditiveBlending } : {}),
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vPh;
      ${o.vertexPars ?? ''}
      void main() {
        mat4 local = mat4(1.0);
        #ifdef USE_INSTANCING
          local = instanceMatrix;
        #endif
        mat4 toWorld = modelMatrix * local;
        float ph = local[3].x * 1.7 + local[3].z * 2.3;
        vec4 wp = toWorld * vec4(position, 1.0);
        vNormalW = mat3(toWorld) * normal;
        vUv = uv;
        vPh = ph;
        #ifdef USE_COLOR
          vColor = color;
        #else
          vColor = vec3(1.0);
        #endif
        ${o.vertex ?? ''}
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vPh;
      ${REVEAL_PARS}
      ${o.metal ? METAL_PARS : ''}
      ${o.flash ? FLASH_GLSL : ''}
      float hash21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float celSun() { return step(0.15, dot(normalize(vNormalW), ${SUN})); }
      ${o.fragmentPars ?? ''}
      void main() {
        float edge = 0.0;
        #if CUT
          if (uEdgeW > 0.0) edge = revealEdge(${o.metric ?? 'length(vWorld.xz)'});
        #endif
        ${o.nearClear ? nearClear('vWorld') : ''}
        ${o.isWall ? wallClear(o.wallAt ?? 'vWorld') : ''}
        vec3 col = vColor * uTint;
        float alpha = 1.0;
        ${o.metal ? 'vec3 gloss = vec3(0.0); float rough = 0.4;' : ''}
        ${o.fragment ?? ''}
        ${o.metal ? METAL : ''}
        ${o.flash ? flash(o.metal ?? false) : ''}
        gl_FragColor = vec4(mix(col, uEdgeColor, edge), alpha);
        #include <colorspace_fragment>
      }`,
  });
}
