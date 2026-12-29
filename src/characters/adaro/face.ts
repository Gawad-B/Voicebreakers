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

const SKIN = '#cf9a72';
const SHADE = '#98604f';
const SOFT = '#b88063';
const LINE = '#451b20';
const LIP = '#ab5a50';
const BROW = '#28376f';
const BROW_EDGE = '#1a2350';
const PAINT = '#f6efe6';
const INSIDE = '#65202e';
const TEETH = '#f7eee6';
const TONGUE = '#cc6864';

/** The middle of an eye. */
const EYE: Point = [0.16, 0.35];
const EYE_SIZE = 1;
/** No face is its own mirror: her left eye is a hair narrower. */
const LEFT_WIDTH = 0.975;
/** How far each brow sits above its drawn place, the picture's left, her right, first: that one she raises. */
const BROW_SITS = [4, -1] as const;

type Mouth = 'sly' | 'set' | 'shout' | 'grit' | 'smile' | 'soft';
interface Mood { eyes: readonly [EyeMood, EyeMood]; brows: readonly [BrowMood, BrowMood]; mouth: Mouth }

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, her right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: [{ lid: 0.1 }, { lid: 0.2 }], brows: [{ inner: 2, outer: 3, arch: 5 }, { inner: -2, outer: 1, arch: 0 }], mouth: 'sly' },
  fierce: { eyes: both({ lid: 0.34, low: 0.45 }), brows: [{ inner: -14, outer: 7, arch: -1 }, { inner: -12, outer: 5, arch: -2 }], mouth: 'set' },
  shout: { eyes: both({ lid: 0 }), brows: [{ inner: -8, outer: 8, arch: 2 }, { inner: -7, outer: 8, arch: 2 }], mouth: 'shout' },
  hurt: { eyes: [{ lid: 0.42, low: 0.5 }, { lid: 1, squeeze: true }], brows: [{ inner: 7, outer: -8, arch: -2 }, { inner: -5, outer: -5, arch: -2 }], mouth: 'grit' },
  smile: { eyes: both({ lid: 0.2, low: 0.75 }), brows: [{ inner: 6, outer: 4, arch: 5 }, { inner: 4, outer: 1, arch: 3 }], mouth: 'smile' },
  closed: { eyes: both({ lid: 1 }), brows: both({ inner: 5, outer: -4, arch: 1 }), mouth: 'soft' },
};

/** Across, height and size of the two dots of paint under each eye, along the line of its lower lid. */
const DOTS: readonly (readonly [number, number, number])[] = [[0.146, 0.263, 4.5], [0.186, 0.273, 3.6]];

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
  shape(g, SOFT, [[-0.026, 0.192], [-0.014, 0.204], [-0.004, 0.17], [-0.014, 0.174]]);
  stroke(g, LINE, [-0.023, 0.187], [-0.012, 0.171], [0.001, 0.171], 0.5, 2.3, 0.7);
  stroke(g, SHADE, [0.012, 0.176], [0.019, 0.179], [0.024, 0.189], 0.5, 1.9, 0.3);
  stroke(g, '#ecc39c', [-0.008, 0.224], [-0.006, 0.214], [-0.008, 0.203], 0.5, 3, 0.5);
}

/** The shade under the lower lip. */
const lipShade = (g: CanvasRenderingContext2D, h = 0.09): void => shape(g, SOFT, [[-0.021, h], [0.022, h + 0.001], [0.011, h - 0.009], [-0.01, h - 0.0095]]);

/** An open mouth: its edge drawn round `open`, and what is inside. */
function gape(g: CanvasRenderingContext2D, open: readonly Point[], middle: number, colour: string): void {
  shape(g, LASH, open.map(([x, h]): Point => [x * 1.07, h + (h > middle ? 0.0044 : -0.0036)]), true);
  shape(g, colour, open, true);
}

/** Teeth: what of the mouth lies between two heights. */
function teeth(g: CanvasRenderingContext2D, open: readonly Point[], top: number, bottom: number): void {
  clipped(g, () => g.rect(0, py(top), CELL, py(bottom) - py(top)), () => shape(g, TEETH, open, true));
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  if (kind === 'shout') {
    const open: readonly Point[] = [[-0.066, 0.136], [-0.026, 0.149], [0, 0.144], [0.026, 0.149], [0.068, 0.139], [0.062, 0.088], [0.03, 0.05], [-0.028, 0.05], [-0.06, 0.086]];
    gape(g, open, 0.1, INSIDE);
    teeth(g, open, 0.16, 0.124);
    shape(g, TONGUE, [[-0.038, 0.066], [-0.018, 0.085], [0, 0.079], [0.018, 0.085], [0.038, 0.066], [0.022, 0.053], [-0.022, 0.053]], true);
    lipShade(g, 0.04);
    return;
  }
  if (kind === 'grit') {
    const open: readonly Point[] = [[-0.062, 0.121], [-0.022, 0.13], [0.022, 0.128], [0.058, 0.113], [0.053, 0.096], [0.012, 0.092], [-0.034, 0.094], [-0.06, 0.104]];
    gape(g, open, 0.108, TEETH);
    stroke(g, LINE, [-0.057, 0.112], [-0.004, 0.114], [0.053, 0.104], 0.8, 2, 0.8);
    lipShade(g, 0.081);
    return;
  }
  if (kind === 'smile') {
    // A broad open laugh, up on her right.
    const open: readonly Point[] = [[-0.076, 0.147], [-0.05, 0.13], [-0.012, 0.121], [0.03, 0.121], [0.062, 0.129], [0.05, 0.103], [0.02, 0.082], [-0.022, 0.081], [-0.056, 0.105]];
    gape(g, open, 0.117, INSIDE);
    teeth(g, open, 0.155, 0.105);
    stroke(g, SHADE, [-0.074, 0.158], [-0.085, 0.147], [-0.081, 0.133], 0.3, 2.2, 0.3);
    stroke(g, SHADE, [0.064, 0.139], [0.071, 0.131], [0.068, 0.121], 0.3, 1.8, 0.3);
    lipShade(g, 0.071);
    return;
  }
  // Closed: a full lower lip, told by its colour and the shade under it.
  const lip = (h: number): void => shape(g, LIP, [[-0.036, h + 0.001], [-0.012, h - 0.001], [0.012, h - 0.001], [0.034, h + 0.001], [0.018, h - 0.0135], [-0.018, h - 0.0135]], true);
  if (kind === 'sly') {
    // One corner higher than the other: she knows something.
    lip(0.1125);
    stroke(g, LINE, [0.05, 0.1155], [0.022, 0.1085], [-0.008, 0.1125], 2.4, 3.1, 2.4);
    stroke(g, LINE, [-0.006, 0.1125], [-0.04, 0.1135], [-0.064, 0.138], 2.4, 4.2, 1.2);
    stroke(g, SHADE, [-0.063, 0.149], [-0.073, 0.139], [-0.07, 0.126], 0.3, 2.2, 0.3);
    lipShade(g, 0.0885);
    return;
  }
  const set = kind === 'set';
  const down = set ? 0.008 : -0.005;
  lip(0.1145);
  stroke(g, LINE, [-0.05, 0.116 - down * 0.5], [-0.03, 0.1195], [-0.004, 0.1145], 3, 2.8, 1.4);
  stroke(g, LINE, [0.048, 0.114 - down], [0.028, 0.1195], [0, 0.1145], 3, 2.8, 1.4);
  if (set) stroke(g, SHADE, [0.044, 0.1], [0.053, 0.098], [0.06, 0.09], 0.4, 2.2, 0.3);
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
    shape(g, SOFT, ([[0.32, 0.29], [0.284, 0.25], [0.25, 0.2], [0.207, 0.148], [0.165, 0.1], [0.32, 0.07]] as const).map(([x, h]): Point => [side * x, h]));
  }
  browShade(g, SHADE);
  for (const side of [-1, 1]) for (const [x, h, size] of DOTS) fill(g, PAINT, () => g.ellipse(px(side * x), py(h), size, size, 0, 0, Math.PI * 2));
  for (const side of [-1, 1] as const) {
    const k = side < 0 ? 0 : 1;
    const own = mood.eyes[k];
    const lids = blink && own.lid < 0.95 ? { lid: 1 } : own;
    g.save();
    g.translate(px(side * EYE[0]), py(EYE[1]));
    g.scale(side * EYE_SIZE * (k ? LEFT_WIDTH : 1), EYE_SIZE);
    hollow(g, -mood.brows[k].inner);
    eye(g, lids, side, look);
    g.translate(0, -BROW_SITS[k]);
    brow(g, BROW, BROW_EDGE, mood.brows[k]);
    g.restore();
  }
  nose(g);
  mouth(g, mood.mouth);
}

export const ADARO_FACE: FaceSpec = {
  irisDark: '#175a63', iris: '#2f9a98', irisLight: '#93e0cb', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.5, eyeTilt: 0, freckles: false, fringe: [], fringeShade: SHADE,
  paint,
};
