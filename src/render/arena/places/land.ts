/**
 * One program that paints everything upright in the places on land, sky and all: matt paint under one light, paper,
 * things that shine, fog with the distance. A place brings its colours, not a program.
 */
import {
  BufferAttribute, BufferGeometry, Color, SphereGeometry, Vector4, type IUniform, type ShaderMaterial, type Texture,
} from 'three';
import { SUN_DIR } from '../../sun';
import { paintPiece } from '../geometry';
import { NOISE_BELOW } from '../noise';
import { paintMaterial } from '../paint';
import type { Reveal } from '../reveal';
import { SKY_METRIC, SKY_PARS } from '../sky';

/** What a corner is made of, and what its `param` then says. */
export const MATTE = 0; // how far it swings in the wind, in metres
export const CARD = 1; // how far it turns about its pivot, in radians
export const GLOW = 2; // how bright it is
export const FALL = 3; // how fast it falls, in metres a second
export const SKY = 4;
export const RING = 5; // a post of the ring or what is slung between two: its pivot gives the two posts' bearings
export const GHOST = 6; // there only while the place says so
export const FIGURE = 7; // cardboard with a painted face: for the head, the height of the neck it turns on

/** How far out the posts of a ring stand. */
export const RING_RADIUS = 17.3;

/** Linear colour, which may be brighter than 1. */
export type Rgb = readonly [number, number, number];

export interface Air {
  /** The fog at the horizon, the sky above it and straight up. */
  low: Rgb;
  high: Rgb;
  zenith: Rgb;
  /** Torn cloud, and how much of the sky it takes, 0 to about 0.3. */
  cloud: Rgb;
  cover: number;
  /** Light on what faces the sun or moon, and on everything from all round. */
  sun: Rgb;
  shade: Rgb;
  /** Fog begins and is thickest at these distances from the middle, and takes this much then. */
  haze: readonly [from: number, to: number, most: number];
  /** Up to three lamps, `[x, y, z, strength]`, and their colour. */
  lamps: readonly (readonly [number, number, number, number])[];
  lamp: Rgb;
}

/**
 * A piece of a place's scenery: one colour, what it is made of, and the number that goes with that (which may differ
 * from corner to corner: it is asked with the corner's `uv`). `pivot` is the upright line a card turns about, or
 * a falling thing's x and first height.
 */
export function piece(
  geometry: BufferGeometry, color: number | Color, kind: number,
  param: number | ((u: number, v: number) => number) = 0, pivot: readonly [number, number] = [0, 0],
): BufferGeometry {
  const painted = paintPiece(geometry, color);
  const uv = painted.getAttribute('uv');
  const tags = new Float32Array(uv.count * 2);
  const pivots = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    tags[i * 2] = kind;
    tags[i * 2 + 1] = typeof param === 'number' ? param : param(uv.getX(i), uv.getY(i));
    pivots[i * 2] = pivot[0];
    pivots[i * 2 + 1] = pivot[1];
  }
  painted.setAttribute('aTag', new BufferAttribute(tags, 2));
  painted.setAttribute('aPivot', new BufferAttribute(pivots, 2));
  return painted;
}

/** The sky as a piece like any other, wound to be seen from inside. Merged last, so what hides it is drawn first. */
export function skyPiece(): BufferGeometry {
  return piece(new SphereGeometry(500, 24, 14).scale(-1, 1, 1), 0xffffff, SKY);
}

const colour = ([r, g, b]: Rgb): IUniform<Color> => ({ value: new Color().setRGB(r, g, b) });

export function landMaterial(
  reveal: Reveal, time: IUniform<number>, noise: Texture, air: Air, ghost: IUniform<number> = { value: 0 },
): ShaderMaterial {
  const lamps = [0, 1, 2].map((i) => new Vector4(...(air.lamps[i] ?? [0, 0, 0, 0])));
  return paintMaterial({
    reveal,
    uniforms: {
      uTime: time, uNoise: { value: noise },
      uLow: colour(air.low), uHigh: colour(air.high), uZenith: colour(air.zenith), uCloud: colour(air.cloud),
      uCover: { value: air.cover }, uSun: colour(air.sun), uShade: colour(air.shade), uLamp: colour(air.lamp),
      uLamps: { value: lamps }, uHaze: { value: [...air.haze] }, uGhost: ghost,
    },
    vertexColors: true, isWall: true, wallAt: 'vCut', flash: true,
    // The sky's part of the reveal circle fits the other worlds' skies, the rest is cut where it stands.
    metric: `(abs(vKind - 4.0) < 0.5 ? ${SKY_METRIC} : length(vWorld.xz))`,
    vertexPars: `attribute vec2 aTag; attribute vec2 aPivot; uniform float uGhost;
      varying float vKind; varying float vParam; varying vec2 vPivot; varying vec3 vCut;`,
    vertex: /* glsl */ `
      vKind = aTag.x;
      vParam = aTag.y;
      vPivot = aPivot;
      if (aTag.x < 0.5) {
        float sway = sin(uTime * 1.1 + wp.y * 0.5 + (wp.x + wp.z) * 0.23) * aTag.y;
        wp.x += sway;
        wp.z += sway * 0.7;
      } else if (aTag.x < 1.5) {
        // Near the camera one would hide a fighter from it: there the card and its thread draw in to nothing. Along the
        // ground, so that the mirror, whose camera is under it, leaves out the same ones.
        float whole = smoothstep(9.0, 11.0, distance(aPivot, cameraPosition.xz));
        // One wind turns them all, each a little behind or ahead of its neighbour.
        float a = (sin(uTime * 0.42 + (aPivot.x + aPivot.y) * 0.09) * 0.8 + sin(uTime * 0.9 + aPivot.x * 2.3 + aPivot.y * 1.7) * 0.45) * aTag.y;
        vec2 from = wp.xz - aPivot;
        float s = sin(a);
        float c = cos(a);
        wp.xz = aPivot + vec2(c * from.x - s * from.y, s * from.x + c * from.y) * whole;
      } else if (aTag.x > 2.5 && aTag.x < 3.5) {
        // Its pivot says where it is and how high it began: the whole of it moves by that, or it would tear.
        wp.y += mod(aPivot.y - uTime * aTag.y, 7.0) - aPivot.y;
        wp.x += sin(uTime * 0.6 + aPivot.x * 3.0 + aPivot.y) * 0.3;
      } else if (aTag.x > 5.5 && aTag.x < 6.5) {
        wp.y -= (1.0 - uGhost) * 60.0;
      } else if (aTag.x > 6.5 && aTag.y > 0.0) {
        // The head turns after the middle of the fight, which is some way down the camera's line of sight.
        vec2 middle = cameraPosition.xz - vec2(viewMatrix[0][2], viewMatrix[2][2]) * 9.0;
        vec2 to = normalize(middle - aPivot);
        vec2 ahead = normalize(-aPivot);
        float turn = clamp((ahead.x * to.y - ahead.y * to.x) * 2.6, -0.8, 0.8);
        // It leans toward them across its shoulders, and foreshortens as it turns.
        vec2 side = vec2(-ahead.y, ahead.x);
        float off = dot(wp.xz - aPivot, side);
        float high = wp.y - aTag.y;
        float lean = turn * 0.55;
        float x = off * cos(lean) + high * sin(lean);
        wp.y = aTag.y - off * sin(lean) + high * cos(lean);
        wp.xz = aPivot + side * x * (1.0 - 0.25 * abs(turn)) + ahead * x * turn * 0.5;
      }
      // What a camera outside the court is asked about, by its place on the ground alone: the rule spares what lies
      // flat, and would leave the feet of all it takes. A post goes as a whole, and a bar with the nearer of its two
      // posts, so none ever ends in the air.
      vCut = vec3(wp.x, 1.0, wp.z);
      if (aTag.x > 4.5 && aTag.x < 5.5) {
        vec2 one = vec2(sin(aPivot.x), cos(aPivot.x)) * ${RING_RADIUS.toFixed(2)};
        vec2 two = vec2(sin(aPivot.y), cos(aPivot.y)) * ${RING_RADIUS.toFixed(2)};
        vCut.xz = distance(one, cameraPosition.xz) < distance(two, cameraPosition.xz) ? one : two;
      }`,
    fragmentPars: /* glsl */ `
      uniform sampler2D uNoise;
      uniform vec3 uLow;
      uniform vec3 uHigh;
      uniform vec3 uZenith;
      uniform vec3 uCloud;
      uniform float uCover;
      uniform vec3 uSun;
      uniform vec3 uShade;
      uniform vec3 uLamp;
      uniform vec4 uLamps[3];
      uniform vec3 uHaze;
      varying float vKind;
      varying float vParam;
      varying vec2 vPivot;
      varying vec3 vCut;
      float cloudNoise(vec2 uv) { return textureLod(uNoise, uv, 0.0).r * 0.72 + textureLod(uNoise, uv * 3.0, 0.0).g * 0.28; }
      ${SKY_PARS}`,
    fragment: /* glsl */ `
      float kind = floor(vKind + 0.5);
      // A ring's posts and bars are painted as matt, a ghost as a thing that shines.
      if (kind > 4.5 && kind < 6.5) kind = kind < 5.5 ? 0.0 : 2.0;
      vec3 look = vWorld - cameraPosition;
      float far = length(look);
      look /= far;
      if (abs(kind - 4.0) < 0.5) {
        float el = look.y;
        float az = atan(look.x, look.z);
        col = mix(uLow, uHigh, smoothstep(0.0, 0.13, el));
        col = mix(col, uZenith, smoothstep(0.13, 0.6, el));
        // Two banks of torn cloud, flat shapes with a paler upper edge.
        for (int i = 0; i < 2; i++) {
          float k = float(i);
          vec2 uv = vec2(az / 6.28318 * (3.0 + k) + uTime * 0.0016 * (k + 1.0) + k * 0.41, el * (4.4 - k * 1.5) + k * 0.57);
          float cut = 0.84 - (1.0 - smoothstep(0.02, 0.13, abs(el - 0.11 - k * 0.17))) * uCover;
          float here = cut < ${NOISE_BELOW} ? cloudNoise(uv) : 0.0;
          if (here > cut) {
            float inside = smoothstep(cut, cut + 0.01, here);
            float rim = inside * (1.0 - smoothstep(cut, cut + 0.016, cloudNoise(uv + vec2(0.0, 0.03))));
            col = mix(col, mix(uCloud, uLow * 1.15, rim), inside * 0.85);
          }
        }
      } else {
        float R = length(vWorld.xz);
        vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
        if (kind < 0.5) {
          vec3 light = uShade * (0.8 + 0.3 * n.y) + uSun * step(0.12, dot(n, vec3(${SUN_DIR.x}, ${SUN_DIR.y}, ${SUN_DIR.z})));
          for (int i = 0; i < 3; i++) {
            vec3 to = uLamps[i].xyz - vWorld;
            float d2 = dot(to, to);
            light += uLamp * uLamps[i].w * max(1.0 - d2 / 110.0, 0.0) / (1.5 + d2) * (0.35 + 0.65 * max(dot(n, to * inversesqrt(d2 + 1e-3)), 0.0));
          }
          // Strokes of the brush, upright: bark, straw, stone.
          float grain = textureLod(uNoise, vec2((vWorld.x + vWorld.z) * 0.47, vWorld.y * 0.1), 0.0).r;
          col = vColor * light * (0.55 + 0.9 * grain);
        } else if (kind < 1.5) {
          // Paper: written on or blank, as the card's number says.
          col = vColor * (uShade + uSun * 0.55);
          if (vParam > 1.0) {
            vec2 q = vUv;
            float line = step(abs(fract(q.y * 4.0) - 0.5), 0.14) * step(0.18, q.y) * step(q.y, 0.7) * step(0.16, q.x);
            float word = step(0.35, hash21(floor(vec2(q.x * 7.0, q.y * 4.0)) + vPivot * 13.0));
            col *= 1.0 - 0.72 * line * word * step(q.x, 0.84);
          }
        } else if (kind > 6.5) {
          // Cardboard in the dusk, warmed from below by the footlights. Every head has the same face painted on it.
          // The higher they sit, the deeper in the dark.
          col = vColor * (uShade + uSun * 0.45) * (1.0 - 0.55 * smoothstep(1.0, 9.0, vWorld.y));
          if (vParam > 0.0) {
            // Eyes too far apart and flat as holes, and a mouth too small to mean anything.
            vec2 q = vUv;
            float eyes = step(length(vec2((abs(q.x) - 0.47) * 1.25, q.y - 0.1)), 0.12);
            float mouth = step(abs(q.y + 0.48), 0.035) * step(abs(q.x), 0.15);
            col *= 1.0 - 0.9 * max(eyes, mouth);
          }
        } else {
          col = vColor * (kind < 2.5 ? vParam : 1.0);
          if (kind > 2.5) col *= uShade + uSun * 0.5;
        }
        // Fog with the distance, and lying low between things in drifts. What shines comes through it better.
        float haze = smoothstep(uHaze.x, uHaze.y, R) * uHaze.z;
        if (R > 21.0 && vWorld.y < 5.0) {
          float drift = textureLod(uNoise, vWorld.xz * 0.012 + uTime * vec2(0.003, 0.0012), 0.0).g;
          float low = (1.0 - smoothstep(0.0, 1.2 + drift * 3.5, vWorld.y)) * smoothstep(21.0, 42.0, R);
          haze = max(haze, low * smoothstep(0.3, 0.7, drift) * 0.92);
        }
        col = mix(col, uLow, haze * (kind > 1.5 && kind < 2.5 ? 0.5 : 1.0));
      }`,
  });
}
