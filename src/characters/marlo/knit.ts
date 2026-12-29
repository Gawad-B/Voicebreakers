import type { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { loft } from '../shapes';
import type { Ring } from '../shapes';

/**
 * A closed band knitted in ribs: `point(u, t, rib)` with `u` once round and `t` up the band; `rib` runs -1..1 across
 * each rib, for the builder to push the knit in and out by.
 */
export function ribbed(b: MeshBuilder, ribs: number, rows: number, point: (u: number, t: number, rib: number) => Vector3,
  color: (t: number) => number, skin: (p: Vector3) => Skin): void {
  const around = ribs * 4;
  const made = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: around }, (_, i) => {
    const rib = Math.cos((i / 4) * Math.PI * 2);
    const p = point(i / around, j / rows, rib);
    return b.vertex(p, color(j / rows), skin(p));
  }));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % around]!, made[j + 1]![(i + 1) % around]!, made[j + 1]![i]!);
  }
}

/** A cable: two ropes twisted round each other along `path`, `wide` across. */
export function cable(b: MeshBuilder, path: (t: number) => Vector3, across: (t: number) => Vector3, out: (t: number) => Vector3,
  wide: number, twists: number, color: number, skin: (t: number) => Skin, whole = false): void {
  const steps = twists * 7;
  for (const phase of [0, Math.PI]) {
    const rings: Ring[] = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const turn = t * twists * Math.PI * 2 + phase;
      const p = path(t).addScaledVector(across(t), Math.sin(turn) * wide * 0.55).addScaledVector(out(t), Math.cos(turn) * wide * 0.22 * (whole ? Math.min(1, (1 - t) * 5) : 1));
      const r = wide * 0.52 * (whole ? 1 : Math.min(1, 0.45 + Math.min(t, 1 - t) * 9));
      return { p, rx: r, rz: r, color, skin: skin(t) };
    });
    loft(b, rings, { segments: 5, side: across(0), capStart: true, capEnd: true, spacing: 1 });
  }
}
