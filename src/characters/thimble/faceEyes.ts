/** Her eyes and brows, drawn round the middle of an eye with the outer corner toward +x, in the units of the face sheet. */
import { lerp } from '../../core/math';
import { clipped, fill, taper } from '../faceTexture';
import type { Look, Point } from '../faceTexture';

type Curve = readonly [Point, Point, Point, Point];
type Paper = CanvasRenderingContext2D;

export const LASH = '#160d14';
const FOLD = '#87503f';
const HOLLOW = '#ac7453';
const WHITE = '#f3ede6';
const WHITE_SHADE = '#aa9fae';
const IRIS = { ring: '#30140b', top: '#5c2c12', body: '#96551d', low: '#d8973a', streak: '#74401a', pupil: '#1c0c0a' } as const;

/** The upper lid wide open and shut, and the lower one, each from the inner corner to the outer: large and round, level at both ends. */
const OPEN: Curve = [[-37, 9], [-29, -34], [17, -52], [39, -4]];
const SHUT: Curve = [[-37, 11], [-17, 27], [18, 26], [40, 6]];
const LOW: Curve = [[-37, 9], [-22, 32], [25, 34], [39, -4]];
const STEPS = 20;
/** How far the iris moves aside in a glance. */
const GLANCE = 10;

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
    return [lerp(a[0], b[0], down), mood.squeeze ? lerp(y, 21 - 0.3 * (a[0] + 38), 0.8) : y];
  });
  if (!shut) {
    const low = Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const p = at(LOW, i / STEPS);
      return [p[0], p[1] - (mood.low ?? 0) * 9 * Math.sin((Math.PI * i) / STEPS)];
    });
    inside(g, [...lid, ...[...low].reverse()], lid, mirror, look);
    // The lower line: thin, on the outer half only.
    const [outer, mid] = [low[STEPS - 1]!, low[Math.round(STEPS * 0.6)]!];
    taper(g, LASH, [outer[0] + 2, outer[1] - 3], [outer[0] - 3, mid[1] - 2.5], [mid[0], mid[1] + 0.8], 5, 2.6, 1);
    taper(g, FOLD, [mid[0] + 1, mid[1] + 0.8], [-4, low[10]![1] + 2.2], [-22, low[5]![1] + 1], 1.3, 1.4, 0.3);
  }
  lashes(g, lid, shut);
  // The fold follows the lid, half as far down.
  if (!mood.squeeze) {
    const drop = down * 14;
    taper(g, FOLD, [-30, -19 + drop], [4, -56 + drop], [37, -27 + drop * 0.7], 0.5, 2.1, 0.5);
  }
}

function inside(g: Paper, shape: readonly Point[], lid: readonly Point[], mirror: number, look: Look): void {
  /** What lies above the lid moved down by `d`. */
  const under = (d: number): Point[] => [[-60, -60], ...lid.map(([x, y]): Point => [x, y + d]), [60, -60]];
  fill(g, WHITE, () => trace(g, shape));
  clipped(g, () => trace(g, shape), () => {
    fill(g, WHITE_SHADE, () => trace(g, under(6.5)));
    const x = -1 + look * mirror * GLANCE;
    const [rx, ry] = [20.5, 24.5];
    const disc = (): void => g.ellipse(x, 0, rx, ry, 0, 0, Math.PI * 2);
    fill(g, IRIS.body, disc);
    clipped(g, disc, () => {
      // Light that comes through from below, dark under the lid, both with a clean border.
      fill(g, IRIS.low, () => {
        g.moveTo(x - rx, 7.5);
        g.quadraticCurveTo(x, 20, x + rx, 7.5);
        g.lineTo(x + rx, 29);
        g.lineTo(x - rx, 29);
      });
      for (const a of [0.45, 1.1, 2.0, 2.65]) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        taper(g, IRIS.streak, [x + c * 8, s * 8], [x + c * 13, s * 13.5], [x + c * 17, s * 19], 3, 1.7, 0.3);
      }
      fill(g, IRIS.top, () => {
        g.moveTo(x - rx - 1, 0);
        g.quadraticCurveTo(x - 9, -6, x, -1);
        g.quadraticCurveTo(x + 9, -6, x + rx + 1, 0);
        g.lineTo(x + rx + 1, -30);
        g.lineTo(x - rx - 1, -30);
      });
    });
    g.lineWidth = 3;
    g.strokeStyle = IRIS.ring;
    g.beginPath();
    disc();
    g.stroke();
    fill(g, IRIS.pupil, () => g.ellipse(x, -1.5, 7.6, 10.4, 0, 0, Math.PI * 2));
    fill(g, 'rgba(18,14,24,0.5)', () => trace(g, under(5)));
    fill(g, '#fffaf0', () => g.ellipse(x - mirror * 8, -8, 5.4, 6.2, -0.4 * mirror, 0, Math.PI * 2));
    fill(g, '#fff0cf', () => g.ellipse(x + mirror * 8, 11, 2.7, 2.4, 0, 0, Math.PI * 2));
  });
}

/** The upper lashes: one heavy line, thin by the nose, broadest past the middle and cut off blunt at the outer corner. */
function lashes(g: Paper, lid: readonly Point[], shut: boolean): void {
  const end = lid[STEPS]!;
  const thick = (t: number): number => (shut ? 3.4 + 3.2 * Math.sin(Math.PI * t ** 1.4) : 4.2 + 7.6 * Math.sin(Math.PI * 0.84 * t ** 1.2));
  fill(g, LASH, () => {
    trace(g, [
      [lid[0]![0] - 2.5, lid[0]![1] + (shut ? -1 : 2)],
      ...lid.slice(1).map(([x, y], i): Point => [x + 3.4 * ((i + 1) / STEPS) ** 3, y - thick((i + 1) / STEPS)]),
      [end[0] + 4.6, end[1] + 1], [end[0] + 1.2, end[1] + 3.6],
      ...[...lid].reverse(),
    ]);
  });
}

/** What a brow does: `inner` and `outer` move its ends up, `arch` its middle. */
export interface BrowMood { inner: number; outer: number; arch: number }

/** From the nose outward and back: short, straight and thick, blunt by the nose. */
const BROW_LOW: readonly Point[] = [[-25, -62], [-6, -65], [12, -67], [25, -67], [35, -65]];
const BROW_TOP: readonly Point[] = [[25, -72], [11, -74], [-7, -73], [-23, -71], [-28, -67]];

/** A brow. */
export function brow(g: Paper, colour: string, edge: string, m: BrowMood): void {
  const move = ([x, y]: Point): Point => {
    const t = (x + 28) / 63;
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
  g.lineWidth = 1.5;
  g.strokeStyle = edge;
  g.beginPath();
  path();
  g.stroke();
  fill(g, colour, path);
}

/** The small shade between the inner end of a brow and the corner of the eye. */
export function hollow(g: Paper, drop: number): void {
  fill(g, HOLLOW, () => trace(g, [[-41, -30 + drop], [-35, -38 + drop], [-27, -42 + drop], [-33, -22], [-38, -8]]));
}
