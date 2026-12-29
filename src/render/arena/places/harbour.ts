/**
 * The drowned harbour: a round pier of wet planks between half sunken ships on black water, a lighthouse whose beam
 * goes round, and the roofs of the town that went under. Three programs of its own: the sky, the floor with the sea,
 * and one that paints everything else.
 */
import { Group, Mesh, RingGeometry, type BufferGeometry, type IUniform, type ShaderMaterial, type Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { occluder } from '../../occluders';
import { SUN_DIR } from '../../sun';
import { createFloor } from '../floor';
import { merge, plate, weld } from '../geometry';
import { paintMaterial } from '../paint';
import { revealCut, wallClear, type Reveal } from '../reveal';
import { createWater } from '../water';
import { AIR_GLSL, PIER_RADIUS, SEA } from './harbourAir';
import { createHarbourSky } from './harbourSky';
import { BOLLARD_RADIUS, BOLLARDS, farPieces, pierPieces } from './harbourShore';
import { wrecks } from './harbourShips';
import { PLACE_NAMES } from './names';
import type { Place } from './types';

const SEA_REACH = 470;

/** The pier's plate and, lower, the water from its edge to the horizon. */
function floorAndSea(): BufferGeometry {
  const sea = new RingGeometry(PIER_RADIUS - 0.2, SEA_REACH, 96, 1).rotateX(-Math.PI / 2).translate(0, SEA, 0);
  sea.deleteAttribute('uv');
  const pier = plate(PIER_RADIUS - 0.25, 96);
  const both = mergeGeometries([pier, sea]);
  pier.dispose();
  sea.dispose();
  return both;
}

/** Painted by hand: moonlight on one side, the lamps' warmth near them, the beam, and fog with the distance. */
function sceneryMaterial(reveal: Reveal, time: IUniform<number>, noise: Texture): ShaderMaterial {
  return paintMaterial({
    reveal, uniforms: { uTime: time, uNoise: { value: noise } }, vertexColors: true, isWall: true, wallAt: 'vCut', flash: true,
    vertexPars: 'attribute vec2 aTag; varying float vKind; varying vec3 vCut;',
    vertex: /* glsl */ `
      vKind = aTag.x;
      float sway = sin(uTime * 1.3 + wp.y * 0.45 + (wp.x + wp.z) * 0.21) * aTag.y;
      wp.x += sway;
      wp.z += sway * 0.6;
      // What a camera outside the court is asked about: a post as a whole, and a rope by the nearer of its two posts,
      // so none ever ends in the air.
      vCut = wp.xyz;
      bool post = aTag.x > 6.5;
      if (post || (abs(aTag.x - 2.0) < 0.5 && length(wp.xz) < 18.0)) {
        float at = atan(wp.x, wp.z) * ${(BOLLARDS / (Math.PI * 2)).toFixed(6)};
        float first = floor(at - (post ? 0.0 : uv.y) + 0.5);
        vec2 turn = (first + vec2(0.0, post ? 0.0 : 1.0)) * ${((Math.PI * 2) / BOLLARDS).toFixed(6)};
        vec2 one = vec2(sin(turn.x), cos(turn.x)) * ${BOLLARD_RADIUS.toFixed(2)};
        vec2 two = vec2(sin(turn.y), cos(turn.y)) * ${BOLLARD_RADIUS.toFixed(2)};
        vCut.xz = distance(one, cameraPosition.xz) < distance(two, cameraPosition.xz) ? one : two;
        // The rule spares what lies as low as the pier's own side: not so the foot of a post.
        vCut.y = 1.0;
      }`,
    fragmentPars: /* glsl */ `
      uniform sampler2D uNoise;
      varying float vKind;
      varying vec3 vCut;
      ${AIR_GLSL}`,
    fragment: /* glsl */ `
      float kind = floor(vKind + 0.5);
      // The ring's posts are timber like the rest.
      if (kind > 6.5) kind = 0.0;
      vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 look = vWorld - cameraPosition;
      float far = length(look);
      look /= far;
      float R = length(vWorld.xz);
      float moon = step(0.12, dot(n, vec3(${SUN_DIR.x}, ${SUN_DIR.y}, ${SUN_DIR.z})));
      vec3 albedo = vColor;
      vec3 light = vec3(0.2, 0.34, 0.42) * (0.75 + 0.35 * n.y) + vec3(0.55, 0.85, 1.0) * moon * 0.85;
      light += vec3(2.6, 1.15, 0.32) * lampReach(vWorld);
      // What stands just out of the water is wet and dark.
      light *= 0.5 + 0.5 * smoothstep(${SEA.toFixed(2)}, 0.5, vWorld.y);
      vec3 glow = vec3(0.0);
      if (kind < 0.5) {
        // Grain along the timber, in strokes.
        float grain = textureLod(uNoise, vec2((vWorld.x + vWorld.z) * 0.55, vWorld.y * 0.09), 0.0).r;
        albedo *= 0.55 + 0.9 * grain;
        albedo = mix(albedo, vec3(0.012, 0.04, 0.026), smoothstep(0.35, ${SEA.toFixed(2)}, vWorld.y) * step(R, 70.0));
      } else if (kind < 1.5) {
        // Strakes with their seams, each plank its own tone; streaks of rust; weed up to where the sea once stood.
        vec2 q = vUv;
        float w = max(fwidth(q.y), 1e-4);
        float row = floor(q.y / 0.55);
        float inRow = fract(q.y / 0.55);
        float seam = 1.0 - clamp((min(inRow, 1.0 - inRow) * 0.55 - 0.03) / w + 0.5, 0.0, 1.0);
        float own = hash21(vec2(row, floor((q.x + row * 2.7) / 4.3)));
        albedo *= (0.7 + 0.75 * own) * (1.0 - 0.6 * seam * clamp(0.3 / w, 0.0, 1.0));
        // Few long runs, leaning, and none like its neighbour.
        float run = textureLod(uNoise, vec2(q.x * 0.071 + q.y * 0.006, q.y * 0.006), 0.0).g;
        albedo = mix(albedo, vec3(0.055, 0.03, 0.018), smoothstep(0.64, 0.8, run) * 0.5);
        float line = 6.3 + textureLod(uNoise, vec2(q.x * 0.09, 0.3), 0.0).r * 1.6 - step(20.0, q.y) * 40.0;
        float weed = 1.0 - smoothstep(line - 0.25, line, q.y > 20.0 ? q.y - 40.0 : q.y);
        albedo = mix(albedo, vec3(0.022, 0.058, 0.038) * (0.6 + 0.9 * own), weed * 0.85);
        // The old tide's crust of salt.
        float salt = 1.0 - smoothstep(0.1, 0.1 + w, abs((q.y > 20.0 ? q.y - 40.0 : q.y) - line));
        albedo = mix(albedo, vec3(0.13, 0.15, 0.13), salt * 0.7);
        // The row of round windows, green brass round black glass, and behind one of them a lamp still burns.
        if (abs(q.y - 8.0) < 1.1 && abs(q.x) < 17.0) {
          vec2 port = vec2(mod(q.x, 2.8) - 1.4, q.y - 8.0);
          float d = length(port);
          float aa = max(fwidth(d), 1e-4);
          float glass = clamp((0.5 - d) / aa + 0.5, 0.0, 1.0);
          float ring = clamp((0.72 - d) / aa + 0.5, 0.0, 1.0) - glass;
          albedo = mix(albedo, vec3(0.09, 0.12, 0.085) * (1.0 + 0.8 * step(0.0, port.y)), ring);
          albedo = mix(albedo, vec3(0.002, 0.008, 0.012), glass);
          // A thin crescent of the sky in the dark panes.
          glow += vec3(0.012, 0.035, 0.042) * glass * step(0.28, d) * step(d, 0.38) * step(0.2, port.y - port.x);
          float lit = step(abs(floor(q.x / 2.8) + 2.0), 0.5);
          // A cross of bars, a shade within, and the warmth it throws on the planks around.
          float bars = max(step(abs(port.x), 0.045), step(abs(port.y), 0.045));
          vec3 lamp = mix(vec3(2.6, 1.15, 0.22), vec3(1.1, 0.34, 0.04), smoothstep(0.1, 0.5, length(port - vec2(0.1, -0.08))));
          glow = mix(glow, lamp * (1.0 - 0.8 * bars), glass * lit);
          glow += vec3(0.16, 0.055, 0.008) * lit * (1.0 - glass) * (1.0 - smoothstep(0.55, 1.1, d));
        }
      } else if (kind < 2.5) {
        light += vec3(0.08, 0.12, 0.13);
      }
      col = albedo * light + glow;
      // A cold rim on what stands before the sky, so its outline reads.
      col += vec3(0.02, 0.05, 0.06) * pow(1.0 - max(-dot(look, n), 0.0), 4.0) * step(19.0, R);
      if (kind > 2.5 && kind < 3.5) col = vColor * (1.7 + 0.9 * step(0.55, vUv.y)) + vec3(0.4, 0.2, 0.0);
      // The beam lights what it passes over.
      col += BEAM_COLOUR * beamAt(vWorld.xz) * (albedo * 1.4 + 0.012) * step(19.0, R) * step(kind, 4.5);
      if (kind > 5.5) col = vColor * 0.5;
      // Fog with the distance, and lying on the water in drifts.
      float haze = smoothstep(32.0, 190.0, R) * (kind > 3.5 ? 0.82 : 0.9);
      if (R > 20.0 && vWorld.y < 6.0) {
        float drift = textureLod(uNoise, vWorld.xz * 0.012 + uTime * vec2(0.004, 0.0015), 0.0).g;
        float low = (1.0 - smoothstep(0.0, 2.0 + drift * 4.0, vWorld.y - ${SEA.toFixed(2)})) * smoothstep(20.0, 40.0, R);
        haze = max(haze, low * (0.4 + 0.6 * smoothstep(0.35, 0.7, drift)));
      }
      col = mix(col, airColour(look.xz), haze * (kind > 2.5 && kind < 3.5 ? 0.0 : 1.0));
      // The lighthouse's lamp, brightest when the beam comes this way, and through any fog.
      if (kind > 4.5 && kind < 5.5) {
        vec2 way = vec2(sin(uTime * BEAM_TURN), cos(uTime * BEAM_TURN));
        col = vColor * (1.4 + 7.0 * pow(max(dot(way, -normalize(vWorld.xz - cameraPosition.xz)), 0.0), 24.0));
      }`,
  });
}

/** `near` stands about the pier and shuts out light there; the rest is drawn after the floor, which hides much of it. */
function scenery(reveal: Reveal, time: IUniform<number>, noise: Texture): Mesh[] {
  const material = sceneryMaterial(reveal, time, noise);
  const near = new Mesh(weld(merge(pierPieces())), material);
  occluder(near, revealCut(reveal, wallClear('vWorld')));
  const far = new Mesh(weld(merge([...wrecks(), ...farPieces()])), material);
  far.renderOrder = 0.8;
  return [near, far];
}

export const HARBOUR: Place = {
  id: 'harbour',
  name: PLACE_NAMES.harbour,
  light: { color: 0xc6dae6, strength: 3.1, sky: 1.9, skyColor: 0x7d9db0, groundColor: 0x333a36 },
  build({ reveal, ground, time, noise }) {
    const water = createWater(61, 0.2);
    const floor = createFloor(4, reveal, { ...ground, water }, { uNoise: { value: noise } }, floorAndSea());
    const group = new Group().add(createHarbourSky(reveal, time, noise), floor, ...scenery(reveal, time, noise));
    return { group, water, textures: [water.uniforms.uPuddle.value] };
  },
};
