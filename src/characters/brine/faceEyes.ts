/** Their eyes and brows, drawn round the middle of an eye with the outer corner toward +x, in the units of the face sheet. */
import { lerp } from '../../core/math';
import { clipped, fill, taper } from '../faceTexture';
import type { Look, Point } from '../faceTexture';

type Curve = readonly [Point, Point, Point, Point];
type Paper = CanvasRenderingContext2D;

export const LASH = '#210e18';
const FOLD = '#6b3d30';
const HOLLOW = '#916043';
const WHITE = '#f6f1ea';
const WHITE_SHADE = '#b7a5ae';
const IRIS = { ring: '#5a2a16', top: '#8a4a1c', body: '#d98f2e', low: '#ffd27a', streak: '#b56f22', pupil: '#231014' } as const;

/** The upper lid wide open and shut, and the lower one, each from the inner corner to the outer: large and warm. */
const OPEN: Curve = [[-43, 10], [-31, -28], [8, -46], [47, -9]];
const SHUT: Curve = [[-42, 11], [-17, 22], [19, 20], [47, -4]];
const LOW: Curve = [[-43, 10], [-25, 29], [24, 30], [47, -9]];
const STEPS = 20;
/** How far the iris moves aside in a glance. */
const GLANCE = 11;

const at = (c: Curve, t: number): Point => {
  const s = 1 - t;
  const [a, b, d, e] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
};

function trace(g: Paper, points: readonly Point[]): void {
  points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
}

export interface EyeMood {
  /** How far the upper lid is down, 0 open to 1 shut, and how far the lower one is up. */
  lid: number;
  low?: number;
  /** Shut in pain: the lids press together into a straight, slanting line. */
  squeeze?: boolean;
  /** Shut with laughing: the cheeks push the closed lids up into an arch. */
  glad?: boolean;
}

/** One eye. `mirror` is -1 where +x is the picture's left, so that the light stays on one side of both. */
export function eye(g: Paper, mood: EyeMood, mirror: 1 | -1, look: Look): void {
  const shut = mood.lid >= 0.95;
  const down = shut ? 1 : mood.lid * 0.86;
  const lid = Array.from({ length: STEPS + 1 }, (_, i): Point => {
    const [a, b] = [at(OPEN, i / STEPS), at(SHUT, i / STEPS)];
    const y = lerp(a[1], b[1], down);
    const x = lerp(a[0], b[0], down);
    return [x, mood.squeeze ? lerp(y, 17 - 0.3 * (a[0] + 38), 0.8) : mood.glad ? 9 - 27 * Math.sin((Math.PI * i) / STEPS) ** 0.8 - 0.06 * x : y];
  });
  if (!shut) {
    const low = Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const p = at(LOW, i / STEPS);
      return [p[0], p[1] - (mood.low ?? 0) * 8 * Math.sin((Math.PI * i) / STEPS)];
    });
    inside(g, [...lid, ...[...low].reverse()], lid, mirror, look);
    // The lower line: thin, on the outer half only.
    const [outer, mid] = [low[STEPS - 1]!, low[Math.round(STEPS * 0.6)]!];
    taper(g, LASH, [outer[0] + 2, outer[1] - 3], [outer[0] - 3, mid[1] - 2.5], [mid[0], mid[1] + 0.8], 4.6, 2.6, 1);
    taper(g, FOLD, [mid[0] + 1, mid[1] + 0.8], [-4, low[10]![1] + 2.2], [-24, low[5]![1] + 1], 1.4, 1.6, 0.3);
  }
  lashes(g, lid, shut);
  // The fold of the lid follows it, half as far down.
  if (!mood.squeeze && !mood.glad) {
    const drop = down * 24;
    taper(g, FOLD, [-32, -21 + drop], [4, -52 + drop], [47, -27 + drop * 0.7], 0.6, 2.8, 0.6);
  }
}

function inside(g: Paper, shape: readonly Point[], lid: readonly Point[], mirror: number, look: Look): void {
  /** What lies above the lid moved down by `d`. */
  const under = (d: number): Point[] => [[-60, -60], ...lid.map(([x, y]): Point => [x, y + d]), [60, -60]];
  fill(g, WHITE, () => trace(g, shape));
  clipped(g, () => trace(g, shape), () => {
    fill(g, WHITE_SHADE, () => trace(g, under(6)));
    const x = look * mirror * GLANCE;
    const [rx, ry] = [20, 23.5];
    const disc = (): void => g.ellipse(x, 0, rx, ry, 0, 0, Math.PI * 2);
    fill(g, IRIS.body, disc);
    clipped(g, disc, () => {
      // Light that comes through from below, dark under the lid, both with a clean border.
      fill(g, IRIS.low, () => {
        g.moveTo(x - rx, 6);
        g.quadraticCurveTo(x, 17, x + rx, 6);
        g.lineTo(x + rx, 28);
        g.lineTo(x - rx, 28);
      });
      for (const a of [0.45, 1.1, 2.0, 2.65]) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        taper(g, IRIS.streak, [x + c * 7, s * 7], [x + c * 12, s * 12], [x + c * 16, s * 17], 2.6, 1.6, 0.3);
      }
      fill(g, IRIS.top, () => {
        g.moveTo(x - rx - 1, 0);
        g.quadraticCurveTo(x - 9, -5, x, -1);
        g.quadraticCurveTo(x + 9, -5, x + rx + 1, 0);
        g.lineTo(x + rx + 1, -28);
        g.lineTo(x - rx - 1, -28);
      });
    });
    g.lineWidth = 3.4;
    g.strokeStyle = IRIS.ring;
    g.beginPath();
    disc();
    g.stroke();
    fill(g, IRIS.pupil, () => g.ellipse(x, 0.5, 7.2, 9.6, 0, 0, Math.PI * 2));
    fill(g, 'rgba(18,14,24,0.5)', () => trace(g, under(4.5)));
    fill(g, '#ffffff', () => g.ellipse(x - mirror * 7.5, -6.5, 5.2, 6, -0.4 * mirror, 0, Math.PI * 2));
    fill(g, '#ffffff', () => g.ellipse(x + mirror * 7.5, 10, 2.5, 2.3, 0, 0, Math.PI * 2));
  });
}

/** The upper lashes: one heavy line, that thickens outward and runs out in one long point. */
function lashes(g: Paper, lid: readonly Point[], shut: boolean): void {
  const end = lid[STEPS]!;
  const thick = (t: number): number => (shut ? 3.4 + 3.4 * t : 4.6 + 5.4 * t ** 1.1);
  fill(g, LASH, () => {
    trace(g, [
      [lid[0]![0] - 4, lid[0]![1] + (shut ? 0 : 3)],
      ...lid.slice(1).map(([x, y], i): Point => [x + 1.4 * ((i + 1) / STEPS) ** 3, y - thick((i + 1) / STEPS)]),
      ...(shut ? [[end[0] + 12, end[1] - 8]] as const
        : [[end[0] + 6, end[1] - thick(1) + 1.5], [end[0] + 15, end[1] - thick(1) - 0.5], [end[0] + 7, end[1] - 0.5], [end[0] + 0.6, end[1] + 3.4]] as const),
      ...[...lid].reverse(),
    ]);
  });
}

/** What a brow does: `inner` and `outer` move its ends up, `arch` its middle. */
export interface BrowMood { inner: number; outer: number; arch: number }

/** From the nose outward and back: full, rising to a lively arch, then down to a point. */
const BROW_LOW: readonly Point[] = [[-31, -45], [-10, -54], [14, -62], [35, -61], [61, -46]];
const BROW_TOP: readonly Point[] = [[38, -72], [15, -75], [-10, -67], [-29, -58], [-35, -52]];

/** A brow. */
export function brow(g: Paper, colour: string, edge: string, m: BrowMood): void {
  const move = ([x, y]: Point): Point => {
    const t = (x + 33) / 89;
    return [x, y - lerp(m.inner, m.outer, t) - m.arch * Math.sin(Math.PI * t)];
  };
  const shape = [...BROW_LOW, ...BROW_TOP].map(move);
  const path = (): void => {
    const n = shape.length;
    const half = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // Rounded everywhere but at the outer point.
    const tip = 4;
    g.moveTo(shape[tip]![0], shape[tip]![1]);
    for (let k = 1; k < n; k++) {
      const p = shape[(tip + k) % n]!;
      const next = k === n - 1 ? shape[tip]! : half(p, shape[(tip + k + 1) % n]!);
      g.quadraticCurveTo(p[0], p[1], next[0], next[1]);
    }
    g.closePath();
  };
  g.lineJoin = 'miter';
  g.lineWidth = 2.4;
  g.strokeStyle = edge;
  g.beginPath();
  path();
  g.stroke();
  fill(g, colour, path);
}

/** The small shade between the inner end of a brow and the corner of the eye. */
export function hollow(g: Paper, drop: number): void {
  fill(g, HOLLOW, () => trace(g, [[-50, -26 + drop], [-43, -36 + drop], [-33, -40 + drop], [-40, -18], [-46, -4]]));
}
