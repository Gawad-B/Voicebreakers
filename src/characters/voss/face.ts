/**
 * Her face as it is painted: the look of a picture, all in flat shapes. The sheet is opaque skin, so that nothing has an
 * edge of its own; the shade on it is the skin's own shade, laid where locks, brow, nose and lip throw it.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { brow, eye, hollow, LASH } from './faceEyes';
import type { BrowMood, EyeMood } from './faceEyes';
import { fringeShade } from './hairLocks';

const SKIN = '#ba7c63';
const SHADE = '#874e45';
const SOFT = '#a2644f';
const LINE = '#3b1a1d';
const LIP = '#8f4a42';
const BROW = '#17364a';
const INSIDE = '#5b1f2a';
const TEETH = '#f0e6e2';
const TONGUE = '#b9545a';

/** The middle of an eye. */
const EYE: Point = [0.163, 0.366];
const EYE_SIZE = 1.145;
/** No face is its own mirror: her left eye is a hair narrower, and the brow over it shorter with it and a touch higher. */
const LEFT = { width: 0.97, brow: 2 };
/** Nose and mouth are written for a smaller face, and drawn this much larger from the chin up. */
const LARGER = 1.09;

type Mouth = 'flat' | 'frown' | 'shout' | 'grit' | 'smile' | 'soft';
interface Mood { eyes: readonly [EyeMood, EyeMood]; brows: readonly [BrowMood, BrowMood]; mouth: Mouth }

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, her right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: both({ lid: 0.05 }), brows: both({ inner: 0, outer: 0, arch: 0 }), mouth: 'flat' },
  fierce: { eyes: both({ lid: 0.2, low: 0.35 }), brows: both({ inner: -5, outer: 3, arch: -1.5 }), mouth: 'frown' },
  shout: { eyes: both({ lid: -0.06 }), brows: both({ inner: -2, outer: 7, arch: 1 }), mouth: 'shout' },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.42, low: 0.5 }], brows: [{ inner: -4, outer: -4, arch: 0 }, { inner: 6, outer: -4, arch: 0 }], mouth: 'grit' },
  smile: { eyes: both({ lid: 0.16, low: 0.55 }), brows: [{ inner: 2, outer: -1, arch: 2 }, { inner: 6, outer: 5, arch: 5 }], mouth: 'smile' },
  closed: { eyes: both({ lid: 1 }), brows: both({ inner: 5, outer: -5, arch: 1 }), mouth: 'soft' },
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

function nose(g: CanvasRenderingContext2D): void {
  shape(g, SOFT, [[-0.0205, 0.183], [-0.0105, 0.194], [-0.004, 0.16], [-0.012, 0.166]]);
  stroke(g, LINE, [-0.021, 0.181], [-0.011, 0.165], [-0.003, 0.16], 0.4, 2, 0.6);
  stroke(g, SHADE, [0.008, 0.168], [0.014, 0.17], [0.02, 0.178], 0.5, 1.7, 0.3);
  stroke(g, '#e9c3ae', [-0.0085, 0.222], [-0.0075, 0.206], [-0.008, 0.19], 0.3, 2.7, 0.5);
}

/** The shade under the lower lip. */
const lipShade = (g: CanvasRenderingContext2D, h = 0.083): void => shape(g, SOFT, [[-0.02, h], [0.018, h], [0.008, h - 0.0085], [-0.009, h - 0.0085]]);

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  if (kind === 'shout') {
    const open: readonly Point[] = [[-0.052, 0.121], [-0.02, 0.131], [0, 0.127], [0.02, 0.131], [0.052, 0.121], [0.047, 0.075], [0.022, 0.05], [-0.022, 0.05], [-0.047, 0.075]];
    shape(g, LASH, open.map(([x, h]): Point => [x * 1.09, h + (h > 0.09 ? 0.0042 : -0.0035)]), true);
    shape(g, INSIDE, open, true);
    g.save();
    g.beginPath();
    g.rect(0, py(0.14), CELL, py(0.111) - py(0.14));
    g.clip();
    shape(g, TEETH, open, true);
    g.restore();
    shape(g, TONGUE, [[-0.03, 0.062], [-0.014, 0.078], [0, 0.074], [0.014, 0.078], [0.03, 0.062], [0.018, 0.053], [-0.018, 0.053]], true);
    lipShade(g, 0.041);
    return;
  }
  if (kind === 'grit') {
    const open: readonly Point[] = [[-0.055, 0.113], [-0.02, 0.121], [0.02, 0.119], [0.05, 0.106], [0.046, 0.092], [0.01, 0.09], [-0.03, 0.09], [-0.052, 0.098]];
    shape(g, LASH, open.map(([x, h]): Point => [x * 1.08, h + (h > 0.1 ? 0.0036 : -0.0032)]), true);
    shape(g, TEETH, open, true);
    stroke(g, LINE, [-0.05, 0.1055], [-0.004, 0.1075], [0.046, 0.0985], 0.8, 1.9, 0.8);
    lipShade(g, 0.078);
    return;
  }
  if (kind === 'smile') {
    // A crooked, sure smile: up on her left.
    stroke(g, LINE, [-0.046, 0.108], [-0.012, 0.097], [0.014, 0.104], 1.8, 2.7, 2.2);
    stroke(g, LINE, [0.012, 0.1035], [0.04, 0.109], [0.058, 0.128], 2.2, 3, 0.9);
    stroke(g, SHADE, [0.058, 0.137], [0.066, 0.128], [0.064, 0.117], 0.3, 1.8, 0.3);
    lipShade(g, 0.079);
    return;
  }
  const down = kind === 'frown' ? 0.009 : kind === 'soft' ? -0.003 : 0;
  const wide = kind === 'frown' ? 0.052 : kind === 'soft' ? 0.042 : 0.05;
  const [left, right] = [[-wide, 0.1065 - down], [wide, 0.1105 - down]] as const;
  stroke(g, LIP, [-0.034, 0.111], [0, 0.1075], [0.034, 0.1125], 1.6, 2.2, 1.6);
  stroke(g, LINE, left, [-0.032, 0.1125], [-0.008, 0.1095], 3, 2.6, 0.8);
  stroke(g, LINE, right, [0.028, 0.1145], [0.004, 0.1095], 3, 2.6, 0.8);
  if (kind === 'frown') stroke(g, SHADE, [0.044, 0.098], [0.052, 0.096], [0.06, 0.088], 0.4, 2, 0.3);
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
    shape(g, SOFT, ([[0.3, 0.27], [0.266, 0.25], [0.24, 0.205], [0.204, 0.152], [0.158, 0.1], [0.3, 0.08]] as const).map(([x, h]): Point => [side * x, h]));
  }
  fringeShade(g, SHADE);
  for (const side of [-1, 1] as const) {
    const k = side < 0 ? 0 : 1;
    const own = mood.eyes[k];
    const lids = blink && own.lid < 0.95 ? { lid: 1 } : own;
    g.save();
    g.translate(px(side * EYE[0]), py(EYE[1]));
    g.scale(side * EYE_SIZE * (k ? LEFT.width : 1), EYE_SIZE);
    hollow(g, -mood.brows[k].inner);
    eye(g, lids, side, look);
    g.translate(0, k ? -LEFT.brow : 0);
    brow(g, BROW, mood.brows[k]);
    g.restore();
  }
  g.save();
  g.translate(px(0), py(0));
  g.scale(LARGER, LARGER);
  g.translate(-px(0), -py(0));
  nose(g);
  g.translate(0, 2.2);
  mouth(g, mood.mouth);
  g.restore();
}

export const VOSS_FACE: FaceSpec = {
  irisDark: '#7c3f1b', iris: '#dd9a2b', irisLight: '#f6c955', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.52, eyeTilt: 0, freckles: false, fringe: [], fringeShade: SHADE,
  paint,
};
