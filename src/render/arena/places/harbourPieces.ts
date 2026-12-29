/**
 * The pieces the harbour's scenery is merged from. Every one carries the same attributes, so that one program paints
 * all of them: `aTag` x says what a piece is made of, y how far a corner swings in the wind, in metres.
 */
import { BufferAttribute, BufferGeometry, type Color } from 'three';
import { paintPiece } from '../geometry';

export const WOOD = 0;
export const HULL_PLANKS = 1;
export const ROPE = 2;
export const WARM_GLASS = 3;
export const FAR = 4;
export const BEACON = 5;
export const CLOCK_FACE = 6;
/** A post of the ring, and the rope tied to it: a camera outside the court takes them away together. */
export const POST = 7;

/** `sway` may differ from corner to corner: it is asked with the corner's `uv`. */
export function tagged(
  geometry: BufferGeometry, color: number | Color, kind: number, sway?: (u: number, v: number) => number,
): BufferGeometry {
  const painted = paintPiece(geometry, color);
  const uv = painted.getAttribute('uv');
  const tags = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    tags[i * 2] = kind;
    tags[i * 2 + 1] = sway?.(uv.getX(i), uv.getY(i)) ?? 0;
  }
  painted.setAttribute('aTag', new BufferAttribute(tags, 2));
  return painted;
}
