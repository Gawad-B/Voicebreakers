/**
 * Her face as it is painted: the look of a picture, all in flat shapes. The sheet is opaque skin, so that nothing has an
 * edge of its own; the shade on it is the skin's own shade, laid where locks, nose and lip throw it.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { brow, eye, hollow, LASH } from './faceEyes';
import type { BrowMood, EyeMood } from './faceEyes';
import { browShade } from './hairLocks';
import { EYES } from './headShape';

const SKIN = '#c58a63';
const SHADE = '#8c5747';
const SOFT = '#ad7354';
const LINE = '#41191c';
const LIP = '#a45647';
const BROW = '#241c29';
const BROW_EDGE = '#120c17';
const FRECKLE = '#9a5f45';
const INSIDE = '#65202e';
const TEETH = '#f7eee6';
const TONGUE = '#cc6864';

/** The middle of an eye. */
const EYE: Point = [0.158, EYES];
const EYE_SIZE = 1.06;
/** No face is its own mirror: her right eye is a hair narrower. */
const RIGHT_WIDTH = 0.975;
/** How far each brow sits above its drawn place, the picture's left, her right, first: her left one is always a little up. */
const BROW_SITS = [-1, 6] as const;

type Mouth = 'sly' | 'set' | 'shout' | 'grit' | 'smile' | 'soft';
interface Mood { eyes: readonly [EyeMood, EyeMood]; brows: readonly [BrowMood, BrowMood]; mouth: Mouth }

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, her right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: [{ lid: 0.27 }, { lid: 0.18 }], brows: [{ inner: -3, outer: 0, arch: 0 }, { inner: 0, outer: 1, arch: 2 }], mouth: 'sly' },
  fierce: { eyes: both({ lid: 0.36, low: 0.4 }), brows: [{ inner: -19, outer: 4, arch: 0 }, { inner: -18, outer: 3, arch: 0 }], mouth: 'set' },
  shout: { eyes: both({ lid: 0 }), brows: [{ inner: -12, outer: 5, arch: 1 }, { inner: -12, outer: 4, arch: 1 }], mouth: 'shout' },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.4, low: 0.5 }], brows: [{ inner: -8, outer: -9, arch: -2 }, { inner: 6, outer: -9, arch: -2 }], mouth: 'grit' },
  smile: { eyes: both({ lid: 0.2, low: 0.8 }), brows: [{ inner: 3, outer: 2, arch: 4 }, { inner: 4, outer: 2, arch: 5 }], mouth: 'smile' },
  closed: { eyes: both({ lid: 1 }), brows: both({ inner: 4, outer: -4, arch: 1 }), mouth: 'soft' },
};

/** Across, height and size of her freckles: a few single drawn dots, no two sides alike. */
const FRECKLES: readonly (readonly [number, number, number])[] = [
  [-0.118, 0.252, 3.2], [-0.158, 0.24, 2.6], [-0.112, 0.227, 2.5], [0.106, 0.25, 2.7], [0.146, 0.254, 3.3], [0.13, 0.23, 2.4],
];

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

function nose(g: CanvasRenderingContext2D): void {
  shape(g, SOFT, [[-0.025, 0.19], [-0.013, 0.206], [-0.003, 0.168], [-0.014, 0.172]]);
  stroke(g, LINE, [-0.021, 0.184], [-0.011, 0.169], [0.003, 0.17], 0.5, 2.4, 0.7);
  stroke(g, SHADE, [0.012, 0.174], [0.018, 0.177], [0.022, 0.186], 0.5, 1.9, 0.3);
  stroke(g, '#e6b48c', [-0.006, 0.226], [-0.004, 0.215], [-0.006, 0.203], 0.5, 2.8, 0.5);
}

/** The shade under the lower lip. */
const lipShade = (g: CanvasRenderingContext2D, h = 0.09): void => shape(g, SOFT, [[-0.011, h], [0.028, h + 0.001], [0.018, h - 0.0085], [-0.002, h - 0.009]]);

/** An open mouth: its edge drawn round `open`, and what is inside. */
function gape(g: CanvasRenderingContext2D, open: readonly Point[], middle: number, colour: string): void {
  shape(g, LASH, open.map(([x, h]): Point => [x * 1.07, h + (h > middle ? 0.0044 : -0.0036)]), true);
  shape(g, colour, open, true);
}

/** Teeth: what of the mouth lies between two heights. */
function teeth(g: CanvasRenderingContext2D, open: readonly Point[], top: number, bottom: number): void {
  clipped(g, () => g.rect(0, py(top), CELL, py(bottom) - py(top)), () => shape(g, TEETH, open, true));
}

/** Small, and in every mood pulled to her left. */
function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  if (kind === 'shout') {
    const open: readonly Point[] = [[-0.046, 0.13], [-0.016, 0.144], [0.01, 0.141], [0.038, 0.147], [0.072, 0.142], [0.066, 0.092], [0.036, 0.054], [-0.014, 0.053], [-0.042, 0.084]];
    gape(g, open, 0.1, INSIDE);
    teeth(g, open, 0.16, 0.122);
    shape(g, TONGUE, [[-0.024, 0.068], [-0.006, 0.086], [0.012, 0.08], [0.028, 0.086], [0.046, 0.069], [0.03, 0.055], [-0.01, 0.055]], true);
    lipShade(g, 0.043);
    return;
  }
  if (kind === 'grit') {
    const open: readonly Point[] = [[-0.044, 0.112], [-0.012, 0.123], [0.024, 0.128], [0.064, 0.126], [0.06, 0.106], [0.02, 0.096], [-0.02, 0.092], [-0.043, 0.098]];
    gape(g, open, 0.109, TEETH);
    stroke(g, LINE, [-0.04, 0.104], [0.012, 0.11], [0.058, 0.115], 0.8, 2, 0.8);
    lipShade(g, 0.083);
    return;
  }
  if (kind === 'smile') {
    // A grin that begins small on her right and runs far up on her left.
    const open: readonly Point[] = [[-0.045, 0.125], [-0.016, 0.12], [0.02, 0.123], [0.058, 0.136], [0.082, 0.156], [0.072, 0.121], [0.044, 0.093], [0.006, 0.086], [-0.03, 0.1]];
    gape(g, open, 0.119, INSIDE);
    teeth(g, open, 0.16, 0.107);
    stroke(g, SHADE, [0.08, 0.167], [0.092, 0.156], [0.088, 0.141], 0.3, 2.3, 0.3);
    lipShade(g, 0.076);
    return;
  }
  // Closed: a full lower lip, told by its colour and the shade under it.
  const lip = (h: number): void => shape(g, LIP, [[-0.024, h], [-0.004, h - 0.001], [0.018, h], [0.037, h + 0.003], [0.024, h - 0.012], [-0.01, h - 0.0135]], true);
  if (kind === 'sly') {
    lip(0.1135);
    stroke(g, LINE, [-0.036, 0.112], [-0.014, 0.1085], [0.01, 0.1125], 2, 3, 2.4);
    stroke(g, LINE, [0.008, 0.1125], [0.042, 0.1135], [0.062, 0.134], 2.4, 4, 1.4);
    stroke(g, SHADE, [0.063, 0.146], [0.072, 0.137], [0.069, 0.124], 0.3, 2.2, 0.3);
    lipShade(g, 0.0895);
    return;
  }
  const set = kind === 'set';
  lip(0.1145);
  stroke(g, LINE, [-0.036, set ? 0.107 : 0.118], [-0.014, set ? 0.12 : 0.112], [0.01, 0.1145], 2.6, 3, 1.6);
  stroke(g, LINE, [0.056, set ? 0.115 : 0.128], [0.034, set ? 0.122 : 0.1135], [0.008, 0.1145], 2.6, 3, 1.6);
  if (set) stroke(g, SHADE, [0.058, 0.108], [0.064, 0.103], [0.066, 0.094], 0.4, 2.2, 0.3);
  lipShade(g, 0.09);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  // The locks' shade reaches past the cell, and would lie on the next face.
  clipped(g, () => g.rect(0, 0, CELL, CELL), () => features(g, expression, blink, look));
}

function features(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  const mood = MOODS[expression];
  fill(g, SKIN, () => g.rect(0, 0, CELL, CELL));
  // A slim soft shade along the jaw, where the cheek turns away.
  for (const side of [-1, 1]) {
    shape(g, SOFT, ([[0.34, 0.27], [0.306, 0.23], [0.27, 0.18], [0.222, 0.13], [0.17, 0.08], [0.34, 0.05]] as const).map(([x, h]): Point => [side * x, h]));
  }
  browShade(g, SHADE);
  for (const [x, h, size] of FRECKLES) fill(g, FRECKLE, () => g.ellipse(px(x), py(h), size, size * 0.86, 0, 0, Math.PI * 2));
  for (const side of [-1, 1] as const) {
    const k = side < 0 ? 0 : 1;
    const own = mood.eyes[k];
    const lids = blink && own.lid < 0.95 ? { lid: 1 } : own;
    g.save();
    g.translate(px(side * EYE[0]), py(EYE[1]));
    g.scale(side * EYE_SIZE * (k ? 1 : RIGHT_WIDTH), EYE_SIZE);
    hollow(g, -mood.brows[k].inner);
    eye(g, lids, side, look);
    g.translate(0, -BROW_SITS[k]);
    brow(g, BROW, BROW_EDGE, mood.brows[k]);
    g.restore();
  }
  nose(g);
  mouth(g, mood.mouth);
}

export const THIMBLE_FACE: FaceSpec = {
  irisDark: '#5c2c12', iris: '#96551d', irisLight: '#d8973a', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.9, eyeTilt: 0, freckles: false, fringe: [], fringeShade: SHADE,
  paint,
};
