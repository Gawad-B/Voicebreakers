/**
 * The stage, style 7 of floorShader.ts: scuffed boards laid in rings, a trapdoor, chalk marks, and the pale disc of one
 * spotlight, where alone the boards shine a little. Past the rim lies the dark red floor of the house.
 */
const BOARD = 0.42;

export const PLAYHOUSE_FLOOR = /* glsl */ `
uniform sampler2D uNoise;
/** A chalk stroke from a to b. */
float chalk(vec2 a, vec2 b) {
  vec2 ab = b - a;
  vec2 ap = P - a;
  return cover(length(ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0)), 0.035, 1.0 / max(max(FR, FT), 1e-4));
}

Floor floorAt() {
  Floor s;
  s.tilt = vec2(0.0);
  s.height = 0.55;
  s.f0 = vec3(0.035);
  float angle = atan(P.x, P.y);
  float ring = floor(R / ${BOARD.toFixed(2)});
  float across = (fract(R / ${BOARD.toFixed(2)}) - 0.5) * ${BOARD.toFixed(2)};
  // As many boards round a ring as keeps each about two and a half metres long.
  float count = max(floor(ring * ${((BOARD * Math.PI * 2) / 2.6).toFixed(5)}), 3.0);
  float at = angle * (count / 6.2831853) + hash13(vec3(ring, 1.0, 2.0));
  float along = (fract(at) - 0.5) * R * 6.2831853 / count;
  float own = hash13(vec3(ring, mod(floor(at), count), 4.0));
  float joint = max(cover(${(BOARD / 2).toFixed(3)} - abs(across), 0.008, IR), cover(R * 3.1415927 / count - abs(along), 0.008, IT));
  float grain = 0.0;
  if (uDetail > 0.5) {
    // Read along the ring: the picture's strokes run with the boards.
    vec2 uv = vec2(angle * ring * 0.07, R * 1.3);
    grain = textureLod(uMarble, uv, 1.5 + log2(1.0 + max(FR, FT) * 40.0)).a - uRoughMean.g;
  }
  vec3 wood = mix(vec3(0.075, 0.046, 0.028), vec3(0.135, 0.088, 0.048), own);
  s.albedo = wood * clamp(1.0 + grain * 2.4, 0.55, 1.6);
  // Scuffed pale where people have turned on their heels.
  float scuff = smoothstep(0.55, 0.8, textureLod(uNoise, P * 0.19, 0.0).r) * textureLod(uNoise, P * 1.3, 0.0).g * 0.8;
  s.albedo = mix(s.albedo, vec3(0.2, 0.17, 0.13), clamp(scuff, 0.0, 0.3));
  s.albedo *= 1.0 - 0.65 * joint;
  // The trapdoor, with its iron corners and ring.
  vec2 trap = vec2(P.x * 0.9397 - P.y * 0.342, P.x * 0.342 + P.y * 0.9397) - vec2(3.4, 4.6);
  float inside = max(abs(trap.x), abs(trap.y));
  float frame_ = cover(inside - 1.0, 0.03, 1.0 / max(max(FR, FT), 1e-4));
  float corner = step(0.78, min(abs(trap.x), abs(trap.y))) * step(inside, 0.97);
  float pull = cover(length(trap - vec2(0.0, -0.6)) - 0.14, 0.025, 1.0 / max(max(FR, FT), 1e-4));
  s.albedo *= 1.0 - 0.92 * frame_;
  s.albedo = mix(s.albedo, vec3(0.025, 0.022, 0.02), max(corner, pull));
  // Chalk: marks for where to stand, rubbed and drawn again.
  float marks = chalk(vec2(-5.2, -0.6), vec2(-4.4, 0.2)) + chalk(vec2(-5.2, 0.2), vec2(-4.4, -0.6))
    + chalk(vec2(4.6, -1.4), vec2(5.4, -0.6)) + chalk(vec2(4.6, -0.6), vec2(5.4, -1.4))
    + chalk(vec2(-1.2, 6.6), vec2(1.2, 6.6)) + chalk(vec2(0.0, 6.6), vec2(0.0, 7.4))
    + ringAt(9.6, 0.025) * step(0.45, textureLod(uNoise, P * 0.09, 0.0).g);
  float dust = 0.55 + 0.45 * textureLod(uNoise, P * 1.7, 0.0).r;
  s.albedo = mix(s.albedo, vec3(0.5, 0.48, 0.43), clamp(marks, 0.0, 1.0) * dust);
  // The one spotlight's disc: a pale round with a clear edge and a softer one outside it.
  float spot = 0.75 * (1.0 - smoothstep(6.6, 6.85, R)) + 0.25 * (1.0 - smoothstep(6.6, 10.5, R));
  s.rough = mix(0.8, 0.3, spot) + grain * 0.3;
  s.shine = spot * 0.3 * (1.0 - joint);
  s.height = mix(0.55, 0.2, joint);
  // Past the rim: the house, its floor the red of an old carpet.
  float house = step(17.55, R);
  s.albedo = mix(s.albedo, vec3(0.03, 0.005, 0.005) * (0.7 + 0.6 * textureLod(uNoise, P * 0.6, 0.0).r), house);
  UNDER = contactShade(vWorld);
  vec3 glow = s.albedo * (vec3(0.16, 0.09, 0.08) + vec3(1.2, 1.07, 0.86) * spot);
  // The footlights' warmth along the foot of the rim.
  glow += s.albedo * vec3(1.6, 0.8, 0.22) * exp(-pow(R - 16.7, 2.0) * 1.2) * (1.0 - house);
  s.glow = glow * UNDER * UNDER;
  return s;
}
`;
