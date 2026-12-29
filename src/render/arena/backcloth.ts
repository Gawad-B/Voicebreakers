/**
 * One painted world for the moods that need no city or machinery of their own. Its colours and strengths are uniforms
 * set from a table, so that all of them cost one sky, one floor and one wall program together.
 */
import { Color, Group, Mesh, Vector3, Vector4, type IUniform, type Texture } from 'three';
import type { ArenaMood } from '../../core/contracts';
import { occluder } from '../occluders';
import { createFloor, type Ground } from './floor';
import { paintMaterial } from './paint';
import { revealCut, wallClear, type Reveal } from './reveal';
import { skyDome } from './sky';
import { wallGeometry } from './wall';
import type { World } from './world';

export type BackclothMood = Exclude<ArenaMood, 'dusk' | 'midnight' | 'boiler'>;

/** How the floor is patterned: plain stone with long joints, mown grass, boards, wet dark stone. */
const STONE = 0;
const GRASS = 1;
const BOARDS = 2;
const WET_STONE = 3;

export interface Backcloth {
  /** The sky at the zenith, half way down, at the horizon and below it. */
  top: number;
  mid: number;
  horizon: number;
  below: number;
  /** The horizon on the sun's side, and how much of it shows. */
  glow: number;
  glowStrength: number;
  stars: number;
  clouds: number;
  cloudColor: number;
  /** 1: towering heaps, 0: long flat slabs. */
  cloudTall: number;
  /** How high the far silhouettes stand, their shape (-1 tree crowns, 0 hills, 1 roofs) and their colour. */
  land: number;
  blocky: number;
  landColor: number;
  /** What shines in the distance and along the wall: the colour, lit windows 0 to 1, footlights 0 to 1. */
  lamp: number;
  windows: number;
  footlight: number;
  /** How far what is far away fades into the horizon. */
  haze: number;
  floor: number;
  floor2: number;
  /** Light of its own, so that a floor shows where no lamp does. */
  shows: number;
  kind: typeof STONE | typeof GRASS | typeof BOARDS | typeof WET_STONE;
  mirror: number;
  wall: number;
  /** Of the circle that reveals it. */
  edge: number;
}

export const BACKCLOTHS: Readonly<Record<BackclothMood, Backcloth>> = {
  // Golden late afternoon over mown grass.
  orchard: {
    top: 0x5a7fb8, mid: 0xd8b98c, horizon: 0xffc468, below: 0x6a5228, glow: 0xffe39a, glowStrength: 0.8,
    stars: 0, clouds: 0.8, cloudColor: 0xffe6b8, cloudTall: 1, land: 0.028, blocky: -1, landColor: 0x4c5e24,
    lamp: 0xffd070, windows: 0, footlight: 0, haze: 0.3, floor: 0x6a8630, floor2: 0x84a23c, shows: 0, kind: GRASS, mirror: 0,
    wall: 0x9c7448, edge: 0xffe9a0,
  },
  // Deep indigo night, the town's light along the horizon.
  festival: {
    top: 0x0a0826, mid: 0x1c1454, horizon: 0xb8622c, below: 0x241024, glow: 0xffa246, glowStrength: 0.55,
    stars: 1, clouds: 0, cloudColor: 0x2a1c58, cloudTall: 0.3, land: 0.038, blocky: 1, landColor: 0x120a22,
    lamp: 0xffb45a, windows: 1, footlight: 0.12, haze: 0.15, floor: 0x5a3220, floor2: 0x7c4a2c, shows: 0.04, kind: BOARDS, mirror: 0.25,
    wall: 0x43222e, edge: 0xffb864,
  },
  // Night at sea in fog.
  beacon: {
    top: 0x030812, mid: 0x0a172c, horizon: 0x385470, below: 0x08111f, glow: 0x6888a2, glowStrength: 0.5,
    stars: 0, clouds: 0.25, cloudColor: 0x22384e, cloudTall: 0, land: 0, blocky: 0, landColor: 0x060e1a,
    lamp: 0xbfe0ff, windows: 0, footlight: 0, haze: 0.75, floor: 0x283848, floor2: 0x384a5e, shows: 0, kind: WET_STONE, mirror: 0.6,
    wall: 0x34485e, edge: 0xbfe0ff,
  },
  // Black all round: the fighters are shapes.
  theatre: {
    top: 0x000000, mid: 0x010102, horizon: 0x020204, below: 0x000000, glow: 0x000000, glowStrength: 0,
    stars: 0, clouds: 0, cloudColor: 0x000000, cloudTall: 0, land: 0, blocky: 0, landColor: 0x000000,
    lamp: 0xfff0c0, windows: 0, footlight: 0, haze: 0.3, floor: 0x3c2414, floor2: 0x54341c, shows: 0.22, kind: BOARDS, mirror: 0,
    wall: 0x050406, edge: 0xfff0c0,
  },
  // Slate grey-blue noon under heavy cloud, the stone a mirror.
  storm: {
    top: 0x46525f, mid: 0x6c7b8a, horizon: 0xa4b2bc, below: 0x3a434d, glow: 0xd2dde4, glowStrength: 0.35,
    stars: 0, clouds: 0.95, cloudColor: 0x3b4553, cloudTall: 0, land: 0.022, blocky: 0.15, landColor: 0x38424e,
    lamp: 0xd8f0ff, windows: 0, footlight: 0, haze: 0.5, floor: 0x343d48, floor2: 0x46515d, shows: 0, kind: WET_STONE, mirror: 0.95,
    wall: 0x505a66, edge: 0xd8f0ff,
  },
  // A fairground square at night, warm from below.
  organ: {
    top: 0x170830, mid: 0x481a4e, horizon: 0xb8485a, below: 0xff8628, glow: 0xff9a3c, glowStrength: 0.6,
    stars: 0.35, clouds: 0.25, cloudColor: 0x5e2658, cloudTall: 0.4, land: 0.045, blocky: 0.55, landColor: 0x1c0a2a,
    lamp: 0xff9a2c, windows: 0.7, footlight: 1, haze: 0.2, floor: 0x48261a, floor2: 0x62341f, shows: 0, kind: BOARDS, mirror: 0.3,
    wall: 0x3c1630, edge: 0xffc070,
  },
  // Very early morning on plain light stone.
  express: {
    top: 0x4a6fb6, mid: 0x8ab2e6, horizon: 0xf6eea6, below: 0x8a919c, glow: 0xfffbc0, glowStrength: 0.7,
    stars: 0.04, clouds: 0.45, cloudColor: 0xfff4dc, cloudTall: 0.15, land: 0.024, blocky: 1, landColor: 0x66769a,
    lamp: 0xfff6b0, windows: 0, footlight: 0, haze: 0.4, floor: 0x8e8c86, floor2: 0xa4a298, shows: 0, kind: STONE, mirror: 0.08,
    wall: 0x8c8e96, edge: 0xfff7b0,
  },
};

/** Above 1, so that lamps glow. */
const LAMP_BRIGHT = 2.2;

const SKY_PARS = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uBelow;
uniform vec3 uGlow;
uniform vec3 uCloudColor;
uniform vec3 uLandColor;
uniform vec3 uLamp;
/** Stars, clouds, how tall they stand, haze. */
uniform vec4 uAir;
/** Height and squareness of the far silhouettes, lit windows. */
uniform vec3 uLand;

/** Height of the far silhouettes at this bearing: rolling hills, or roofs in steps. */
float ridge(float az, float k) {
  float hills = cloudNoise(vec2(az / 6.28318 * (3.0 + k) + k * 0.41, 0.13 + k * 0.37));
  // Whole numbers of roofs and crowns go round, so there is no seam.
  float roofs = hash21(vec2(floor(az / 6.28318 * (240.0 - k * 56.0)), k + 1.0));
  // Round tree crowns side by side, each its own height.
  float at = az / 6.28318 * (188.0 - k * 50.0) + k * 0.37;
  float crown = 0.45 + sqrt(1.0 - pow(2.0 * fract(at) - 1.0, 2.0)) * (0.35 + 0.4 * hash21(vec2(floor(at), k + 2.0)));
  float shape = mix(smoothstep(0.2, 0.85, hills) * 1.5, 0.3 + roofs, max(uLand.y, 0.0));
  return uLand.x * (1.0 + k * 0.45) * mix(shape, crown + hills * 0.4, max(-uLand.y, 0.0));
}
`;

const SKY = /* glsl */ `
  vec3 d = normalize(vWorld - cameraPosition);
  float el = d.y;
  float az = atan(d.x, d.z);
  float toSun = 0.5 + 0.5 * cos(az - atan(-6.0, 5.0));
  col = mix(uHorizon, uMid, smoothstep(0.02, 0.13, el));
  col = mix(col, uTop, smoothstep(0.09, 0.42, el));
  float near = 1.0 - smoothstep(0.0, 0.3, el);
  col = mix(col, uGlow, toSun * toSun * toSun * near * near);

  if (uAir.x > 0.0 && el > 0.03) {
    vec2 cell = vec2(az * 60.0, el * 90.0);
    float own = hash21(floor(cell));
    float star = step(1.0 - uAir.x * 0.06, own) * step(length(fract(cell) - 0.5), 0.08 + 0.09 * fract(own * 57.0));
    col += star * smoothstep(0.03, 0.12, el) * (0.4 + fract(own * 131.0));
  }

  // Three banks of flat shapes with a lit rim toward the sun.
  if (uAir.y > 0.0 && el > 0.015) {
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      // A whole number of pictures goes round, so there is no seam behind.
      vec2 uv = vec2(az / 6.28318 * (floor(mix(2.0, 5.0, uAir.z)) + k) + uTime * 0.0016 * (k + 1.0) + k * 0.37,
        el * mix(4.5, 2.4, uAir.z) + k * 0.31);
      float centre = 0.25 - k * 0.075;
      float band = 1.0 - smoothstep(0.02, mix(0.11, 0.17, uAir.z), abs(el - centre));
      float cut = 0.92 - band * uAir.y * 0.46;
      float here = cut < NOISE_BELOW ? cloudNoise(uv) : 0.0;
      if (here > cut) {
        float under = smoothstep(cut, cut + 0.012, cloudNoise(uv + vec2(0.0, 0.035)));
        vec3 body = mix(uCloudColor * (1.0 - k * 0.1), uCloudColor * 1.3 + uGlow * 0.12, (1.0 - under) * step(0.5, uAir.z));
        // A flat slab is dark underneath instead.
        body *= 1.0 - 0.3 * (1.0 - step(0.5, uAir.z)) * smoothstep(cut + 0.07, cut + 0.08, cloudNoise(uv - vec2(0.0, 0.05)));
        col = mix(col, body, smoothstep(cut, cut + 0.008, here));
      }
    }
  }

  // Haze: what is far goes into the colour of the horizon.
  col = mix(col, uHorizon, uAir.w * (1.0 - smoothstep(0.0, 0.32, abs(el))));
  col = mix(col, uBelow, smoothstep(-0.015, -0.3, el));
  float rise = fwidth(el);
  // The highest hill or crown is not twice and a half as high as the table says.
  if (uLand.x > 0.0 && el > -0.13 && el < uLand.x * 2.5 + rise) {
    for (int i = 0; i < 2; i++) {
      float k = 1.0 - float(i);
      float top = ridge(az, k);
      float inside = smoothstep(rise, 0.0, el - top) * smoothstep(-0.13, -0.05, el);
      col = mix(col, mix(uLandColor, uHorizon, uAir.w * 0.3 + k * 0.5), inside);
    }
    vec2 pane = vec2(az * 190.0, el * 240.0);
    float lit = step(1.0 - uLand.z * 0.1, hash21(floor(pane))) * step(max(abs(fract(pane.x) - 0.5), abs(fract(pane.y) - 0.5)), 0.24);
    col += uLamp * lit * step(0.0, el) * step(el, ridge(az, 0.0) - 0.008);
  }`;

const WALL = /* glsl */ `
  float inner = step(length(vWorld.xz), 17.2);
  col = uWall * mix(0.7, 1.25, celSun()) * (1.0 + 0.5 * step(0.73, vWorld.y));
  // Panels between narrow dark seams.
  float along = fract(atan(vWorld.x, vWorld.z) * 14.0 / 6.28318 * 3.0);
  col *= 1.0 - 0.3 * step(0.985, along) * step(vWorld.y, 0.73);
  // A line of light under the coping, and footlights that throw it up the face.
  float line = step(0.62, vWorld.y) * step(vWorld.y, 0.66) * inner;
  col += uLamp * line * uFootlight * 0.8;
  col += uLamp * inner * uFootlight * 0.16 * (1.0 - smoothstep(0.0, 0.6, vWorld.y));
  col = mix(col, uHorizon, uAir.w * 0.6 * smoothstep(8.0, 40.0, distance(vWorld, cameraPosition)));`;

/** A colour uniform and the field of the table it is set from. */
const COLOURS = [
  ['uTop', 'top'], ['uMid', 'mid'], ['uHorizon', 'horizon'], ['uBelow', 'below'], ['uCloudColor', 'cloudColor'],
  ['uLandColor', 'landColor'], ['uFloor', 'floor'], ['uFloor2', 'floor2'], ['uWall', 'wall'],
] as const;

export function createBackcloth(reveal: Reveal, ground: Ground, noise: Texture): World & { set(mood: BackclothMood): void } {
  const colours = Object.fromEntries(COLOURS.map(([name]) => [name, { value: new Color() }])) as
    Record<(typeof COLOURS)[number][0], IUniform<Color>>;
  const glow = { value: new Color() };
  const lamp = { value: new Color() };
  const air = { value: new Vector4() };
  const land = { value: new Vector3() };
  const uKind = { value: 0 };
  const uMirrorAmount = { value: 0 };
  const uFootlight = { value: 0 };
  const uShows = { value: 0 };
  const uniforms = {
    ...colours, uGlow: glow, uLamp: lamp, uAir: air, uLand: land, uKind, uMirrorAmount, uFootlight, uShows,
  };

  const painted = paintMaterial({
    reveal, uniforms: { ...uniforms }, isWall: true, flash: true,
    fragmentPars: 'uniform vec3 uWall; uniform vec3 uHorizon; uniform vec3 uLamp; uniform vec4 uAir; uniform float uFootlight;',
    fragment: WALL,
  });
  const wall = new Mesh(wallGeometry(0xffffff), painted);
  occluder(wall, revealCut(reveal, wallClear('vWorld')));
  const group = new Group();
  group.add(skyDome(reveal, ground.time, noise, SKY_PARS, SKY, uniforms), createFloor(3, reveal, ground, uniforms), wall);

  return {
    group,
    set(mood) {
      const look = BACKCLOTHS[mood];
      for (const [name, field] of COLOURS) colours[name].value.set(look[field]);
      // The glow over the horizon's own colour, as far as it shows.
      glow.value.set(look.horizon).lerp(lamp.value.set(look.glow), look.glowStrength);
      lamp.value.set(look.lamp).multiplyScalar(LAMP_BRIGHT);
      air.value.set(look.stars, look.clouds, look.cloudTall, look.haze);
      land.value.set(look.land, look.blocky, look.windows);
      uKind.value = look.kind;
      uMirrorAmount.value = look.mirror;
      uFootlight.value = look.footlight;
      uShows.value = look.shows;
    },
  };
}
