/**
 * Their face as it is painted: the look of a picture, all in flat shapes. The sheet is opaque skin, so that nothing has an
 * edge of its own; the shade on it is the skin's own shade. On skin this deep the lines are darker and a few lights are set.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { brow, eye, hollow, LASH } from './faceEyes';
import type { BrowMood, EyeMood } from './faceEyes';
import { browShade } from './hairShape';
import { EYES } from './headShape';

const SKIN = '#7d5341';
const SHADE = '#4f3137';
const SOFT = '#694339';
const LIGHT = '#9a6b54';
const LINE = '#241012';
const LIP = '#8f554c';
const LIP_TOP = '#6e3f3d';
const BROW = '#bfc3d2';
const BROW_EDGE = '#4b3a47';
const SCAR = '#c09a86';
const INSIDE = '#431722';
const TEETH = '#f0e8e2';
const TONGUE = '#ad5553';

/** The middle of an eye. */
const EYE: Point = [0.153, EYES];
const EYE_SIZE = 1;
/** No face is its own mirror: the right eye is a hair narrower. */
const RIGHT_WIDTH = 0.98;
/** How far each brow sits above its drawn place, the picture's left first. */
const BROW_SITS = [-1, 2] as const;

type Mouth = 'calm' | 'set' | 'shout' | 'grit' | 'smile' | 'soft';
interface Mood { eyes: readonly [EyeMood, EyeMood]; brows: readonly [BrowMood, BrowMood]; mouth: Mouth }

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, their right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: [{ lid: 0.58 }, { lid: 0.54 }], brows: [{ inner: 0, outer: 0, arch: 0 }, { inner: 0, outer: 1, arch: 1 }], mouth: 'calm' },
  fierce: { eyes: both({ lid: 0.38, low: 0.4 }), brows: [{ inner: -12, outer: 5, arch: -1 }, { inner: -11, outer: 6, arch: -1 }], mouth: 'set' },
  shout: { eyes: both({ lid: 0.04 }), brows: [{ inner: -8, outer: 8, arch: 1 }, { inner: -7, outer: 9, arch: 1 }], mouth: 'shout' },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.5, low: 0.4 }], brows: [{ inner: -7, outer: -5, arch: -2 }, { inner: 7, outer: -8, arch: -2 }], mouth: 'grit' },
  smile: { eyes: both({ lid: 0.4, low: 0.75 }), brows: [{ inner: 2, outer: 0, arch: 2 }, { inner: 4, outer: 2, arch: 5 }], mouth: 'smile' },
  closed: { eyes: both({ lid: 1 }), brows: both({ inner: 3, outer: -3, arch: 1 }), mouth: 'soft' },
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

/** Long and straight: one plane of soft shade beside the bridge, the wings, the line under the tip and a light down the ridge. */
function nose(g: CanvasRenderingContext2D): void {
  shape(g, SOFT, [[0.026, 0.41], [0.018, 0.34], [0.017, 0.25], [0.022, 0.207], [0.037, 0.2], [0.03, 0.25], [0.029, 0.33]]);
  shape(g, SHADE, [[-0.022, 0.182], [0.002, 0.187], [0.025, 0.182], [0.014, 0.172], [-0.01, 0.172]]);
  stroke(g, LINE, [-0.022, 0.182], [-0.004, 0.17], [0.018, 0.176], 0.6, 2.4, 0.6);
  stroke(g, LINE, [0.036, 0.206], [0.044, 0.192], [0.032, 0.18], 0.4, 2.2, 0.5);
  stroke(g, LINE, [-0.036, 0.204], [-0.042, 0.192], [-0.033, 0.182], 0.3, 1.6, 0.4);
  stroke(g, LIGHT, [-0.002, 0.33], [-0.003, 0.26], [-0.002, 0.208], 0.5, 3.4, 2.2);
}

/** The old scar, thin and pale: over the bridge and a little way on to their left cheek. */
function scar(g: CanvasRenderingContext2D): void {
  stroke(g, SCAR, [-0.052, 0.318], [0, 0.3], [0.05, 0.287], 0.8, 3.4, 2.8);
  stroke(g, SCAR, [0.048, 0.2875], [0.09, 0.274], [0.128, 0.252], 2.8, 2.8, 0.5);
}

/** The shade under the lower lip. */
const lipShade = (g: CanvasRenderingContext2D, h = 0.084): void => shape(g, SHADE, [[-0.026, h], [0, h - 0.0015], [0.026, h], [0.013, h - 0.0085], [-0.013, h - 0.0085]]);

/** An open mouth: lips round `open`, and what is inside. */
function gape(g: CanvasRenderingContext2D, open: readonly Point[], middle: number, colour: string): void {
  shape(g, LIP, open.map(([x, h]): Point => [x * 1.1, h + (h > middle ? 0.008 : -0.013)]), true);
  shape(g, LASH, open.map(([x, h]): Point => [x * 1.05, h + (h > middle ? 0.004 : -0.003)]), true);
  shape(g, colour, open, true);
}

/** Teeth: what of the mouth lies between two heights. */
function teeth(g: CanvasRenderingContext2D, open: readonly Point[], top: number, bottom: number): void {
  clipped(g, () => g.rect(0, py(top), CELL, py(bottom) - py(top)), () => shape(g, TEETH, open, true));
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  if (kind === 'shout') {
    const open: readonly Point[] = [[-0.062, 0.133], [-0.024, 0.147], [0, 0.143], [0.024, 0.147], [0.062, 0.134], [0.055, 0.088], [0.026, 0.057], [-0.026, 0.057], [-0.055, 0.088]];
    gape(g, open, 0.1, INSIDE);
    teeth(g, open, 0.16, 0.124);
    shape(g, TONGUE, [[-0.034, 0.071], [-0.016, 0.086], [0, 0.081], [0.016, 0.086], [0.034, 0.071], [0.02, 0.059], [-0.02, 0.059]], true);
    lipShade(g, 0.036);
    return;
  }
  if (kind === 'grit') {
    const open: readonly Point[] = [[-0.066, 0.114], [-0.026, 0.13], [0.024, 0.132], [0.07, 0.122], [0.066, 0.102], [0.022, 0.092], [-0.034, 0.091], [-0.064, 0.098]];
    gape(g, open, 0.108, TEETH);
    stroke(g, LINE, [-0.057, 0.108], [0.004, 0.112], [0.061, 0.113], 1.4, 1.6, 1.4);
    lipShade(g, 0.071);
    return;
  }
  // Closed: two full lips, the lower one lighter and fuller. `left` and `right` lift the corners, as the picture has them.
  const [left, right] = kind === 'smile' ? [0.002, 0.016] : kind === 'set' ? [-0.007, -0.005] : kind === 'soft' ? [0.002, 0.003] : [-0.001, 0.003];
  const h = 0.117;
  shape(g, LIP_TOP, [[-0.062, h + left], [-0.034, h + 0.011], [-0.012, h + 0.017], [0, h + 0.012], [0.012, h + 0.017], [0.034, h + 0.011 + right * 0.3], [0.062, h + right], [0.02, h - 0.003], [-0.02, h - 0.003]]);
  shape(g, LIP, [[-0.05, h + left * 0.7], [-0.02, h], [0.02, h], [0.05, h + right * 0.7], [0.03, h - 0.021], [0, h - 0.027], [-0.03, h - 0.021]], true);
  shape(g, LIGHT, [[-0.02, h - 0.009], [0.012, h - 0.009], [0.008, h - 0.0145], [-0.014, h - 0.0145]], true);
  stroke(g, LINE, [-0.066, h + left], [-0.032, h + 0.003], [0, h - 0.001], 2.6, 3, 2.8);
  stroke(g, LINE, [0.066, h + right], [0.034, h + 0.002], [0, h - 0.001], 2.6, 3, 2.8);
  if (kind === 'smile') stroke(g, LINE, [0.066, h + 0.027], [0.077, h + 0.015], [0.073, h + 0.002], 0.3, 2.2, 0.3);
  if (kind === 'set') for (const s of [-1, 1]) stroke(g, SHADE, [s * 0.064, h - 0.01], [s * 0.071, h - 0.017], [s * 0.071, h - 0.027], 0.4, 2.6, 0.3);
  lipShade(g);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  // The hair's shade reaches past the cell, and would lie on the next face.
  clipped(g, () => g.rect(0, 0, CELL, CELL), () => features(g, expression, blink, look));
}

function features(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  const mood = MOODS[expression];
  fill(g, SKIN, () => g.rect(0, 0, CELL, CELL));
  for (const side of [-1, 1]) {
    // A slim soft shade along the jaw, that begins under the cheekbone, where the lean cheek turns away.
    shape(g, SOFT, ([[0.35, 0.33], [0.3, 0.285], [0.27, 0.225], [0.232, 0.16], [0.186, 0.1], [0.36, 0.06]] as const).map(([x, h]): Point => [side * x, h]));
  }
  browShade(g, SHADE);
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
  scar(g);
  mouth(g, mood.mouth);
}

export const ORRIN_FACE: FaceSpec = {
  irisDark: '#343b4d', iris: '#a3afc2', irisLight: '#dfe8f0', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.45, eyeTilt: 0, freckles: false, fringe: [], fringeShade: SHADE,
  paint,
};
