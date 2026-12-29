/**
 * His face as it is painted, all in flat shapes. The sheet is opaque skin, so that nothing has an edge of its own. Brows
 * and moustache are real hair before it (`beardLocks.ts`), which cannot move: what they do in a mood is told by the white
 * tuft and the folds drawn under them.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { eye, FOLD, LASH, SOFT } from './faceEyes';
import type { EyeMood } from './faceEyes';
import { EYES } from './headShape';

const SKIN = '#8a5a41';
const SHADE = '#5a3430';
const LINE = '#2c1310';
const LIP = '#8d4c42';
const LIP_PALE = '#a86a57';
const LIGHT = '#a4725a';
const BROW = '#dcd9d6';
const INSIDE = '#4a161a';
const TEETH = '#efe6d6';
const TONGUE = '#a9504e';

/** The middle of an eye. */
const EYE: Point = [0.15, EYES];

type Mouth = 'warm' | 'firm' | 'roar' | 'grit' | 'laugh' | 'rest';
interface Mood {
  eyes: readonly [EyeMood, EyeMood];
  /** The brow's tuft: how far its inner and outer end are moved up, units of the sheet. */
  brow: readonly [number, number];
  mouth: Mouth;
  /** How deep the forehead is folded, 0..1, and the furrows between the brows. */
  worry: number;
  furrow: number;
}

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, his right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: [{ lid: 0.62, low: 0.1 }, { lid: 0.53, low: 0.1 }], brow: [3, -5], mouth: 'warm', worry: 0.2, furrow: 0 },
  fierce: { eyes: both({ lid: -0.1, stare: 0.2, slant: 15 }), brow: [-34, 0], mouth: 'firm', worry: 0, furrow: 1 },
  shout: { eyes: both({ lid: -0.24, stare: 0.24, slant: 10 }), brow: [-30, 3], mouth: 'roar', worry: 0.6, furrow: 0.9 },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.5, low: 0.6 }], brow: [7, -9], mouth: 'grit', worry: 1, furrow: 0.6 },
  smile: { eyes: both({ lid: 0.52, low: 0.95 }), brow: [6, -2], mouth: 'laugh', worry: 0.5, furrow: 0 },
  closed: { eyes: both({ lid: 1 }), brow: [4, -6], mouth: 'rest', worry: 0.2, furrow: 0 },
};

/** Half the width of each mouth, its top and its bottom, lips and all: what no hair may cover. */
export const MOUTHS: Record<Expression, readonly [wide: number, top: number, bottom: number]> = {
  calm: [0.074, 0.142, 0.094], fierce: [0.07, 0.14, 0.094], shout: [0.074, 0.152, 0.056], hurt: [0.072, 0.146, 0.09], smile: [0.08, 0.146, 0.076], closed: [0.062, 0.136, 0.094],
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

/** Broad, with round wings: shade under the tip and the wings, a line round each wing, one light on the tip. */
function nose(g: CanvasRenderingContext2D): void {
  shape(g, SHADE, [[-0.084, 0.226], [-0.05, 0.219], [-0.026, 0.225], [0, 0.216], [0.026, 0.225], [0.05, 0.219], [0.084, 0.226], [0.07, 0.206], [0, 0.2], [-0.07, 0.206]], true);
  for (const side of [-1, 1]) {
    stroke(g, LINE, [side * 0.056, 0.224], [side * 0.04, 0.231], [side * 0.026, 0.221], 1, 4, 1);
    stroke(g, FOLD, [side * 0.06, 0.268], [side * 0.11, 0.262], [side * 0.088, 0.222], 0.5, 3, 1.2);
    // From the wing down beside the moustache.
    stroke(g, FOLD, [side * 0.104, 0.262], [side * 0.152, 0.235], [side * 0.178, 0.186], 0.7, 2.8, 0.5);
  }
  stroke(g, SOFT, [-0.05, 0.39], [-0.036, 0.33], [-0.05, 0.285], 0.5, 6, 0.5);
  stroke(g, LIGHT, [0.008, 0.274], [0.014, 0.262], [0.01, 0.248], 1, 6, 1);
}

/** The lower lip: full, with a pale line on it and a shade under it. */
function lowerLip(g: CanvasRenderingContext2D, wide: number, top: number): void {
  shape(g, LIP, [[-wide, top + 0.004], [-wide * 0.5, top - 0.001], [0, top + 0.001], [wide * 0.5, top - 0.001], [wide, top + 0.004], [wide * 0.62, top - 0.019], [0, top - 0.026], [-wide * 0.62, top - 0.019]], true);
  stroke(g, LIP_PALE, [-wide * 0.45, top - 0.008], [0, top - 0.0125], [wide * 0.4, top - 0.008], 0.5, 3, 0.5);
  shape(g, SHADE, [[-wide * 0.55, top - 0.026], [0, top - 0.032], [wide * 0.55, top - 0.026], [wide * 0.3, top - 0.04], [-wide * 0.3, top - 0.04]], true);
}

/** An open mouth: its edge drawn round `open`, and what is inside. */
function gape(g: CanvasRenderingContext2D, open: readonly Point[], middle: number, colour: string): void {
  shape(g, LINE, open.map(([x, h]): Point => [x * 1.07, h + (h > middle ? 0.0046 : -0.0036)]), true);
  shape(g, colour, open, true);
}

/** Teeth: what of the mouth lies between two heights. */
function teeth(g: CanvasRenderingContext2D, open: readonly Point[], top: number, bottom: number): void {
  clipped(g, () => g.rect(0, py(top), CELL, py(bottom) - py(top)), () => shape(g, TEETH, open, true));
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  if (kind === 'roar') {
    const open: readonly Point[] = [[-0.07, 0.136], [-0.03, 0.15], [0, 0.146], [0.03, 0.15], [0.07, 0.136], [0.066, 0.1], [0.036, 0.072], [-0.036, 0.072], [-0.066, 0.1]];
    lowerLip(g, 0.052, 0.08);
    gape(g, open, 0.1, INSIDE);
    teeth(g, open, 0.16, 0.129);
    teeth(g, open, 0.085, 0.05);
    shape(g, TONGUE, [[-0.036, 0.091], [-0.016, 0.107], [0, 0.103], [0.016, 0.107], [0.036, 0.091], [0.022, 0.082], [-0.022, 0.082]], true);
    return;
  }
  if (kind === 'grit') {
    const open: readonly Point[] = [[-0.07, 0.134], [-0.026, 0.144], [0.026, 0.142], [0.066, 0.126], [0.06, 0.108], [0.014, 0.106], [-0.036, 0.108], [-0.066, 0.118]];
    lowerLip(g, 0.052, 0.107);
    gape(g, open, 0.122, TEETH);
    stroke(g, LINE, [-0.064, 0.126], [-0.004, 0.128], [0.06, 0.117], 0.8, 2, 0.8);
    for (const x of [-0.034, -0.011, 0.012, 0.035]) stroke(g, FOLD, [x, 0.139], [x, 0.126], [x, 0.111], 0.5, 1.1, 0.5);
    return;
  }
  if (kind === 'laugh') {
    const open: readonly Point[] = [[-0.076, 0.146], [-0.036, 0.137], [0, 0.135], [0.036, 0.137], [0.078, 0.148], [0.058, 0.108], [0.022, 0.092], [-0.022, 0.092], [-0.056, 0.107]];
    lowerLip(g, 0.046, 0.096);
    gape(g, open, 0.125, INSIDE);
    teeth(g, open, 0.16, 0.119);
    return;
  }
  const half = kind === 'rest' ? 0.056 : 0.066;
  // The corners: up a little where he is kind, dragged down where he is not.
  const [corner, middle] = kind === 'warm' ? [0.137, 0.121] : kind === 'firm' ? [0.115, 0.134] : [0.129, 0.125];
  lowerLip(g, half * 0.8, kind === 'firm' ? 0.123 : 0.12);
  stroke(g, LINE, [-half, corner - 0.001], [0, middle - 0.003], [half, corner + 0.002], 1.6, kind === 'firm' ? 6 : 5, 1.6);
  for (const side of [-1, 1]) stroke(g, FOLD, [side * (half + 0.004), corner + 0.006], [side * (half + 0.01), corner - 0.002], [side * (half + 0.006), corner - 0.01], 0.4, 2.4, 0.4);
}

/** Three quiet lines on the forehead, that deepen when he worries, and the furrows of anger between the brows. */
function forehead(g: CanvasRenderingContext2D, { worry, furrow }: Mood): void {
  const wide = 0.86 + 0.14 * worry;
  const thick = 1.7 + 1.5 * worry;
  stroke(g, FOLD, [-0.15 * wide, 0.572], [-0.02, 0.588 + 0.01 * worry], [0.14 * wide, 0.574], 0.4, thick, 0.4);
  stroke(g, FOLD, [-0.165 * wide, 0.603], [0.01, 0.618 + 0.01 * worry], [0.17 * wide, 0.602], 0.4, thick, 0.4);
  stroke(g, FOLD, [-0.12 * wide, 0.636], [0, 0.648 + 0.006 * worry], [0.115 * wide, 0.637], 0.4, thick * 0.9, 0.4);
  if (furrow > 0) {
    for (const side of [-1, 1]) {
      shape(g, SHADE, [[side * 0.012, 0.44], [side * 0.03, 0.475], [side * 0.034, 0.535 * furrow + 0.5 * (1 - furrow)], [side * 0.021, 0.49], [side * 0.004, 0.455]]);
    }
    stroke(g, FOLD, [-0.03, 0.437], [0, 0.424], [0.03, 0.437], 0.5, 3.2, 0.5);
  }
}

/** Under the brow: its shade over the socket, that the mood pulls down or lifts. The white of it is hair, and stands before it. */
function brow(g: CanvasRenderingContext2D, [inner, outer]: readonly [number, number]): void {
  const line: readonly Point[] = [[-46, -28], [-30, -33], [-6, -37], [24, -36], [54, -25], [66, -12]];
  const moved = (d: number): Point[] => line.map(([x, y]): Point => [x, y - inner * Math.max(0, 1 - (x + 46) / 78) - outer * Math.max(0, (x + 12) / 78) + d]);
  const path = (points: readonly Point[]) => (): void => points.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  const lower = moved(7);
  fill(g, SHADE, path([...moved(-10), ...lower.map(([x, y], i): Point => [x + 2, y + [4, 6, 3, 5, 2, 0][i]!]).reverse()]));
}

function features(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  const mood = MOODS[expression];
  fill(g, SKIN, () => g.rect(0, 0, CELL, CELL));
  // The wreath's shade on the forehead, uneven as the twigs are.
  shape(g, SHADE, [[-0.4, 0.8], [-0.4, 0.62], [-0.3, 0.645], [-0.22, 0.662], [-0.13, 0.676], [-0.04, 0.672], [0.05, 0.682], [0.15, 0.67], [0.24, 0.655], [0.32, 0.632], [0.4, 0.62], [0.4, 0.8]]);
  // Half a tone where the cheek turns away under the beard.
  for (const side of [-1, 1]) {
    shape(g, SOFT, ([[0.4, 0.37], [0.325, 0.355], [0.3, 0.335], [0.272, 0.29], [0.222, 0.208], [0.172, 0.14], [0.118, 0.086], [0.06, 0.074], [0, 0.072], [0, -0.07], [0.4, -0.07]] as const).map(([x, h]): Point => [side * x, h]));
  }
  // And the moustache's shade under it.
  shape(g, SHADE, [[-0.2, 0.14], [-0.12, 0.166], [-0.05, 0.166], [0, 0.156], [0.05, 0.166], [0.12, 0.166], [0.2, 0.14], [0.12, 0.2], [-0.12, 0.2]]);
  forehead(g, mood);
  for (const side of [-1, 1] as const) {
    const k = side < 0 ? 0 : 1;
    const own = mood.eyes[k];
    g.save();
    g.translate(px(side * EYE[0]), py(EYE[1]));
    g.scale(side, 1);
    // The deep corner between nose and eye.
    fill(g, SOFT, () => {
      g.moveTo(-54, -30);
      g.quadraticCurveTo(-34, -22, -33, 4);
      g.quadraticCurveTo(-46, 14, -50, 2);
    });
    eye(g, blink && own.lid < 0.95 ? { lid: 1 } : own, side, look);
    brow(g, mood.brow);
    g.restore();
  }
  nose(g);
  mouth(g, mood.mouth);
}

export const MARROW_FACE: FaceSpec = {
  irisDark: '#6a3512', iris: '#a9651d', irisLight: '#e0a540', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.6, eyeTilt: -0.06, freckles: false, fringe: [], fringeShade: SHADE,
  // What reaches past the cell would lie on the next face.
  paint: (g, expression, blink, look) => clipped(g, () => g.rect(0, 0, CELL, CELL), () => features(g, expression, blink, look)),
};
