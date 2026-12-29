/**
 * The orchard's ground, style 5 of floorShader.ts: grey grass pressed flat, bare earth in the middle, a ring of old flat
 * stones, leaves and lost names, and a few frozen puddles. It is dry: only the ice shines, and dully.
 */
import { WATER_FROM, WATER_TO } from '../water';
import type { Rgb } from './land';

/** The fog at the horizon, which the ground runs into. */
export const GROVE_LOW: Rgb = [0.47, 0.49, 0.47];

export const GROVE_FLOOR = /* glsl */ `
uniform sampler2D uNoise;
/** The streaks of grass that was pressed down toward the angle lie. */
float grassBlade(float lie) {
  mat2 turn = mat2(cos(lie), -sin(lie), sin(lie), cos(lie));
  return textureGrad(uMarble, turn * P * vec2(0.13, 1.9), turn * PX * vec2(0.13, 1.9), turn * PY * vec2(0.13, 1.9)).a - uRoughMean.g;
}

Floor floorAt() {
  Floor s;
  float angle = atan(P.x, P.y);
  s.height = 0.55;
  s.f0 = vec3(0.02);
  s.rough = 0.95;
  s.shine = 0.0;
  // Broad patches, and in each the grass lies its own way.
  vec3 patches = textureLod(uNoise, P * 0.021, 0.0).rgb;
  // Between two patches both lies are laid over each other, or their edge shows as a seam near the lens.
  float way = patches.g * 7.0;
  float other = smoothstep(0.3, 0.7, fract(way));
  float blade = 0.0;
  if (uDetail > 0.5) {
    if (other < 1.0) blade += grassBlade(floor(way) * 0.9) * (1.0 - other);
    if (other > 0.0) blade += grassBlade(floor(way) * 0.9 + 0.9) * other;
  }
  vec3 grass = mix(vec3(0.17, 0.165, 0.135), vec3(0.3, 0.255, 0.155), smoothstep(0.35, 0.65, patches.r));
  s.albedo = grass * clamp(1.0 + blade * 3.0, 0.5, 1.6);
  // Bare earth, trodden, its edge ragged.
  float ragged = textureLod(uNoise, P * 0.11, 0.0).b - 0.5;
  float bare = smoothstep(0.2, -0.2, R - 5.4 - ragged * 6.0 - blade * 7.0);
  vec3 earth = vec3(0.098, 0.078, 0.06) * (0.8 + 0.7 * textureLod(uNoise, P * 0.34, 0.0).r) * clamp(1.0 + blade, 0.7, 1.3);
  s.albedo = mix(s.albedo, earth, bare);
  // Old flat stones in a ring, none the shape of the next.
  float at = angle * ${(46 / (Math.PI * 2)).toFixed(6)};
  float n = floor(at);
  vec2 own = vec2(hash13(vec3(n, 1.0, 7.0)), hash13(vec3(n, 2.0, 7.0)));
  vec2 in_ = vec2((fract(at) - 0.5) * R * ${((Math.PI * 2) / 46).toFixed(6)}, R - 9.4 - (own.x - 0.5) * 0.3);
  float from = max(abs(in_.x) - (0.4 + own.y * 0.17), abs(in_.y) - (0.55 + own.x * 0.2)) + ragged * 0.22;
  float flag = clamp(0.5 - from * IR, 0.0, 1.0);
  float edge = clamp(0.5 - (from - 0.07) * IR, 0.0, 1.0) - flag;
  s.albedo *= 1.0 - 0.55 * edge;
  s.albedo = mix(s.albedo, vec3(0.245, 0.24, 0.22) * (0.75 + 0.45 * own.y) * (1.0 + blade * 0.8), flag);
  // Leaves, and here and there a name that came off its thread.
  vec2 cell = floor(P / 0.55);
  vec3 drop = vec3(hash13(vec3(cell, 3.0)), hash13(vec3(cell, 4.0)), hash13(vec3(cell, 5.0)));
  vec2 off = P - (cell + 0.3 + drop.xy * 0.4) * 0.55;
  float a = drop.z * 40.0;
  off = vec2(off.x * cos(a) - off.y * sin(a), off.x * sin(a) + off.y * cos(a));
  float fine = 1.0 - smoothstep(0.03, 0.09, max(FR, FT));
  float leaf = step(0.82, drop.x) * clamp(0.5 - (abs(off.x) / 0.11 + abs(off.y) / 0.055 - 1.0) * 0.06 * IR, 0.0, 1.0);
  s.albedo = mix(s.albedo, mix(vec3(0.075, 0.042, 0.02), vec3(0.28, 0.17, 0.05), drop.y), leaf * fine);
  float slip = step(drop.x, 0.012) * step(7.0, R) * step(abs(off.x), 0.16) * step(abs(off.y), 0.065);
  s.albedo = mix(s.albedo, vec3(0.6, 0.56, 0.44), slip * fine);
  // Ice where water stood: dark glass gone milky, with white cracks near its edge.
  // Only inside the ring: the water map ends not far beyond it, and its last row would run on from there in stripes, the
  // ice and the white of its edge alike.
  LEVEL = mix(LEVEL, 0.36, smoothstep(16.0, 17.2, R));
  float ice = smoothstep(${WATER_FROM.toFixed(3)}, ${WATER_TO.toFixed(3)}, LEVEL);
  // White where it is thinnest, and cracked across.
  float frost = 1.0 - clamp(abs(LEVEL - ${WATER_TO.toFixed(3)}) * 40.0, 0.0, 1.0);
  float crack = 1.0 - clamp(abs(textureLod(uNoise, P * 0.19, 0.0).r - 0.5) * 90.0, 0.0, 1.0);
  s.albedo = mix(s.albedo, vec3(0.16, 0.19, 0.2) * (0.85 + 0.5 * patches.b), ice);
  s.albedo = mix(s.albedo, vec3(0.34, 0.37, 0.38), max(frost * 0.4, crack * ice * 0.35));
  s.rough = mix(s.rough, 0.22, ice);
  s.shine = ice * 0.4;
  s.f0 = mix(s.f0, vec3(0.06), ice);
  s.tilt = vec2(blade) * 0.25 * (1.0 - ice);
  // Darker toward the rim, under the roots.
  s.albedo *= 1.0 - 0.35 * smoothstep(13.0, 17.3, R);
  UNDER = contactShade(vWorld);
  s.glow = s.albedo * vec3(0.1, 0.105, 0.11) * UNDER * UNDER;
  // Outside the ring the fog takes the ground, as it takes what stands on it.
  float haze = smoothstep(21.0, 75.0, R) * 0.94;
  s.albedo *= 1.0 - haze;
  s.shine *= 1.0 - haze;
  s.glow = mix(s.glow, vec3(${GROVE_LOW.join(', ')}), haze);
  return s;
}
`;
