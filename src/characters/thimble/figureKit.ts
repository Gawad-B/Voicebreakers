/** What several of her things are made of: round cords and rods along a line, and tassels. */
import { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { sheet } from '../voss/figureCloth';
import { C } from './build';

interface Tube {
  line: readonly Vector3[];
  radius: (j: number) => number;
  /** Corners round it. */
  round: number;
  color: number | ((i: number, j: number) => number);
  skin: (j: number) => Skin;
  paint?: (i: number, j: number) => number;
  /** Radians its corners turn from one point of the line to the next, as the strands of a cord do. */
  twisted?: number;
  /** The first corner of each ring lies this way from the line. */
  out: Vector3 | ((j: number) => Vector3);
}

/** A round thing along a line. Its ends are open: let them run out in a small radius. */
export function tube(b: MeshBuilder, o: Tube): void {
  const { line } = o;
  const way = new Vector3();
  const rings = line.map((p, j) => {
    way.copy(line[Math.min(line.length - 1, j + 1)]!).sub(line[Math.max(0, j - 1)]!).normalize();
    const out = (o.out instanceof Vector3 ? o.out : o.out(j)).clone();
    out.addScaledVector(way, -out.dot(way)).normalize();
    return { p, out, side: way.clone().cross(out) };
  });
  sheet(b, {
    nu: o.round, nv: line.length - 1, closed: true, color: o.color,
    at: (i, j) => {
      const { p, out, side } = rings[j]!;
      const a = (i * Math.PI * 2) / o.round + j * (o.twisted ?? 0);
      const r = o.radius(j);
      return { p: p.clone().addScaledVector(out, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r), skin: o.skin(j), paint: o.paint?.(i, j) ?? 1 };
    },
  });
}

/** The strands of a twisted cord, one after the other round it. */
export const strands = (i: number): number => (i % 3 === 0 ? C.goldDeep : i % 3 === 1 ? C.gold : C.goldPale);

/** Along a tassel: the share of its length, the share of its radius, and the colour of what follows. */
const TASSEL: readonly (readonly [along: number, wide: number, color: number])[] = [
  [0, 0.12, C.gold], [0.04, 0.5, C.gold], [0.17, 0.66, C.gold], [0.29, 0.42, C.goldDeep], [0.36, 0.44, C.gold], [0.55, 0.82, C.gold], [0.96, 1, C.goldDeep], [0.99, 0.1, C.goldDeep],
];

/** A short thick tassel that hangs from a point: its head, the turn of thread round the neck, and its skirt. */
export function tassel(b: MeshBuilder, from: Vector3, down: Vector3, length: number, radius: number, round: number, skin: Skin): void {
  tube(b, {
    line: TASSEL.map(([t]) => from.clone().addScaledVector(down, t * length)), radius: (j) => TASSEL[j]![1] * radius, round,
    // On a big one single strands are drawn.
    color: (i, j) => (round > 8 && j > 3 && j < 6 && i % 3 === 0 ? C.goldDeep : TASSEL[j]![2]),
    skin: () => skin, out: new Vector3(0, 0, 1), paint: (_, j) => (j === 3 ? 0.5 : 0.9),
  });
}
