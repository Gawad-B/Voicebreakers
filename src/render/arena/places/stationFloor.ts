/**
 * The station's floor, style 6 of floorShader.ts: large wet tiles with a worn yellow line, and outside the rail the
 * track bed with its rails running off into the fog. Water drips from the roof into the puddles.
 */
import { WATER_TO } from '../water';
import { FLICKER_GLSL, STATION_LAMPS, STATION_LOW, TRAIN_AT, TRAIN_BEARING } from './stationAir';

const f = (n: number): string => n.toFixed(4);
const [c, s] = [Math.cos(TRAIN_BEARING), Math.sin(TRAIN_BEARING)];
const lamp = (i: number): string => `vec2(${f(STATION_LAMPS[i]![0])}, ${f(STATION_LAMPS[i]![2])})`;

export const STATION_FLOOR = /* glsl */ `
uniform sampler2D uNoise;
${FLICKER_GLSL}
/** A line of half width h at distance d, where a pixel is w wide. */
float stripe(float d, float h, float w) { return cover(d, h, 1.0 / max(w, 1e-5)); }

Floor floorAt() {
  Floor s;
  s.tilt = vec2(0.0);
  s.height = 0.55;
  s.f0 = vec3(0.04);
  s.shine = 1.0;
  // The water map ends not far beyond the rail, and its last row would run on from there in stripes: farther out all is
  // damp and no more.
  LEVEL = mix(LEVEL, 0.36, smoothstep(16.4, 17.6, R));
  // x runs along the tracks, y toward the train.
  vec2 q = vec2(P.x * ${f(c)} - P.y * ${f(s)}, P.x * ${f(s)} + P.y * ${f(c)});
  vec2 wx = vec2(PX.x * ${f(c)} - PX.y * ${f(s)}, PX.x * ${f(s)} + PX.y * ${f(c)});
  vec2 wy = vec2(PY.x * ${f(c)} - PY.y * ${f(s)}, PY.x * ${f(s)} + PY.y * ${f(c)});
  vec2 wide = abs(wx) + abs(wy);
  vec2 tile = floor(q / 1.55);
  vec2 in_ = (fract(q / 1.55) - 0.5) * 1.55;
  float own = hash13(vec3(tile, 6.0));
  float grain = 0.0;
  if (uDetail > 0.5) grain = textureGrad(uStone, q / 3.1, wx / 3.1, wy / 3.1).g - uStoneMean.g;
  float joint = max(stripe(0.775 - abs(in_.x), 0.012, wide.x), stripe(0.775 - abs(in_.y), 0.012, wide.y));
  s.albedo = vec3(0.058, 0.058, 0.066) * (0.78 + 0.44 * own) * clamp(1.0 + grain * 2.0, 0.6, 1.5);
  s.rough = 0.2 + own * 0.14 + grain * 0.3;
  s.albedo *= 1.0 - 0.6 * joint;
  s.shine = 1.0 - joint;
  s.height = mix(0.55 + (own - 0.5) * 0.25, 0.1, joint);
  // The worn yellow line, in a ring, and the white studs of the platform's edge before the rail.
  float worn = smoothstep(0.34, 0.62, textureLod(uNoise, P * 0.13, 0.0).r);
  float line = ringAt(10.4, 0.13) * (0.25 + 0.75 * worn);
  s.albedo = mix(s.albedo, vec3(0.36, 0.23, 0.028), line);
  s.rough = mix(s.rough, 0.45, line);
  s.albedo = mix(s.albedo, vec3(0.075, 0.075, 0.065), ringAt(16.3, 0.05) * step(0.45, fract(atan(P.x, P.y) * 46.0)));
  // Outside the rail, toward the train: cinders, sleepers and two pairs of rails.
  float bed = step(17.55, R) * step(${f(TRAIN_AT - 1.4)}, q.y);
  if (bed > 0.0) {
    float cinder = textureLod(uNoise, P * 0.9, 0.0).r;
    s.albedo = vec3(0.016, 0.014, 0.012) * (0.4 + 1.6 * cinder);
    float second = step(${f(TRAIN_AT + 4.6)}, q.y);
    float from = q.y - ${f(TRAIN_AT + 0.7)} - second * 6.5;
    float sleeper = stripe((fract(q.x / 0.75) - 0.5) * 0.75, 0.13, wide.x) * stripe(from - 0.75, 1.3, wide.y);
    s.albedo = mix(s.albedo, vec3(0.03, 0.021, 0.014), sleeper);
    float rail = max(stripe(from, 0.05, wide.y), stripe(from - 1.5, 0.05, wide.y));
    s.albedo = mix(s.albedo, vec3(0.09, 0.1, 0.11), rail);
    s.f0 = mix(s.f0, vec3(0.45, 0.48, 0.5), rail);
    s.rough = mix(0.75, 0.12, rail);
    s.shine = rail * 0.9 + 0.1;
    s.height = 0.9;
  }
  // The lamps' dirty yellow pools, the third one failing, and the light the windows lay along the platform's edge.
  vec2 one = P - ${lamp(0)} * 0.93;
  vec2 two = P - ${lamp(1)} * 0.93;
  vec2 three = P - ${lamp(2)} * 0.93;
  float lit = exp(-dot(one, one) * 0.07) + exp(-dot(two, two) * 0.07) + exp(-dot(three, three) * 0.07) * flicker();
  float windows = exp(-pow(q.y - ${f(TRAIN_AT - 2.4)}, 2.0) * 0.16) * (0.45 + 0.55 * smoothstep(0.2, 0.9, sin(q.x * 3.6))) * step(abs(q.x), 40.0);
  vec3 glow = s.albedo * (vec3(0.17, 0.18, 0.24) + vec3(2.6, 1.7, 0.55) * lit) + vec3(0.025, 0.016, 0.004) * windows;
  // Drops from the broken roof ring the puddles, each place at its own time.
  if (LEVEL > ${f(WATER_TO)} && R < 17.0) {
    vec2 cell = floor(P / 1.9);
    float drop = hash13(vec3(cell, 8.0));
    vec2 at = P - (cell + 0.25 + 0.5 * vec2(drop, fract(drop * 7.0))) * 1.9;
    float age = fract(uTime * (0.22 + 0.2 * fract(drop * 13.0)) + drop);
    float ring = stripe(length(at) - age * 0.6, 0.012, max(FR, FT));
    glow += vec3(0.16, 0.15, 0.1) * ring * (1.0 - age) * (1.0 - age) * step(0.45, drop);
  }
  UNDER = contactShade(vWorld);
  float haze = smoothstep(24.0, 90.0, R) * 0.95;
  s.albedo *= 1.0 - haze;
  s.shine *= 1.0 - haze;
  s.glow = mix(glow * UNDER * UNDER, vec3(${STATION_LOW.join(', ')}), haze);
  return s;
}
`;
