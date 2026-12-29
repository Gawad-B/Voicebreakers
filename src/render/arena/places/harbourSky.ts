/** The harbour's sky: fog on the horizon, torn cloud, a veiled moon and the lighthouse's beam in the wet air. */
import type { IUniform, Mesh, Texture } from 'three';
import type { Reveal } from '../reveal';
import { skyDome } from '../sky';
import { AIR_GLSL, MOON_ANGLE } from './harbourAir';

/** Low enough to be in the picture from the fight camera. */
const MOON_HEIGHT = 0.125;

const moon = [
  Math.sin(MOON_ANGLE) * Math.cos(MOON_HEIGHT), Math.sin(MOON_HEIGHT), Math.cos(MOON_ANGLE) * Math.cos(MOON_HEIGHT),
].map((v) => v.toFixed(4)).join(', ');

const SKY = /* glsl */ `
  vec3 d = normalize(vWorld - cameraPosition);
  float el = d.y;
  float az = atan(d.x, d.z);
  vec3 air = airColour(d.xz);
  col = mix(air, vec3(0.012, 0.03, 0.055), smoothstep(0.015, 0.2, el));
  col = mix(col, vec3(0.002, 0.006, 0.018), smoothstep(0.2, 0.7, el));

  // The moon behind the murk, with a wide cold ring.
  float disc = distance(d, vec3(${moon}));
  col += vec3(0.07, 0.13, 0.15) * (1.0 - smoothstep(0.03, 0.34, disc));
  float rim = max(fwidth(disc), 1e-4);
  col = mix(col, vec3(0.5, 0.72, 0.76), clamp((0.028 - disc) / rim + 0.5, 0.0, 1.0));

  // Two banks of torn cloud, flat shapes with a pale upper edge, and over the moon too.
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    vec2 uv = vec2(az / 6.28318 * (3.0 + k) + uTime * 0.0018 * (k + 1.0) + k * 0.41, el * (4.6 - k * 1.6) + k * 0.57);
    float centre = 0.11 + k * 0.17;
    float cut = 0.835 - (1.0 - smoothstep(0.02, 0.12, abs(el - centre))) * 0.34;
    float here = cut < NOISE_BELOW ? cloudNoise(uv) : 0.0;
    if (here > cut) {
      float inside = smoothstep(cut, cut + 0.01, here);
      float edge_ = inside * (1.0 - smoothstep(cut, cut + 0.014, cloudNoise(uv + vec2(0.0, 0.03))));
      vec3 body = mix(vec3(0.008, 0.02, 0.032), vec3(0.02, 0.042, 0.055), 1.0 - k);
      col = mix(col, mix(body, air * 1.15 + 0.008, edge_), inside * 0.85);
    }
  }
  if (el > 0.22) {
    vec2 star = vec2(az * 60.0, el * 90.0);
    col += step(0.99, hash21(floor(star))) * step(length(fract(star) - 0.5), 0.13) * smoothstep(0.22, 0.5, el) * 0.35;
  }

  // The beam: how close this line of sight passes to the shaft of light.
  vec3 way = vec3(sin(uTime * BEAM_TURN), 0.0, cos(uTime * BEAM_TURN));
  vec3 from = LIGHTHOUSE - cameraPosition;
  float slant = dot(way, d);
  float along = clamp((slant * dot(d, from) - dot(way, from)) / max(1.0 - slant * slant, 1e-3), 0.0, 120.0);
  vec3 near_ = from + way * along;
  float miss = length(near_ - d * max(dot(near_, d), 0.0));
  float width = 0.8 + along * 0.075;
  col += BEAM_COLOUR * exp(-miss * miss / (width * width)) * (1.0 - along / 120.0) * 0.3;
  // And the lamp's halo, wide when it looks this way.
  float toward = pow(max(dot(way, -normalize(from)), 0.0), 24.0);
  float halo = distance(d, normalize(from));
  col += vec3(0.55, 0.8, 0.8) * (0.09 + toward * 0.5) * (1.0 - smoothstep(0.0, 0.09 + toward * 0.07, halo));`;

export function createHarbourSky(reveal: Reveal, time: IUniform<number>, noise: Texture): Mesh {
  return skyDome(reveal, time, noise, AIR_GLSL, SKY);
}
