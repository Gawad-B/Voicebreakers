import { LatheGeometry, Mesh, RingGeometry, ShaderMaterial, Vector2, type BufferGeometry } from 'three';
import { occluder } from '../occluders';
import { COURT_PARS, COURT_VERTEX, courtUniforms } from './courtLight';
import { surfaceUniforms, type Ground } from './floor';
import { merge, paintPiece } from './geometry';
import { STONE_TILE, WALL_HEIGHT } from './layout';
import { PHOTOGRAPH_GLSL } from './paint';
import { cuttable, REVEAL_PARS, revealCut, wallClear, type Reveal } from './reveal';

/** The low ring wall: up the outside, across the top, down to the floor. */
export function wallGeometry(color: number): BufferGeometry {
  const profile = [[17.25, -7], [17.62, -0.7], [17.75, -0.55], [17.6, 0], [17.6, 0.68], [17.74, 0.74], [17.74, 0.9], [16.96, 0.9], [16.96, 0.74], [17.04, 0.68], [17.04, 0]];
  const lathe = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 96);
  const flat = paintPiece(lathe, color);
  flat.computeVertexNormals();
  // Ground inside the wall, at the floor's height: hidden until a camera outside cuts the near stretch away,
  // where the floor would otherwise end in mid-air.
  const ledge = paintPiece(new RingGeometry(17.02, 17.62, 96).rotateX(-Math.PI / 2), color);
  return merge([flat, ledge]);
}

/** Repeats of the stone around the wall, a whole number. */
const AROUND = Math.round((Math.PI * 2 * 17.2) / STONE_TILE);

const FRAGMENT = /* glsl */ `
uniform sampler2D uStone;
uniform sampler2D uBumps;
uniform vec3 uStoneMean;
uniform vec3 uRoughMean;
void main() {
  float edge = revealEdge(length(vWorld.xz));
  ${wallClear('vWorld')}
  float r = length(vWorld.xz);
  vec2 rad = vWorld.xz / max(r, 1e-3);
  vec3 along = vec3(rad.y, 0.0, -rad.x);
  vec3 n = normalize(vNormalW);
  // The top is mapped outward from the middle, the faces upward.
  float top = step(0.7, abs(n.y));
  vec3 rise = mix(vec3(0.0, 1.0, 0.0), vec3(rad.x, 0.0, rad.y), top);
  float up = mix(vWorld.y, r, top);
  float coping = step(${(WALL_HEIGHT - 0.175).toFixed(3)}, vWorld.y);
  vec2 uv = vec2(atan(vWorld.x, vWorld.z) * ${(AROUND / (Math.PI * 2)).toFixed(6)}, up / ${STONE_TILE.toFixed(2)});
  // The coping is cut from long smooth blocks: one row of the picture, stretched.
  uv = mix(uv, vec2(uv.x * 0.5, 0.0417 + (up - ${WALL_HEIGHT.toFixed(2)}) * 0.1), coping);
  vec3 dx = dFdx(vWorld);
  vec3 dy = dFdy(vWorld);
  float perAlong = ${(AROUND / (Math.PI * 2)).toFixed(6)} / max(r, 1.0);
  vec2 uvX = vec2(dot(along, dx) * perAlong, dot(rise, dx) / ${STONE_TILE.toFixed(2)});
  vec2 uvY = vec2(dot(along, dy) * perAlong, dot(rise, dy) / ${STONE_TILE.toFixed(2)});
  vec3 albedo = uStoneMean;
  float height = 0.55;
  float grain = uRoughMean.r;
  if (uDetail > 0.5) {
    albedo = mix(uStoneMean, textureGrad(uStone, uv, uvX, uvY).rgb, 0.75);
    vec4 bumps = textureGrad(uBumps, uv, uvX, uvY);
    vec2 slope = (bumps.xy * 2.0 - 1.0) * mix(1.2, 0.35, coping);
    n = normalize(n + along * slope.x + rise * slope.y);
    height = bumps.z;
    grain = bumps.a;
  }
  albedo *= mix(vec3(0.82, 0.74, 0.92), vec3(1.25, 1.14, 1.04), coping) * (0.7 + 0.45 * height);
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, view), 0.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
  // Still wet from the shower, but not all over: the stones the picture has smooth are wet ones and shine, the rough ones dry.
  float dry = clamp(grain / max(uRoughMean.r, 0.01), 0.55, 1.5);
  float rough = mix(0.45, 0.2, coping) * dry * dry;
  float shade = longShadow(vWorld);
  vec3 sun = sunLight() * shade;
  float crease = mix(0.55, 1.0, smoothstep(0.0, 0.22, vWorld.y)) * (1.0 - 0.3 * (1.0 - coping) * smoothstep(0.55, 0.72, vWorld.y));
  vec3 around = skyLight(n) * vec3(0.95, 0.85, 1.25) * 1.25 + lampLight(vWorld, n) * 0.8;
  vec3 light = around * allAround() + sun * max(dot(n, SUN), 0.0) * 1.25;
  // And the shimmer the puddles throw up onto it.
  float thrown = causticThrown(vWorld, n);
  if (thrown > 0.0) light += directionalLights[0].color * RECIPROCAL_PI * thrown;
  vec3 col = albedo * light * crease * contactShade(vWorld);
  if (uSurroundingsLod > 0.0) {
    col += photograph(reflect(-view, n), rough * uSurroundingsLod) * fresnel * crease * clamp(1.6 - rough * 2.0, 0.5, 1.4);
  }
  col += sun * sunGlint(n, view, rough) * fresnel;
  if (uFlashColor.r + uFlashColor.g + uFlashColor.b > 0.0) {
    col += albedo * flashLight(vWorld, n);
    col += flashGlint(vWorld, reflect(-view, n), rough) * (fresnel + 0.05);
  }
  gl_FragColor = vec4(mix(col, uEdgeColor, edge), 1.0);
  #include <colorspace_fragment>
}`;

export function createWall(reveal: Reveal, ground: Ground): Mesh {
  const material = new ShaderMaterial({
    lights: true,
    defines: cuttable(true),
    uniforms: { ...courtUniforms(), ...surfaceUniforms(ground), ...reveal },
    vertexShader: COURT_VERTEX,
    fragmentShader: [COURT_PARS, REVEAL_PARS, PHOTOGRAPH_GLSL, FRAGMENT].join('\n'),
  });
  const wall = new Mesh(wallGeometry(0xffffff), material);
  wall.receiveShadow = true;
  occluder(wall, revealCut(reveal, wallClear('vWorld')));
  return wall;
}
