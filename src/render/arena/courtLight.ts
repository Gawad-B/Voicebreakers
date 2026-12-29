/** GLSL for the surfaces the sun lights: the floor of every mood and the dusk wall. */
import { UniformsLib, UniformsUtils, type IUniform } from 'three';
import {
  CASTERS, CASTER_COUNT, CAUSTICS, CONTACTS, CONTACT_COUNT, DETAIL, FLASH, FLASH_GLSL, OCCLUSION, OCCLUSION_GLSL,
  SHADOW_METRES, SOFT_SHADOW, SURROUNDINGS,
} from '../shared';
import { SUN_DIR } from '../sun';
import { CAUSTICS_GLSL } from './caustics';
import { BANNER, BANNER_RADIUS, LAMP_HEIGHT, POSTS, POST_RADIUS, WALL_HEIGHT } from './layout';

/** The stage's own light uniforms, plus what it shares with every material. */
export function courtUniforms(): Record<string, IUniform> {
  return {
    ...UniformsUtils.merge([UniformsLib.lights]), ...SURROUNDINGS, ...CONTACTS, ...DETAIL, ...FLASH,
    ...CASTERS, ...SOFT_SHADOW, ...OCCLUSION, ...CAUSTICS,
  };
}

/** GLSL. Light from all above: the photograph's smallest size, or the sky's light while there is none. */
const SKY_LIGHT = /* glsl */ `
vec3 skyLight(vec3 n) {
  if (uSurroundingsLod > 0.0) return textureLod(uSurroundings, n, uSurroundingsLod).rgb;
  #if NUM_HEMI_LIGHTS > 0
    return mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * n.y) * RECIPROCAL_PI;
  #else
    return vec3(0.0);
  #endif
}
`;

export const COURT_VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vWorld;
varying vec3 vNormalW;
#ifdef FLOOR
  #if NUM_HEMI_LIGHTS > 0
    struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
    uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
  #endif
  uniform samplerCube uSurroundings;
  uniform float uSurroundingsLod;
  flat varying vec3 vSky;
  flat varying vec3 vSkyX;
  flat varying vec3 vSkyZ;
  ${SKY_LIGHT}
#endif
void main() {
  vec3 transformedNormal = normalMatrix * normal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  vWorld = worldPosition.xyz;
  vNormalW = mat3(modelMatrix) * normal;
  #ifdef FLOOR
    vSky = skyLight(vec3(0.0, 1.0, 0.0));
    vSkyX = (skyLight(vec3(0.3, 0.954, 0.0)) - skyLight(vec3(-0.3, 0.954, 0.0))) / 0.6;
    vSkyZ = (skyLight(vec3(0.0, 0.954, 0.3)) - skyLight(vec3(0.0, 0.954, -0.3))) / 0.6;
  #endif
  gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
}`;

const f = (n: number): string => n.toFixed(4);
const LEVEL = Math.hypot(SUN_DIR.x, SUN_DIR.z);

/*
 * What follows is written out look by look, not as loops: a loop has the chip fetch each uniform by its number and work
 * each angle out anew, for every pixel of the floor.
 */

/** Looks into the shadow map at some of 16 places spread over a disc, each a golden angle on from the last. */
const disc = (from: number, to: number): string => Array.from({ length: to - from }, (_, k) => {
  const i = from + k;
  const out = Math.sqrt((i + 0.5) / 16);
  const [x, y] = [Math.cos(i * 2.399963) * out, Math.sin(i * 2.399963) * out];
  return `texture(directionalShadowMap[0], vec3(at.xy + across * ${f(x)} + down * ${f(y)}, at.z))`;
}).join('\n        + ');

const casterLook = (i: number): string =>
  `{ vec2 off = at - uCasterTracks[${i}].xy; if (dot(off, off) < uCasterTracks[${i}].z) along = min(along, uCasterTracks[${i}].w - from); }`;
/** Filled from the front, and more than the two fighters are rare. */
const CASTER_LOOKS = `${casterLook(0)}
  ${casterLook(1)}
  if (uCasterTracks[2].z > 0.0) {
    ${Array.from({ length: CASTER_COUNT - 2 }, (_, i) => casterLook(i + 2)).join('\n    ')}
  }`;

const contactLook = (i: number): string => `light *= contactDark(p, uContacts[${i}], dark);`;

export const COURT_PARS = /* glsl */ `
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform samplerCube uSurroundings;
uniform float uSurroundingsLod;
uniform vec4 uContacts[${CONTACT_COUNT}];
uniform vec4 uContactsWithin;
uniform float uDetail;
uniform vec4 uCasterTracks[${CASTER_COUNT}];
uniform float uSoftShadow;
varying vec3 vWorld;
varying vec3 vNormalW;

const vec3 SUN = vec3(${f(SUN_DIR.x)}, ${f(SUN_DIR.y)}, ${f(SUN_DIR.z)});

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

${OCCLUSION_GLSL}
${CAUSTICS_GLSL}
/**
 * How far up the ray to the sun the nearest thing in the shadow map stands, or -1 where the ray passes all of them
 * by: most of the floor, which needs no look into the map at all.
 */
float casterAlong(vec3 p) {
  float level = dot(p.xz, SUN.xz) * ${f(1 / LEVEL)};
  // Measured to where the ray passes the upright through a ball's middle: a fighter's feet are near, the head far.
  float from = level * ${f(1 / LEVEL)};
  vec2 at = vec2(level * SUN.y - p.y * ${f(LEVEL)}, (p.x * SUN.z - p.z * SUN.x) * ${f(1 / LEVEL)});
  float along = 1e4;
  ${CASTER_LOOKS}
  return along < 1e4 ? max(along, 0.0) : -1.0;
}

#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  #ifdef SHADOWMAP_TYPE_PCF
    /** The shadow's edge, spread wider the farther the shadow has fallen: 1.5 cm at the feet, 25 cm at most on the ground. */
    float softShadow(float along) {
      vec4 coord = vDirectionalShadowCoord[0];
      vec3 at = coord.xyz / coord.w;
      at.z += directionalLightShadows[0].shadowBias;
      if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0) return 1.0;
      // Half the edge, as a share of the map, which shows ${f(SHADOW_METRES)} m.
      float radius = min(0.015 + 0.03 * along, 0.135) * ${f(0.5 / SHADOW_METRES)};
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * PI2;
      vec2 across = vec2(cos(turn), sin(turn)) * radius;
      vec2 down = vec2(-across.y, across.x);
      // Looks spread over a disc, the outer ones first: where they agree, this is no edge and they are enough.
      float light = texture(directionalShadowMap[0], at)
        + ${disc(11, 16)};
      if (light < 0.001) return 0.0;
      if (light > 5.999) return 1.0;
      light += ${disc(0, 11)};
      return light / 17.0;
    }
  #endif
#endif

/** The sun as it arrives, before the angle: what the shadow map lets through. */
vec3 sunLight() {
  #if NUM_DIR_LIGHTS > 0
    float shadow = 1.0;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      float along = casterAlong(vWorld);
      if (along >= 0.0) {
        DirectionalLightShadow light = directionalLightShadows[0];
        #ifdef SHADOWMAP_TYPE_PCF
          if (uSoftShadow > 0.5) shadow = softShadow(along);
          else
        #endif
            shadow = getShadow(directionalShadowMap[0], light.shadowMapSize, light.shadowIntensity, light.shadowBias, light.shadowRadius, vDirectionalShadowCoord[0]);
      }
    #endif
    return directionalLights[0].color * shadow * RECIPROCAL_PI;
  #else
    return vec3(0.0);
  #endif
}

/** Share of the light all around that reaches here, to multiply it with: what is lost is warm, so creases go violet like the shade. */
vec3 allAround() {
  // Its powers 1.2, 1.45 and 0.75, to a sixth of a percent, from 0.4 up: the creases go no darker.
  float shut = openness() - 1.0;
  return 1.0 + shut * (vec3(1.2075, 1.4631, 0.7395) + shut * vec3(0.1571, 0.3918, -0.1441));
}

${SKY_LIGHT}
/** Sharp glint of the sun. */
float sunGlint(vec3 n, vec3 view, float rough) {
  float a = max(rough, 0.09);
  a *= a;
  vec3 h = normalize(view + SUN);
  float nh = max(dot(n, h), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0;
  float ndl = max(dot(n, SUN), 0.0);
  return min(a * a / (d * d) * ndl * 0.25 / max(dot(n, view), 0.2), 14.0);
}

${FLASH_GLSL}
/**
 * The flash mirrored in a surface, stretched toward the viewer like every reflection here: its
 * height in the reflected ray counts for less than its bearing.
 */
vec3 flashGlint(vec3 at, vec3 ray, float rough) {
  vec3 to = uFlashPlace - at;
  float d2 = dot(to, to);
  vec3 l = to / sqrt(d2);
  vec2 side = normalize(l.xz + 1e-5) - normalize(ray.xz + 1e-5);
  float wide = 0.012 + rough * rough * 0.5;
  float miss = dot(side, side) / wide + (l.y - ray.y) * (l.y - ray.y) / (wide * 6.0);
  return uFlashColor * exp(-miss) / (1.0 + d2 * 0.08);
}

float contactDark(vec3 p, vec4 c, float dark) {
  vec2 off = p.xz - c.xz;
  float d2 = dot(off, off);
  // An unused place has no radius and is never near.
  if (d2 >= c.w * c.w) return 1.0;
  float near = 1.0 - smoothstep(c.w * 0.15, c.w, sqrt(d2));
  return 1.0 - dark * near * (1.0 - clamp((c.y - p.y) / c.w, 0.0, 1.0));
}

/** How much the fighters standing or flying near darken this place. */
float contactShade(vec3 p) {
  if (p.x < uContactsWithin.x || p.z < uContactsWithin.y || p.x > uContactsWithin.z || p.z > uContactsWithin.w) return 1.0;
  float light = 1.0;
  // Where the creases are worked out too, the painted dark steps back, or the two together go black.
  float dark = uOcclusionOn > 0.5 ? 0.38 : 0.6;
  ${Array.from({ length: CONTACT_COUNT }, (_, i) => contactLook(i)).join('\n  ')}
  return light;
}

/** Sun left after the wall, the posts and the banners, none of which move: follow the ray to the sun to where it leaves the court. */
float longShadow(vec3 p) {
  const vec2 s = vec2(${f(SUN_DIR.x)}, ${f(SUN_DIR.z)}) / ${f(LEVEL)};
  const float climb = ${f(SUN_DIR.y / LEVEL)};
  const float spacing = ${f((Math.PI * 2) / POSTS)};
  float along = dot(p.xz, s);
  float t = sqrt(max(along * along - dot(p.xz, p.xz) + ${f(BANNER_RADIUS ** 2)}, 0.0)) - along;
  float h = p.y + climb * t;
  if (h > 4.0) return 1.0;
  float soft = 0.025 + t * 0.014;
  float light = smoothstep(${f(WALL_HEIGHT)} - soft, ${f(WALL_HEIGHT)} + soft, h);
  vec2 hit = p.xz + s * t;
  float angle = atan(hit.x, hit.y);
  // The banner hangs midway between two posts, with a forked hem.
  float mid = (mod(angle, spacing) - spacing * 0.5) * ${f(BANNER_RADIUS)};
  float hem = ${f(BANNER.bottom)} + 0.22 - abs(mid) * 0.18;
  float cloth = (1.0 - smoothstep(${f(BANNER.width / 2)} - soft, ${f(BANNER.width / 2)} + soft, abs(mid)))
    * smoothstep(hem - soft, hem + soft, h) * (1.0 - smoothstep(${f(BANNER.top)} - soft, ${f(BANNER.top)} + soft, h));
  light *= 1.0 - 0.9 * cloth;
  float a = floor(angle / spacing + 0.5) * spacing;
  vec2 post = vec2(sin(a), cos(a)) * ${f(POST_RADIUS)} - p.xz;
  float reach = dot(post, s);
  float up = p.y + climb * reach;
  float thick = up < 1.22 ? 0.27 : up < ${f(LAMP_HEIGHT - 0.25)} ? 0.11 : up < 3.3 ? 0.3 : 0.0;
  if (reach > 0.0 && thick > 0.0) {
    float blur = 0.02 + reach * 0.012;
    light *= 1.0 - smoothstep(-blur, blur, thick - abs(post.x * s.y - post.y * s.x));
  }
  return light;
}

/** The pool of the nearest lamp. They stand evenly, so folding the angle finds it. */
vec3 lampLight(vec3 p, vec3 n) {
  const float spacing = ${f((Math.PI * 2) / POSTS)};
  float a = floor(atan(p.x, p.z) / spacing + 0.5) * spacing;
  vec3 to = vec3(sin(a) * ${f(POST_RADIUS - 0.35)}, ${f(LAMP_HEIGHT)}, cos(a) * ${f(POST_RADIUS - 0.35)}) - p;
  float d2 = dot(to, to);
  float near = 1.0 - smoothstep(12.0, 34.0, d2);
  return vec3(1.0, 0.5, 0.16) * (near * (0.35 + 0.65 * max(dot(n, to) / sqrt(d2), 0.0)) * 9.0 / (2.0 + d2));
}
`;
