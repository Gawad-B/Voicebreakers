import {
  BackSide, CircleGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  PlaneGeometry, Quaternion, TorusGeometry, Vector2, Vector3, type BufferGeometry, type IUniform, type Texture,
} from 'three';
import { createFloor, type Ground } from './floor';
import { box, cylinder, merge, paintPiece } from './geometry';
import { paintMaterial } from './paint';
import { occluder } from '../occluders';
import { revealCut, wallClear, type Reveal } from './reveal';
import { createSky } from './sky';
import { wallGeometry } from './wall';
import type { World } from './world';

const SHELL_RADIUS = 46;
const FIRE_Y = -12;

/** Firebox light from below, strongest low down and flickering. */
const FIRELIGHT = /* glsl */ `
  float flicker = 0.9 + 0.1 * sin(uTime * 11.0 + vWorld.x * 0.3) * sin(uTime * 7.3 + vWorld.z * 0.4);
  float fire = smoothstep(16.0, FIRE_Y, vWorld.y) * flicker;
  fire = floor(fire * 4.0 + 0.5) / 4.0;
  col = mix(col, col * vec3(3.2, 1.7, 0.7) + vec3(0.28, 0.06, 0.0), fire * step(vNormalW.y, 0.5));`
  .replace('FIRE_Y', FIRE_Y.toFixed(1));

/**
 * Iron, brass and the painted faces of the gauges. The colour says which: brass is warm, iron near
 * grey, and the firebox mouths are the one pure orange, which burns.
 */
const IRONWORK = /* glsl */ `
  float brass = step(vColor.b * 2.5, vColor.r);
  float burning = step(0.95, vColor.r) * step(vColor.b, 0.1);
  gloss = mix(vec3(0.22, 0.2, 0.21), vColor, brass) * (1.0 - burning);
  rough = mix(0.34, 0.24, brass);
  col *= mix(vec3(0.42, 0.36, 0.5), vec3(1.15, 0.95, 0.8), celSun()) * mix(0.75, 0.45, brass);
  ${FIRELIGHT}
  col = mix(col, vec3(2.1, 0.52, 0.0), burning);`;

/** The copper wall rises out of the floor line as the circle passes its radius. */
const SHELL_METRIC = `${SHELL_RADIUS.toFixed(1)} + max(vWorld.y + 12.0, 0.0) * 2.4`;

function shell(reveal: Reveal, time: IUniform<number>, noise: Texture): Mesh {
  const profile = [[46, -14], [46, 34], [44, 44], [38, 53], [29, 60], [17, 65], [9, 66]];
  const geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 72);
  const material = paintMaterial({
    reveal, uniforms: { uTime: time, uNoise: { value: noise } }, side: DoubleSide, metric: SHELL_METRIC, metal: true,
    fragmentPars: 'uniform sampler2D uNoise;',
    fragment: /* glsl */ `
      // Panel coordinates in metres round the drum and up it.
      vec2 m = vec2(atan(vWorld.x, vWorld.z) * 46.0, vWorld.y + 12.0);
      vec2 panel = vec2(9.0318, 7.5);
      vec2 cell = m / panel;
      vec2 id = floor(cell);
      vec2 f = fract(cell) * panel;
      vec2 edgeDistance = min(f, panel - f);
      col = mix(vec3(0.19, 0.055, 0.028), vec3(0.34, 0.115, 0.042), hash21(id));
      // Painted highlight bands that follow the curve.
      col *= 1.0 + 0.55 * step(0.62, fract(cell.x * 1.0 + 0.18 * sin(cell.y * 2.1))) * step(fract(cell.x + 0.18 * sin(cell.y * 2.1)), 0.78);
      float seam = 1.0 - step(0.2, min(edgeDistance.x, edgeDistance.y));
      col = mix(col, vec3(0.045, 0.014, 0.012), seam);
      // Rivets in a row along each seam.
      vec2 along = mod(m, 1.13) - 0.565;
      vec2 rows = edgeDistance - 0.62;
      float rivet = min(length(vec2(along.x, rows.y)), length(vec2(rows.x, along.y)));
      col = mix(col, vec3(0.05, 0.016, 0.012), 1.0 - smoothstep(0.24, 0.27, rivet));
      col = mix(col, vec3(0.75, 0.36, 0.1), 1.0 - smoothstep(0.14, 0.17, rivet - 0.02 * step(0.0, rows.y)));
      ${FIRELIGHT.replace('step(vNormalW.y, 0.5)', '1.0')}
      col *= 1.0 - 0.55 * smoothstep(24.0, 66.0, vWorld.y);
      // The porthole of light at the crown.
      // Riveted copper, dulled by soot toward the top.
      gloss = vec3(0.42, 0.18, 0.09) * (1.0 - seam) * (1.0 - smoothstep(20.0, 55.0, vWorld.y) * 0.7);
      // Brushed upright: long streaks in the colour and in the shine, and each plate a little bowed.
      float brush = texture2D(uNoise, vec2(m.x / 7.0, m.y / 110.0) + hash21(id)).g - 0.5;
      float bow = sin((f.x / panel.x) * 3.14159) * (0.7 + 0.3 * hash21(id.yx));
      col *= (1.0 + brush * 0.9) * (0.72 + 0.45 * bow);
      gloss *= (1.0 + brush * 1.6) * (0.5 + bow);
      rough = 0.22 + 0.2 * hash21(id.yx) - brush * 0.3;
      col = mix(col, vec3(2.0, 0.58, 0.0), step(length(vWorld.xz), 12.0) * step(50.0, vWorld.y));`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Everything bolted on that does not move: drum, ribs, pipes, gauges, firebox mouths. */
function fittings(): BufferGeometry {
  const pieces: BufferGeometry[] = [
    cylinder(17.4, 15.5, 5, 48, 0, -3, 0, 0x4a4e57, true),
    cylinder(15.5, 17, 4, 48, 0, -9.5, 0, 0x2c2a33, true),
  ];
  for (const [y, r, thick] of [[-1.2, 17.6, 0.35], [-6, 15.7, 0.5], [4, 44.6, 0.9], [19, 44.8, 0.6], [33, 44.4, 1.2]] as const) {
    pieces.push(paintPiece(new TorusGeometry(r, thick, 5, 72).rotateX(Math.PI / 2).translate(0, y, 0), 0xb4742f));
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const at = (r: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
    const [px, pz] = at(43.5);
    pieces.push(cylinder(1.1, 1.1, 56, 8, px, 14, pz, 0x8a4a26, true));
    for (const y of [-4, 12, 28]) pieces.push(cylinder(1.5, 1.5, 1, 8, px, y, pz, 0xd9a441));
    const b = a + Math.PI / 12;
    const face = (r: number, size: number, depth: number, y: number, color: number): BufferGeometry =>
      cylinder(size, size, depth, 16, 0, 0, 0, color).rotateX(Math.PI / 2).rotateY(b).translate(Math.sin(b) * r, y, Math.cos(b) * r);
    if (i % 2 === 0) {
      // Pressure gauge with its needle in the red.
      pieces.push(face(44, 3.4, 1.4, 14, 0xd9a441), face(43.2, 2.8, 0.3, 14, 0xf6ebd3));
      pieces.push(box(0.28, 2.4, 0.2, 0, 0.9, 0, 0xd6402f).rotateZ(-1.1).rotateY(b).translate(Math.sin(b) * 42.9, 14, Math.cos(b) * 42.9));
    } else {
      // Firebox mouth.
      pieces.push(box(7, 5.4, 1.2, 0, 0, 0, 0x2c2a33, b).translate(Math.sin(b) * 45, -2, Math.cos(b) * 45));
      pieces.push(box(5, 3.4, 0.4, 0, 0, 0, 0xffb040, b).translate(Math.sin(b) * 44.2, -2.4, Math.cos(b) * 44.2));
      for (let bar = -2; bar <= 2; bar++) {
        pieces.push(box(0.3, 3.6, 0.3, bar, -2.4, 0, 0x2c2a33).translate(0, 0, 43.9).rotateY(b));
      }
    }
  }
  return merge(pieces);
}

function ringOfInstances(geometry: BufferGeometry, material: ReturnType<typeof paintMaterial>, count: number,
  radius: number, y: number, offset: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, count);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const at = new Vector3();
  const one = new Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const a = ((i + offset) / count) * Math.PI * 2;
    at.set(Math.sin(a) * radius, y, Math.cos(a) * radius);
    mesh.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(up, a), one));
  }
  mesh.frustumCulled = false;
  return mesh;
}

export function createBoiler(reveal: Reveal, ground: Ground, noise: Texture): World {
  const { time } = ground;
  const group = new Group();
  const uniforms = { uTime: time, uNoise: { value: noise } };

  const metal = paintMaterial({
    reveal, uniforms: { uTime: time }, vertexColors: true, side: DoubleSide, metal: true, fragment: IRONWORK,
  });

  const piston = merge([
    cylinder(2.6, 2.6, 9, 12, 0, 8.5, 0, 0x6a3a24),
    cylinder(2.9, 2.9, 0.8, 12, 0, 4.4, 0, 0xd9a441),
    cylinder(1, 1, 12, 8, 0, -1, 0, 0xc9ccd4),
    cylinder(2.3, 2.3, 2.6, 12, 0, -7.5, 0, 0x4a4e57),
    cylinder(2.45, 2.45, 0.5, 12, 0, -6.6, 0, 0xd9a441),
  ]);
  const pumping = paintMaterial({
    reveal, uniforms: { uTime: time }, vertexColors: true, metal: true,
    // Slow draw up, hard slam down. The housing at the top stays put.
    vertex: 'float beat = fract(uTime * 1.1 + ph * 0.13); float lift = beat < 0.8 ? beat / 0.8 : 1.0 - (beat - 0.8) / 0.2; wp.y += step(position.y, 4.0) * lift * 4.5;',
    fragment: IRONWORK,
  });

  const fireMaterial = paintMaterial({
    reveal, uniforms,
    fragmentPars: 'uniform sampler2D uNoise;',
    fragment: /* glsl */ `
      vec2 p = vWorld.xz * 0.014;
      float heat = texture2D(uNoise, p + vec2(uTime * 0.021, -uTime * 0.013)).r * 0.6
                 + texture2D(uNoise, p * 2.3 - vec2(uTime * 0.03, -uTime * 0.04)).g * 0.4;
      // Bright enough to glow, and no brighter or greener than the film curve leaves orange and gold.
      col = vec3(0.96, 0.1, 0.0);
      col = mix(col, vec3(1.5, 0.2, 0.0), smoothstep(0.45, 0.455, heat));
      col = mix(col, vec3(1.8, 0.42, 0.0), smoothstep(0.56, 0.565, heat));
      col = mix(col, vec3(2.3, 0.8, 0.02), smoothstep(0.66, 0.665, heat));`,
  });
  const fire = new Mesh(new CircleGeometry(SHELL_RADIUS, 64).rotateX(-Math.PI / 2).translate(0, FIRE_Y, 0), fireMaterial);

  // Steam is blended and writes no depth: all of one colour, so the order of the columns hardly shows.
  const column = merge([
    paintPiece(new PlaneGeometry(6, 36, 1, 8).translate(0, 18, 0), 0xffffff),
    paintPiece(new PlaneGeometry(6, 36, 1, 8).rotateY(Math.PI / 2).translate(0, 18, 0), 0xffffff),
  ]);
  const steam = paintMaterial({
    reveal, uniforms, side: DoubleSide, nearClear: true, fragmentPars: 'uniform sampler2D uNoise;',
    vertex: 'wp.xz += sin(wp.y * 0.23 - uTime * 2.0 + ph) * 0.8 * (0.3 + uv.y);',
    fragment: /* glsl */ `
      vec2 q = vec2(vUv.x * 0.5 + vPh * 0.07, vUv.y * 1.8 - uTime * 0.22);
      float puff = texture2D(uNoise, q).r * 0.7 + texture2D(uNoise, q * 2.7).g * 0.3;
      float body = 1.0 - abs(vUv.x - 0.5) * 2.0;
      float thickness = puff * 0.75 + body * 0.55 - vUv.y * 0.25;
      // Thin at its edges and going as it rises, and gone before its sheet ends or is seen edge-on.
      alpha = smoothstep(0.6, 1.05, thickness) * 0.6 * smoothstep(0.0, 0.35, body)
        * smoothstep(0.1, 0.55, abs(dot(normalize(vNormalW), normalize(cameraPosition - vWorld))));
      if (alpha < 0.01) discard;
      col = mix(vec3(0.62, 0.27, 0.16), vec3(0.93, 0.68, 0.48), smoothstep(0.4, 0.75, puff));`,
  });
  steam.transparent = true;
  steam.depthWrite = false;

  const railing = paintMaterial({
    reveal, uniforms: { uTime: time }, vertexColors: true, isWall: true, metal: true, flash: true,
    fragment: /* glsl */ `
      col *= mix(vec3(0.3, 0.22, 0.3), vec3(0.65, 0.52, 0.38), celSun());
      col += vec3(0.35, 0.1, 0.0) * step(vNormalW.y, -0.2);
      gloss = vec3(0.7, 0.34, 0.16);
      rough = 0.24;`,
  });
  const drum = new Mesh(fittings(), metal);
  drum.frustumCulled = false;
  // A dome seen from inside only needs its far side.
  const sky = createSky('boiler', reveal, time, noise);
  const chimney = new Mesh(
    new CylinderGeometry(9, 9, 14, 32, 1, true).translate(0, 72, 0),
    paintMaterial({
      reveal, uniforms: { uTime: time }, side: BackSide, metric: SHELL_METRIC,
      fragment: 'col = mix(vec3(1.0, 0.45, 0.1), vec3(0.06, 0.012, 0.01), floor(smoothstep(65.0, 79.0, vWorld.y) * 4.0) / 4.0);',
    }),
  );

  const wall = new Mesh(wallGeometry(0xa0602e), railing);
  occluder(wall, revealCut(reveal, wallClear('vWorld')));
  group.add(
    sky, createFloor(2, reveal, ground), wall, fire, shell(reveal, time, noise), chimney, drum,
    ringOfInstances(piston, pumping, 12, 37, 9, 0.5),
    ringOfInstances(column, steam, 10, 27, FIRE_Y, 0.2),
  );
  return { group };
}
