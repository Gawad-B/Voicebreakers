/** The shapes the places' scenery is built from: sheets, and round bars that follow a path. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** A sheet of quads between the points of `at`, which is asked for u and v from 0 to 1. Faces the side u turns left of v. */
export function loft(
  across: number, up: number, at: (u: number, v: number, into: Vector3) => Vector3, uvAt: (u: number, v: number) => readonly [number, number],
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const point = new Vector3();
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      at(i / across, j / up, point);
      positions.push(point.x, point.y, point.z);
      uvs.push(...uvAt(i / across, j / up));
    }
  }
  const index: number[] = [];
  for (let j = 0; j < up; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i;
      index.push(a, a + 1, a + across + 2, a, a + across + 2, a + across + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A round bar along `path`, which is asked for places from 0 at one end to 1 at the other; so is its `uv.y`. */
export function tube(
  path: (v: number, into: Vector3) => Vector3, thick: number, thin: number, sides: number, steps: number,
): BufferGeometry {
  const [before, way, side, other] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  // The corners of each ring are counted from one level axis across the whole bar, which a bend in an upright plane
  // never runs along: otherwise the bar would pinch where it passes the upright.
  path(0, before);
  path(1, way).sub(before);
  const axis = new Vector3(-way.z, 0, way.x);
  if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
  axis.normalize();
  return loft(sides, steps, (u, v, into) => {
    path(Math.max(0, v - 0.01), before);
    path(Math.min(1, v + 0.01), way).sub(before).normalize();
    side.crossVectors(way, axis).normalize();
    other.crossVectors(way, side);
    const angle = u * Math.PI * 2;
    const radius = thick + (thin - thick) * v;
    return path(v, into).addScaledVector(side, Math.cos(angle) * radius).addScaledVector(other, Math.sin(angle) * radius);
  }, (u, v) => [u, v]);
}

/** A straight bar, or one that hangs `sag` metres low in the middle: masts, yards, ropes. */
export function bar(
  from: Vector3, to: Vector3, thick: number, thin: number, sides: number, steps = 1, sag = 0,
): BufferGeometry {
  return tube((v, into) => {
    into.lerpVectors(from, to, v);
    into.y -= sag * 4 * v * (1 - v);
    return into;
  }, thick, thin, sides, steps);
}
