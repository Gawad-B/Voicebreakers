/**
 * The harbour's floor, style 4 of floorShader.ts: wet planks laid one way inside an iron band, short ones laid round
 * outside it, and beyond the pier's edge the black water, which one plate shares with them.
 */
import { AIR_GLSL, bearing, HULL, LAMPS } from './harbourAir';

const f = (n: number): string => n.toFixed(4);
const [hullX, , hullZ] = bearing(HULL.angle - 0.14, HULL.radius - 7);
const lampSpot = (i: number): string => `vec2(${f(LAMPS[i]![0] * 1.32)}, ${f(LAMPS[i]![2] * 1.32)})`;

/** Width of a plank and length of a board inside the band, and where the band lies. */
const PLANK = 0.34;
const LENGTH = 4.4;
const BAND = 14.6;

export const HARBOUR_FLOOR = /* glsl */ `
uniform sampler2D uNoise;
${AIR_GLSL}
Floor floorAt() {
  float angle = atan(P.x, P.y);
  Floor s;
  s.tilt = vec2(0.0);
  s.f0 = vec3(0.045);
  // Planks run slantwise to the line the fight starts on, so they never lie flat along the screen.
  vec2 q = vec2(P.x * 0.9211 + P.y * 0.3894, P.y * 0.9211 - P.x * 0.3894);
  float outer = step(${f(BAND)}, R);
  float row = floor(q.y / ${f(PLANK)});
  float along = q.x + hash13(vec3(row, 2.0, 5.0)) * ${f(LENGTH)};
  float across = (fract(q.y / ${f(PLANK)}) - 0.5) * ${f(PLANK)};
  float end_ = (fract(along / ${f(LENGTH)} + 0.5) - 0.5) * ${f(LENGTH)};
  float wide = ${f(PLANK / 2)};
  float iw = IR;
  float ie = IR;
  vec2 wayAcross = vec2(-0.3894, 0.9211);
  vec2 uv = vec2(along, q.y);
  vec2 ux = vec2(PX.x * 0.9211 + PX.y * 0.3894, PX.y * 0.9211 - PX.x * 0.3894);
  vec2 uy = vec2(PY.x * 0.9211 + PY.y * 0.3894, PY.y * 0.9211 - PY.x * 0.3894);
  if (outer > 0.0) {
    // Short boards from the band to the rim, each pointing at the middle.
    float turn = angle * ${f(230 / (Math.PI * 2))};
    row = mod(floor(turn), 230.0) + 700.0;
    wide = R * ${f(Math.PI / 230)};
    across = (fract(turn) - 0.5) * wide * 2.0;
    end_ = R - ${f((BAND + 17.6) / 2)} + (hash13(vec3(row, 1.0, 3.0)) - 0.5) * 1.6;
    iw = IT;
    wayAcross = TAN;
    uv = vec2(R, across + row);
    ux = vec2(dot(RAD, PX), dot(TAN, PX));
    uy = vec2(dot(RAD, PY), dot(TAN, PY));
  }
  float own = hash13(vec3(row, floor(along / ${f(LENGTH)}) * (1.0 - outer), 4.0));
  // Over a gap of a finger the water under the pier shows black.
  float gap = max(cover(wide - abs(across), 0.011, iw), cover(end_, 0.014, ie));
  float grain = 0.0;
  if (uDetail > 0.5) {
    vec2 at = uv * vec2(0.11, 1.45) + vec2(own * 7.0, own * 3.0);
    vec4 wood = textureGrad(uMarble, at, ux * vec2(0.11, 1.45), uy * vec2(0.11, 1.45));
    grain = wood.a - uRoughMean.g;
  }
  // Grey drowned wood, here and there browner or greener.
  vec3 wood = mix(vec3(0.052, 0.05, 0.044), vec3(0.118, 0.092, 0.062), own);
  wood = mix(wood, vec3(0.04, 0.066, 0.05), step(0.82, fract(own * 17.3)));
  s.albedo = wood * clamp(1.0 + grain * 2.6, 0.45, 1.7);
  // Weed creeps in from the edge, and all of it darkens that way.
  // One read for the weed that stays put and, further down, the fog that moves: its two fields are of two sizes.
  vec2 drift = textureLod(uNoise, P * 0.033 + vec2(uTime * 0.0012, 0.0), 0.0).rg;
  float weed = smoothstep(0.52, 0.72, drift.r) * smoothstep(9.0, 16.5, R);
  s.albedo = mix(s.albedo, vec3(0.018, 0.045, 0.028), weed * 0.8);
  s.albedo *= 1.0 - 0.45 * smoothstep(7.0, 17.2, R);
  // Boards sag and stand proud each by itself, so the water lies board by board.
  s.height = 0.55 + (fract(own * 5.7) - 0.5) * 0.7;
  s.rough = clamp(0.24 + grain * 0.9 + weed * 0.3, 0.12, 0.6);
  // Their edges are worn round: one side catches the moon.
  float worn = smoothstep(wide - 0.05, wide, abs(across)) * sign(across) * NEAR;
  s.tilt = wayAcross * worn * 0.3;
  // Two nail heads at each end.
  float nail = 1.0 - smoothstep(0.014, 0.014 + max(FR, FT), length(vec2(abs(end_) - 0.09, abs(across) - wide * 0.55)));
  s.albedo = mix(s.albedo, vec3(0.012, 0.012, 0.014), nail);
  // The iron band where the two ways of laying meet, and the one at the rim.
  float iron = max(ringAt(${f(BAND)}, 0.11), ringAt(17.05, 0.09));
  s.albedo = mix(s.albedo, vec3(0.022, 0.026, 0.03), iron);
  s.rough = mix(s.rough, 0.2, iron);
  gap *= 1.0 - iron;
  s.albedo *= 1.0 - 0.88 * gap;
  s.shine = 1.0 - gap;
  s.height = mix(s.height, 0.15, gap);
  // What the night adds: its blue from above, the two lamps' pools, the beam going over, fog crawling in over the edge.
  vec3 glow = s.albedo * (vec3(0.1, 0.2, 0.25) + vec3(2.6, 1.15, 0.32) * lampReach(vec3(P.x, 0.0, P.y)));
  glow += BEAM_COLOUR * beamAt(P) * (0.008 + s.albedo * 0.25);
  float creep = smoothstep(0.45, 0.8, drift.g) * smoothstep(11.5, 17.4, R);
  s.albedo *= 1.0 - creep * 0.5;
  // All of it lies under whoever stands or falls there.
  UNDER = contactShade(vWorld);
  s.glow = (glow + airColour(P) * creep * 0.55) * UNDER * UNDER;
  return s;
}

/** The black water, which mirrors like a sheet of glass where the fog does not lie on it. */
vec3 seaAt() {
  vec3 ray = vWorld - cameraPosition;
  float far = length(ray);
  ray /= far;
  vec2 p = vWorld.xz;
  float r = length(p);
  vec2 swell = vec2(textureLod(uNoise, p * 0.021 + uTime * vec2(0.006, 0.0), 0.0).r, textureLod(uNoise, p * 0.017 - uTime * vec2(0.0, 0.005), 0.0).g) - 0.5;
  vec3 seen = airColour(ray.xz) * 0.6;
  if (uMirrorOn > 0.5) {
    // The mirrored picture belongs to the plane y = 0: looked up where this ray passes it.
    vec3 at = cameraPosition + ray * (far * cameraPosition.y / max(cameraPosition.y - vWorld.y, 0.01));
    vec4 q = uMirrorMatrix * vec4(at.x + swell.x * 0.7, 0.0, at.z + swell.y * 0.7, 1.0);
    seen = textureLod(uMirror, q.xy / q.w, 1.2).rgb;
  }
  float flat_ = 1.0 - abs(ray.y);
  float mirrors = 0.16 + 0.74 * flat_ * flat_ * flat_;
  vec3 col = mix(vec3(0.0015, 0.005, 0.008), seen, mirrors);
  // The light of the drowned room lies on the water under the leaning hull, broken by the swell.
  vec2 lit = p + swell * 2.5 - vec2(${f(hullX)}, ${f(hullZ)});
  col += vec3(0.75, 0.33, 0.07) * exp(-dot(lit, lit) * 0.09) * (0.6 + 0.8 * step(0.0, swell.x + swell.y));
  vec2 one = p + swell * 4.0 - ${lampSpot(0)};
  vec2 two = p + swell * 4.0 - ${lampSpot(1)};
  col += vec3(0.34, 0.15, 0.035) * (exp(-dot(one, one) * 0.12) + exp(-dot(two, two) * 0.12));
  col += BEAM_COLOUR * beamAt(p) * (0.035 + 0.12 * step(0.12, swell.x - swell.y)) * smoothstep(19.0, 40.0, r);
  // Fog lies on it in long banks that drift, and takes everything far off.
  float bank = textureLod(uNoise, p * vec2(0.006, 0.017) + uTime * vec2(0.004, 0.0015), 0.0).r;
  bank = smoothstep(0.45, 0.72, bank) * smoothstep(18.0, 34.0, r);
  float haze = max(bank * 0.7, smoothstep(40.0, 190.0, r));
  return mix(col, airColour(p), haze);
}
`;
