import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const scratch = new Color();

/** Gives a geometry one vertex colour and the layout every merged piece shares. */
export function paintPiece(geometry: BufferGeometry, color: number | Color): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  scratch.set(color);
  for (let i = 0; i < count; i++) scratch.toArray(colors, i * 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number | Color, ry = 0): BufferGeometry {
  return paintPiece(new BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), color);
}

export function cylinder(
  top: number, bottom: number, height: number, segments: number,
  x: number, y: number, z: number, color: number | Color, open = false,
): BufferGeometry {
  return paintPiece(new CylinderGeometry(top, bottom, height, segments, 1, open).translate(x, y, z), color);
}

export function merge(pieces: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return merged;
}

/** Every corner once: the chip works it out once then, not again for each triangle that meets there. */
export function weld(geometry: BufferGeometry): BufferGeometry {
  const welded = mergeVertices(geometry);
  geometry.dispose();
  return welded;
}

/** Small seeded generator so the scenery is the same on every load. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A round plate at height 0, facing up. Cut from the rim inwards, each round of triangles twice as long as the last:
 * a fan would meet in slivers at the middle, and a pixel is drawn once for every triangle that touches it.
 */
export function plate(radius: number, segments: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(segments * 3);
  const normals = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    positions.set([Math.sin(angle) * radius, 0, Math.cos(angle) * radius], i * 3);
    normals[i * 3 + 1] = 1;
  }
  const index: number[] = [];
  let ring = Array.from({ length: segments }, (_, i) => i);
  while (ring.length > 2) {
    const next: number[] = [];
    for (let i = 0; i < ring.length; i += 2) {
      next.push(ring[i]!);
      if (i + 1 < ring.length) index.push(ring[i]!, ring[i + 1]!, ring[(i + 2) % ring.length]!);
    }
    ring = next;
  }
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}
