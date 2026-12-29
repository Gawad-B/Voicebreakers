/** The straps of his harness: a broad belt drawn in over the jumper with the oil gauge on it, one round the ribs, and one over the right shoulder. */
import { Vector2, Vector3 } from 'three';
import { clamp01, lerp, smoothstep, wrapAngle } from '../../core/math';
import { band, fine, sewn } from '../marrow/figureFittings';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { normalOf, plate, spot } from '../voss/clockworkKit';
import { seatOn, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { trunkSkin } from './figureForm';
import { angleAt, heightAt, jumperSkin, onJumper } from './figureJumper';
import { rivet, spun } from './lampKit';

/** The jumper, for an angle that may run past the middle of his back. */
export const wool: Surface = (h, a, off = 0) => onJumper(h, wrapAngle(a), off).p;
const skinAt = (h: number, a: number): Skin => jumperSkin(h, wrapAngle(a));

const THICK = 0.0055;
/** How far the outer face of a strap lies off the wool by its place across him: up over the cables, and over the braces beside them. */
function over(h: number, a: number): number {
  const x = Math.abs(wool(h, a).x);
  const front = Math.cos(a) > 0;
  const low = 0.0085;
  if (front) return low + 0.0085 * smoothstep((x - 0.012) / 0.012) * smoothstep((0.102 - x) / 0.012) + 0.0052 * smoothstep((x - 0.094) / 0.01) * smoothstep((0.162 - x) / 0.014);
  // Behind, the braces cross under it.
  return low + 0.0105 * smoothstep((0.165 - x) / 0.03);
}

interface Girdle { line: (a: number) => number; half: number; cols: number }

/** A strap closed round him. */
function girdle(b: MeshBuilder, { line, half, cols }: Girdle): void {
  sheet(b, {
    nu: cols, nv: 4, closed: true, color: C.strap,
    at: (i, j) => {
      const a = wrapAngle((i * Math.PI * 2) / cols);
      const h = line(a) + half * [-0.97, -1, -0.82, 0.84, 1][j]!;
      const p = wool(h, a, over(line(a), a) - THICK * [1, 0.3, 0, 0, 0.4][j]!);
      return { p, paint: j < 2 ? 0.25 : 1, skin: skinAt(line(a), a) };
    },
  });
  // Sewn along both edges, but not behind, where the tank covers it.
  for (const s of [1, -1]) {
    const path = Array.from({ length: 29 }, (_, k) => lerp(-2.4, 2.4, k / 28)).map((a) => [line(a) + s * half * 0.62, a] as const);
    sewn(b, (h, a, off = 0) => wool(h, a, over(line(a), a) + off), path, 0.0017, (_, h, a) => skinAt(h, a), 0.0008, C.ink);
  }
}

/** A brass frame that a strap runs through, with its tongue. */
function buckle(b: MeshBuilder, s: Seat, wide: number, high: number): void {
  const n = normalOf(s);
  fine(b, 0.6, () => {
    const profile = [[1, -0.002], [1, 0.0035], [0.5, 0.005], [0, 0.0035], [0, -0.002]] as const;
    sheet(b, {
      nu: 4, nv: profile.length - 1, closed: true, color: C.brass,
      at: (i, j) => {
        const [x, y] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i] as [number, number];
        const [out, up] = profile[j]!;
        return { p: spot(s, n, x * (wide + out * 0.0055), y * (high + out * 0.0055), up), skin: s.skin };
      },
    });
    const tongue = [[-wide - 0.004, -0.002], [wide * 0.8, -0.0016], [wide + 0.004, 0], [wide * 0.8, 0.0016], [-wide - 0.004, 0.002]].map(([x, y]) => new Vector2(x, y));
    plate(b, s, [tongue], { h0: 0.001, h1: 0.0062, bevel: 0.0008, color: C.brassPale, skin: s.skin });
  });
}

const BELT = 1.098;
const RIBS = 1.205;
const ribLine = (a: number): number => RIBS + 0.006 * Math.cos(a);

/** The oil gauge: a round brass case, a cream dial with drawn marks, and a red needle that stands at nearly full. */
function gauge(b: MeshBuilder): void {
  const flat = seatOn(wool, BELT, 0, 0, trunkSkin(BELT));
  const seat: Seat = { ...flat, at: wool(BELT, 0, 0.0125) };
  const n = normalOf(seat);
  fine(b, 0.7, () => {
    spun(b, seat, 24, [
      { color: C.brassDeep, rings: [[0.0405, -0.008], [0.0415, 0.003], [0.039, 0.006]] },
      { color: C.brass, rings: [[0.039, 0.005], [0.0405, 0.009], [0.0385, 0.0135]] },
      { color: C.brassPale, rings: [[0.0385, 0.0135], [0.035, 0.0155], [0.0318, 0.014]] },
      { color: C.brassDeep, rings: [[0.0318, 0.014, 0.2], [0.0305, 0.0102, 0.2]] },
      { color: C.dial, rings: [[0.0305, 0.0102], [0, 0.0102]] },
    ]);
  });
  const spoke = (a: number, r0: number, r1: number, w0: number, w1: number, h: number, color: number): void => {
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const p = (r: number, x: number): Vector3 => spot(seat, n, s * r + c * x, c * r - s * x, h);
    const ids = [p(r0, -w0), p(r0, w0), p(r1, w1), p(r1, -w1)].map((q) => b.vertex(q, color, seat.skin, 0, { plain: n, paint: 1 }));
    b.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
  };
  fine(b, 0, () => {
    // Marks from empty at the lower left round to full at the lower right, the last stretch before empty in red.
    for (let k = 0; k <= 8; k++) spoke(-2.2 + k * 0.55, k % 4 === 0 ? 0.0195 : 0.0225, 0.0275, 0.0009, 0.0011, 0.0107, C.ink);
    for (let k = 0; k < 2; k++) spoke(-2.2 + 0.2 + k * 0.36, 0.0262, 0.0286, 0.0043, 0.0049, 0.0105, C.needle);
    spoke(1.25, -0.0075, 0.0245, 0.0023, 0.0005, 0.0122, C.needle);
  });
  fine(b, 0.3, () => spun(b, seat, 8, [{ color: C.brass, rings: [[0.0045, 0.0105], [0.004, 0.0142], [0, 0.0148]] }]));
  // It is let into the belt between two riveted plates.
  for (const s of [1, -1]) {
    const a = s * angleAt(BELT, 0.056);
    const side = seatOn(wool, BELT, a, over(BELT, a) + 0.0008, trunkSkin(BELT));
    const [w, h, cut] = [0.017, 0.0155, 0.005];
    const shape = [[-w, -h + cut], [-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut]].map(([x, y]) => new Vector2(x, y));
    fine(b, 0.6, () => {
      plate(b, side, [shape], { h0: -0.004, h1: 0.003, bevel: 0.0012, color: C.brass, edge: C.brassPale, skin: side.skin });
      for (const y of [-1, 1]) rivet(b, { ...side, at: spot(side, normalOf(side), s * 0.006, y * 0.0085, 0.003) }, 0.0036, C.brassDeep);
    });
  }
}

/** Where the shoulder strap is fixed in front, and how far out it lies on the shoulder: just outside the brace. */
const FROM = 0.052;
const OUT = 0.166;
const HALF = 0.0175;

/** From the strap round the ribs across the brace, over the right shoulder outside it, and down behind to the iron plate. */
function shoulder(b: MeshBuilder): void {
  const front = [1.2, 1.225, 1.25, 1.275, 1.3, 1.325, 1.35, 1.375, 1.4, 1.42, 1.44].map((h) => {
    const x = lerp(FROM, OUT, smoothstep((h - 1.19) / 0.27) * 0.5 + 0.5 * clamp01((h - 1.2) / 0.24));
    return [h, -angleAt(h, x)] as const;
  });
  const back = [1.44, 1.428, 1.415, 1.4, 1.385, 1.365, 1.34, 1.315, 1.29].map((h) => {
    const x = lerp(0.075, OUT, 1 - (1 - clamp01((h - 1.29) / 0.15)) ** 2.2);
    return [h, -angleAt(h, x, true)] as const;
  });
  const [a0, a1] = [front[front.length - 1]![1], back[0]![1]];
  const top = [0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88].map((t) => {
    const a = lerp(a0, a1, t);
    return [heightAt(a, OUT), a] as const;
  });
  const path = [...front, ...top, ...back];
  // Beside the brace it lies on the wool; where it crosses it, on that.
  const lift = (h: number, a: number): number => {
    const x = Math.abs(wool(h, a).x);
    const brace = smoothstep((0.176 - x) / 0.014);
    return 0.0078 + 0.0058 * brace + (Math.cos(a) > 0 ? 0.004 * smoothstep((0.1 - x) / 0.02) : 0.003 * brace);
  };
  const off = path.map(([h, a]) => lift(h, a));
  const last = path.length - 1;
  band(b, wool, { path, half: HALF, off: (t) => off[Math.round(t * last)]!, thick: THICK, color: C.strap, skin: skinAt });
  // A buckle on the chest, and the brass stud by which it hangs on the lower strap.
  const [h, a] = path[4]!;
  const [h1, a1b] = path[5]!;
  const seat = seatOn(wool, h, a, off[4]!, skinAt(h, a));
  const way = wool(h1, a1b).sub(wool(h, a));
  const n = normalOf(seat);
  way.addScaledVector(n, -way.dot(n)).normalize();
  buckle(b, { ...seat, u: way, w: n.clone().cross(way) }, 0.011, HALF + 0.001);
  const foot = -angleAt(RIBS, FROM);
  const stud = seatOn(wool, ribLine(foot), foot, over(RIBS, foot) + 0.004, skinAt(RIBS, foot));
  fine(b, 0.6, () => spun(b, stud, 14, [
    { color: C.brassDeep, rings: [[0.0215, -0.008], [0.0215, 0.001], [0.019, 0.003]] }, { color: C.brass, rings: [[0.019, 0.003], [0.013, 0.0042]] },
    { color: C.brassPale, rings: [[0.013, 0.0042], [0.0115, 0.0068], [0.007, 0.0085], [0, 0.009]] },
  ]));
}

export function straps(b: MeshBuilder): void {
  fine(b, 0.8, () => {
    girdle(b, { line: () => BELT, half: 0.0205, cols: 36 });
    girdle(b, { line: ribLine, half: 0.016, cols: 36 });
    shoulder(b);
  });
  gauge(b);
  const a = angleAt(RIBS, 0.054);
  buckle(b, seatOn(wool, ribLine(a), a, over(RIBS, a), skinAt(RIBS, a)), 0.011, 0.0165);
  // The end of the strap is held by a stud farther round.
  const end = angleAt(RIBS, 0.115);
  fine(b, 0.4, () => rivet(b, seatOn(wool, ribLine(end), end, over(RIBS, end), skinAt(RIBS, end)), 0.0055, C.brass));
}
