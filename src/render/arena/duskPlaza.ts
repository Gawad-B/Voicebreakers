import {
  DoubleSide, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, TorusGeometry,
  Vector3, type BufferGeometry, type IUniform, type Object3D,
} from 'three';
import { createFloor, type Ground } from './floor';
import { box, cylinder, merge, paintPiece, weld } from './geometry';
import { BANNER, BANNER_RADIUS, LAMP_HEIGHT, POSTS, POST_RADIUS, WALL_HEIGHT } from './layout';
import { paintMaterial } from './paint';
import { occluder } from '../occluders';
import { SCATTERING } from '../shared';
import { SUN_DIR } from '../sun';
import { nearClear, revealCut, type Reveal } from './reveal';
import { createWall } from './wall';

const IRON = 0x2b2836;
const BRASS = 0xd0a052;

function postPieces(): { posts: BufferGeometry[]; lamps: BufferGeometry[] } {
  const posts: BufferGeometry[] = [];
  const lamps: BufferGeometry[] = [];
  for (let i = 0; i < POSTS; i++) {
    const a = (i / POSTS) * Math.PI * 2;
    const x = Math.sin(a) * POST_RADIUS;
    const z = Math.cos(a) * POST_RADIUS;
    const round = (top: number, bottom: number, height: number, y: number, color: number): BufferGeometry =>
      cylinder(top, bottom, height, 16, x, y, z, color);
    posts.push(
      round(0.24, 0.3, 0.18, WALL_HEIGHT + 0.09, IRON),
      round(0.2, 0.24, 0.07, 1.115, BRASS),
      round(0.12, 0.19, 0.12, 1.21, IRON),
      round(0.072, 0.11, 1.2, 1.87, IRON),
      round(0.105, 0.105, 0.05, 1.5, BRASS),
      round(0.105, 0.105, 0.05, BANNER.top, BRASS),
      round(0.2, 0.08, 0.09, LAMP_HEIGHT - 0.26, BRASS),
      round(0.25, 0.25, 0.035, LAMP_HEIGHT + 0.22, BRASS),
      round(0.07, 0.36, 0.2, LAMP_HEIGHT + 0.34, IRON),
      round(0.045, 0.07, 0.06, LAMP_HEIGHT + 0.47, BRASS),
      round(0.012, 0.035, 0.16, LAMP_HEIGHT + 0.58, BRASS),
    );
    // The cage around the glass.
    for (let k = 0; k < 6; k++) {
      const b = (k / 6) * Math.PI * 2;
      posts.push(box(0.028, 0.44, 0.028, x + Math.sin(b) * 0.215, LAMP_HEIGHT, z + Math.cos(b) * 0.215, IRON, b));
    }
    lamps.push(cylinder(0.21, 0.17, 0.42, 16, x, LAMP_HEIGHT, z, 0xffb85c));
  }
  return { posts, lamps };
}

/** The chain each banner hangs from, link by link, post to post. In stretches, so that those out of view are not drawn. */
function chains(material: ReturnType<typeof paintMaterial>): InstancedMesh[] {
  const LINKS = 44;
  const STRETCH = 4;
  const link = weld(paintPiece(new TorusGeometry(0.032, 0.009, 4, 6).scale(1.7, 1, 1), IRON));
  const stretches = Array.from({ length: POSTS / STRETCH }, () => new InstancedMesh(link, material, STRETCH * LINKS));
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const roll = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const forward = new Vector3(1, 0, 0);
  const at = new Vector3();
  const one = new Vector3(1, 1, 1);
  const chord = 2 * POST_RADIUS * Math.sin(Math.PI / POSTS);
  for (let i = 0; i < POSTS; i++) {
    const mid = ((i + 0.5) / POSTS) * Math.PI * 2;
    for (let k = 0; k < LINKS; k++) {
      const s = ((k + 0.5) / LINKS - 0.5) * chord;
      at.set(
        Math.sin(mid) * BANNER_RADIUS + Math.cos(mid) * s,
        BANNER.top + 0.01,
        Math.cos(mid) * BANNER_RADIUS - Math.sin(mid) * s,
      );
      turn.setFromAxisAngle(up, mid).multiply(roll.setFromAxisAngle(forward, (k % 2) * Math.PI / 2));
      stretches[Math.floor(i / STRETCH)]!.setMatrixAt((i % STRETCH) * LINKS + k, matrix.compose(at, turn, one));
    }
  }
  return stretches;
}

function banners(reveal: Reveal, time: IUniform<number>): InstancedMesh {
  const height = BANNER.top - BANNER.bottom;
  const cloth = new PlaneGeometry(BANNER.width, height, 8, 6).translate(0, -height / 2, 0);
  const material = paintMaterial({
    reveal, uniforms: { uTime: time, ...SCATTERING }, side: DoubleSide, nearClear: true, flash: true,
    vertex: /* glsl */ `
      float loose = 1.0 - uv.y;
      float sway = sin(uTime * 1.7 + ph + uv.x * 3.2) * 0.17 + sin(uTime * 3.1 + ph * 1.3 + uv.y * 5.0) * 0.05;
      wp.xyz += normalize(vNormalW) * sway * loose;`,
    // Every edge is smoothed over one pixel: samples do not reach edges drawn inside a triangle.
    fragmentPars: /* glsl */ `
      uniform float uScattering;
      float cut(float d, float w) { return clamp(d / w + 0.5, 0.0, 1.0); }
      const vec3 SUN = vec3(${SUN_DIR.x}, ${SUN_DIR.y}, ${SUN_DIR.z});
      float gear(vec2 p, float radius, float teeth, float w) {
        float r = length(p);
        float a = atan(p.y, p.x);
        float rim = radius * (1.08 + 0.085 * clamp(sin(a * teeth) * 2.5, -1.0, 1.0));
        float spoke = (abs(sin(a * 3.0)) - 0.3) * r / 3.0;
        float holes = cut(radius * 0.62 - r, w) * cut(spoke, w) * cut(r - radius * 0.3, w);
        return cut(rim - r, w) * (1.0 - holes) * cut(r - radius * 0.14, w);
      }`,
    fragment: /* glsl */ `
      vec2 size = vec2(${BANNER.width.toFixed(2)}, ${height.toFixed(2)});
      vec2 p = (vUv - 0.5) * size;
      float w = max(fwidth(p.x) + fwidth(p.y), 1e-4);
      // Swallow-tail hem.
      alpha = cut((vUv.y - 0.2 + abs(vUv.x - 0.5) * 0.4) * size.y, w);
      if (alpha < 0.02) discard;
      float alt = step(0.5, fract(vPh * 0.37));
      col = mix(pow(vec3(0.52, 0.16, 0.26), vec3(2.2)), pow(vec3(0.24, 0.2, 0.42), vec3(2.2)), alt);
      vec3 gold = pow(vec3(0.92, 0.72, 0.38), vec3(2.2));
      float mark = gear(p - vec2(-0.14, 0.02), 0.34, 11.0, w) + gear(p - vec2(0.3, -0.2), 0.19, 8.0, w);
      float side = abs(p.x);
      float trim = cut(p.y - size.y * 0.43, w) + cut(side - 1.14, w) * cut(1.17 - side, w);
      col = mix(col, gold, min(1.0, mark + trim));
      // Folds, deeper toward the loose hem.
      float fold = sin(vUv.x * 11.0 + sin(uTime * 1.7 + vPh) * 1.5 + vUv.y * 2.0);
      col *= 0.85 + 0.25 * fold * (1.2 - vUv.y);
      // With the low sun behind it as the camera sees it, the light comes through: warm, in the cloth's own
      // colour, less where it lies double in a fold and hardly at all through the painted marks.
      vec3 look = normalize(vWorld - cameraPosition);
      vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
      float behind = step(dot(n, SUN), 0.0) * smoothstep(0.1, 0.8, dot(look, SUN)) * uScattering;
      if (behind > 0.0) {
        vec3 cloth = alt > 0.5 ? vec3(0.21, 0.07, 0.3) : vec3(0.55, 0.035, 0.07);
        // Never brighter than the evening sky behind it, and darker again where a fold lies double.
        vec3 lit = min(col * 1.2 + cloth * vec3(1.2, 0.9, 0.6), vec3(0.5, 0.2, 0.26)) * (0.72 + 0.28 * fold);
        // The painted marks keep the light out and stand dark against the cloth.
        col = mix(col, mix(lit, col * 0.3, min(1.0, mark + trim)), behind);
      }`,
  });
  material.alphaToCoverage = true;
  const mesh = new InstancedMesh(cloth, material, POSTS);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const at = new Vector3();
  const one = new Vector3(1, 1, 1);
  for (let i = 0; i < POSTS; i++) {
    const a = ((i + 0.5) / POSTS) * Math.PI * 2;
    at.set(Math.sin(a) * BANNER_RADIUS, BANNER.top, Math.cos(a) * BANNER_RADIUS);
    mesh.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(up, a + Math.PI), one));
  }
  mesh.frustumCulled = false;
  return mesh;
}

export function createPlaza(reveal: Reveal, ground: Ground): Object3D[] {
  const { time } = ground;
  const { posts, lamps } = postPieces();
  // The posts are plain and the chains instanced: one material object for both would have three.js look its
  // program up anew at every change between them, so each has its own from the same options.
  const metal = (): ReturnType<typeof paintMaterial> => paintMaterial({
    reveal, uniforms: { uTime: time }, vertexColors: true, nearClear: true, metal: true, flash: true,
    // Brass is the warm colour of the two, and mirrors in that colour; iron is dark and duller.
    fragment: /* glsl */ `
      float brass = step(vColor.b * 2.0, vColor.r);
      gloss = mix(vec3(0.14, 0.13, 0.17), vColor * 1.2, brass);
      rough = mix(0.34, 0.2, brass);
      col *= mix(vec3(0.55, 0.5, 0.8), vec3(1.25, 1.05, 0.9), celSun()) * mix(0.7, 0.3, brass);`,
  });
  const postMesh = new Mesh(weld(merge(posts)), metal());
  occluder(postMesh, revealCut(reveal, nearClear('vWorld')));
  const lampMesh = new Mesh(
    merge(lamps),
    paintMaterial({
      reveal, uniforms: { uTime: time }, vertexColors: true, nearClear: true,
      // Bright enough to glow, whitest around the flame.
      fragment: /* glsl */ `
        float flame = 1.0 - smoothstep(0.0, 0.5, abs(vWorld.y - ${(LAMP_HEIGHT - 0.04).toFixed(2)}) * 3.0);
        // Yellow glass, palest at the flame: much brighter and the film curve leaves only cream of it.
        col = mix(vec3(1.9, 0.62, 0.0), vec3(3.4, 1.45, 0.02), flame) * (1.0 + 0.06 * sin(uTime * 3.0 + vWorld.x + vWorld.z));`,
    }),
  );
  return [createFloor(0, reveal, ground), createWall(reveal, ground), postMesh, lampMesh, ...chains(metal()), banners(reveal, time)];
}
