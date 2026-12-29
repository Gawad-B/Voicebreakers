import { Vector2, Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { extrude, rod, v } from '../shapes';

/** A block with sharp corners: half sizes along `ax`, `ay` and the way out of their face. */
export function box(b: MeshBuilder, at: Vector3, ax: Vector3, ay: Vector3, hx: number, hy: number, hz: number, color: number, skin: Skin): void {
  extrude(b, [new Vector2(-hx, -hy), new Vector2(hx, -hy), new Vector2(hx, hy), new Vector2(-hx, hy)], at, ax, ay, hz * 2, color, skin);
}

/** A thin bar through the points, closed if `loop`. */
export function bar(b: MeshBuilder, points: readonly Vector3[], radius: number, color: number, skin: Skin, loop = false): void {
  const last = loop ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) rod(b, points[i]!, points[(i + 1) % points.length]!, radius, radius, color, skin, 6);
}

export const X = v(1, 0, 0);
export const Y = v(0, 1, 0);
export const Z = v(0, 0, 1);
