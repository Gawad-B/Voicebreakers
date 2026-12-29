/**
 * What the stage hands to every material. Each is one object that all materials share, so writing `value` reaches them all.
 * The stage writes them, the effects write `FLASH`; materials only read them. A texture that is null reads as black.
 */
import { Color, Matrix4, Vector2, Vector3, Vector4, type CubeTexture, type Texture } from 'three';
import { SUN_LIGHT } from './sun';

/** The picture mirrored in the floor (the plane y = 0). */
export const MIRROR = {
  /** sampler2D, with mipmaps: a smaller size is a blurrier reflection. Linear colour that may exceed 1. */
  uMirror: { value: null as Texture | null },
  /** mat4: world position to a place in that picture, still to be divided by w. */
  uMirrorMatrix: { value: new Matrix4() },
  /** float, 0 while reflections are off. Then mirror the surroundings instead. */
  uMirrorOn: { value: 0 },
  /** vec2: 1 over its size. */
  uMirrorTexel: { value: new Vector2(1, 1) },
};

/** The arena seen from its middle, as metal and wet stone mirror it. Belongs to the mood that is on. */
export const SURROUNDINGS = {
  /** samplerCube, blurrier in each smaller size. Look it up with a world direction. Linear colour that may exceed 1. */
  uSurroundings: { value: null as CubeTexture | null },
  /** float: the number of its smallest size, a fair ambient light. 0 while there is no picture: use the sky's light instead. */
  uSurroundingsLod: { value: 0 },
};

export const CONTACT_COUNT = 8;
/** vec4[8]: places near the floor that darken it, x, y, z and radius in metres. Radius 0 is unused. */
export const CONTACTS = {
  uContacts: { value: Array.from({ length: CONTACT_COUNT }, () => new Vector4(0, 0, 0, 0)) },
  /** vec4: the rectangle of ground that holds them all, least x and z, then most: no place outside it has to look. */
  uContactsWithin: { value: new Vector4(0, 0, 0, 0) },
};

export const CASTER_COUNT = 5;
/**
 * vec4[5]: what is in the shadow map, both fighters and the props outside their reach: x, y, z of the middle, and the
 * radius of a ball around it that holds everything it casts with. Filled from the front: radius 0 ends the list.
 */
export const CASTERS = {
  uCasters: { value: Array.from({ length: CASTER_COUNT }, () => new Vector4(0, 0, 0, 0)) },
  /**
   * vec4[5]: the same as the sun throws them onto the ground, with x along the light, squeezed until the ball's shadow is
   * a circle, and y across it. Then that circle's radius squared, and how far along the light the ball itself stands.
   */
  uCasterTracks: { value: Array.from({ length: CASTER_COUNT }, () => new Vector4(0, 0, 0, 0)) },
};

/** How wide the piece of ground is that the sun's shadow map shows, in metres. */
export const SHADOW_METRES = 14;

/** float: 1 while shadows on the ground get softer the farther they fall from their caster. */
export const SOFT_SHADOW = { uSoftShadow: { value: 1 } };

/** How much of the light all around reaches a place, worked out before the scene is drawn. */
export const OCCLUSION = {
  /** sampler2D: 1 in the open, less in creases and where things meet. */
  uOcclusion: { value: null as Texture | null },
  /** vec2: 1 over the size of the picture being drawn, so that gl_FragCoord finds its place in it. */
  uOcclusionTexel: { value: new Vector2(1, 1) },
  /** float: 0 while it is off, and in every pass that looks from elsewhere (mirror, surroundings, stand-ins). */
  uOcclusionOn: { value: 0 },
};

/** GLSL: for the light from all around only, never for the sun's, nor for what shines by itself. */
export const OCCLUSION_GLSL = /* glsl */ `
uniform sampler2D uOcclusion;
uniform vec2 uOcclusionTexel;
uniform float uOcclusionOn;
float openness() {
  return uOcclusionOn > 0.5 ? texture2D(uOcclusion, gl_FragCoord.xy * uOcclusionTexel).r : 1.0;
}
`;

/** Sunlight bunched by the moving water of the dusk court. The arena writes it, the settings switch it. */
export const CAUSTICS = {
  /** sampler2D, repeats: how much sunlight the water bunches here, 0.25 where it is as strong as without water. */
  uCaustic: { value: null as Texture | null },
  /** sampler2D: how high the water stands over the court, `PUDDLE_SPAN` metres wide around its middle. */
  uCausticWater: { value: null as Texture | null },
  /** vec4: how far its two layers have slid, xy and zw, in repeats. */
  uCausticDrift: { value: new Vector4() },
  /** float: strength, 0 in moods without water. */
  uCausticStrength: { value: 0 },
  /** float: 1 while the setting is on. */
  uCausticOn: { value: 1 },
};

/** float: 1 while light scatters inside skin, hair and thin cloth. */
export const SCATTERING = { uScattering: { value: 1 } };

/** A light for the moment of a blow or a blast, one at a time. Black while there is none. */
export const FLASH = {
  /** vec3: where it is. */
  uFlashPlace: { value: new Vector3() },
  /** vec3: twice the linear light it gives a surface that faces it from a metre away. */
  uFlashColor: { value: new Color(0, 0, 0) },
};

/** GLSL: the flash's light on a surface in world space, still to be multiplied by the surface's own colour. */
export const FLASH_GLSL = /* glsl */ `
uniform vec3 uFlashPlace;
uniform vec3 uFlashColor;
vec3 flashLight(vec3 at, vec3 normal) {
  vec3 to = uFlashPlace - at;
  float d2 = dot(to, to);
  return uFlashColor * max(0.0, dot(normal, to)) / ((1.0 + d2) * sqrt(d2 + 0.01));
}
`;

/** The light from all above and below on the clock tower at dusk, which the ultimates' moods keep. */
export const DUSK_AIR = { skyColor: 0x8c86d8, groundColor: 0x5a3a4e };

/**
 * The light of the place that is fought in, which is what the mood `dusk` stands for: the sun's colour and strength, and
 * the light from all above and below. The arena writes it, the stage's sun reads it.
 */
export const PLACE_LIGHT = { ...SUN_LIGHT.dusk, ...DUSK_AIR };

/** float: 1 with detailed materials, 0 with plain ones. A uniform, so changing it compiles nothing. */
export const DETAIL = { uDetail: { value: 1 } };

/** Everything is on layer 0. What sits on this one instead is left out of the mirrored picture. */
export const LAYER_NOT_MIRRORED = 1;
/** Only the pass that looks for creases sees this one: the plain stand-ins that `occluder` makes. */
export const LAYER_OCCLUDERS = 2;
