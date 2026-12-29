/** Her eyes and brows, drawn round the middle of an eye with the outer corner toward +x, in the units of the face sheet. */
import { lerp } from '../../core/math';
import { clipped, fill, taper } from '../faceTexture';
import type { Look, Point } from '../faceTexture';

type Curve = readonly [Point, Point, Point, Point];
type Paper = CanvasRenderingContext2D;

export const LASH = '#140b11';
const FOLD = '#6f3a33';
const HOLLOW = '#97584a';
const WHITE = '#ece6ea';
const WHITE_SHADE = '#9c95ab';
const IRIS = { ring: '#1c0f12', top: '#7c3f1b', body: '#d6902a', low: '#f4c24c', streak: '#b8741f' } as const;

/** The upper lid wide open and shut, and the lower one, each from the inner corner to the outer. */
const OPEN: Curve = [[-32, 7], [-18, -5], [-2, -17], [33, -17.5]];
const SHUT: Curve = [[-31, 7], [-13, 18], [14, 17], [38, -3]];
const LOW: Curve = [[-32, 7], [-20, 18], [18, 24.5], [33, -17.5]];
const STEPS = 18;
/** How far the iris moves aside in a glance. */
const GLANCE = 9;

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
}

/** One eye. `mirror` is -1 where +x is the picture's left, so that the light stays on one side of both. */
export function eye(g: Paper, mood: EyeMood, mirror: 1 | -1, look: Look): void {
  const shut = mood.lid >= 0.95;
  const down = shut ? 1 : mood.lid * 0.86;
  const lid = Array.from({ length: STEPS + 1 }, (_, i): Point => {
    const [a, b] = [at(OPEN, i / STEPS), at(SHUT, i / STEPS)];
    const y = lerp(a[1], b[1], down);
    return [lerp(a[0], b[0], down), mood.squeeze ? lerp(y, 10 - 0.42 * (a[0] + 30), 0.75) : y];
  });
  if (!shut) {
    const low = Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const p = at(LOW, i / STEPS);
      return [p[0], p[1] - (mood.low ?? 0) * 7 * Math.sin((Math.PI * i) / STEPS)];
    });
    inside(g, [...lid, ...[...low].reverse()], lid, mirror, look);
    // The lower line: thin, on the outer half only, with two small lashes.
    const [outer, mid] = [low[STEPS - 1]!, low[Math.round(STEPS * 0.62)]!];
    taper(g, LASH, [outer[0] + 2, outer[1] - 3], [outer[0] - 1, mid[1] - 5], [mid[0], mid[1] + 0.8], 5.5, 2.6, 1);
    taper(g, FOLD, [mid[0] + 1, mid[1] + 0.8], [-3, low[9]![1] + 2.4], [-20, low[4]![1] + 1], 1.2, 1.3, 0.3);
    for (const t of [13, 15]) taper(g, LASH, [low[t]![0], low[t]![1]], [low[t]![0] + 2, low[t]![1] + 2], [low[t]![0] + 4.6, low[t]![1] + 3], 1.7, 1.1, 0.3);
  }
  lashes(g, lid, shut);
  // The fold follows the lid, half as far down.
  if (!mood.squeeze) {
    const drop = down * 11;
    taper(g, FOLD, [-31, -8 + drop], [-10, -28.5 + drop], [33, -31 + drop * 0.7], 0.5, 1.9, 0.5);
  }
}

function inside(g: Paper, shape: readonly Point[], lid: readonly Point[], mirror: number, look: Look): void {
  /** What lies above the lid moved down by `d`. */
  const under = (d: number): Point[] => [[-60, -60], ...lid.map(([x, y]): Point => [x, y + d]), [60, -60]];
  fill(g, WHITE, () => trace(g, shape));
  clipped(g, () => trace(g, shape), () => {
    fill(g, WHITE_SHADE, () => trace(g, under(7)));
    const x = -1.5 + look * mirror * GLANCE;
    const [rx, ry] = [14.6, 16.8];
    const disc = (): void => g.ellipse(x, -2.4, rx, ry, 0, 0, Math.PI * 2);
    fill(g, IRIS.body, disc);
    clipped(g, disc, () => {
      // Light that comes through from below, dark under the lid, both with a clean border.
      fill(g, IRIS.low, () => {
        g.moveTo(x - rx, 7);
        g.quadraticCurveTo(x, 17.5, x + rx, 7);
        g.lineTo(x + rx, 22);
        g.lineTo(x - rx, 22);
      });
      for (const a of [0.5, 1.15, 1.95, 2.6]) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        taper(g, IRIS.streak, [x + c * 6, s * 6], [x + c * 10, s * 10.5], [x + c * 14, s * 15.5], 2.6, 1.5, 0.3);
      }
      fill(g, IRIS.top, () => {
        g.moveTo(x - rx - 1, 0.5);
        g.quadraticCurveTo(x - 7, -4, x, 0);
        g.quadraticCurveTo(x + 7, -4, x + rx + 1, 0.5);
        g.lineTo(x + rx + 1, -24);
        g.lineTo(x - rx - 1, -24);
      });
    });
    g.lineWidth = 2.7;
    g.strokeStyle = IRIS.ring;
    g.beginPath();
    disc();
    g.stroke();
    fill(g, IRIS.ring, () => g.ellipse(x, -4, 4.4, 7.4, 0, 0, Math.PI * 2));
    fill(g, 'rgba(28,12,20,0.6)', () => trace(g, under(5.5)));
    fill(g, '#fff0cf', () => g.ellipse(x - mirror * 6.6, -4.6, 2.3, 2, -0.5 * mirror, 0, Math.PI * 2));
    fill(g, '#fff0c4', () => g.ellipse(x + mirror * 5.6, 7.2, 1.5, 1.3, 0, 0, Math.PI * 2));
  });
}

/** The upper lashes: one heavy line, thin by the nose, that thickens outward and ends in two points. */
function lashes(g: Paper, lid: readonly Point[], shut: boolean): void {
  const end = lid[STEPS]!;
  const thick = (t: number): number => (shut ? 1.4 + 4.4 * t : 4 + 5 * t ** 1.2);
  fill(g, LASH, () => {
    trace(g, [
      [lid[0]![0] - 5, lid[0]![1] + (shut ? -1 : 1.5)],
      ...lid.slice(1).map(([x, y], i): Point => [x, y - thick((i + 1) / STEPS)]),
      [end[0] + 3.5, end[1] - thick(1) - 1], [end[0] + 10, end[1] - thick(1) - 5], [end[0] + 6.5, end[1] - thick(1) + 2.2],
      [end[0] + 12.5, end[1] - 4.8], [end[0] + 5.5, end[1] + 0.4], [end[0] + 1.2, end[1] + 3.2],
      ...[...lid].reverse(),
    ]);
  });
}

/** What a brow does: `inner` and `outer` move its ends up, `arch` its middle. */
export interface BrowMood { inner: number; outer: number; arch: number }

const BROW_LOW: readonly Point[] = [[-45, -11], [-24, -18.8], [-7, -26.4], [12, -35.6], [40, -49.5]];
const BROW_TOP: readonly Point[] = [[12, -38.6], [-7, -30.4], [-24, -23.2], [-39, -16.8], [-45.5, -13.4]];

/** A brow: a low slanting wedge with a dark edge, rounded at the nose and drawn out to a point. */
export function brow(g: Paper, colour: string, m: BrowMood): void {
  const move = ([x, y]: Point): Point => {
    const t = (x + 44) / 83;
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
  g.strokeStyle = LASH;
  g.beginPath();
  path();
  g.stroke();
  fill(g, colour, path);
}

/** The small shade between the inner end of a brow and the corner of the eye. */
export function hollow(g: Paper, drop: number): void {
  fill(g, HOLLOW, () => trace(g, [[-46, -8 + drop], [-34, -12 + drop], [-23, -17 + drop], [-32, -2], [-38, 2]]));
}
