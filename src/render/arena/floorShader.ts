/** One floor for all moods. `STYLE` picks what it is made of: 0 the wet court, 1 black glass, 2 iron plates, 3 painted, 4 wet planks and sea, 5 orchard ground, 6 station, 7 stage. */
import { COURT_PARS, COURT_VERTEX } from './courtLight';
import { BAND_TURN, BANDS, STONE_TILE } from './layout';
import { GROVE_FLOOR } from './places/groveFloor';
import { HARBOUR_FLOOR } from './places/harbourFloor';
import { PLAYHOUSE_FLOOR } from './places/playhouseFloor';
import { STATION_FLOOR } from './places/stationFloor';
import { REVEAL_PARS } from './reveal';
import { PUDDLE_SPAN, RIPPLES, WATER_FROM, WATER_TO } from './water';

const f = (n: number): string => n.toFixed(4);
/** For what is multiplied by a whole turn's stones: with four digits the ring would not close. */
const fine = (n: number): string => n.toFixed(8);

const PARS = /* glsl */ `
uniform sampler2D uStone;
uniform sampler2D uBumps;
uniform sampler2D uMarble;
uniform sampler2D uBrass;
uniform sampler2D uMirror;
uniform mat4 uMirrorMatrix;
uniform float uMirrorOn;
uniform vec2 uMirrorTexel;
uniform sampler2D uPuddle;
uniform vec4 uRipples[${RIPPLES}];
uniform float uRippling;
uniform float uTime;
/** Mean colours and roughnesses of the pictures: what plain materials show instead of them. */
uniform vec3 uStoneMean;
uniform vec3 uMarbleMean;
uniform vec3 uBrassMean;
uniform vec3 uRoughMean;

struct Floor {
  vec3 albedo;
  /** Slope of the surface in world x and z. */
  vec2 tilt;
  float rough;
  /** Reflectance seen straight on. */
  vec3 f0;
  /** 0 in a joint, which mirrors nothing. */
  float shine;
  float height;
  vec3 glow;
};

// Pixel footprint of this place, filled once. GX and GY are what the pictures are read by.
vec2 P, PX, PY, GX, GY, RAD, TAN;
float R, FR, FT;
/** One over the pixel's width along the radius and across it. */
float IR, IT;
/** 1 where the stone's relief and roughness are fine enough to show, 0 where a pixel covers more than a few centimetres. */
float NEAR;
/** The puddle map here. */
float LEVEL;

/** Share of a pixel, iw to the metre, that a line of half width h covers, at distance d from its middle. */
float cover(float d, float h, float iw) { return clamp(min((h - abs(d)) * iw + 0.5, 2.0 * h * iw), 0.0, 1.0); }
/** The same for a line and the wider bed it lies in. */
vec2 cover(float d, vec2 h, float iw) { return clamp(min((h - abs(d)) * iw + 0.5, 2.0 * h * iw), 0.0, 1.0); }
float ringAt(float radius, float half_) { return cover(R - radius, half_, IR); }
/** 1 inside this radius, or before this place along it. */
float discAt(float radius) { return clamp((radius - R) * IR + 0.5, 0.0, 1.0); }
/** A straight bar along the radius at this angle. */
float spokeAt(float angle, float half_, float from, float to) {
  vec2 dir = vec2(sin(angle), cos(angle));
  float along = dot(P, dir);
  float across = P.x * dir.y - P.y * dir.x;
  float ends = clamp((along - from) * IR + 0.5, 0.0, 1.0) * clamp((to - along) * IR + 0.5, 0.0, 1.0);
  return cover(across, half_, IT) * ends;
}
/** Angle from the nearest of n marks, the first at 'at'. */
float nearest(float angle, float n, float at) {
  float step_ = 6.2831853 / n;
  return angle - (floor((angle - at) / step_ + 0.5) * step_ + at);
}
`;

/** The rings of stone courses by their width: `at` the first one's inner edge, `first` its number. */
const COURSES = BANDS.map((band, first) => ({ at: band.inner, width: band.width, first }))
  .filter(({ at, width }, i, all) => i === 0 || Math.abs(at - all[i - 1]!.at - all[i - 1]!.width) > 1e-6 || Math.abs(width - all[i - 1]!.width) > 1e-6);
/** Picks a value by the radius: `of` the widest courses out to where the last begin. */
const byCourse = (of: (c: (typeof COURSES)[number]) => number): string =>
  COURSES.slice(1).reduce((text, c) => `(R < ${f(c.at)} ? ${text} : ${f(of(c))})`, f(of(COURSES[0]!)));

const DUSK = /* glsl */ `
/** Brass shapes of the sundial: x the metal, y the metal with the dark joint around it. Sorted by distance from the middle. */
vec2 inlay(float angle) {
  const vec2 bed = vec2(0.0, 0.015);
  if (R < 2.75) {
    vec2 m = cover(R - 2.5, 0.1 + bed, IR);
    if (R < 2.4) {
      float ray = nearest(angle, 24.0, 0.0);
      float outer = abs(nearest(angle, 12.0, 0.0)) <= 0.13 ? 2.15 : 1.55;
      vec2 blade = cover(ray * R, 0.06 * R + vec2(0.0, 0.014), IT)
        * clamp((outer - R + vec2(0.0, 0.014)) * IR + 0.5, 0.0, 1.0) * (1.0 - clamp((vec2(0.95, 0.93) - R) * IR + 0.5, 0.0, 1.0));
      m = max(m, max(blade, clamp((vec2(0.82, 0.84) - R) * IR + 0.5, 0.0, 1.0)));
    }
    return m;
  }
  if (R < 12.9) {
    vec2 m = R < 10.0 ? cover(R - 7.3, 0.055 + bed, IR) : cover(R - 12.7, 0.1 + bed, IR);
    // Their ends lie under the rings.
    if (R < 12.7) m = max(m, cover(nearest(angle, 12.0, 0.0) * R, 0.035 + bed, IT));
    if (R > 11.5 && R < 12.7) m = max(m, cover(nearest(angle, 48.0, 0.0) * R, 0.018 + bed * 0.8, IT) * clamp((R - 11.6) * IR + 0.5, 0.0, 1.0));
    return m;
  }
  if (R < 15.1) {
    vec2 m = cover(R - 14.9, 0.1 + bed, IR);
    if (R < 14.7) {
      // Bars for the hour: a broad one counts five, a thin one counts one.
      float hourAngle = angle - nearest(angle, 12.0, 0.0);
      float hour = mod(floor(hourAngle / 0.5235988 + 0.5), 12.0);
      hour = hour < 0.5 ? 12.0 : hour;
      float fives = floor(hour / 5.0);
      float ones = hour - fives * 5.0;
      float at = (fives * 0.5 + ones * 0.3 - 0.16) * -0.5;
      vec2 ends = clamp((R - vec2(13.09, 13.07)) * IR + 0.5, 0.0, 1.0) * clamp((vec2(14.51, 14.53) - R) * IR + 0.5, 0.0, 1.0);
      for (int i = 0; i < 6; i++) {
        float k = float(i);
        if (k >= fives + ones) break;
        float width = k < fives ? 0.34 : 0.14;
        float a = angle - hourAngle - (at + width * 0.5) / 13.8;
        m = max(m, cover(a * R, width * 0.5 + vec2(0.0, 0.02), IT) * ends);
        at += width + 0.16;
      }
    }
    return m;
  }
  return cover(R - 16.55, 0.14 + bed, IR);
}

Floor floorAt() {
  float angle = atan(P.x, P.y);
  Floor s;
  s.tilt = vec2(0.0);
  s.height = 0.55;
  s.glow = vec3(0.0);
  s.f0 = vec3(0.04);
  s.shine = 1.0;
  s.albedo = vec3(0.0);
  s.rough = 0.4;
  vec2 brass = inlay(angle);
  // The hour ring and the boss are black marble, the rest stone. Under solid brass neither shows.
  float marble = brass.y >= 1.0 ? 0.0 : R < 5.0 ? discAt(2.5) : ringAt(13.8, 1.1);
  if (marble < 1.0 && brass.y < 1.0) {
    // The ring of courses this place is in, and how far across it.
    float first = ${byCourse((c) => c.at)};
    float wide = ${byCourse((c) => c.width)};
    float into = max((R - first) / wide, 0.0);
    float number = floor(into);
    float t = into - number;
    float index = number + ${byCourse((c) => c.first)};
    float repeats = floor((first + (number + 0.5) * wide) * ${fine((Math.PI * 2) / STONE_TILE)} + 0.5);
    float perR = 0.5 / wide;
    float perAngle = repeats * ${fine(1 / (Math.PI * 2))} / max(R, 0.5);
    vec2 uv = vec2((angle * ${fine(1 / (Math.PI * 2))} + index * ${fine(BAND_TURN / (Math.PI * 2))}) * repeats, t * 0.5 + 0.5 * mod(index, 2.0));
    // From the world position: the angle jumps once around, and its derivative with it.
    vec2 uvX = vec2(dot(TAN, GX) * perAngle, dot(RAD, GX) * perR);
    vec2 uvY = vec2(dot(TAN, GY) * perAngle, dot(RAD, GY) * perR);
    float inRow = uv.y * 12.0;
    float row = floor(inRow);
    inRow -= row;
    float inStone = uv.x * 6.0 + 0.5 * mod(row + 1.0, 2.0);
    float col = floor(inStone);
    inStone -= col;
    float own = hash13(vec3(mod(col, repeats * 6.0), row, index));
    vec3 hue = mix(vec3(0.9, 0.96, 1.14), vec3(1.02, 1.0, 0.98), fract(own * 61.7)) * (0.6068 + 0.2664 * own);
    s.albedo = uStoneMean;
    s.rough = uRoughMean.r;
    if (uDetail > 0.5) {
      // Less contrast inside a stone than the picture has.
      s.albedo = mix(uStoneMean, textureGrad(uStone, uv, uvX, uvY).rgb, 0.55);
      // Too far to show, or so deep under water that neither does.
      if (NEAR > 0.0 && LEVEL < ${f(WATER_TO + 0.09)}) {
        vec4 bumps = textureGrad(uBumps, uv, uvX, uvY);
        vec2 n = bumps.xy * 2.0 - 1.0;
        s.tilt = (TAN * n.x + RAD * n.y) * 1.1 * NEAR;
        s.height = mix(0.55, bumps.z, NEAR);
        s.rough = mix(uRoughMean.r, bumps.a, NEAR);
      }
    }
    // Joints: where the picture's stones meet, drawn sharp, and a wider one between bands.
    float joint = max(
      cover(min(inRow, 1.0 - inRow) * wide * ${fine(1 / 6)}, 0.007, IR),
      cover(min(inStone, 1.0 - inStone) / (6.0 * perAngle), 0.007, IT));
    joint = max(joint * 0.8, cover(min(t, 1.0 - t) * wide, 0.016, IR));
    s.albedo *= hue * (1.0 - 0.65 * joint);
    s.shine = 1.0 - joint;
    s.height = mix(s.height, 0.1, joint);
  }
  if (marble > 0.0) {
    vec3 veined = uMarbleMean;
    float rough = uRoughMean.g;
    if (uDetail > 0.5) {
      vec4 picture = textureGrad(uMarble, P / 2.5, GX / 2.5, GY / 2.5);
      veined = picture.rgb;
      rough = picture.a;
    }
    s.albedo = mix(s.albedo, veined * vec3(0.95, 0.9, 1.1), marble);
    s.tilt *= 1.0 - marble;
    s.rough = mix(s.rough, rough * 0.35, marble);
    s.height = mix(s.height, 0.55, marble);
    s.shine = mix(s.shine, 1.0, marble);
  }
  if (brass.y > 0.0) {
    vec3 metal = uBrassMean;
    float rough = uRoughMean.b;
    if (uDetail > 0.5) {
      vec4 picture = textureGrad(uBrass, P / 1.2, GX / 1.2, GY / 1.2);
      metal = picture.rgb;
      rough = picture.a;
    }
    // The inner sun and the short rays are copper, the heart of it ivory.
    float copper = max(discAt(0.55), step(abs(nearest(angle, 12.0, 0.2617994)), 0.13) * discAt(1.6));
    metal *= mix(vec3(0.95, 0.82, 0.6), vec3(0.9, 0.5, 0.34), copper);
    metal = mix(metal, vec3(0.8, 0.72, 0.56), ringAt(0.3, 0.035));
    float share = brass.x / max(brass.y, 1e-4);
    s.albedo = mix(s.albedo, mix(vec3(0.008, 0.006, 0.012), metal * 0.95, share), brass.y);
    s.f0 = mix(s.f0, metal * 0.6 * share, brass.y);
    // Weathered a little, so it stays gold under any sky.
    s.rough = mix(s.rough, 0.2 + rough * 0.45, brass.y);
    s.tilt *= 1.0 - brass.y;
    s.height = mix(s.height, 0.55, brass.y);
    s.shine = mix(s.shine, share, brass.y);
  }
  return s;
}
`;

const MIDNIGHT = /* glsl */ `
float line(float radius, float half_) { return ringAt(radius, half_) + 0.16 * ringAt(radius, half_ * 4.0); }

Floor floorAt() {
  float angle = atan(P.x, P.y);
  Floor s;
  s.albedo = vec3(0.003, 0.006, 0.022);
  s.height = 0.55;
  s.shine = 1.0;
  s.rough = 0.015;
  s.f0 = vec3(0.15, 0.18, 0.28);
  s.tilt = vec2(0.0);
  // Fine scratches, long one way, in two crossing sets.
  if (uDetail > 0.5) {
    mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    vec2 a = P;
    vec2 b = turn * P;
    float one = textureGrad(uMarble, a * vec2(0.035, 1.3), GX * vec2(0.035, 1.3), GY * vec2(0.035, 1.3)).a;
    float two = textureGrad(uMarble, b * vec2(1.1, 0.03), turn * GX * vec2(1.1, 0.03), turn * GY * vec2(1.1, 0.03)).a;
    float scratch = max(one - uRoughMean.g, 0.0) + max(two - uRoughMean.g, 0.0);
    s.rough += scratch * 0.5;
    s.tilt = vec2(one - uRoughMean.g, two - uRoughMean.g) * 0.02;
    s.albedo += vec3(0.02, 0.035, 0.09) * scratch;
  }
  float light = line(16.6, 0.11) + line(13.0, 0.035) + line(12.6, 0.0175) + line(7.0, 0.0175) + line(2.4, 0.05);
  float five = spokeAt(angle - nearest(angle, 12.0, 0.0), 0.1, 13.4, 16.2);
  light += max(five, spokeAt(angle - nearest(angle, 60.0, 0.0), 0.025, 15.6, 16.2));
  vec3 glow = vec3(0.02, 0.44, 1.0) * light * 2.3;
  // Hands and pivot are lit at their edges only, or someone standing there would be cut out of white.
  float whole = max(spokeAt(0.0, 0.08, 0.0, 12.2), spokeAt(-0.1047198, 0.14, 0.0, 9.0));
  float core = max(spokeAt(0.0, 0.05, 0.0, 12.17), spokeAt(-0.1047198, 0.1, 0.0, 8.95));
  float rim = max(whole - core, ringAt(0.42, 0.035)) * step(0.45 - max(FR, FT), R) + ringAt(0.42, 0.035);
  // Little red: the film curve turns a paler blue white.
  glow += vec3(0.2, 0.72, 1.0) * (min(rim, 1.0) * 2.0 + core * step(0.42, R) * 0.22 + discAt(0.42) * 0.05);
  // Stars set in the glass.
  vec2 cell = P / 1.3;
  vec2 id = floor(cell);
  vec2 at = vec2(hash13(vec3(id, 1.0)), hash13(vec3(id, 2.0))) * 0.8 + 0.1;
  float star = 1.0 - smoothstep(0.012, 0.012 + max(FR, FT), length(fract(cell) - at) * 1.3);
  glow += vec3(0.5, 0.65, 1.0) * star * step(R, 16.0) * step(0.55, hash13(vec3(id, 3.0))) * 1.6;
  s.glow = glow;
  return s;
}
`;

const BOILER = /* glsl */ `
Floor floorAt() {
  float angle = atan(P.x, P.y);
  Floor s;
  s.height = 0.55;
  s.glow = vec3(0.0);
  s.shine = 1.0;

  // Plates of 2.4 m with bevelled edges and a brass rivet in each corner.
  vec2 cell = P / 2.4;
  vec2 id = floor(cell);
  vec2 q = (fract(cell) - 0.5) * 2.4;
  vec2 edge = 1.2 - abs(q);
  float fw = max(FR, FT);
  float seam = max(cover(edge.x, 0.035, 1.0 / fw), cover(edge.y, 0.035, 1.0 / fw));
  vec2 bevel = sign(q) * (1.0 - smoothstep(vec2(0.035), vec2(0.14), edge));
  float oil = 0.5;
  float grain = 0.0;
  if (uDetail > 0.5) {
    float stone = textureGrad(uBumps, P / 7.0, GX / 7.0, GY / 7.0).a;
    float veins = textureGrad(uMarble, P / 7.0, GX / 7.0, GY / 7.0).a;
    oil = smoothstep(-0.06, 0.06, veins - uRoughMean.g + (stone - uRoughMean.r) * 0.5);
    grain = textureGrad(uBrass, P / 1.7, GX / 1.7, GY / 1.7).g - uBrassMean.g;
  }
  s.albedo = vec3(0.03, 0.026, 0.03) * (0.75 + 0.6 * hash13(vec3(id, 4.0))) * (1.0 + grain * 0.8) * mix(1.15, 0.6, oil);
  s.rough = mix(0.5, 0.24, oil) + grain * 0.2;
  s.f0 = mix(vec3(0.12, 0.1, 0.11), vec3(0.3, 0.25, 0.22), oil);
  s.tilt = bevel * 0.35 + vec2(grain) * 0.08;
  s.albedo *= 1.0 - 0.8 * seam;
  s.shine = 1.0 - seam;
  float rivet = 1.0 - smoothstep(0.075 - fw * 0.5, 0.075 + fw * 0.5, length(edge - 0.24));
  vec3 brass = vec3(0.75, 0.48, 0.18);
  s.albedo = mix(s.albedo, brass * 0.35, rivet);
  s.f0 = mix(s.f0, brass, rivet);
  s.tilt = mix(s.tilt, sign(q) * (0.24 - edge) * 5.0, rivet);

  // Copper rings.
  float ring = max(max(ringAt(2.6, 0.11), ringAt(8.0, 0.11)), max(ringAt(15.4, 0.11), ringAt(16.7, 0.11)));
  ring = max(ring, ringAt(1.6, 0.09));
  float bed = max(max(ringAt(2.6, 0.18), ringAt(8.0, 0.18)), max(ringAt(15.4, 0.18), ringAt(16.7, 0.18)));
  float spokes = R < 1.55 ? spokeAt(angle - nearest(angle, 16.0, 0.0), 0.06, 0.4, 1.55) : 0.0;
  ring = max(ring, spokes);
  float boss = discAt(2.45);
  s.albedo = mix(s.albedo, vec3(0.2, 0.014, 0.012), boss);
  s.f0 = mix(s.f0, vec3(0.05), boss);
  s.rough = mix(s.rough, 0.14, boss);
  s.tilt *= 1.0 - boss;
  s.shine = mix(s.shine, 1.0, boss);
  s.albedo *= 1.0 - 0.75 * max(bed - ring, 0.0);
  vec3 copper = vec3(0.85, 0.36, 0.17) * (1.0 + grain);
  s.albedo = mix(s.albedo, copper * 0.35, ring);
  s.f0 = mix(s.f0, copper, ring);
  s.rough = mix(s.rough, 0.22, ring);
  s.tilt *= 1.0 - ring;
  // The thin lines of embers along the rings.
  float ember = ringAt(2.6, 0.02) + ringAt(8.0, 0.02) + ringAt(15.4, 0.02) + ringAt(16.7, 0.02);
  s.glow = vec3(1.75, 0.28, 0.0) * ember;

  // Grates over the fire.
  float mid = R < 7.0 ? 4.8 : 10.9;
  float reach = R < 7.0 ? 0.6 : 0.7;
  float slot = nearest(angle, 72.0, 0.0) * R;
  float frame_ = cover(R - mid, reach + 0.08, IR) * cover(slot, 0.028 * R, IT);
  if (frame_ > 0.0) {
    float hole = cover(R - mid, reach, IR) * cover(slot, 0.02 * R, IT);
    float lick = 0.5 + 0.5 * sin(uTime * 5.3 + angle * 17.0 + R * 3.1) * sin(uTime * 3.1 - angle * 29.0);
    // White hot in the middle of a slot, red at its ends.
    float heat = (1.0 - abs(R - mid) / reach) * 0.65 + lick * 0.35;
    // Fire colours are chosen for the film curve, which turns anything much brighter or greener than this cream.
    vec3 fire = mix(vec3(0.9, 0.05, 0.0), vec3(2.1, 0.5, 0.0), heat);
    s.albedo = mix(s.albedo, vec3(0.006, 0.003, 0.003), frame_);
    s.f0 = mix(s.f0, vec3(0.03), frame_);
    s.tilt *= 1.0 - frame_;
    s.glow = mix(s.glow, fire, hole);
    s.shine *= 1.0 - hole;
  }
  return s;
}
`;

/** Stone, grass, boards or wet stone by `uKind`, in the two colours given. */
const PAINTED = /* glsl */ `
uniform vec3 uFloor;
uniform vec3 uFloor2;
uniform float uKind;
uniform float uMirrorAmount;
uniform vec3 uHorizon;
uniform vec3 uLamp;
uniform float uFootlight;
uniform float uShows;
uniform vec4 uAir;

/** A seam at every whole 'every' metres of 'at', where a pixel is w wide. */
float seamAt(float at, float every, float half_, float w) {
  return cover((fract(at / every + 0.5) - 0.5) * every, half_, 1.0 / max(w, 1e-5));
}

Floor floorAt() {
  Floor s;
  s.tilt = vec2(0.0);
  s.height = 0.55;
  s.glow = vec3(0.0);
  float fx = abs(PX.x) + abs(PY.x);
  float fz = abs(PX.y) + abs(PY.y);
  // Small marks give way to their mean before they can sparkle.
  float fine = 1.0 - smoothstep(0.05, 0.12, max(fx, fz));
  float tone = 0.5;
  float shade = 1.0;
  float seam = 0.0;
  float rough = mix(0.5, 0.03, uMirrorAmount);
  if (uKind < 0.5) {
    // Long slabs, the joints running straight across the whole court.
    float row = floor(P.x / 1.6);
    float along = P.y + hash13(vec3(row, 3.0, 1.0)) * 7.0;
    seam = max(seamAt(P.x, 1.6, 0.012, fx), seamAt(along, 7.0, 0.012, fz) * 0.7);
    tone = hash13(vec3(row, floor(along / 7.0), 5.0));
    if (uDetail > 0.5) shade = 0.6 + 0.4 * textureGrad(uStone, P / 3.0, GX / 3.0, GY / 3.0).g / max(uStoneMean.g, 0.01);
  } else if (uKind < 1.5) {
    // Mown in broad stripes, then dabbed with a flat brush: long leaf-shaped strokes, a few of them.
    float sway = P.x + 0.07 * sin(P.y * 1.3);
    float stripe = clamp((abs(fract(sway / 3.6) - 0.5) - 0.25) * 3.6 / max(fx * 2.0, 0.02) + 0.5, 0.0, 1.0);
    float column = floor(sway / 0.45);
    vec2 cell = vec2(sway / 0.45, P.y / 1.9 + hash13(vec3(column, 1.0, 2.0)));
    float own = hash13(vec3(floor(cell), 7.0));
    vec2 in_ = fract(cell) - 0.5 - vec2((hash13(vec3(floor(cell), 8.0)) - 0.5) * 0.5, 0.0);
    float dab = 1.0 - smoothstep(0.85, 1.0, abs(in_.x) / 0.2 + in_.y * in_.y * 6.0);
    tone = clamp(stripe * 0.7 + 0.15 + dab * (step(0.7, own) - step(own, 0.25)) * 0.4 * fine, 0.0, 1.0);
    rough = 0.95;
  } else if (uKind < 2.5) {
    // Boards, their ends staggered from row to row.
    float row = floor(P.y / 0.34);
    float along = P.x + hash13(vec3(row, 2.0, 9.0)) * 3.4;
    seam = max(seamAt(P.y, 0.34, 0.007, fz), seamAt(along, 3.4, 0.007, fx));
    tone = hash13(vec3(row, floor(along / 3.4), 4.0));
    if (uDetail > 0.5) {
      float grain = textureGrad(uMarble, P * vec2(0.09, 1.1), GX * vec2(0.09, 1.1), GY * vec2(0.09, 1.1)).a;
      shade = 1.0 + (grain - uRoughMean.g) * 1.2;
    }
  } else {
    // Broad slabs, rained on: the water lies unevenly and breaks what it mirrors.
    float row = floor(P.y / 1.4);
    float along = P.x + 1.05 * mod(row, 2.0);
    seam = max(seamAt(P.y, 1.4, 0.012, fz), seamAt(along, 2.1, 0.012, fx));
    tone = hash13(vec3(row, floor(along / 2.1), 6.0));
    if (uDetail > 0.5) {
      vec4 bumps = textureGrad(uBumps, P / 2.6, GX / 2.6, GY / 2.6);
      shade = 0.55 + bumps.z * 0.8;
      s.tilt = (bumps.xy * 2.0 - 1.0) * 0.07 * NEAR;
      rough += max(bumps.a - uRoughMean.r, 0.0) * 0.5;
    }
  }
  s.albedo = mix(uFloor, uFloor2, tone) * shade * (1.0 - 0.6 * seam);
  s.rough = rough;
  s.f0 = vec3(mix(0.02, 0.08, uMirrorAmount));
  s.shine = (1.0 - seam) * step(0.001, uMirrorAmount);
  // The footlights' pool along the foot of the wall.
  float foot = smoothstep(11.0, 17.0, R);
  s.glow = uLamp * uFootlight * foot * foot * 0.07 + s.albedo * uShows * (1.0 - foot * 0.6);
  return s;
}
`;

/** `under`: GLSL for how the fighters darken this place. */
const main = (under: string): string => /* glsl */ `
vec3 look(vec2 at, float lod) { return textureLod(uMirror, at, lod).rgb; }

/** The mirrored scene, or the photograph of the surroundings while reflections are off. A rough surface smears it toward the viewer. */
vec3 mirrored(vec3 n, vec3 ray, float rough, float far) {
  if (uMirrorOn < 0.5) {
    if (uSurroundingsLod <= 0.0) return vec3(0.0);
    return textureLod(uSurroundings, ray, sqrt(rough) * uSurroundingsLod * 0.85).rgb;
  }
  // The slope of the surface bends what is seen, most where it is steep.
  vec4 q = uMirrorMatrix * vec4(vWorld + vec3(n.x, 0.0, n.z) * 0.9, 1.0);
  vec2 uv = q.xy / q.w;
  vec2 texel = uMirrorTexel;
  float lod = rough * 6.0;
  // The picture is smaller than the screen and has stair steps: a few taps, wider with distance, read as glass.
  #if STYLE == 1
    // Black glass is all mirror, and the smaller picture's stair steps run right across it, along the foot of the
    // wall: long flat treads. Looks spread sideways, over a tread's length far off, turn them back into a slope.
    float wide = texel.x * (0.6 + 1.8 * smoothstep(7.0, 17.0, far));
    vec3 smeared = vec3(0.0);
    for (int i = 0; i < 6; i++) smeared += look(uv + vec2((float(i) - 2.5) * wide, (fract(float(i) * 0.618) - 0.5) * texel.y * 1.6), lod);
    return smeared / 6.0;
  #endif
  if (rough < 0.07) {
    vec2 a = texel * vec2(0.3, 0.85) * (1.0 + far * 0.025);
    vec3 soft = look(uv + a, lod) + look(uv - a, lod);
    if (uDetail <= 0.5) return soft * 0.5;
    vec2 b = vec2(a.y * texel.x / texel.y, -a.x * texel.y / texel.x);
    return (soft + look(uv + b, lod) + look(uv - b, lod)) * 0.25;
  }
  float spread = min(rough, 0.6) * 0.3;
  uv.x += n.x * 0.02;
  // Two looks are too few to scatter from pixel to pixel without leaving dots: they read a softer size instead.
  if (uDetail <= 0.5) return (look(uv + vec2(-texel.x, -0.1 * spread), lod + 1.0) + look(uv + vec2(texel.x, 0.4 * spread), lod + 1.0)) * 0.5;
  // Neighbouring pixels start at different heights, so the samples blend into a smear and not into copies.
  // Each reads a size that reaches over the gap to the next: finer, and the gaps show as a weave of dots.
  lod = max(lod, log2(spread / 3.0 / texel.y));
  vec2 at = uv + vec2(-texel.x, (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.25 - 0.35) * spread);
  vec2 on = vec2(2.0 * texel.x, 0.25 * spread);
  return (look(at, lod) + look(at + on, lod) + look(at + vec2(0.0, 2.0 * on.y), lod) + look(at + vec2(on.x, 3.0 * on.y), lod)) * 0.25;
}

/** Rings running out over the water: a slope for the reflection and a thin bright crest. */
vec3 rings() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 ring = uRipples[i];
    if (ring.w <= 0.0) continue;
    vec2 from = P - ring.xy;
    float d = length(from);
    float off = d - 0.15 - ring.z * 2.0;
    if (abs(off) > 0.45) continue;
    float fade = ring.w * (1.0 - ring.z / 1.2) * exp(-off * off * 22.0);
    float wave = off * 26.0;
    sum.xy += from / max(d, 1e-3) * (sin(wave) * fade * 0.22);
    sum.z += pow(max(cos(wave), 0.0), 12.0) * fade;
  }
  return sum;
}

void main() {
  P = vWorld.xz;
  PX = dFdx(P);
  PY = dFdy(P);
  R = length(P);
  float edge = revealEdge(R);
  #if STYLE == 4
    // Past the pier's edge the plate lies lower: the sea, which needs none of what follows.
    if (vWorld.y < -0.25) {
      gl_FragColor = vec4(mix(seaAt(), uEdgeColor, edge), 1.0);
      #include <colorspace_fragment>
      return;
    }
  #endif
  RAD = P / max(R, 1e-3);
  TAN = vec2(RAD.y, -RAD.x);
  FR = abs(dot(RAD, PX)) + abs(dot(RAD, PY));
  FT = abs(dot(TAN, PX)) + abs(dot(TAN, PY));
  IR = 1.0 / max(FR, 1e-5);
  IT = 1.0 / max(FT, 1e-5);
  // Seen flat, a pixel covers a long sliver of floor and the pictures would be read all along it, up to eight times.
  // Its short side is widened until three reads do, which costs a little sharpness far off.
  float xx = PX.x * PX.x + PY.x * PY.x;
  float xz = PX.x * PX.y + PY.x * PY.y;
  float zz = PX.y * PX.y + PY.y * PY.y;
  float spread = length(vec2(0.5 * (xx - zz), xz));
  float long2 = 0.5 * (xx + zz) + spread;
  float long1 = sqrt(long2);
  GX = PX;
  GY = PY;
  if (long2 - 2.0 * spread < long2 / 9.0) {
    vec2 way = normalize((xx > zz ? vec2(long2 - zz, xz) : vec2(xz, long2 - xx)) + vec2(1e-12, 0.0)) * long1;
    GX = way;
    GY = vec2(-way.y, way.x) / 3.0;
  }
  NEAR = 1.0 - smoothstep(0.025, 0.04, long1);
  #if STYLE == 0 || STYLE >= 4
    LEVEL = texture2D(uPuddle, P / ${f(PUDDLE_SPAN)} + 0.5).r;
  #endif

  Floor s = floorAt();
  float water = 0.0;
  float crest = 0.0;
  #if STYLE == 0 || STYLE == 4 || STYLE == 6
    // Joints and low stones fill first.
    float depth = LEVEL + (0.55 - s.height) * 0.16;
    water = smoothstep(${f(WATER_FROM)}, ${f(WATER_TO)}, depth);
    float damp = smoothstep(${f(WATER_FROM - 0.2)}, ${f(WATER_FROM)}, depth);
    s.albedo *= mix(1.0, 0.62, damp) * mix(1.0, 0.6, water);
    s.rough *= mix(1.0, 0.5, damp);
    s.rough = mix(s.rough, 0.015, water);
    s.tilt *= 1.0 - water;
    s.shine = mix(s.shine, 1.0, water);
    s.f0 = max(s.f0, vec3(0.07 * water));
  #elif STYLE == 1
    water = 1.0;
  #endif
  #if STYLE < 2 || STYLE == 4 || STYLE == 6
    if (uRippling > 0.5 && water > 0.0) {
      vec3 ripple = rings() * water;
      s.tilt += ripple.xy;
      crest = ripple.z;
    }
  #endif

  vec3 n = normalize(vec3(s.tilt.x, 1.0, s.tilt.y));
  vec3 view = cameraPosition - vWorld;
  float far = length(view);
  view /= far;
  float facing = max(dot(n, view), 0.0);
  float graze = (1.0 - facing) * (1.0 - facing);
  graze *= graze * (1.0 - facing);
  // A rough surface never turns into a mirror, however flat the view.
  vec3 fresnel = s.f0 + max(vec3(1.0 - s.rough * 1.25) - s.f0, 0.0) * graze;
  float occlusion = ${under};
  float shade = 1.0;
  #if STYLE == 0
    // Nothing casts farther in than this, and no lamp reaches: most of the floor is spared both.
    if (R > 10.0) shade = longShadow(vWorld);
    occlusion *= 1.0 - 0.45 * smoothstep(16.35, 17.0, R);
  #elif STYLE == 4
    // Wet wood shows the dark under a body less than stone does, so it is laid on twice.
    occlusion *= occlusion * (1.0 - 0.45 * smoothstep(16.35, 17.0, R));
  #elif STYLE == 5
    occlusion *= 1.0 - 0.35 * smoothstep(16.35, 17.0, R) * (1.0 - smoothstep(17.6, 19.0, R));
  #endif
  // In the full shadow of the wall or a post there is nothing left for the shadow map to take.
  vec3 sun = shade > 0.0 ? sunLight() * shade : vec3(0.0);
  // From straight above, and what each metre of slope adds to it: the chip needs neither anew in every pixel.
  vec3 above = vSky + vSkyX * n.x + vSkyZ * n.z;
  #if STYLE == 0
    // Violet in the shade, warm in the sun. Under water the sun's light runs in moving lines, fainter where the water is thin.
    vec3 direct = sun * max(dot(n, SUN), 0.0) * vec3(1.1, 1.0, 0.88) * 1.25;
    if (water > 0.0 && direct.r > 0.0) direct *= mix(1.0, causticUnder(P + s.tilt * 0.8), smoothstep(0.2, 1.0, water));
    vec3 around = above * vec3(0.88, 0.86, 1.4) * 1.35 + (R > 11.0 ? lampLight(vWorld, n) : vec3(0.0));
  #else
    vec3 direct = sun * max(dot(n, SUN), 0.0);
    vec3 around = above;
  #endif
  vec3 light = around * allAround() + direct;

  vec3 col = s.albedo * light * occlusion * (1.0 - fresnel);
  // Lifted, or a wet floor would hardly show from a standing camera's height.
  vec3 reflectance = min(fresnel * 1.6, vec3(1.0)) * s.shine;
  vec3 ray = reflect(-view, n);
  ray.y = abs(ray.y);
  #if STYLE == 3
    reflectance *= uMirrorAmount;
    vec3 seen = uMirrorAmount > 0.0 ? mirrored(n, ray, s.rough, far) : vec3(0.0);
  #elif STYLE == 5 || STYLE == 7
    // Dry but for a little ice or the shine of the spotlight: nowhere else is anything looked up.
    vec3 seen = s.shine > 0.0 ? mirrored(n, ray, s.rough, far) : vec3(0.0);
  #else
    vec3 seen = mirrored(n, ray, s.rough, far);
  #endif
  #if STYLE == 1
    // Black glass mirrors little seen from above and much seen flat, and near the camera no light in it
    // may rival the fighters: bright ones are bent down, dim shapes like theirs pass as they are.
    reflectance = min((s.f0 + (1.0 - s.f0) * pow(1.0 - facing, 3.0) * smoothstep(4.0, 22.0, far)) * 1.6, vec3(1.0));
    float limit = mix(0.22, 2.5, smoothstep(6.0, 26.0, far));
    seen /= 1.0 + max(seen.r, max(seen.g, seen.b)) / limit;
  #endif
  col += seen * reflectance * mix(1.0, occlusion, 0.6);
  // Capped, or the sun's image in the brass of the middle would swallow a fighter.
  col += min(sun * sunGlint(n, view, s.rough) * fresnel * s.shine * (1.0 - s.rough), vec3(0.9));
  col += (vec3(0.25) + seen * 0.6) * crest;
  if (uFlashColor.r + uFlashColor.g + uFlashColor.b > 0.0) {
    col += s.albedo * flashLight(vWorld, n) * occlusion;
    // Water, glass and polish throw it at the viewer; dry stone only faintly.
    col += flashGlint(vWorld, ray, s.rough) * (reflectance + 0.12 * s.shine) * mix(5.0, 1.0, smoothstep(0.02, 0.5, s.rough));
  }
  col += s.glow;
  #if STYLE == 3
    col = mix(col, uHorizon, uAir.w * smoothstep(7.0, 34.0, far));
  #endif
  gl_FragColor = vec4(mix(col, uEdgeColor, edge), 1.0);
  #include <colorspace_fragment>
}
`;

/** The light from above, read at the corners of the floor: it is the same all over it. */
export const FLOOR_VERTEX = `#define FLOOR\n${COURT_VERTEX}`;

export type FloorStyle = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** The places' own floors darken what they add under the fighters as well, so they work that out and `main` takes it over. */
const PLACE_PARS = '/** How the fighters darken this place, filled once by floorAt. */\nfloat UNDER;';

export function floorFragment(style: FloorStyle): string {
  const ofPlace = style >= 4;
  return [
    `#define STYLE ${style}`,
    COURT_PARS,
    'flat varying vec3 vSky;\nflat varying vec3 vSkyX;\nflat varying vec3 vSkyZ;',
    REVEAL_PARS,
    PARS,
    ...(ofPlace ? [PLACE_PARS] : []),
    [DUSK, MIDNIGHT, BOILER, PAINTED, HARBOUR_FLOOR, GROVE_FLOOR, STATION_FLOOR, PLAYHOUSE_FLOOR][style],
    main(ofPlace ? 'UNDER' : 'contactShade(vWorld)'),
  ].join('\n');
}
