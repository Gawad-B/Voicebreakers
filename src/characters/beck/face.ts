/**
 * His face as it is painted, all in flat shapes. The sheet is opaque skin, so that nothing has an edge of its own. The brows
 * are real hair before it (`burnsLocks.ts`), which cannot move: what they do in a mood is told by the red that is drawn out
 * from under them and by the folds between them.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { eye, FOLD, LASH, SOFT } from './faceEyes';
import type { EyeMood } from './faceEyes';
import { EYES } from './headShape';

const SKIN = '#d9a78e';
const SHADE = '#a0675a';
const RUDDY = '#d19680';
const LINE = '#3a191a';
const LIP = '#b9786a';
const LIGHT = '#ecc4ab';
const BROW = '#8c3e20';
const BROW_LINE = '#4f2020';
const INSIDE = '#5a1f23';
const TEETH = '#f0e8dc';
const TONGUE = '#b45f58';

/** The middle of an eye. */
const EYE: Point = [0.146, EYES];

type Mouth = 'stern' | 'firm' | 'roar' | 'grit' | 'smile' | 'rest';
interface Mood {
  eyes: readonly [EyeMood, EyeMood];
  /** The brow: how far its inner and outer end are drawn up, units of the sheet; down is below 0. */
  brow: readonly [number, number];
  mouth: Mouth;
  /** How deep the forehead is folded, 0..1, and the furrows between the brows. */
  worry: number;
  furrow: number;
}

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, his right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: both({ lid: 0.33, low: 0.15, slant: 10 }), brow: [-8, 0], mouth: 'stern', worry: 0.1, furrow: 0.45 },
  fierce: { eyes: both({ lid: 0.24, low: 0.35, stare: 0.12, slant: 14 }), brow: [-15, 2], mouth: 'firm', worry: 0, furrow: 1 },
  shout: { eyes: both({ lid: -0.22, stare: 0.22, slant: 9 }), brow: [-11, 5], mouth: 'roar', worry: 0.5, furrow: 0.9 },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.42, low: 0.6 }], brow: [9, -7], mouth: 'grit', worry: 1, furrow: 0.6 },
  smile: { eyes: both({ lid: 0.4, low: 0.9 }), brow: [5, -4], mouth: 'smile', worry: 0.4, furrow: 0 },
  closed: { eyes: both({ lid: 1 }), brow: [2, -3], mouth: 'rest', worry: 0.1, furrow: 0 },
};

/** Half the width of each mouth, its top and its bottom, lips and all: what no hair may cover. */
export const MOUTHS: Record<Expression, readonly [wide: number, top: number, bottom: number]> = {
  calm: [0.09, 0.118, 0.066], fierce: [0.09, 0.118, 0.066], shout: [0.086, 0.13, 0.036], hurt: [0.09, 0.128, 0.066], smile: [0.1, 0.125, 0.06], closed: [0.08, 0.115, 0.066],
};

/** A closed path through points given in shares of the head, straight or, with `round`, bent at each of them. */
function shape(g: CanvasRenderingContext2D, colour: string, points: readonly Point[], round = false): void {
  fill(g, colour, () => {
    const at = points.map(([x, h]): Point => [px(x), py(h)]);
    if (!round) {
      at.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      return;
    }
    const n = at.length;
    for (let i = 0; i <= n; i++) {
      const [a, b] = [at[i % n]!, at[(i + 1) % n]!];
      if (i === 0) g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      else g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
  });
}

/** A line that thins out at both ends, through three points in shares of the head; widths in units of the sheet. */
function stroke(g: CanvasRenderingContext2D, colour: string, a: Point, via: Point, z: Point, start: number, middle: number, end: number): void {
  taper(g, colour, [px(a[0]), py(a[1])], [px(via[0]), py(via[1])], [px(z[0]), py(z[1])], start, middle, end);
}

/** What the wind has reddened: one calm slanting shape along each cheekbone. */
function wind(g: CanvasRenderingContext2D): void {
  for (const side of [-1, 1]) {
    const own = [[0.092, 0.25], [0.15, 0.27], [0.215, 0.279], [0.264, 0.282], [0.246, 0.252], [0.196, 0.231], [0.14, 0.224], [0.1, 0.231]] as const;
    shape(g, RUDDY, own.map(([x, h]): Point => [side * x, h]), true);
  }
}

/** Long and narrow: its red tip, the shade under it, a line at each wing, and one down the side where it was broken. */
function nose(g: CanvasRenderingContext2D): void {
  shape(g, RUDDY, [[-0.046, 0.176], [-0.04, 0.2], [-0.022, 0.222], [0, 0.23], [0.022, 0.222], [0.04, 0.2], [0.046, 0.176], [0, 0.166]], true);
  shape(g, SHADE, [[-0.064, 0.173], [-0.04, 0.17], [-0.02, 0.173], [0, 0.163], [0.02, 0.173], [0.04, 0.17], [0.064, 0.173], [0.05, 0.156], [0, 0.149], [-0.05, 0.156]], true);
  for (const side of [-1, 1]) {
    stroke(g, LINE, [side * 0.044, 0.17], [side * 0.032, 0.177], [side * 0.019, 0.168], 1, 3.6, 1);
    stroke(g, FOLD, [side * 0.05, 0.206], [side * 0.086, 0.2], [side * 0.068, 0.166], 0.5, 3, 1.2);
    // From the wing past the corner of the mouth: the deepest line in his face.
    stroke(g, SHADE, [side * 0.084, 0.205], [side * 0.138, 0.162], [side * 0.137, 0.09], 0.8, 4.2, 0.5);
  }
  // Shorter ones beside the mouth, where the cheek has sunk.
  for (const side of [-1, 1]) stroke(g, FOLD, [side * 0.172, 0.15], [side * 0.186, 0.118], [side * 0.172, 0.078], 0.4, 2.8, 0.4);
  stroke(g, SOFT, [-0.036, 0.345], [-0.03, 0.31], [-0.046, 0.283], 0.5, 6, 1.5);
  stroke(g, SOFT, [-0.046, 0.283], [-0.036, 0.25], [-0.042, 0.215], 1.5, 4.5, 0.5);
  stroke(g, LIGHT, [0.008, 0.228], [0.012, 0.212], [0.008, 0.194], 1, 5.5, 1);
}

/** The lower lip, thin, and the shade under it. */
function lowerLip(g: CanvasRenderingContext2D, wide: number, top: number): void {
  shape(g, LIP, [[-wide, top + 0.002], [0, top + 0.002], [wide, top + 0.002], [wide * 0.6, top - 0.013], [0, top - 0.017], [-wide * 0.6, top - 0.013]], true);
  shape(g, SHADE, [[-wide * 0.62, top - 0.022], [0, top - 0.027], [wide * 0.62, top - 0.022], [wide * 0.34, top - 0.035], [-wide * 0.34, top - 0.035]], true);
}

/** An open mouth: its edge drawn round `open`, and what is inside. */
function gape(g: CanvasRenderingContext2D, open: readonly Point[], middle: number, colour: string): void {
  shape(g, LINE, open.map(([x, h]): Point => [x * 1.06, h + (h > middle ? 0.0046 : -0.0036)]), true);
  shape(g, colour, open, true);
}

/** Teeth: what of the mouth lies between two heights. */
function teeth(g: CanvasRenderingContext2D, open: readonly Point[], top: number, bottom: number): void {
  clipped(g, () => g.rect(0, py(top), CELL, py(bottom) - py(top)), () => shape(g, TEETH, open, true));
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  // The cleft.
  stroke(g, SHADE, [0.001, 0.036], [-0.003, 0.022], [0.001, 0.006], 0.6, 3.4, 0.8);
  if (kind === 'roar') {
    const open: readonly Point[] = [[-0.082, 0.112], [-0.036, 0.126], [0, 0.122], [0.036, 0.126], [0.082, 0.112], [0.078, 0.076], [0.042, 0.048], [-0.042, 0.048], [-0.078, 0.076]];
    shape(g, SHADE, [[-0.036, 0.042], [0, 0.038], [0.036, 0.042], [0.02, 0.031], [-0.02, 0.031]], true);
    gape(g, open, 0.09, INSIDE);
    teeth(g, open, 0.14, 0.105);
    teeth(g, open, 0.062, 0.03);
    shape(g, TONGUE, [[-0.042, 0.068], [-0.018, 0.084], [0, 0.08], [0.018, 0.084], [0.042, 0.068], [0.026, 0.058], [-0.026, 0.058]], true);
    return;
  }
  if (kind === 'grit') {
    const open: readonly Point[] = [[-0.086, 0.11], [-0.03, 0.122], [0.03, 0.119], [0.082, 0.102], [0.074, 0.083], [0.016, 0.081], [-0.042, 0.083], [-0.08, 0.094]];
    lowerLip(g, 0.056, 0.081);
    gape(g, open, 0.1, TEETH);
    stroke(g, LINE, [-0.078, 0.102], [-0.004, 0.104], [0.074, 0.093], 0.8, 2, 0.8);
    for (const x of [-0.042, -0.014, 0.014, 0.042]) stroke(g, FOLD, [x, 0.117], [x, 0.102], [x, 0.086], 0.5, 1.1, 0.5);
    return;
  }
  // The corners: dragged down where he is stern, up where he is kind.
  const [half, left, right, middle, thick] = ({
    stern: [0.082, 0.088, 0.09, 0.107, 5], firm: [0.084, 0.082, 0.082, 0.112, 6.5], smile: [0.092, 0.117, 0.113, 0.085, 5.5], rest: [0.074, 0.093, 0.093, 0.1, 4.6],
  } as const)[kind];
  lowerLip(g, half * 0.74, kind === 'smile' ? 0.093 : 0.092);
  // The upper lip: hardly any.
  stroke(g, LIP, [-half * 0.6, (left + middle) / 2 + 0.006], [0, middle + 0.006], [half * 0.6, (right + middle) / 2 + 0.006], 0.5, 4, 0.5);
  stroke(g, LINE, [-half, left], [0, middle], [half, right], 1.6, thick, 1.6);
  for (const [side, h] of [[-1, left], [1, right]] as const) stroke(g, SHADE, [side * (half + 0.004), h + 0.006], [side * (half + 0.011), h - 0.001], [side * (half + 0.007), h - 0.012], 0.4, 3, 0.4);
}

/** Two quiet lines on the forehead, that deepen when he worries, and the one between the brows, that anger doubles. */
function forehead(g: CanvasRenderingContext2D, { worry, furrow }: Mood): void {
  const wide = 0.86 + 0.14 * worry;
  const thick = 2 + 1.5 * worry;
  stroke(g, FOLD, [-0.13 * wide, 0.532], [-0.02, 0.546 + 0.012 * worry], [0.15 * wide, 0.53], 0.4, thick, 0.4);
  stroke(g, FOLD, [-0.16 * wide, 0.572], [0.02, 0.588 + 0.012 * worry], [0.12 * wide, 0.574], 0.4, thick, 0.4);
  stroke(g, SHADE, [-0.014, 0.388], [-0.024, 0.418], [-0.015, 0.448 + 0.025 * furrow], 0.8, 3.4 + 2 * furrow, 0.4);
  if (furrow > 0.5) {
    stroke(g, SHADE, [0.016, 0.39], [0.027, 0.42], [0.018, 0.47], 0.8, 5, 0.4);
    stroke(g, FOLD, [-0.026, 0.38], [0, 0.368], [0.026, 0.38], 0.5, 3.2, 0.5);
  }
}

/** The brow under the hair of it, which follows the mood, and its shade on the lid. Round the middle of an eye. */
function brow(g: CanvasRenderingContext2D, [inner, outer]: readonly [number, number]): void {
  const line: readonly Point[] = [[-49, -25], [-28, -30], [6, -35], [42, -37], [74, -24]];
  const moved = (d: number): Point[] => line.map(([x, y]): Point => {
    const t = (x + 49) / 123;
    return [x, y - inner * (1 - t) ** 1.5 - outer * t + d];
  });
  const path = (points: readonly Point[]) => (): void => points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  const back = (d: readonly number[]): Point[] => moved(0).map(([x, y], i): Point => [x + 1, y + d[i]!]).reverse();
  fill(g, SHADE, path([...moved(-8), ...back([10, 12, 10, 8, 2])]));
  fill(g, BROW_LINE, path([...moved(-10), ...back([5, 7, 5.5, 4, 0])]));
  fill(g, BROW, path([...moved(-10), ...back([3, 5, 3.5, 2, -1])]));
}

function features(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  const mood = MOODS[expression];
  fill(g, SKIN, () => g.rect(0, 0, CELL, CELL));
  // The cap's shade on the forehead.
  shape(g, SHADE, [[-0.4, 0.8], [-0.4, 0.55], [-0.3, 0.6], [-0.2, 0.632], [-0.1, 0.647], [0, 0.65], [0.1, 0.645], [0.2, 0.628], [0.3, 0.595], [0.4, 0.545], [0.4, 0.8]]);
  wind(g);
  // Under the cheekbone, as a drawn plane: a slim one, that ends before the mouth.
  for (const side of [-1, 1]) {
    shape(g, SOFT, ([[0.31, 0.25], [0.262, 0.216], [0.226, 0.17], [0.196, 0.12], [0.205, 0.105], [0.236, 0.128], [0.27, 0.165], [0.31, 0.19]] as const).map(([x, h]): Point => [side * x, h]), true);
  }
  forehead(g, mood);
  for (const side of [-1, 1] as const) {
    const k = side < 0 ? 0 : 1;
    const own = mood.eyes[k];
    g.save();
    g.translate(px(side * EYE[0]), py(EYE[1]));
    g.scale(side, 1);
    // The deep corner between nose and eye.
    fill(g, SOFT, () => {
      g.moveTo(-52, -26);
      g.quadraticCurveTo(-36, -18, -35, 4);
      g.quadraticCurveTo(-46, 12, -50, 0);
    });
    eye(g, blink && own.lid < 0.95 ? { lid: 1 } : own, side, look);
    brow(g, mood.brow);
    g.restore();
  }
  nose(g);
  mouth(g, mood.mouth);
}

export const BECK_FACE: FaceSpec = {
  irisDark: '#3a566f', iris: '#738fa3', irisLight: '#aec3cc', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.5, eyeTilt: 0, freckles: false, fringe: [], fringeShade: SHADE,
  // What reaches past the cell would lie on the next face.
  paint: (g, expression, blink, look) => clipped(g, () => g.rect(0, 0, CELL, CELL), () => features(g, expression, blink, look)),
};
