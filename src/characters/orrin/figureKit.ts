/** What several of their things are made of: iron buttons and buckles, and straps. */
import type { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { circleOutline, extrude, rod } from '../shapes';
import type { Seat } from '../voss/clockwork';
import { sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';

/** An iron button: a flat dark rim with a paler face let into it. */
export function button(b: MeshBuilder, { at, u, w, skin }: Seat, radius: number): void {
  const out = u.clone().cross(w).normalize();
  const line = b.line;
  b.line = 0.5;
  extrude(b, circleOutline(radius, 10), at, u, w, radius * 0.6, C.ironDeep, skin);
  b.line = 0;
  extrude(b, circleOutline(radius * 0.68, 8), at.clone().addScaledVector(out, radius * 0.32), u, w, radius * 0.3, C.ironPale, skin);
  b.line = line;
}

/** A square iron buckle with its tongue. */
export function buckle(b: MeshBuilder, { at, u, w, skin }: Seat, half: number, high: number, bar: number): void {
  const line = b.line;
  b.line = 0.6;
  const corner = (x: number, y: number): Vector3 => at.clone().addScaledVector(u, x * half).addScaledVector(w, y * high);
  const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4]!;
    const over = q.clone().sub(p).setLength(bar * 0.8);
    rod(b, p.clone().sub(over), q.clone().add(over), bar, bar, C.iron, skin, 6);
  });
  rod(b, corner(-1, 0), corner(0.95, 0).addScaledVector(u.clone().cross(w), bar), bar * 0.7, bar * 0.6, C.ironPale, skin, 6);
  b.line = line;
}

interface Strap {
  /** The height of its middle by the angle, half its breadth, how far off it lies and how thick it is. */
  line: (a: number) => number; half: number; off: number; thick: number; cols: number; color: number;
  skin: (h: number, a: number) => Skin;
}

/** A closed strap round a surface; its edges are rounded off toward the body. */
export function strap(b: MeshBuilder, f: Surface, o: Strap, flip = false): void {
  sheet(b, {
    nu: o.cols, nv: 3, closed: true, flip, color: o.color,
    at: (i, j) => {
      const turn = (i * Math.PI * 2) / o.cols;
      const a = turn > Math.PI ? turn - Math.PI * 2 : turn;
      const h = o.line(a) + o.half * [-1, -0.76, 0.76, 1][j]!;
      return { p: f(h, a, j === 0 || j === 3 ? o.off - o.thick : o.off), paint: j === 0 ? 0.2 : 1, skin: o.skin(h, a) };
    },
  });
}
