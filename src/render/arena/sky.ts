import { BackSide, Mesh, SphereGeometry, type IUniform, type Texture } from 'three';
import { NOISE_BELOW } from './noise';
import { paintMaterial } from './paint';
import type { Reveal } from './reveal';

/** Largest radius the mood circle reaches. */
export const REVEAL_MAX = 430;

/**
 * Every sky dome shares this distance so the worlds' skies fit together exactly: below the horizon
 * it follows the circle on the sea far underneath, above it climbs towards the zenith.
 */
export const SKY_METRIC = `skyMetric(normalize(vWorld - cameraPosition))`;
export const SKY_PARS = /* glsl */ `
float skyMetric(vec3 d) {
  float floorReach = ${(REVEAL_MAX * 0.44).toFixed(1)};
  if (d.y < 0.0) return min(floorReach, 62.0 * length(d.xz) / max(-d.y, 1e-3));
  return floorReach + asin(clamp(d.y, 0.0, 1.0)) / 1.5708 * ${(REVEAL_MAX * 0.53).toFixed(1)};
}
vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
`;

const DUSK = /* glsl */ `
  vec3 d = normalize(vWorld - cameraPosition);
  float el = d.y;
  float az = atan(d.x, d.z);
  float sunAz = atan(-6.0, 5.0);
  float toSun = 0.5 + 0.5 * cos(az - sunAz);
  vec3 top = srgb(43.0, 35.0, 80.0);
  vec3 mid = srgb(140.0, 63.0, 110.0);
  vec3 low = srgb(245.0, 154.0, 91.0);
  col = mix(mix(mid, low, toSun * toSun), mid, smoothstep(0.02, 0.24, el));
  col = mix(col, top, smoothstep(0.18, 0.62, el));
  float disc = distance(d, normalize(vec3(sin(sunAz), 0.09, cos(sunAz))));
  col = mix(col, srgb(255.0, 196.0, 122.0), (1.0 - smoothstep(0.11, 0.3, disc)) * 0.45);
  float rim = max(fwidth(disc), 1e-4);
  // Far above 1, so it glows.
  col = mix(col, vec3(5.0, 3.9, 2.4), clamp((0.048 - disc) / rim + 0.5, 0.0, 1.0));

  // Three banks, each a flat shape with a lit rim on the side the sun is on.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 uv = vec2(az / 6.28318 * (3.0 + k) + uTime * 0.0016 * (k + 1.0) + k * 0.37, el * (2.6 - k * 0.5) + k * 0.31);
    float centre = 0.33 - k * 0.12;
    float band = 1.0 - smoothstep(0.03, 0.17, abs(el - centre));
    float cut = 0.86 - band * 0.34;
    // Above and below its bank there are no clouds, and only within one is the rest of it looked for.
    float here = cut < NOISE_BELOW ? cloudNoise(uv) : 0.0;
    if (here > cut) {
      vec2 towards = vec2(sin(sunAz - az) * 0.016, -0.032);
      float inside = smoothstep(cut, cut + 0.008, here);
      float rim = inside * (1.0 - smoothstep(cut, cut + 0.012, cloudNoise(uv + towards)));
      float belly = smoothstep(cut + 0.09, cut + 0.1, here);
      vec3 body = mix(srgb(86.0, 52.0, 112.0), srgb(190.0, 88.0, 116.0), toSun * (1.0 - k * 0.2));
      body = mix(body, body * 0.78, belly);
      vec3 lit = mix(srgb(214.0, 112.0, 140.0), srgb(255.0, 190.0, 120.0), toSun);
      col = mix(col, mix(body, lit, rim), inside);
    }
  }
  if (el > 0.42) {
    vec2 star = vec2(az * 60.0, el * 90.0);
    float twinkle = step(0.985, hash21(floor(star))) * step(length(fract(star) - 0.5), 0.14);
    col += twinkle * smoothstep(0.42, 0.7, el) * 0.7;
  }
  col = mix(col, srgb(120.0, 66.0, 100.0), smoothstep(0.0, -0.25, el));`;

const MIDNIGHT = /* glsl */ `
  vec3 d = normalize(vWorld - cameraPosition);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float az = atan(d.x, d.z);
  // q is 0 at the zenith and 1 at the horizon: the whole dome is the clock face.
  float q = 1.0 - el / 1.5708;
  float twelve = atan(-6.0, 5.0);
  col = mix(srgb(9.0, 14.0, 44.0), srgb(30.0, 56.0, 132.0), pow(clamp(1.0 - abs(el) / 0.9, 0.0, 1.0), 2.0));
  vec3 glow = srgb(130.0, 180.0, 255.0);
  vec3 white = srgb(232.0, 244.0, 255.0);
  float face = step(q, 0.93) * step(0.0, el);
  col = mix(col, srgb(34.0, 66.0, 150.0), face * smoothstep(0.55, 0.93, q) * 0.5);

  float rel = az - twelve;
  float hour = (fract(rel / 0.523599 + 0.5) - 0.5) * 0.523599;
  float minute = (fract(rel / 0.10472 + 0.5) - 0.5) * 0.10472;
  float mark = band(abs(hour) * q, 0.0, 0.018) * band(q, 0.66, 0.86);
  mark += band(abs(abs(hour) * q - 0.042), 0.0, 0.007) * band(q, 0.7, 0.86) * step(abs(rel), 0.26);
  mark += band(abs(minute) * q, 0.0, 0.0045) * band(q, 0.885, 0.915);
  float rings = band(q, 0.925, 0.945) + band(q, 0.875, 0.882) + band(q, 0.625, 0.633) + band(q, 0.34, 0.344);
  float teeth = band(q, 0.44, 0.47) * step(0.0, sin(az * 36.0 + uTime * 0.25));
  teeth += band(q, 0.22, 0.25) * step(0.0, sin(az * 18.0 - uTime * 0.4));
  col += glow * (band(q, 0.9, 0.975) * 0.18 + teeth * 0.25);
  col = mix(col, glow, clamp(rings, 0.0, 1.0));
  col = mix(col, white, clamp(mark, 0.0, 1.0));

  // Hands: one minute short of twelve, with a second hand that ticks.
  float hands = hand(az - (twelve - 0.10472), q, 0.87, 0.028);
  hands += hand(az - (twelve - 0.0087), q, 0.6, 0.05);
  hands += hand(az - (twelve + floor(uTime) * 0.10472), q, 0.9, 0.009);
  col = mix(col, white * 2.2, clamp(hands, 0.0, 1.0));

  vec2 star = vec2(az * 70.0, el * 100.0);
  col += step(0.982, hash21(floor(star))) * step(length(fract(star) - 0.5), 0.15) * (0.4 + 0.4 * sin(uTime + star.x));
  float mist = cloudNoise(vec2(az / 6.28318 * 4.0 - uTime * 0.004, el * 2.0));
  col = mix(col, srgb(52.0, 92.0, 190.0), smoothstep(0.6, 0.61, mist) * smoothstep(0.02, -0.3, el) * 0.6);`;

const MIDNIGHT_PARS = /* glsl */ `
float band(float v, float from, float to) { return smoothstep(from - 0.002, from, v) * (1.0 - smoothstep(to, to + 0.002, v)); }
float hand(float angle, float q, float len, float width) {
  float a = atan(sin(angle), cos(angle));
  float w = width * (1.0 - q / len * 0.65);
  return step(abs(a) * q, w) * step(q, len) * step(0.0, cos(a));
}
`;

const BOILER = /* glsl */ `
  vec3 d = normalize(vWorld - cameraPosition);
  float az = atan(d.x, d.z);
  float heat = smoothstep(0.35, -0.3, d.y);
  col = mix(srgb(52.0, 22.0, 26.0), srgb(150.0, 62.0, 34.0), heat);
  col = mix(col, srgb(255.0, 154.0, 60.0), smoothstep(-0.25, -0.8, d.y));
  float roll = cloudNoise(vec2(az / 6.28318 * 3.0 + uTime * 0.008, d.y * 1.6 - uTime * 0.03));
  col = mix(col, col * 1.45, smoothstep(0.56, 0.565, roll));
  col *= 1.0 - 0.35 * step(0.96, fract(az / 6.28318 * 24.0)) * step(0.0, d.y);`;

/** A dome that fits the other worlds' exactly. `pars` may use `cloudNoise` and `srgb`. */
export function skyDome(reveal: Reveal, time: IUniform<number>, noise: Texture, pars: string, fragment: string,
  uniforms: Record<string, IUniform> = {}): Mesh {
  const material = paintMaterial({
    reveal,
    uniforms: { ...uniforms, uTime: time, uNoise: { value: noise } },
    side: BackSide,
    metric: SKY_METRIC,
    fragmentPars: `#define NOISE_BELOW ${NOISE_BELOW}
      uniform sampler2D uNoise;
      float cloudNoise(vec2 uv) { return textureLod(uNoise, uv, 0.0).r * 0.72 + textureLod(uNoise, uv * 3.0, 0.0).g * 0.28; }
      ${SKY_PARS}
      ${pars}`,
    fragment,
  });
  const sky = new Mesh(new SphereGeometry(500, 32, 20), material);
  sky.frustumCulled = false;
  // Drawn after the solid scenery so hidden sky pixels are never shaded.
  sky.renderOrder = 1;
  return sky;
}

export function createSky(kind: 'dusk' | 'midnight' | 'boiler', reveal: Reveal, time: IUniform<number>, noise: Texture): Mesh {
  const fragment = { dusk: DUSK, midnight: MIDNIGHT, boiler: BOILER }[kind];
  return skyDome(reveal, time, noise, kind === 'midnight' ? MIDNIGHT_PARS : '', fragment);
}
