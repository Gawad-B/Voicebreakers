import { FLASH_GLSL } from '../shared';
import { PLACE_LIGHT_GLSL } from './placeLight';

/** Metres a thing that gives light is drawn in front of its place, so the body it hits does not swallow half of it. */
const PULL = 0.35;

export const PARTICLE_VERTEX = /* glsl */ `
${FLASH_GLSL}
${PLACE_LIGHT_GLSL}
attribute vec3 iPlace;
attribute vec3 iAxis;
/** Size, width over length, angle, shape. */
attribute vec4 iForm;
attribute vec4 iPaint;
/** Age 0..1, seed, how it is turned, brightness of its own. */
attribute vec4 iExtra;
varying vec2 vP;
varying vec4 vColor;
varying vec3 vShade;
/** The world's up in the particle's own two directions. */
varying vec2 vUp;
varying vec4 vData;
varying float vHot;

vec3 hue(vec3 c) { return c / max(max(c.r, c.g), max(c.b, 1e-3)); }

void main() {
  float t = iExtra.x;
  float orient = iExtra.z;
  float shape = iForm.w;
  float size = iForm.x;
  vP = position.xy;
  vData = vec4(t, iExtra.y, shape, iExtra.w);
  vec2 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy;
  up = length(up) > 1e-4 ? normalize(up) : vec2(0.0, 1.0);
  vec2 corner = position.xy * vec2(size, size * iForm.y);
  vec2 ax = vec2(cos(iForm.z), sin(iForm.z));
  if (orient > 2.5) {
    ax = vec2(up.y, -up.x);
    // Grown from its foot.
    if (orient < 3.5) corner.y = (position.y + 1.0) * size * iForm.y;
    else {
      // A page turning: narrow edge on, wide flat on.
      corner = position.xy * vec2(size * iForm.y * (0.3 + 0.7 * abs(cos(t * 8.0 + iExtra.y * 6.0))), size);
    }
  } else if (orient > 0.5 && orient < 1.5) {
    // Long axis along the motion as it appears on screen.
    vec2 along = (viewMatrix * vec4(iAxis, 0.0)).xy;
    ax = length(along) > 1e-4 ? normalize(along) : up;
  }
  vec2 ay = vec2(-ax.y, ax.x);
  vUp = vec2(dot(up, ax), dot(up, ay));

  vec4 view = viewMatrix * vec4(iPlace, 1.0);
  if (orient > 1.5 && orient < 2.5) {
    float c = cos(iForm.z);
    float s = sin(iForm.z);
    vec2 turned = mat2(c, s, -s, c) * corner;
    view = viewMatrix * vec4(iPlace + vec3(turned.x, 0.0, turned.y), 1.0);
  } else {
    view.xy += ax * corner.x + ay * corner.y;
    if (orient > 3.5) view.x += iForm.z * sin(3.14159 * t);
    // Scaling the whole place keeps it where it was on screen and only brings it nearer.
    if (iExtra.w > 0.0 || (shape > 5.5 && shape < 6.5)) view.xyz *= 1.0 - ${PULL.toFixed(3)} / max(-view.z, 1.0);
  }

  vColor = iPaint;
  vShade = iPaint.rgb;
  vHot = 0.0;
  if (iExtra.w <= 0.0 && !(shape > 5.5 && shape < 6.5)) {
    // What takes light: the sky's or the surroundings' from above and below, the sun from above, the flash from nearby.
    vec3 above;
    vec3 below;
    vec3 sun;
    placeLight(above, below, sun);
    vec3 near = uFlashPlace - iPlace;
    vec3 flash = uFlashColor * 0.4 / (1.0 + dot(near, near));
    vColor.rgb = min(iPaint.rgb * (above * 1.3 + below * 0.4 + sun * 0.42 + flash), vec3(0.92));
    vShade = min(iPaint.rgb * (mix(below, above, 0.45) * 1.25 + sun * 0.08 + flash * 0.6), vec3(0.85));
    float hot = hotPlace(above);
    if (shape > 6.5 && shape < 8.5) {
      // Water takes its colour from what is around it: the far side of the place, a little darker at the foot.
      vec3 far = above;
      if (uSurroundingsLod > 0.0) {
        vec3 way = normalize(iPlace - cameraPosition);
        way.y = 0.12;
        far = textureLod(uSurroundings, normalize(way), uSurroundingsLod * 0.6).rgb;
      }
      vec3 tint = mix(vec3(1.0), sqrt(iPaint.rgb), 0.4);
      vColor.rgb = min(hue(far) * tint * 0.9 + flash, vec3(0.92));
      vShade = vColor.rgb * 0.78;
    } else {
      vHot = hot;
      float grey = dot(vColor.rgb, vec3(0.3333)) * 1.35;
      vColor.rgb = mix(vColor.rgb, vec3(grey), 0.35 * hot);
      vShade = mix(vShade, vShade * vec3(0.3, 0.38, 0.8) + vec3(0.012, 0.012, 0.04), hot);
    }
  }
  gl_Position = projectionMatrix * view;
}
`;

/** Drawn shapes: hard where they lead, breaking up where they end. */
export const PARTICLE_FRAGMENT = /* glsl */ `
varying vec2 vP;
varying vec4 vColor;
varying vec3 vShade;
varying vec2 vUp;
varying vec4 vData;
varying float vHot;

float cut(float d) { float w = max(fwidth(d), 1e-4); return 1.0 - smoothstep(-w, w, d); }
float rand(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

float blob(vec2 p, float seed) {
  float d = length(p) - 0.52;
  for (int i = 0; i < 5; i++) {
    float a = seed * 6.28 + float(i) * 1.2566;
    d = min(d, length(p - vec2(cos(a), sin(a)) * 0.48) - (0.26 + 0.18 * fract(seed * 7.0 + float(i) * 0.37)));
  }
  return d;
}

/** A star of uneven spikes, longest where the blow goes. Returns the distance and how far the spikes reach here. */
vec2 star(vec2 p, float t, float seed, float count, float opening) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float u = (a / 6.2831853 + seed) * count;
  float own = rand(mod(floor(u), count) + seed * 31.0);
  float tooth = pow(max(0.0, 1.0 - abs(fract(u) - 0.5) * 2.0), 2.0);
  float reach = mix(0.2 * (1.0 - t * 0.5), (0.45 + 0.55 * own) * (0.76 + 0.24 * cos(a)), tooth);
  // The middle opens as it ages, leaving the points to fly on.
  return vec2(max(r - reach, (t * opening - 0.3) - r), reach);
}

/** The near side of a ring on the floor seen from a little above: lowest in the middle. */
float footLine(float x) { return 0.45 * x * x; }

/**
 * A thrown-up sheet of water: four broad tongues of unequal height leaning out from a round wall, and a bead coming off
 * each. p is in half widths, its foot at y = 0. Returns the distance to the sheet and to the nearest bead.
 */
vec2 water(vec2 p, float t, float seed) {
  float rise = smoothstep(0.0, 0.2, t + 0.04);
  float fall = 1.0 - smoothstep(0.35, 1.0, t) * 0.8;
  float wall = (0.21 + 0.04 * sin(p.x * 9.0 + seed * 20.0)) * rise * fall;
  float low = footLine(p.x);
  // Thinning to nothing at the sides, so they are round.
  float d = max(p.y - low - wall * sqrt(max(0.0, 1.0 - p.x * p.x * 2.0)), abs(p.x) - 0.71);
  float drop = 1.0;
  float loose = clamp((t - 0.16) * 1.8, 0.0, 1.0);
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    float x = -0.45 + n * 0.3 + (rand(seed * 17.0 + n) - 0.5) * 0.1;
    // Neighbours are never the same height.
    float peak = 0.34 + 0.22 * mod(n + floor(seed * 4.0), 2.0) + 0.26 * rand(seed * 29.0 + n * 3.0);
    float high = peak * rise * fall;
    float s = clamp(p.y / max(high, 0.01), 0.0, 1.0);
    float along = mix(x * 0.75, x * 1.55, s * s);
    float wide = mix(0.23, 0.075, s) + 0.035 * smoothstep(0.7, 1.0, s);
    float one = length(vec2(p.x - along, max(p.y - high, 0.0))) - wide;
    float h = clamp(0.5 + 0.5 * (d - one) / 0.07, 0.0, 1.0);
    d = mix(d, one, h) - 0.07 * h * (1.0 - h);
    if (loose > 0.0) {
      vec2 bead = vec2(x * (1.6 + 0.3 * loose), peak * (1.0 + 0.16 * loose - 0.45 * loose * loose) + 0.05);
      drop = min(drop, length(p - bead) - 0.085 * (1.0 - 0.45 * loose));
    }
  }
  // It lifts off its foot as it falls.
  return vec2(max(d, low + max(0.0, (t - 0.45) * 0.6) - p.y), drop);
}

void main() {
  float t = vData.x;
  float seed = vData.y;
  float shape = vData.z;
  float glow = vData.w;
  vec2 p = vP;
  float r = length(p);
  vec3 col = vColor.rgb;
  float alpha = vColor.a;
  // Signed distance to the outline, negative inside.
  float d = 1.0;
  float core = 0.0;
  // How white-hot that core is.
  float heat = 6.0;

  if (shape < 0.5) {
    vec2 s = star(p, t, seed, 7.0 + floor(seed * 4.0), 0.9);
    d = s.x;
    core = cut(r - min(0.13 + 0.24 * s.y, 0.37) * (1.0 - t * 0.8));
  } else if (shape < 1.5) {
    float a = atan(p.y, p.x);
    // Heavy where it drives into, thin behind, and breaking up from behind.
    float front = 0.5 + 0.5 * cos(a);
    float outer = 0.95 + 0.018 * sin(a * 5.0 + seed * 20.0);
    float thick = (0.015 + 0.07 * front * front) * (1.0 - t) + 0.012;
    float broken = (sin(a * 7.0 + seed * 30.0) + 0.6 * sin(a * 3.0 + seed * 11.0)) * 0.12 + t * 0.55 - 0.18 - front * 0.22;
    d = max(max(r - outer, outer - thick - r), broken);
    core = cut(abs(r - (outer - thick * 0.4)) - thick * 0.25) * front;
    heat = 3.5;
  } else if (shape < 2.5) {
    float x = clamp(p.x * 0.5 + 0.5, 0.0, 1.0);
    float half_ = 0.95 * pow(x, 1.6) * sqrt(max(0.0, 1.0 - p.x * p.x * p.x * p.x));
    d = abs(p.y) - half_;
    core = cut(abs(p.y) - half_ * 0.5) * step(-0.15, p.x);
  } else if (shape < 3.5) {
    d = blob(p, seed);
    // Full at the front, holes and a ragged end at the back.
    d = max(d, (t * 0.9 - 0.3) - length(p - vec2(-0.45, 0.3 * sin(seed * 40.0))));
    d = max(d, (t - 0.5) - length(p - vec2(0.05, -0.35 * cos(seed * 23.0))));
    d = max(d, -p.x - (1.5 - t * 1.4));
    float lit = smoothstep(-0.07, 0.07, dot(p, vUp) + 0.09 * sin(p.x * 7.0 + p.y * 5.0 + seed * 9.0) + 0.06);
    col = mix(vShade, col, lit);
    float edge = smoothstep(-0.1, -0.06, d);
    col = mix(col * mix(1.0, 0.6, edge), vec3(0.03, 0.016, 0.06), edge * vHot);
  } else if (shape < 4.5) {
    d = abs(p.x + p.y * 0.35) * 1.15 + abs(p.y) * 1.5 - 0.95;
    if (glow > 0.0) core = cut(d + 0.55);
    else col = mix(vShade, col, step(0.0, dot(p, vUp)));
  } else if (shape < 5.5) {
    // A crescent with a hot leading edge and two thinner strokes behind it.
    float a = atan(p.y, p.x);
    float width = max(0.0, 1.0 - a * a / (4.4 * (1.0 - t * 0.55) * (1.0 - t * 0.55)));
    float in_ = 0.95 - r;
    float lead = max(-in_, in_ - 0.17 * width * (1.0 - t * 0.5));
    float second = abs(in_ - 0.26) - 0.04 * width * (1.0 - t);
    float third = abs(in_ - 0.4) - 0.022 * width * (1.0 - t);
    d = max(min(lead, min(second, third)), 0.01 - width);
    core = cut(max(-in_ + 0.015, in_ - 0.045 * width));
    heat = 4.5;
  } else if (shape < 6.5) {
    d = star(p, t, seed, 5.0 + floor(seed * 3.0), 1.05).x;
  } else if (shape < 7.5) {
    // A small solid drop with one glint.
    d = r - 0.88;
    col = mix(col, vec3(0.97), 0.4 + 0.6 * cut(length(p - vec2(0.3, 0.3)) - 0.24));
  } else if (shape < 8.5) {
    // Water: seen through, bright only along its upper lip, and melting into the floor over its lowest third.
    vec2 q = vec2(p.x, (p.y + 1.0) * 0.55);
    vec2 w = water(q, t, seed);
    d = w.x;
    float up = q.y - footLine(q.x);
    float lip = (1.0 - cut(water(q + vec2(0.0, 0.045), t, seed).x)) * smoothstep(0.1, 0.4, up);
    col = mix(mix(vShade, col, smoothstep(0.05, 0.55, up)), mix(col, vec3(0.97), 0.65), lip);
    alpha *= mix(0.62, 1.0, lip) * smoothstep(0.0, 0.27, up);
    // The beads off the tips are solid, laid over the sheet so that no rim of it shows round them.
    float bead = cut(w.y);
    col = mix(col, mix(vColor.rgb, vec3(0.97), 0.4 + 0.6 * cut(w.y + 0.055)), bead);
    alpha = mix(alpha * cut(d), vColor.a, bead);
    d = -1.0;
  } else if (shape < 9.5) {
    float half_ = (1.0 - p.y * p.y) * 0.95;
    d = abs(p.x) - half_;
    core = cut(abs(p.x - half_ * 0.45) - half_ * 0.18);
    col *= mix(0.4, 0.85, step(0.0, p.x));
    heat = 3.5;
  } else if (shape < 10.5) {
    // A tongue of fire standing on its foot, forking as it licks upward.
    float y = p.y * 0.5 + 0.5;
    float x = p.x - 0.22 * sin(y * 5.0 - t * 16.0 + seed * 9.0) * y;
    float tall = pow(max(0.0, 1.0 - y), 0.8) * smoothstep(-0.05, 0.22, y);
    float side = abs(abs(x) - 0.42 * y) - 0.3 * pow(max(0.0, 0.78 - y), 0.7) * smoothstep(-0.05, 0.22, y);
    d = min(abs(x) - 0.82 * tall, side);
    // It lifts off the floor as it dies.
    d = max(d, (t * 1.25 - 0.55) - y);
    core = cut(max(abs(x) - 0.38 * pow(max(0.0, 0.62 - y), 0.6) * smoothstep(0.0, 0.2, y), y - 0.6));
    col *= mix(1.0, 0.4, smoothstep(0.15, 0.85, y));
    heat = 4.0;
  } else {
    // A six-sided plate: the guard that took the blow.
    float a = atan(p.y, p.x);
    float six = max(abs(p.x) * 0.866 + abs(p.y) * 0.5, abs(p.y));
    float thick = 0.15 * (1.0 - t) + 0.03;
    float gaps = (t * 0.55 - 0.3) - abs(sin(a * 3.0 + seed * 6.0)) * 0.3;
    d = max(min(max(six - 0.95, 0.95 - thick - six), abs(six - 0.58) - thick * 0.3), gaps);
    core = cut(abs(six - (0.95 - thick * 0.35)) - thick * 0.22);
    float fill = step(six, 0.95) * 0.2 * (1.0 - t);
    if (cut(d) < fill) { d = -1.0; alpha *= fill; }
  }

  alpha *= cut(d);
  if (alpha < 0.004) discard;
  // Light is nearly all added, with a little of the picture behind taken away so it reads against a bright sky.
  float cover = 1.0;
  if (glow > 0.0) {
    col = mix(col, mix(vec3(heat), col * heat * 0.4, 0.12), core);
    cover = mix(0.72, 1.0, core);
  }
  gl_FragColor = vec4(col * alpha, alpha * cover);
}
`;
