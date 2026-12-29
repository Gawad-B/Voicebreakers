/** Sunlight bunched by the water of the dusk court: one small picture made while loading, and the GLSL that reads it. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, type Vector4 } from 'three';
import { SUN_DIR } from '../sun';
import { PUDDLE_SPAN, WATER_FROM, WATER_TO } from './water';

export const CAUSTIC_SIZE = 256;
/** Rays along one side of the picture. */
const RAYS = 512;
/** How far a slope of the water sends a ray over the ground, in repeats: enough for the lines to meet. */
const BEND = 0.07;
/** Waves of the surface: whole numbers of them across and down, so that it repeats, and where each begins. */
const WAVES = [[3, 1, 0.3], [-2, 3, 2.1], [1, -4, 4.4], [4, 3, 1.2], [-5, -2, 5.5], [-1, -3, 3.2]] as const;
/** The mean of the darker of two layers, as a share of the picture's mean. */
export const DARKER_MEAN = 0.6;

/** Where the rays through a wavy surface land, averaging a quarter of full. */
export function causticPicture(): Uint8Array {
  const n = CAUSTIC_SIZE;
  const wave = Float32Array.from({ length: RAYS }, (_, i) => Math.sin((i / RAYS) * Math.PI * 2));
  const landed = new Float32Array(n * n);
  const slopes = WAVES.map(([kx, ky, start]) => ({
    kx, ky,
    // The slope of a sine is a cosine: a quarter turn further on.
    shift: Math.round((start / (Math.PI * 2)) * RAYS) + RAYS / 4,
    ax: (kx / (kx * kx + ky * ky)) * BEND,
    ay: (ky / (kx * kx + ky * ky)) * BEND,
  }));
  for (let j = 0; j < RAYS; j++) {
    for (let i = 0; i < RAYS; i++) {
      let x = i / RAYS;
      let y = j / RAYS;
      for (let w = 0; w < slopes.length; w++) {
        const s = slopes[w]!;
        const slope = wave[(s.kx * i + s.ky * j + s.shift) & (RAYS - 1)]!;
        x += s.ax * slope;
        y += s.ay * slope;
      }
      x *= n;
      y *= n;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const tx = x - ix;
      const ty = y - iy;
      const left = ix & (n - 1);
      const right = (ix + 1) & (n - 1);
      const low = (iy & (n - 1)) * n;
      const high = ((iy + 1) & (n - 1)) * n;
      landed[low + left]! += (1 - tx) * (1 - ty);
      landed[low + right]! += tx * (1 - ty);
      landed[high + left]! += (1 - tx) * ty;
      landed[high + right]! += tx * ty;
    }
  }
  // Softened by a pixel, across and then down.
  const across = new Float32Array(n * n);
  const soft = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const row = y * n;
    for (let x = 0; x < n; x++) {
      across[row + x] = (landed[row + ((x - 1) & (n - 1))]! + 2 * landed[row + x]! + landed[row + ((x + 1) & (n - 1))]!) / 4;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      soft[y * n + x] = (across[((y - 1) & (n - 1)) * n + x]! + 2 * across[y * n + x]! + across[((y + 1) & (n - 1)) * n + x]!) / 4;
    }
  }
  // The brightest meetings are cut off at full, so the gain is raised until the average holds anyway.
  const picture = new Uint8Array(n * n);
  let gain = (255 / 4) / (RAYS * RAYS / (n * n));
  for (let pass = 0; pass < 3; pass++) {
    let sum = 0;
    for (let i = 0; i < picture.length; i++) {
      picture[i] = Math.min(255, Math.round(soft[i]! * gain));
      sum += picture[i]!;
    }
    gain *= (255 / 4) / (sum / picture.length);
  }
  return picture;
}

export function createCausticTexture(): DataTexture {
  const texture = new DataTexture(causticPicture(), CAUSTIC_SIZE, CAUSTIC_SIZE, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Repeats a second that each layer slides, across and down. */
const DRIFT = [0.031, 0.019, -0.022, 0.027] as const;

/** Slides the two layers to where they are at this time. */
export function driftCaustics(drift: Vector4, time: number): void {
  drift.set((DRIFT[0] * time) % 1, (DRIFT[1] * time) % 1, (DRIFT[2] * time) % 1, (DRIFT[3] * time) % 1);
}

/** The way from a lit place up to the water that throws light onto it: the sun's ray, mirrored in the water. */
export const THROWN_FROM = { x: SUN_DIR.x, y: -SUN_DIR.y, z: SUN_DIR.z } as const;

const f = (n: number): string => n.toFixed(4);
const level = Math.hypot(SUN_DIR.x, SUN_DIR.z);

/** GLSL. Needs the uniforms of `CAUSTICS` in shared.ts, and declares them. */
export const CAUSTICS_GLSL = /* glsl */ `
uniform sampler2D uCaustic;
uniform sampler2D uCausticWater;
uniform vec4 uCausticDrift;
uniform float uCausticStrength;
uniform float uCausticOn;

/** Two layers of different size slide over each other and the darker wins: moving water that never repeats. */
float causticLayers(vec2 at, float lod) {
  float one = textureLod(uCaustic, at * ${f(1 / 2.1)} + uCausticDrift.xy, lod).r;
  float two = textureLod(uCaustic, mat2(0.8, -0.6, 0.6, 0.8) * at * ${f(1 / 2.9)} + uCausticDrift.zw, lod).r;
  return min(one, two) * ${f(4 / DARKER_MEAN)};
}

/** How much brighter or darker the sun's light is on ground under water here; 1 on average. */
float causticUnder(vec2 at) {
  float strength = uCausticOn * uCausticStrength;
  if (strength <= 0.0) return 1.0;
  // Chosen by distance: this is called in branches, where the chip cannot tell how fast the place changes.
  float lod = log2(max(distance(cameraPosition, vec3(at.x, 0.0, at.y)) / 8.0, 1.0));
  // Far off the lines are finer than the pixels, and only their average is left.
  return mix(1.0, causticLayers(at, lod), strength * (1.0 - smoothstep(1.0, 2.0, lod)));
}

/** Share of the sun's light that water nearby throws up onto a surface that faces it; 0 far from water. */
float causticThrown(vec3 at, vec3 normal) {
  float strength = uCausticOn * uCausticStrength;
  if (strength <= 0.0 || at.y <= 0.02 || at.y >= 1.6) return 0.0;
  float facing = dot(normal, vec3(${f(THROWN_FROM.x)}, ${f(THROWN_FROM.y)}, ${f(THROWN_FROM.z)}));
  if (facing <= 0.0) return 0.0;
  // Where on the water the sun's ray turns to reach this place.
  vec2 from = at.xz + vec2(${f(SUN_DIR.x)}, ${f(SUN_DIR.z)}) * (at.y / ${f(SUN_DIR.y)});
  float wet = smoothstep(${f(WATER_FROM)}, ${f(WATER_TO)}, textureLod(uCausticWater, from / ${f(PUDDLE_SPAN)} + 0.5, 0.0).r);
  // The wall toward the sun leaves the water near it in the shade.
  wet *= 1.0 - smoothstep(16.3, 17.0, length(from + vec2(${f(SUN_DIR.x / level)}, ${f(SUN_DIR.z / level)}) * 2.0));
  if (wet <= 0.0) return 0.0;
  return 0.35 * causticLayers(from, 1.0) * facing * wet * (1.0 - smoothstep(0.8, 1.6, at.y)) * strength;
}
`;
