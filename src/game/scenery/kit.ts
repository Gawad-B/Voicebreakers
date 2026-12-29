/**
 * Things made of parts that move by themselves: a bone for each, all one skinned mesh drawn by the fighters' own
 * programs, with an ink line round it for what is near the camera. For scenery and props.
 */
import { Bone, Group, Matrix4, Skeleton, Uint16BufferAttribute, Vector3, type BufferGeometry, type ShaderMaterial, type SkinnedMesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, rigid } from '../../characters/meshBuilder';
import { release, skinned } from '../../characters/model';
import { fighterMaterial } from '../../characters/surfaceMaterial';
import { LAYER_NOT_MIRRORED } from '../../render/shared';
import { outlineMaterial } from '../../render/toon';

/**
 * What one or several bones carry, built with `rigid(0)` up to `rigid(bones - 1)`. Bone `k`'s own space has its origin
 * at (0, k, 0) of what is built: several bones make a tube or anything else that bends.
 */
export interface Piece {
  bones: number;
  build(b: MeshBuilder): void;
  /** Gives what is built to more bones than the builder can, before they are numbered among the others. */
  weigh?(geometry: BufferGeometry): void;
}

export interface Parts {
  root: Group;
  /** In the order of the pieces. All begin hidden. */
  bones: readonly Bone[];
  /** Of the geometry, once. The ink draws them again. */
  triangles: number;
  draws: number;
  dispose(): void;
}

/** Where a part with no size waits: the ink of a thing shrunk to a point could still be seen. */
const AWAY = -60;
const NOTHING = 1e-4;

let paint: ShaderMaterial | null = null;

export function createParts(pieces: readonly Piece[], ink: number | null): Parts {
  const geometries: BufferGeometry[] = [];
  const inverses: Matrix4[] = [];
  let triangles = 0;
  for (const piece of pieces) {
    const builder = new MeshBuilder();
    piece.build(builder);
    const geometry = builder.build();
    piece.weigh?.(geometry);
    const from = inverses.length;
    const index = geometry.getAttribute('skinIndex') as Uint16BufferAttribute;
    for (let i = 0; i < index.count; i++) {
      index.setXYZW(i, index.getX(i) + from, index.getY(i) + from, index.getZ(i) + from, index.getW(i) + from);
    }
    for (let k = 0; k < piece.bones; k++) inverses.push(new Matrix4().makeTranslation(0, -k, 0));
    geometries.push(geometry);
    triangles += builder.triangles;
  }
  const geometry = mergeGeometries(geometries);
  for (const g of geometries) g.dispose();

  const root = new Group();
  const bones = inverses.map(() => {
    const bone = new Bone();
    bone.rotation.order = 'YXZ';
    hidePart(bone);
    root.add(bone);
    return bone;
  });
  const skeleton = new Skeleton(bones, inverses);
  paint ??= fighterMaterial(0x000000).material;
  const identity = new Matrix4();
  const meshes: SkinnedMesh[] = [skinned(geometry, paint, skeleton, identity)];
  meshes[0]!.receiveShadow = true;
  if (ink !== null) {
    const line = skinned(geometry, outlineMaterial({ color: ink, widthPx: 2, surface: true }), skeleton, identity);
    line.layers.set(LAYER_NOT_MIRRORED);
    meshes.push(line);
  }
  root.add(...meshes);
  return { root, bones, triangles, draws: meshes.length, dispose: () => release(root) };
}

/** Where a part is, how large, and how it is turned: first `yaw` about the upright, then `pitch`, then `roll`. */
export function setPart(bone: Bone, x: number, y: number, z: number, size: number, yaw = 0, pitch = 0, roll = 0): void {
  if (size <= NOTHING) {
    hidePart(bone);
    return;
  }
  bone.position.set(x, y, z);
  bone.rotation.set(pitch, yaw, roll);
  bone.scale.setScalar(size);
}

export function hidePart(bone: Bone): void {
  bone.position.set(0, AWAY, 0);
  bone.scale.setScalar(NOTHING);
}

export const partShown = (bone: Bone): boolean => bone.scale.x > NOTHING;

const UP = new Vector3(0, 1, 0);

/**
 * A ring of a tube: at `point`, across the unit direction `along`, `radius` wide. It has no height, so that the rings
 * between two bones lie on the curve through them. Place every ring of a tube, or hide every one.
 */
export function setRing(bone: Bone, point: Vector3, along: Vector3, radius: number): void {
  if (radius <= NOTHING) {
    hidePart(bone);
    return;
  }
  bone.position.copy(point);
  bone.quaternion.setFromUnitVectors(UP, along);
  bone.scale.set(radius, NOTHING, radius);
}

/** Rings of the drawn tube from one bone to the next. */
const BETWEEN = 4;
const corner = new Vector3();

/** The share of each of four bones in a place `t` of the way from the second to the third: a smooth curve through all. */
const spline = (t: number): [number, number, number, number] => [
  (-t * t * t + 2 * t * t - t) / 2, (3 * t * t * t - 5 * t * t + 2) / 2, (-3 * t * t * t + 4 * t * t + t) / 2, (t * t * t - t * t) / 2,
];

/**
 * A round, knotted tube of `rings` bones, curved through them, closed at both ends and striped along its length in
 * `colours`, the stripes winding `twist` sides further at each bone. Place the rings with `setRing`.
 */
export function tube(rings: number, sides: number, colours: readonly number[], twist: number): Piece {
  return {
    bones: rings,
    build(b) {
      const skin = rigid(0);
      const vertex = (at: number, i: number, radius: number): number => {
        const a = (i / sides) * Math.PI * 2;
        const stripe = (i + Math.round(at * twist)) % colours.length;
        // Never even: it swells and thins, and not alike all round.
        const knot = radius * (1 + 0.11 * Math.sin(at * 2.3 + a) + 0.07 * Math.sin(at * 5.9 - a * 2));
        return b.vertex(corner.set(Math.cos(a) * knot, at, Math.sin(a) * knot), colours[stripe]!, skin);
      };
      const rows = Array.from({ length: (rings - 1) * BETWEEN + 1 }, (_, j) => (
        Array.from({ length: sides }, (_, i) => vertex(j / BETWEEN, i, 1))
      ));
      for (let k = 0; k + 1 < rows.length; k++) {
        for (let i = 0; i < sides; i++) {
          const next = (i + 1) % sides;
          b.quad(rows[k]![i]!, rows[k + 1]![i]!, rows[k + 1]![next]!, rows[k]![next]!);
        }
      }
      for (const row of [rows[0]!, rows[rows.length - 1]!]) {
        const first = row === rows[0];
        const centre = vertex(first ? 0 : rings - 1, 0, 0);
        for (let i = 0; i < sides; i++) {
          const a = row[i]!;
          const c = row[(i + 1) % sides]!;
          if (first) b.tri(centre, a, c);
          else b.tri(centre, c, a);
        }
      }
    },
    weigh(geometry) {
      const position = geometry.getAttribute('position');
      const index = geometry.getAttribute('skinIndex');
      const weight = geometry.getAttribute('skinWeight');
      const at = (bone: number): number => Math.max(0, Math.min(rings - 1, bone));
      for (let v = 0; v < position.count; v++) {
        const y = position.getY(v);
        const k = Math.min(rings - 2, Math.floor(y));
        index.setXYZW(v, at(k - 1), k, k + 1, at(k + 2));
        weight.setXYZW(v, ...spline(y - k));
      }
    },
  };
}
