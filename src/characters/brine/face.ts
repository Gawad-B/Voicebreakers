/**
 * Their face as it is painted: the look of a picture, all in flat shapes. The sheet is opaque skin, so that nothing has an
 * edge of its own; the shade on it is the skin's own shade. A face that laughs and sings: teeth show in every expression.
 */
import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point } from '../faceTexture';
import { brow, eye, hollow, LASH } from './faceEyes';
import type { BrowMood, EyeMood } from './faceEyes';
import { browShade } from './hairShape';
import { EYES } from './headShape';

const SKIN = '#b07f52';
const SHADE = '#774c3c';
const SOFT = '#9a6c48';
const LIGHT = '#cc9c6b';
const LINE = '#3a1a1c';
const LIP = '#b0604f';
const LIP_TOP = '#8a483f';
const BROW = '#4a2333';
const BROW_EDGE = '#3a1a28';
const INSIDE = '#4c1624';
const TEETH = '#f7f1e4';
const TONGUE = '#c9625e';

/** The middle of an eye. */
const EYE: Point = [0.156, EYES];
/** No face is its own mirror: the right eye is a hair narrower. */
const RIGHT_WIDTH = 0.98;
/** How far each brow sits above its drawn place, the picture's left first. */
const BROW_SITS = [0, 3] as const;

type Mouth = 'grin' | 'bare' | 'sing' | 'grit' | 'laugh' | 'soft';
interface Mood { eyes: readonly [EyeMood, EyeMood]; brows: readonly [BrowMood, BrowMood]; mouth: Mouth }

const both = <T>(one: T): readonly [T, T] => [one, one];

/** Pairs are the picture's left, their right, then its right. */
const MOODS: Record<Expression, Mood> = {
  calm: { eyes: both({ lid: 0.22, low: 0.25 }), brows: [{ inner: 0, outer: 0, arch: 0 }, { inner: 1, outer: 2, arch: 3 }], mouth: 'grin' },
  fierce: { eyes: both({ lid: 0.3, low: 0.4 }), brows: [{ inner: -14, outer: 4, arch: -2 }, { inner: -12, outer: 6, arch: 0 }], mouth: 'bare' },
  shout: { eyes: both({ lid: 0.02 }), brows: [{ inner: -5, outer: 7, arch: 3 }, { inner: -4, outer: 8, arch: 4 }], mouth: 'sing' },
  hurt: { eyes: [{ lid: 1, squeeze: true }, { lid: 0.45, low: 0.4 }], brows: [{ inner: -9, outer: -5, arch: -5 }, { inner: 6, outer: -9, arch: -4 }], mouth: 'grit' },
  smile: { eyes: both({ lid: 1, glad: true }), brows: [{ inner: 4, outer: 2, arch: 4 }, { inner: 5, outer: 3, arch: 7 }], mouth: 'laugh' },
  closed: { eyes: both({ lid: 1 }), brows: both({ inner: 5, outer: -3, arch: 1 }), mouth: 'soft' },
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

/** Strong and round: a clean shade under the tip from wing to wing, the wings, a soft plane beside the bridge and a light on the tip. */
function nose(g: CanvasRenderingContext2D): void {
  shape(g, SOFT, [[0.034, 0.39], [0.026, 0.33], [0.027, 0.262], [0.04, 0.235], [0.036, 0.28], [0.037, 0.335]]);
  shape(g, SHADE, [[-0.05, 0.196], [-0.028, 0.184], [0, 0.188], [0.028, 0.184], [0.05, 0.196], [0.034, 0.172], [0, 0.164], [-0.034, 0.172]], true);
  for (const s of [-1, 1]) {
    stroke(g, LINE, [s * 0.052, 0.226], [s * 0.069, 0.203], [s * 0.05, 0.184], 0.4, s > 0 ? 2.7 : 2.2, 0.6);
    stroke(g, LINE, [s * 0.034, 0.18], [s * 0.022, 0.188], [s * 0.011, 0.177], 0.6, 3, 0.6);
  }
  shape(g, LIGHT, [[-0.017, 0.232], [0.004, 0.237], [0.012, 0.225], [0, 0.216], [-0.014, 0.22]], true);
}

/** The shade under the lower lip. */
const lipShade = (g: CanvasRenderingContext2D, h: number): void => shape(g, SHADE, [[-0.034, h], [0, h - 0.0015], [0.034, h], [0.017, h - 0.009], [-0.017, h - 0.009]]);

interface Open {
  /** Half the width; the corners, the picture's left first; the middle of the upper edge and of the lower one. */
  half: number; corners: Point; top: number; low: number;
  /** How far down from the upper lip the teeth reach; without it they are set together. */
  teeth?: number;
  tongue?: number;
}

/** An open mouth: two full lips, the teeth along the upper one with the small gap between the front two, the tongue. */
function open(g: CanvasRenderingContext2D, { half, corners: [left, right], top, low, teeth, tongue }: Open): void {
  const middle = (left + right) / 2;
  /** The edges as curves from corner to corner, `t` 0..1. */
  const edge = (t: number, mid: number, flat: number): Point => {
    const u = Math.abs(2 * t - 1) ** flat;
    return [(2 * t - 1) * half, mid + (left + (right - left) * t - mid) * u];
  };
  const steps = 18;
  const line = (mid: number, flat: number, off = 0, wide = 1): Point[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const [x, h] = edge(i / steps, mid, flat);
      return [x * wide, h + off * Math.sin((Math.PI * i) / steps) ** 0.6];
    });
  const upper = line(top, 1.7);
  const lower = line(low, middle - low > 0.06 ? 2.6 : 2.1);
  const inside = [...upper, ...[...lower].reverse()];
  // The upper lip has its bow, the lower one is fuller and takes the light.
  const bow = upper.map(([x, h], i): Point => {
    const u = Math.abs((2 * i) / steps - 1);
    return [x * 1.05, h + 0.0155 * (1 - u ** 2.2) + (u < 0.3 ? -0.004 * (1 - u / 0.3) : 0) + 0.002];
  });
  shape(g, LIP_TOP, [...bow, ...[...upper].reverse()]);
  shape(g, LIP, [...line(low, 2.1, -0.0225, 0.93), ...[...lower].reverse()]);
  shape(g, LIGHT, [[-0.024, low - 0.007], [0.012, low - 0.007], [0.008, low - 0.0125], [-0.018, low - 0.0125]], true);
  shape(g, INSIDE, inside);
  const cut = (draw: () => void): void => clipped(g, () => inside.forEach(([x, h], i) => (i === 0 ? g.moveTo(px(x), py(h)) : g.lineTo(px(x), py(h)))), draw);
  cut(() => {
    if (tongue) shape(g, TONGUE, [[-half * 0.62, low - 0.02], [-half * 0.5, low + tongue * 0.7], [-half * 0.1, low + tongue], [0, low + tongue * 0.86], [half * 0.1, low + tongue], [half * 0.5, low + tongue * 0.7], [half * 0.62, low - 0.02]], true);
    const down = teeth ?? 0.2;
    const wide = teeth === undefined ? 1 : 0.9;
    shape(g, TEETH, [...upper.map(([x, h]): Point => [x * wide, h + 0.02]), ...[...upper].reverse().map(([x, h]): Point => [x * wide, h - down * (1 - 0.35 * (x / half) ** 2)])]);
    if (teeth === undefined) stroke(g, LINE, [-half, (left + top + low) / 3], [0, (top + low) / 2 - 0.004], [half, (right + top + low) / 3], 1.2, 2, 1.2);
    const foot = teeth === undefined ? (top + low) / 2 : top - teeth;
    shape(g, INSIDE, [[-0.0034, top + 0.02], [0.0034, top + 0.02], [0.0046, foot - 0.002], [-0.0046, foot - 0.002]]);
  });
  const rim = (from: Point, to: Point, mid: number): void => stroke(g, LINE, from, [0, 2 * mid - (from[1] + to[1]) / 2], to, 2.2, 2.6, 2.2);
  rim([-half * 1.03, left + 0.001], [half * 1.03, right + 0.001], top + 0.001);
  lipShade(g, low - 0.029);
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  switch (kind) {
    case 'grin':
      open(g, { half: 0.09, corners: [0.136, 0.146], top: 0.122, low: 0.089, teeth: 0.02 });
      break;
    case 'bare':
      open(g, { half: 0.084, corners: [0.13, 0.142], top: 0.127, low: 0.089 });
      break;
    case 'sing':
      open(g, { half: 0.08, corners: [0.124, 0.127], top: 0.141, low: 0.042, teeth: 0.022, tongue: 0.033 });
      return;
    case 'grit':
      open(g, { half: 0.078, corners: [0.108, 0.117], top: 0.13, low: 0.093 });
      return;
    case 'laugh':
      open(g, { half: 0.094, corners: [0.15, 0.155], top: 0.129, low: 0.05, teeth: 0.022, tongue: 0.028 });
      break;
    case 'soft':
      open(g, { half: 0.064, corners: [0.126, 0.13], top: 0.119, low: 0.103, teeth: 0.012 });
      break;
  }
  // The cheeks make room for the smile.
  const wide = kind === 'laugh' ? 0.112 : kind === 'soft' ? 0.079 : 0.106;
  const h = kind === 'laugh' ? 0.152 : 0.137;
  for (const s of [-1, 1]) stroke(g, SHADE, [s * wide, h + 0.024], [s * (wide + 0.013), h + 0.006], [s * (wide + 0.005), h - 0.014], 0.4, kind === 'soft' ? 1.8 : 2.8, 0.4);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  // The hair's shade reaches past the cell, and would lie on the next face.
  clipped(g, () => g.rect(0, 0, CELL, CELL), () => features(g, expression, blink, look));
}

function features(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void {
  const mood = MOODS[expression];
  fill(g, SKIN, () => g.rect(0, 0, CELL, CELL));
  browShade(g, SHADE);
  for (const side of [-1, 1] as const) {
    const k = side < 0 ? 0 : 1;
    const own = mood.eyes[k];
    const lids = blink && own.lid < 0.95 ? { lid: 1 } : own;
    g.save();
    g.translate(px(side * EYE[0]), py(EYE[1]));
    g.scale(side * (k ? 1 : RIGHT_WIDTH), 1);
    hollow(g, -mood.brows[k].inner);
    eye(g, lids, side, look);
    g.translate(0, -BROW_SITS[k]);
    brow(g, BROW, BROW_EDGE, mood.brows[k]);
    g.restore();
    // One laughter line from the outer corner.
    stroke(g, SHADE, [side * 0.262, 0.358], [side * 0.278, 0.35], [side * 0.297, 0.352], 0.4, 2.4, 0.3);
  }
  nose(g);
  mouth(g, mood.mouth);
}

export const BRINE_FACE: FaceSpec = {
  irisDark: '#5a2a16', iris: '#d98f2e', irisLight: '#ffd27a', lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.6, eyeTilt: 0, freckles: false, fringe: [], fringeShade: SHADE,
  paint,
};
