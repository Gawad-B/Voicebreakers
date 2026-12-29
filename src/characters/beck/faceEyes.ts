/** His eyes, drawn round the middle of an eye with the outer corner toward +x, in the units of the face sheet. */
import { lerp } from '../../core/math';
import { clipped, fill, taper } from '../faceTexture';
import type { Look, Point } from '../faceTexture';

type Curve = readonly [Point, Point, Point, Point];
type Paper = CanvasRenderingContext2D;

export const LASH = '#241013';
/** Lines in the skin: thin, a little darker than its shade. */
export const FOLD = '#a5675a';
/** Half a tone darker than the skin. */
export const SOFT = '#c28d78';
const WHITE = '#eee8e4';
const WHITE_SHADE = '#a59aa6';
const IRIS = { ring: '#1d2c3d', top: '#3a566f', body: '#738fa3', low: '#aec3cc', streak: '#4a6c86', pupil: '#0e151f' } as const;

/** The upper lid open and shut, and the lower one, each from the inner corner to the outer, long and narrow. */
const OPEN: Curve = [[-33, 6], [-20, -16], [12, -24], [36, 0]];
const SHUT: Curve = [[-32, 8], [-13, 17], [14, 17], [37, 5]];
const LOW: Curve = [[-33, 6], [-18, 19], [20, 20], [36, 0]];
const STEPS = 18;
/** How far the iris moves aside in a glance. */
const GLANCE = 8.5;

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
  /** How far the upper lid is down: 1 shut, 0 open, below 0 torn open so that white shows above the iris. How far the lower one is up. */
  lid: number;
  low?: number;
  /** Shut in pain: the lids press together into a straight, slanting line. */
  squeeze?: boolean;
  /** How far the brow presses the inner half of the lid down. */
  slant?: number;
  /** The iris is this much smaller, and stands higher, with white under it: a stare. */
  stare?: number;
}

/** One eye. `mirror` is -1 where +x is the picture's left, so that the light stays on one side of both. */
export function eye(g: Paper, mood: EyeMood, mirror: 1 | -1, look: Look): void {
  const shut = mood.lid >= 0.95;
  const down = shut ? 1 : mood.lid * 0.86;
  const lid = Array.from({ length: STEPS + 1 }, (_, i): Point => {
    const [a, b] = [at(OPEN, i / STEPS), at(SHUT, i / STEPS)];
    const y = lerp(a[1], b[1], down) + (mood.slant ?? 0) * Math.sin(Math.PI * Math.min(1, (i / STEPS) * 1.1)) * (1 - i / STEPS);
    return [lerp(a[0], b[0], down), mood.squeeze ? lerp(y, 13 - 0.3 * (a[0] + 30), 0.8) : y];
  });
  const drop = Math.max(0, down) * 15;
  if (!mood.squeeze) {
    // The heavy lid, in the shade of the brow: a fold of skin over the eye, in half a tone, with its crease above.
    const crease = lid.map(([x, y], i): Point => [x * 1.06, y - 5 - 9 * Math.sin((Math.PI * i) / STEPS) * (0.55 + Math.max(0, down) * 0.7)]);
    fill(g, SOFT, () => trace(g, [...lid, ...[...crease].reverse()]));
    taper(g, FOLD, [-32, -7 + drop * 0.8], [6, -29 + drop], [44, -6 + drop * 0.4], 0.6, 2.4, 0.8);
  }
  if (!shut) {
    const low = Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const p = at(LOW, i / STEPS);
      return [p[0], p[1] - (mood.low ?? 0) * 9 * Math.sin((Math.PI * i) / STEPS)];
    });
    inside(g, [...lid, ...[...low].reverse()], lid, mirror, look, 1 - (mood.stare ?? 0));
    taper(g, LASH, [low[STEPS - 1]![0], low[STEPS - 1]![1]], [low[12]![0] + 2, low[12]![1] + 1], [low[6]![0], low[6]![1] + 0.6], 3, 2.2, 0.6);
  }
  lashes(g, lid, shut);
  under(g, mood);
}

/** Two folds under the eye, and the crow's foot at its corner. */
function under(g: Paper, mood: EyeMood): void {
  const up = (mood.low ?? 0) * 4 + (mood.squeeze ? 3 : 0);
  taper(g, FOLD, [-20, 25 - up], [6, 32 - up], [32, 19 - up], 0.5, 2.8, 0.5);
  taper(g, FOLD, [-8, 38 - up], [14, 41 - up], [34, 29 - up], 0.4, 2, 0.4);
  taper(g, FOLD, [46, -5 - up], [55, -9 - up], [65, -17 - up], 1.9, 1.8, 0.4);
  taper(g, FOLD, [47, 2 - up], [57, 2 - up], [68, 0 - up], 1.9, 1.8, 0.4);
  taper(g, FOLD, [45, 9 - up], [54, 13 - up], [62, 20 - up], 1.9, 1.7, 0.4);
}

function inside(g: Paper, shape: readonly Point[], lid: readonly Point[], mirror: number, look: Look, size: number): void {
  /** What lies above the lid moved down by `d`. */
  const under = (d: number): Point[] => [[-60, -70], ...lid.map(([x, y]): Point => [x, y + d]), [60, -70]];
  fill(g, WHITE, () => trace(g, shape));
  clipped(g, () => trace(g, shape), () => {
    fill(g, WHITE_SHADE, () => trace(g, under(5.5)));
    const x = 0.5 + look * mirror * GLANCE;
    const y = 0.5 - (1 - size) * 14;
    const [rx, ry] = [15 * size, 16 * size];
    const disc = (): void => g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    fill(g, IRIS.body, disc);
    clipped(g, disc, () => {
      // Light that comes through from below, dark under the lid, both with a clean border.
      fill(g, IRIS.low, () => {
        g.moveTo(x - rx, y + 4.5);
        g.quadraticCurveTo(x, y + 13, x + rx, y + 4.5);
        g.lineTo(x + rx, y + 22);
        g.lineTo(x - rx, y + 22);
      });
      for (const a of [0.45, 1.1, 2.0, 2.65]) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        taper(g, IRIS.streak, [x + c * 6, y + s * 6], [x + c * 10, y + s * 10], [x + c * 14, y + s * 14.5], 2.4, 1.5, 0.3);
      }
      fill(g, IRIS.top, () => {
        g.moveTo(x - rx - 1, y - 1);
        g.quadraticCurveTo(x, y - 6, x + rx + 1, y - 1);
        g.lineTo(x + rx + 1, y - 26);
        g.lineTo(x - rx - 1, y - 26);
      });
    });
    g.lineWidth = 2.6;
    g.strokeStyle = IRIS.ring;
    g.beginPath();
    disc();
    g.stroke();
    fill(g, IRIS.pupil, () => g.ellipse(x, y - 0.5, 5.6 * size ** 2, 7 * size ** 2, 0, 0, Math.PI * 2));
    fill(g, 'rgba(24,12,14,0.45)', () => trace(g, under(4)));
    fill(g, '#fff6e6', () => g.ellipse(x - mirror * 6, y - 4.5, 3.7, 4, -0.4 * mirror, 0, Math.PI * 2));
    fill(g, '#ffe9bd', () => g.ellipse(x + mirror * 5.8, y + 7.4, 1.9, 1.7, 0, 0, Math.PI * 2));
  });
}

/** The edge of the upper lid: one heavy line, thin by the nose and running out past the corner. No long lashes. */
function lashes(g: Paper, lid: readonly Point[], shut: boolean): void {
  const end = lid[STEPS]!;
  const thick = (t: number): number => (shut ? 2.8 + 2.6 * t : 3.4 + 3.2 * t ** 1.2);
  fill(g, LASH, () => {
    trace(g, [
      [lid[0]![0] - 3, lid[0]![1] + (shut ? -1 : 2)],
      ...lid.slice(1).map(([x, y], i): Point => [x, y - thick((i + 1) / STEPS)]),
      [end[0] + 6, end[1] - 1.5], [end[0] + 9, end[1] + 2.4], [end[0] + 1, end[1] + 2.6],
      ...[...lid].reverse(),
    ]);
  });
}
