import { Color, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, Vector3, type IUniform } from 'three';
import { cylinder, merge, seeded } from './geometry';
import { paintMaterial } from './paint';
import type { Reveal } from './reveal';

const COUNT = 64;

const DRIFT = /* glsl */ `
  float base = local[3].y;
  float risen = mod(base + 22.0 + uTime * (0.35 + 0.25 * fract(ph)), 48.0) - 22.0;
  vec3 drift = vec3(sin(uTime * 0.4 + ph) * 0.5, risen - base, cos(uTime * 0.33 + ph) * 0.5);
  wp.xyz += drift;`;

/** Paper lanterns and their halos. A time uniform that never moves leaves them frozen in the air. */
export function createLanterns(reveal: Reveal, time: IUniform<number>, body: number, halo: number): InstancedMesh[] {
  const paper = merge([
    cylinder(0.24, 0.3, 0.3, 8, 0, 0.14, 0, body),
    cylinder(0.3, 0.2, 0.26, 8, 0, -0.14, 0, body),
    cylinder(0.13, 0.13, 0.07, 8, 0, 0.32, 0, 0x4a2233),
    cylinder(0.12, 0.12, 0.07, 8, 0, -0.3, 0, 0x4a2233),
  ]);
  const lanterns = new InstancedMesh(
    paper,
    paintMaterial({
      reveal, uniforms: { uTime: time }, vertexColors: true, nearClear: true, vertex: DRIFT,
      // Paper bright enough to glow, the flame low inside it brighter still, and thin dark ribs.
      fragment: /* glsl */ `
        float rib = abs(fract(vUv.x * 8.0) - 0.5);
        float thin = fwidth(vUv.x * 8.0);
        float flame = 1.0 - smoothstep(0.0, 0.8, vUv.y);
        col *= (1.5 + flame * 0.9) * (1.0 - 0.2 * (1.0 - smoothstep(0.06, 0.06 + thin, rib)) * clamp(1.0 - thin * 4.0, 0.0, 1.0));`,
    }),
    COUNT,
  );
  const halos = new InstancedMesh(
    new PlaneGeometry(1.3, 1.3),
    paintMaterial({
      reveal, uniforms: { uTime: time, uTint: { value: new Color(halo) } }, additive: true, nearClear: true,
      vertex: `${DRIFT}
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        wp.xyz = (toWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz + drift + (right * position.x + up * position.y) * length(local[0].xyz);`,
      // Only a little warmth around the paper: the glow does the rest.
      fragment: 'float r = length(vUv - 0.5) * 2.0; float d = max(0.0, 1.0 - r); alpha = d * d * 0.16;',
    }),
    COUNT,
  );
  const random = seeded(5);
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  for (let i = 0; i < COUNT; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 19.5 + random() ** 1.6 * 34;
    at.set(Math.sin(angle) * radius, -22 + random() * 48, Math.cos(angle) * radius);
    size.setScalar(0.7 + random() * 0.9);
    matrix.compose(at, turn, size);
    lanterns.setMatrixAt(i, matrix);
    halos.setMatrixAt(i, matrix);
  }
  lanterns.frustumCulled = halos.frustumCulled = false;
  return [lanterns, halos];
}
