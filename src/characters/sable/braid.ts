import { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { SABLE_COLOURS as C } from './colours';

export interface Braid {
  /** The middle of the braid, root (0) to end (1). */
  path(t: number): Vector3;
  /** Away from what it lies on. */
  out(t: number): Vector3;
  /** Half width and half height. */
  wide(t: number): number;
  high(t: number): number;
  skin(t: number): Skin;
  /** How many crossings of the plait along it. */
  weaves: number;
  /** How far from the start it is still dark and smooth, so that a hairline fades in instead of ending in teeth. */
  root?: number;
  /** Sides of its cross section: fewer for the many thin ones on the head. */
  round?: number;
}

const ROWS_PER_WEAVE = 3;

/**
 * One plait: a round body whose surface swells in chevrons, the grooves between them darker, so that it reads as woven
 * hair and not as a rope or a tube. Closed at both ends.
 */
export function braid(b: MeshBuilder, spec: Braid): void {
  const rows = Math.round(spec.weaves * ROWS_PER_WEAVE);
  const round = spec.round ?? 8;
  const tangent = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const made: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const p = spec.path(t);
    tangent.copy(spec.path(Math.min(1, t + 0.02))).sub(spec.path(Math.max(0, t - 0.02))).normalize();
    side.crossVectors(spec.out(t), tangent).normalize();
    up.crossVectors(tangent, side);
    made.push(Array.from({ length: round }, (_, k) => {
      const a = (Math.PI * 2 * k) / round;
      // The crossing slants one way left of the middle and the other way right of it: a chevron of dark grooves.
      const groove = (j + (round === 8 ? (k % 4 === 0 ? 2 : k % 2) : k % 3 === 0 ? 0 : 1)) % ROWS_PER_WEAVE === 0;
      const rooted = t < (spec.root ?? 0);
      const swell = rooted ? 0.95 : groove ? 0.76 : 1.08;
      const at = p.clone().addScaledVector(side, Math.cos(a) * spec.wide(t) * swell).addScaledVector(up, Math.sin(a) * spec.high(t) * swell);
      return b.vertex(at, rooted || groove ? C.hairDeep : C.hair, spec.skin(t), 0, { seam: 0.3 });
    }));
  }
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < round; k++) b.quad(made[j]![k]!, made[j]![(k + 1) % round]!, made[j + 1]![(k + 1) % round]!, made[j + 1]![k]!);
  }
  for (const [j, t] of [[0, 0], [rows, 1]] as const) {
    const centre = b.vertex(spec.path(t), C.hairDeep, spec.skin(t), 0, { seam: 0.3 });
    for (let k = 0; k < round; k++) {
      const [from, to] = [made[j]![k]!, made[j]![(k + 1) % round]!];
      if (t) b.tri(centre, from, to);
      else b.tri(centre, to, from);
    }
  }
}
