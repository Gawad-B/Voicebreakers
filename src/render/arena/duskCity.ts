import {
  BufferAttribute, Color, ConeGeometry, InstancedMesh, Matrix4, Mesh, Quaternion, RingGeometry,
  Vector3, type BufferGeometry, type IUniform, type Object3D, type Texture,
} from 'three';
import { box, cylinder, merge, paintPiece, seeded, weld } from './geometry';
import { paintMaterial } from './paint';
import type { Reveal } from './reveal';

const GROUND = -62;
const SUNSET = Math.atan2(-6, 5);
const HAZE = 0x8a4a74;

/** Window coordinates in metres in uv, and a flag for the faces that have windows. */
function facade(geometry: BufferGeometry, width: number, height: number, seed: number, windows: boolean): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  const normal = geometry.getAttribute('normal');
  const flags = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    const side = Math.abs(normal.getY(i)) < 0.3;
    flags[i] = windows && side ? 1 : 0;
    uv.setXY(i, uv.getX(i) * width + seed * 7, uv.getY(i) * height);
  }
  geometry.setAttribute('aWin', new BufferAttribute(flags, 1));
  return geometry;
}

const tint = new Color();
function hazed(color: number, amount: number): Color {
  return tint.set(color).lerp(new Color(HAZE), amount);
}

/** One silhouette: stacked stages with a spire, a dome or a clock drum on top. */
function tower(
  pieces: BufferGeometry[], random: () => number, x: number, z: number, width: number, top: number, color: number, haze: number,
): void {
  const face = Math.atan2(x, z);
  let y = GROUND;
  let w = width;
  const stages = 2 + Math.floor(random() * 2);
  for (let s = 0; s < stages; s++) {
    const h = ((top - GROUND) * (s === 0 ? 0.62 : 0.38)) / (s === 0 ? 1 : stages - 1);
    const seed = Math.floor(random() * 40);
    pieces.push(facade(box(w, h, w, x, y + h / 2, z, hazed(color, haze), face), w, h, seed, true));
    y += h;
    pieces.push(facade(box(w * 1.12, 0.9, w * 1.12, x, y, z, hazed(0xa8647c, haze), face), w, 1, 0, false));
    w *= 0.72;
  }
  const roof = random();
  const cap = roof < 0.5
    ? paintPiece(new ConeGeometry(w * 0.75, w * (1.4 + random() * 1.8), 4).rotateY(face + Math.PI / 4), hazed(0x4a2a58, haze))
    : roof < 0.8
      ? cylinder(w * 0.1, w * 0.62, w * 0.9, 8, 0, 0, 0, hazed(0x6a3a5e, haze))
      : cylinder(w * 0.55, w * 0.55, w * 0.8, 10, 0, 0, 0, hazed(color, haze));
  cap.computeBoundingBox();
  const lift = y - cap.boundingBox!.min.y;
  pieces.push(facade(cap.translate(x, lift, z), w, 1, 0, false));
}

function skyline(): BufferGeometry {
  const random = seeded(91);
  const pieces: BufferGeometry[] = [];
  const layers = [
    { count: 16, radius: 74, spread: 20, width: 7, top: 2, rise: 16, color: 0x2e1f46, haze: 0.08 },
    { count: 30, radius: 140, spread: 45, width: 11, top: 0, rise: 40, color: 0x3a2658, haze: 0.36 },
    { count: 44, radius: 260, spread: 60, width: 17, top: 2, rise: 56, color: 0x45306a, haze: 0.66 },
  ];
  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const angle = ((i + random() * 0.7) / layer.count) * Math.PI * 2;
      const radius = layer.radius + random() * layer.spread;
      // Lower towards the sunset so the sky and the harbour stay open there.
      const open = Math.max(0, Math.cos(angle - SUNSET)) ** 4;
      tower(
        pieces, random, Math.sin(angle) * radius, Math.cos(angle) * radius,
        layer.width * (0.6 + random() * 0.8), (layer.top + random() * layer.rise) * (1 - open * 0.8) - open * 18,
        layer.color, layer.haze,
      );
    }
  }
  // The clock tower the plaza sits on.
  const shaft = (top: number, bottom: number, from: number, to: number, color: number): void => {
    const h = from - to;
    pieces.push(facade(cylinder(top, bottom, h, 24, 0, to + h / 2, 0, color, true), 80, h, 3, true));
  };
  shaft(17.3, 14, -7, -14, 0x6d5a78);
  shaft(13, 13.5, -14, GROUND, 0x584768);
  for (const y of [-14, -30, -46]) pieces.push(facade(cylinder(14.6, 14.6, 1.2, 24, 0, y, 0, 0xa8747c), 1, 1, 0, false));
  return merge(pieces);
}

function houses(reveal: Reveal, time: IUniform<number>): InstancedMesh {
  const body = box(1, 1, 1, 0, 0.5, 0, 0x4a3458);
  const roof = paintPiece(new ConeGeometry(0.76, 0.6, 4).rotateY(Math.PI / 4).translate(0, 1.3, 0), 0x9a4a56);
  const geometry = weld(merge([facade(body, 9, 9, 1, true), facade(roof, 1, 1, 0, false)]));
  const count = 520;
  const mesh = new InstancedMesh(geometry, facadeMaterial(reveal, time), count);
  const random = seeded(17);
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  let placed = 0;
  while (placed < count) {
    const angle = random() * Math.PI * 2;
    const radius = 24 + Math.sqrt(random()) * 130;
    // The sunset side is open water.
    if (Math.cos(angle - SUNSET) > 0.45 && radius > 46 + random() * 25) continue;
    at.set(Math.sin(angle) * radius, GROUND, Math.cos(angle) * radius);
    size.set(4 + random() * 5, 3 + random() ** 3 * 16, 4 + random() * 5);
    mesh.setMatrixAt(placed++, matrix.compose(at, turn.setFromAxisAngle(up, random() * Math.PI), size));
  }
  mesh.frustumCulled = false;
  return mesh;
}

function facadeMaterial(reveal: Reveal, time: IUniform<number>): ReturnType<typeof paintMaterial> {
  return paintMaterial({
    reveal, uniforms: { uTime: time, uHaze: { value: new Color(HAZE) } }, vertexColors: true,
    vertexPars: 'attribute float aWin; varying float vWin;',
    vertex: 'vWin = aWin;',
    fragmentPars: 'uniform vec3 uHaze; varying float vWin;',
    fragment: /* glsl */ `
      col *= mix(vec3(0.82, 0.78, 1.0), vec3(1.5, 1.18, 1.0), celSun());
      vec2 cell = vUv / vec2(2.2, 3.2);
      vec2 f = fract(cell);
      float lit = step(0.7, hash21(floor(cell) + floor(vPh)));
      vec2 soft = max(fwidth(cell), vec2(1e-4));
      vec2 inside = clamp((vec2(0.22, 0.235) - abs(f - vec2(0.5, 0.485))) / soft + 0.5, 0.0, 1.0);
      float pane = inside.x * inside.y;
      // Far away the panes become their average, which does not sparkle.
      float sharp = clamp(1.6 - fwidth(cell.x) * 3.0, 0.0, 1.0);
      vec3 lamp = mix(vec3(1.45, 0.48, 0.0), vec3(2.4, 1.15, 0.08), hash21(floor(cell).yx));
      col = mix(col, lamp, vWin * mix(0.05, pane * lit, sharp) * (1.0 - smoothstep(130.0, 330.0, length(vWorld.xz)) * 0.55));
      col = mix(col, uHaze, smoothstep(-28.0, -62.0, vWorld.y) * 0.45);`,
  });
}

/** Harbour water towards the sunset, dark rooftops elsewhere. */
function ground(reveal: Reveal, time: IUniform<number>, noise: Texture): Mesh {
  const material = paintMaterial({
    reveal, uniforms: { uTime: time, uNoise: { value: noise } },
    fragmentPars: 'uniform sampler2D uNoise;',
    fragment: /* glsl */ `
      vec2 p = vWorld.xz;
      float r = length(p);
      float sunward = dot(p / max(r, 1e-3), normalize(vec2(-6.0, 5.0)));
      float shore = 58.0 + texture2D(uNoise, p * 0.006).g * 40.0;
      vec3 land = mix(vec3(0.045, 0.022, 0.07), vec3(0.085, 0.035, 0.09), step(0.52, texture2D(uNoise, p * 0.02).r));
      land += vec3(0.9, 0.4, 0.1) * step(0.9, hash21(floor(p / 2.5))) * step(length(fract(p / 2.5) - 0.5), 0.2);
      vec3 sea = mix(vec3(0.05, 0.035, 0.14), vec3(0.55, 0.16, 0.12), pow(max(sunward, 0.0), 5.0));
      vec2 across = vec2(dot(p, vec2(0.64, 0.768)), dot(p, vec2(-0.768, 0.64)));
      float wave = texture2D(uNoise, across * vec2(0.012, 0.06) + vec2(uTime * 0.012, uTime * 0.004)).r
                 + texture2D(uNoise, across * vec2(0.03, 0.11) - vec2(uTime * 0.017, 0.0)).g;
      float glint = smoothstep(1.2, 1.24, wave) * pow(max(sunward, 0.0), 3.0);
      sea = mix(sea, vec3(1.0, 0.62, 0.25), glint * (1.0 - smoothstep(250.0, 420.0, r)));
      float water = step(0.45, sunward) * step(shore, r);
      col = mix(land, sea, water);
      col = mix(col, vec3(0.25, 0.07, 0.17), smoothstep(230.0, 470.0, r));`,
  });
  return new Mesh(new RingGeometry(12, 495, 64, 1).rotateX(-Math.PI / 2).translate(0, GROUND, 0), material);
}

export function createCity(reveal: Reveal, time: IUniform<number>, noise: Texture): Object3D[] {
  const towers = new Mesh(skyline(), facadeMaterial(reveal, time));
  const city = [towers, houses(reveal, time), ground(reveal, time, noise)];
  // Drawn after the floor, which hides most of it.
  for (const mesh of city) mesh.renderOrder = 0.8;
  return city;
}
