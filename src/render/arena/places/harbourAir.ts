/** Measures of the drowned harbour, and what its sky, floor, sea and scenery agree on: fog, the lighthouse's beam, the lamps. */

/** Height of the black water, below the pier's planks. */
export const SEA = -0.55;
export const PIER_RADIUS = 17.6;

/** A place by its bearing, in radians from +z, and its distance from the middle. */
export const bearing = (angle: number, radius: number, y = 0): [number, number, number] =>
  [Math.sin(angle) * radius, y, Math.cos(angle) * radius];

const degrees = (d: number): number => (d * Math.PI) / 180;
export const HULL = { angle: degrees(32), radius: 31 } as const;
export const LIGHTHOUSE = { angle: degrees(104), radius: 125, lamp: 14.5 } as const;
/** The two warm lamps, on posts at the rim. */
export const LAMPS = [degrees(76), degrees(252)].map((angle) => bearing(angle, 17.3, 3.5));
/** Where the veiled moon hangs: on the side the light comes from, a little round to the west. */
export const MOON_ANGLE = degrees(292);
/** Seconds in which the beam goes round once. */
export const BEAM_SECONDS = 12;

const f = (n: number): string => n.toFixed(4);
const vec3 = (v: readonly number[]): string => `vec3(${v.map(f).join(', ')})`;

/** GLSL. Needs `uTime`. */
export const AIR_GLSL = /* glsl */ `
const vec3 LIGHTHOUSE = ${vec3(bearing(LIGHTHOUSE.angle, LIGHTHOUSE.radius, LIGHTHOUSE.lamp))};
const float BEAM_TURN = ${f((Math.PI * 2) / BEAM_SECONDS)};
const vec3 BEAM_COLOUR = vec3(0.42, 0.62, 0.62);

/** The fog at the horizon in the bearing \`way\`: paler toward the moon. */
vec3 airColour(vec2 way) {
  float moon = 0.5 + 0.5 * dot(normalize(way + 1e-5), vec2(${f(Math.sin(MOON_ANGLE))}, ${f(Math.cos(MOON_ANGLE))}));
  return mix(vec3(0.034, 0.07, 0.082), vec3(0.082, 0.135, 0.15), moon * moon);
}

/** How much of the beam passes over this place of the ground. */
float beamAt(vec2 p) {
  vec2 d = p - LIGHTHOUSE.xz;
  float off = mod(atan(d.x, d.y) - uTime * BEAM_TURN + 3.14159265, 6.2831853) - 3.14159265;
  return exp(-off * off * 55.0);
}

/** How much of the two lamps' light reaches a place. */
float lampReach(vec3 p) {
  vec3 a = p - ${vec3(LAMPS[0]!)};
  vec3 b = p - ${vec3(LAMPS[1]!)};
  float one = dot(a, a);
  float two = dot(b, b);
  return max(1.0 - one / 90.0, 0.0) * 6.0 / (3.0 + one) + max(1.0 - two / 90.0, 0.0) * 6.0 / (3.0 + two);
}
`;
