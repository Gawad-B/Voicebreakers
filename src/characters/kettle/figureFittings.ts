/** The small hard things on her clothes, in brass and iron, and the straps they sit on. */
import { Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { lathe, normalOf, spot, sweep } from '../voss/clockworkKit';
import { sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';

/** Builds with a thinner outline: a full one would swallow a small part. */
export function fine(b: MeshBuilder, line: number, build: () => void): void {
  const held = b.line;
  b.line = held * line;
  build();
  b.line = held;
}

/** A domed button with a rim and a small dent in its middle. */
export function button(b: MeshBuilder, s: Seat, r: number): void {
  fine(b, 0.5, () => lathe(b, s, [[r, -r * 0.3], [r, r * 0.14, C.brassDeep], [r * 0.84, r * 0.34, C.brassPale], [r * 0.66, r * 0.24], [0, r * 0.42]], 12, C.brass, s.skin));
}

/** A round rivet head. */
export function rivet(b: MeshBuilder, s: Seat, r: number, color: number): void {
  fine(b, 0.3, () => lathe(b, s, [[r, -r * 0.2], [r * 0.8, r * 0.45], [0, r * 0.75]], 7, color, s.skin));
}

const TURN = Math.PI * 2;

/** The hand wheel of a steam valve: a round rim, five spokes that lean in to the hub, and a nut on it. */
export function valveWheel(b: MeshBuilder, s: Seat, radius: number): void {
  const n = normalOf(s);
  const spokes = 5;
  const at = (a: number, r: number, h: number): Vector3 => spot(s, n, Math.sin(a) * r, Math.cos(a) * r, h);
  fine(b, 0.55, () => {
    const thick = radius * 0.135;
    const rounds = 25;
    const rings = Array.from({ length: rounds }, (_, k) => {
      const a = (k * TURN) / rounds;
      // Gripped by hands: the rim swells between the spokes.
      const mid = radius - thick - 0.0003 * Math.cos(a * spokes);
      return Array.from({ length: 7 }, (_, i) => {
        const t = (i * TURN) / 7;
        return at(a, mid + Math.cos(t) * thick, 0.011 + Math.sin(t) * thick);
      });
    });
    sweep(b, rings, { color: () => C.brass, skin: () => s.skin, round: true, loop: true });
    for (let k = 0; k < spokes; k++) {
      const a = (k * TURN) / spokes;
      const side = new Vector3().subVectors(at(a + 0.01, radius, 0), at(a - 0.01, radius, 0)).normalize();
      const bar = (r: number, h: number, w: number, t: number): Vector3[] =>
        ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => at(a, r, h + y * t).addScaledVector(side, -x * w));
      sweep(b, [bar(radius * 0.16, 0.0075, 0.0036, 0.0026), bar(radius * 0.84, 0.011, 0.0026, 0.0022)], { color: (i) => (i === 2 ? C.brassPale : C.brass), skin: () => s.skin });
    }
    lathe(b, s, [[0.0125, -0.002], [0.0125, 0.009, C.brassDeep], [0.0105, 0.0125, C.brassPale], [0.0068, 0.0125]], 12, C.brass, s.skin);
    lathe(b, s, [[0.0068, 0.012], [0.0068, 0.0175, C.iron], [0.0052, 0.019, C.iron], [0, 0.019, C.iron]], 6, C.iron, s.skin);
  });
}

interface Strap {
  /** The height of its middle by the angle, half its width, how far it stands off, how thick it is. */
  line: (a: number) => number;
  half: number;
  off: number;
  thick: number;
  cols: number;
  color: number;
  skin: (h: number, p: Vector3) => Skin;
  paint?: (a: number) => number;
}

/** A strap closed round a surface: its edges are rounded off toward the body. */
export function strap(b: MeshBuilder, f: Surface, o: Strap): void {
  sheet(b, {
    nu: o.cols, nv: 4, closed: true, color: o.color,
    at: (i, j) => {
      const turn = (i * TURN) / o.cols;
      const a = turn > Math.PI ? turn - TURN : turn;
      const h = o.line(a) + o.half * [-0.98, -1, -0.8, 0.84, 1][j]!;
      const p = f(h, a, o.off - o.thick * [1, 0.3, 0, 0, 0.45][j]!);
      return { p, paint: j < 2 ? 0.25 : o.paint?.(a) ?? 1, skin: o.skin(h, p) };
    },
  });
}
