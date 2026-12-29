import { BufferGeometry, DodecahedronGeometry, Float32BufferAttribute } from 'three';

/** A leaf-like quadrilateral one and a bit long, bent along its middle: stalk, one side, tip, the other. */
const LEAF = [[0, 0, -1], [0.62, 0.24, -0.1], [0, 0, 1], [-0.62, 0.24, -0.1]] as const;
/** Its two halves, seen from above. */
const FACES = [[0, 2, 1], [0, 3, 2]] as const;

/**
 * A broken piece of stone, a solid of flat faces with its corners knocked about, and in the same mesh the flat scrap:
 * `aPart` says which a vertex belongs to, and each instance shows one of the two.
 */
export function chipGeometry(): BufferGeometry {
  const stone = new DodecahedronGeometry(1, 0);
  const at = stone.getAttribute('position');
  const position: number[] = [];
  const normal: number[] = [];
  const part: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const y = at.getY(i);
    const z = at.getZ(i);
    // Taken from the corner itself, so faces that share it stay closed.
    const k = 0.45 + 0.9 * Math.abs((Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.55) % 1);
    position.push(x * k, y * k, z * k);
    normal.push(x, y, z);
    part.push(0);
  }
  stone.dispose();
  for (const side of [1, 2]) {
    for (const face of FACES) {
      for (let c = 0; c < 3; c++) {
        // The back is the same two triangles wound the other way round.
        position.push(...LEAF[face[side === 1 ? c : (3 - c) % 3]!]);
        normal.push(0, side === 1 ? 1 : -1, 0);
        part.push(side);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('aPart', new Float32BufferAttribute(part, 1));
  return geometry;
}
