/**
 * Her face as it is painted: the look of a picture, all in flat shapes. The sheet is opaque skin, so that nothing has an
 * edge of its own; the shade on it is the skin's own shade, laid where locks, band, nose and lip throw it.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { brow, eye, hollow, LASH } from './faceEyes';
import type { BrowMood, EyeMood } from './faceEyes';
import { browShade } from './hairLocks';

const SKIN = '#d99a7a';
const SHADE = '#a45f52';
const SOFT = '#c27d66';
const LINE = '#4a1c1c';
const LIP = '#b0584c';
const BROW = '#8c3520';
const BROW_EDGE = '#51191a';
const FRECKLE = '#bd7259';
const SCAR = '#f0c3a8';
const INSIDE = '#6b2029';
const TEETH = '#f7eee6';
const TONGUE = '#cf6660';

/** The middle of an eye. */
const EYE: Point = [0.156, 0.335];
/** They are large, and so is all that is drawn round them. */
const EYE_SIZE = 1.08;
/** No face is its own mirror: her left eye is a hair narrower. */
const LEFT_WIDTH = 0.97;
/** How far each brow sits above its drawn place, the picture's left, her right, first: that one is her stubborn look. */
const BROW_SITS = [-1, 3.5] as const;

type Mouth = 'grin' | 'frown' | 'shout' | 'grit' | 'smile' | 'soft';
interface Mood { eyes: readonly [EyeMood, EyeMood]; brows: readonly [BrowMood, BrowMood]; mouth: Mouth }

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, her right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: [{ lid: 0.12 }, { lid: 0.07 }], brows: [{ inner: -1, outer: 3, arch: 1 }, { inner: 0, outer: 4, arch: 2 }], mouth: 'grin' },
  fierce: { eyes: both({ lid: 0.32, low: 0.5 }), brows: [{ inner: -12, outer: 6, arch: -2 }, { inner: -16, outer: 5, arch: -2 }], mouth: 'frown' },
  shout: { eyes: both({ lid: 0 }), brows: [{ inner: -7, outer: 7, arch: 1 }, { inner: -8, outer: 7, arch: 1 }], mouth: 'shout' },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.42, low: 0.5 }], brows: [{ inner: -7, outer: -5, arch: 0 }, { inner: 6, outer: -7, arch: 0 }], mouth: 'grit' },
  smile: { eyes: both({ lid: 0.14, low: 0.75 }), brows: [{ inner: 3, outer: 0, arch: 3 }, { inner: 5, outer: 3, arch: 4 }], mouth: 'smile' },
  closed: { eyes: both({ lid: 1 }), brows: both({ inner: 3, outer: -4, arch: 1 }), mouth: 'soft' },
};

/** Across, height and size of each freckle: scattered, more of them on her right. */
const FRECKLES: readonly (readonly [number, number, number])[] = [
  [-0.2, 0.252, 2], [-0.172, 0.236, 2.5], [-0.148, 0.254, 1.8], [-0.128, 0.229, 2.3], [-0.096, 0.243, 1.9], [-0.158, 0.213, 1.7],
  [-0.026, 0.232, 1.6], [0.021, 0.24, 1.8], [0.101, 0.236, 2.2], [0.134, 0.25, 1.8], [0.156, 0.228, 2.5], [0.189, 0.246, 1.9], [0.124, 0.215, 1.6],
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
  shape(g, SOFT, [[-0.026, 0.192], [-0.014, 0.204], [-0.004, 0.17], [-0.014, 0.174]]);
  stroke(g, LINE, [-0.023, 0.187], [-0.012, 0.171], [0.001, 0.171], 0.5, 2.3, 0.7);
  stroke(g, SHADE, [0.012, 0.176], [0.019, 0.179], [0.024, 0.189], 0.5, 1.9, 0.3);
  stroke(g, '#f3c7ab', [-0.008, 0.224], [-0.006, 0.214], [-0.008, 0.203], 0.5, 3, 0.5);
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
    // A broad open grin, up on her left.
    const open: readonly Point[] = [[-0.062, 0.124], [-0.03, 0.119], [0.01, 0.119], [0.048, 0.127], [0.07, 0.142], [0.056, 0.103], [0.02, 0.083], [-0.02, 0.084], [-0.048, 0.101]];
    gape(g, open, 0.116, INSIDE);
    teeth(g, open, 0.15, 0.1035);
    stroke(g, SHADE, [0.066, 0.153], [0.076, 0.143], [0.073, 0.13], 0.3, 2.2, 0.3);
    stroke(g, SHADE, [-0.062, 0.134], [-0.069, 0.127], [-0.066, 0.117], 0.3, 1.8, 0.3);
    lipShade(g, 0.073);
    return;
  }
  if (kind === 'grin') {
    // Closed, one corner pulled up: about to laugh or to hit.
    stroke(g, LIP, [-0.034, 0.1125], [0, 0.109], [0.03, 0.1165], 1.6, 2.4, 1.6);
    stroke(g, LINE, [-0.053, 0.1165], [-0.02, 0.1095], [0.01, 0.1125], 2.8, 3.2, 2.4);
    stroke(g, LINE, [0.008, 0.112], [0.041, 0.115], [0.06, 0.135], 2.4, 4.4, 1.2);
    stroke(g, SHADE, [0.059, 0.1445], [0.0685, 0.1355], [0.065, 0.123], 0.3, 2.2, 0.3);
    lipShade(g);
    return;
  }
  const frown = kind === 'frown';
  const [wide, down] = frown ? [0.052, 0.008] : [0.045, -0.004];
  stroke(g, LIP, [-0.034, 0.117], [0, 0.1135], [0.034, 0.119], 1.6, 2.3, 1.6);
  stroke(g, LINE, [-wide, 0.113 - down], [-0.032, 0.1185], [-0.006, 0.1155], 3, 2.7, 0.9);
  stroke(g, LINE, [wide, 0.117 - down * 0.6], [0.028, 0.1205], [0.002, 0.1155], 3, 2.7, 0.9);
  if (frown) stroke(g, SHADE, [-0.046, 0.102], [-0.055, 0.1], [-0.063, 0.092], 0.4, 2.2, 0.3);
  lipShade(g);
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
    shape(g, SOFT, ([[0.32, 0.27], [0.288, 0.245], [0.262, 0.2], [0.226, 0.148], [0.18, 0.098], [0.32, 0.07]] as const).map(([x, h]): Point => [side * x, h]));
  }
  browShade(g, SHADE);
  for (const [x, h, size] of FRECKLES) fill(g, FRECKLE, () => g.ellipse(px(x), py(h), size, size * 0.8, 0.3, 0, Math.PI * 2));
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
    const on = brow(g, BROW, BROW_EDGE, mood.brows[k]);
    // An old cut through the outer end of the left one, where no hair has grown again.
    if (k) {
      taper(g, SKIN, on([16, -68]), on([21, -57]), on([24, -48]), 2.4, 3.2, 2.4);
      taper(g, SCAR, on([12, -76]), on([21, -58]), on([27, -39]), 0.8, 2.6, 0.6);
    }
    g.restore();
  }
  nose(g);
  mouth(g, mood.mouth);
}

export const KETTLE_FACE: FaceSpec = {
  irisDark: '#1f5a3a', iris: '#3f9a5c', irisLight: '#94d47e', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.58, eyeTilt: 0, freckles: true, fringe: [], fringeShade: SHADE,
  paint,
};
