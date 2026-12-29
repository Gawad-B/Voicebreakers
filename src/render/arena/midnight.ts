import {
  ConeGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, Quaternion,
  Shape, TorusGeometry, Vector3, type BufferGeometry, type Texture,
} from 'three';
import { createFloor, type Ground } from './floor';
import { box, cylinder, merge, paintPiece, seeded } from './geometry';
import { createLanterns } from './lanterns';
import { paintMaterial } from './paint';
import { occluder } from '../occluders';
import { revealCut, wallClear, type Reveal } from './reveal';
import { createSky } from './sky';
import { wallGeometry } from './wall';
import type { World } from './world';

const PIVOT_HEIGHT = 88;
const PENDULUM_DISTANCE = 52;

/** Cold polished metal. */
const PAINTED = 'col *= mix(vec3(0.3, 0.36, 0.6), vec3(0.9, 0.96, 1.05), celSun()); gloss = vec3(0.16, 0.22, 0.45); rough = 0.24;';

/** A crescent standing proud of both faces of the bob. */
function crescentGeometry(): ExtrudeGeometry {
  // Outer circle radius 4.4 at the centre, bitten by a circle of radius 3.6 set 1.9 to the right.
  const shape = new Shape();
  shape.absarc(0, 0, 4.4, 0.929, Math.PI * 2 - 0.929, false);
  shape.absarc(1.9, 0, 3.6, -1.365, 1.365, true);
  return new ExtrudeGeometry(shape, { depth: 1.7, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.85);
}

function pendulumGeometry(): BufferGeometry {
  return merge([
    cylinder(0.5, 0.5, 76, 8, 0, -38, 0, 0x8a6a34),
    cylinder(11, 11, 1.2, 40, 0, 0, 0, 0xe0b04a).rotateX(Math.PI / 2).translate(0, -82, 0),
    paintPiece(new TorusGeometry(11, 0.9, 6, 48).translate(0, -82, 0), 0xc87941),
    paintPiece(new TorusGeometry(6.5, 0.35, 5, 40).translate(0, -82, 0.8), 0xf3e6cf),
    paintPiece(new TorusGeometry(6.5, 0.35, 5, 40).translate(0, -82, -0.8), 0xf3e6cf),
    paintPiece(crescentGeometry().translate(0, -82, 0), 0xf3e6cf),
  ]);
}

function gearGeometry(): BufferGeometry {
  const pieces = [paintPiece(new TorusGeometry(1, 0.13, 4, 28), 0x6f8fe0), paintPiece(new TorusGeometry(0.25, 0.09, 4, 10), 0x6f8fe0)];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pieces.push(box(0.2, 0.26, 0.18, 0, 0, 0, 0x8fb0ff).rotateZ(-a).translate(Math.sin(a) * 1.18, Math.cos(a) * 1.18, 0));
  }
  for (let i = 0; i < 3; i++) pieces.push(box(0.11, 1.9, 0.1, 0, 0, 0, 0x4f6cc0).rotateZ((i / 3) * Math.PI));
  return merge(pieces);
}

/** Far gears and drifting glass shards, placed all around so the void reads as enormous. */
function scatter(geometry: BufferGeometry, material: ReturnType<typeof paintMaterial>, count: number, seed: number,
  near: number, far: number, low: number, high: number, smallest: number, largest: number): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, count);
  const random = seeded(seed);
  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const facing = new Vector3(0, 0, 1);
  const out = new Vector3();
  for (let i = 0; i < count; i++) {
    const a = ((i + random() * 0.8) / count) * Math.PI * 2;
    const radius = near + random() * (far - near);
    at.set(Math.sin(a) * radius, low + random() * (high - low), Math.cos(a) * radius);
    out.copy(at).negate().normalize();
    out.x += (random() - 0.5) * 0.9;
    out.y += (random() - 0.5) * 0.9;
    size.setScalar(smallest + random() ** 2 * (largest - smallest));
    mesh.setMatrixAt(i, matrix.compose(at, turn.setFromUnitVectors(facing, out.normalize()), size));
  }
  mesh.frustumCulled = false;
  return mesh;
}

export function createMidnight(reveal: Reveal, ground: Ground, noise: Texture): World {
  const { time } = ground;
  const group = new Group();
  const uniforms = { uTime: time };
  const painted = paintMaterial({ reveal, uniforms, vertexColors: true, metal: true, fragment: PAINTED });

  const rim = paintMaterial({
    reveal, uniforms, vertexColors: true, isWall: true, metal: true, flash: true,
    fragment: /* glsl */ `
      col *= mix(vec3(0.03, 0.05, 0.2), vec3(0.08, 0.14, 0.4), celSun());
      gloss = vec3(0.12, 0.18, 0.4);
      rough = 0.08;
      col += vec3(0.16, 0.38, 1.0) * step(0.86, vWorld.y) * step(vWorld.y, 0.92) * 2.5;`,
  });

  const swinging = paintMaterial({ reveal, uniforms, vertexColors: true, side: DoubleSide, metal: true, fragment: PAINTED });
  const pendulum = pendulumGeometry();
  const pendulums = [0, 1].map((i) => {
    const mesh = new Mesh(pendulum, swinging);
    mesh.position.set(0, PIVOT_HEIGHT, i === 0 ? PENDULUM_DISTANCE : -PENDULUM_DISTANCE);
    mesh.frustumCulled = false;
    return mesh;
  });

  const floating = paintMaterial({
    reveal, uniforms, vertexColors: true, nearClear: true, metal: true,
    vertex: 'wp.y += sin(uTime * 0.3 + ph) * 0.8;',
    fragment: `${PAINTED} col = mix(col, vec3(0.03, 0.07, 0.25), smoothstep(40.0, 190.0, length(vWorld.xz)) * 0.6);`,
  });
  const shard = paintPiece(new ConeGeometry(0.45, 2.4, 3), 0x5f86e8);

  const wall = new Mesh(wallGeometry(0x8ea4e8), rim);
  occluder(wall, revealCut(reveal, wallClear('vWorld')));
  group.add(
    createSky('midnight', reveal, time, noise),
    createFloor(1, reveal, ground),
    wall,
    ...pendulums,
    scatter(gearGeometry(), floating, 22, 41, 60, 190, -30, 55, 3, 17),
    scatter(shard, floating, 70, 43, 20, 70, -18, 14, 0.4, 2.2),
    new Mesh(
      merge([80, 130, 210].map((r, i) => paintPiece(new TorusGeometry(r, 0.35 + i * 0.25, 4, 96).rotateX(Math.PI / 2).translate(0, -14 - i * 16, 0), 0x4470d8))),
      painted,
    ),
    // A still time uniform: the lanterns hang frozen in the air.
    ...createLanterns(reveal, { value: 7 }, 0x5474d0, 0x3a6cff),
  );

  return {
    group,
    // Not in step, yet both straight at 0, where the photographs are taken: the brass of each has the other's to mirror.
    update(now) {
      pendulums[0]!.rotation.z = Math.sin(now * 0.95) * 0.62;
      pendulums[1]!.rotation.z = -Math.sin(now * 1.13) * 0.62;
    },
  };
}
