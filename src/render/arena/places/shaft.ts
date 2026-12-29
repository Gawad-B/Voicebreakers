/**
 * What the air shows in the light of a lamp: rain that falls in a cone and nowhere else, or dust that hangs in one.
 * One program for both, a thin sheet of light added to what is behind it.
 */
import {
  BufferGeometry, CylinderGeometry, DoubleSide, Mesh, Vector3, type IUniform, type ShaderMaterial,
} from 'three';
import { merge } from '../geometry';
import { paintMaterial } from '../paint';
import type { Reveal } from '../reveal';
import { FLICKER_GLSL } from './stationAir';

export interface Shaft {
  /** Where the light leaves the lamp and where it meets the ground. */
  from: Vector3;
  to: Vector3;
  /** Radius at the top and at the bottom. */
  top: number;
  bottom: number;
}

function cone({ from, to, top, bottom }: Shaft, number: number): BufferGeometry {
  const height = from.distanceTo(to);
  const geometry = new CylinderGeometry(top, bottom, height, 24, 1, true);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  // Leaned from the lamp to its pool: the bottom ring is carried sideways.
  for (let i = 0; i < position.count; i++) {
    const down = 1 - uv.getY(i);
    position.setXYZ(i, position.getX(i) + from.x + (to.x - from.x) * down, position.getY(i) + (from.y + to.y) / 2,
      position.getZ(i) + from.z + (to.z - from.z) * down);
    uv.setX(i, uv.getX(i) + number);
  }
  return geometry;
}

export function shafts(reveal: Reveal, time: IUniform<number>, list: readonly Shaft[], colour: Vector3, dust: boolean): Mesh {
  const material: ShaderMaterial = paintMaterial({
    reveal, uniforms: { uTime: time, uShaft: { value: colour }, uDust: { value: dust ? 1 : 0 } },
    additive: true, side: DoubleSide, isWall: true,
    fragmentPars: `uniform vec3 uShaft; uniform float uDust;\n${FLICKER_GLSL}`,
    fragment: /* glsl */ `
      vec3 to = normalize(cameraPosition - vWorld);
      // Thick where the eye looks through the middle, nothing at its edge.
      float body = pow(abs(dot(normalize(vNormalW), to)), 1.5) * smoothstep(0.0, 0.25, vUv.y);
      float number = floor(vUv.x - 0.0001);
      float around = fract(vUv.x - 0.0001);
      float shown;
      if (uDust > 0.5) {
        vec2 cell = vec2(around * 90.0, vUv.y * 70.0 + uTime * 0.3);
        cell.x += sin(cell.y * 1.7 + uTime * 0.3) * 0.35;
        float own = hash21(floor(cell));
        // No speck swells up before the lens.
        float far = smoothstep(5.0, 16.0, distance(cameraPosition, vWorld));
        shown = 0.09 + step(0.93, own) * (1.0 - smoothstep(0.08, 0.2, length(fract(cell) - 0.5))) * 0.45 * far;
      } else {
        // Upright on the screen, not along the cone, or it would spray from the lamp like sparks.
        vec4 seen = viewMatrix * vec4(vWorld, 1.0);
        float across = seen.x / -seen.z * 190.0;
        float own = hash21(vec2(floor(across), number));
        // Down the screen too: a length on the cone would bend into long arcs close to the lens.
        float fall = fract(seen.y / -seen.z * 14.0 + uTime * (2.0 + own) + own * 7.0);
        float far = smoothstep(4.0, 11.0, distance(cameraPosition, vWorld));
        float thin = 1.0 - smoothstep(0.05, 0.14, abs(fract(across) - 0.5));
        shown = 0.05 + step(0.4, own) * thin * smoothstep(0.0, 0.08, fall) * (1.0 - smoothstep(0.12, 0.34, fall)) * 0.55 * far;
      }
      col = uShaft * shown * body * (number > 1.5 ? flicker() : 1.0);`,
  });
  const mesh = new Mesh(merge(list.map(cone)), material);
  mesh.renderOrder = 2;
  return mesh;
}
