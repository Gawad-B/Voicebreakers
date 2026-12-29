import type { Expression } from '../../core/contracts';
import { CELL, GLANCE, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look } from '../faceTexture';

const LINE = '#4a1c14';
const CREASE = 'rgba(110,44,30,0.62)';
const SOFT = 'rgba(120,50,34,0.34)';
const BROW = '#5a2412';
const BROW_LIGHT = '#843a1e';
const DARK = '#2b3c52';
const IRIS = '#6f8fb0';
const LIGHT = '#c3d8e8';
const TEETH = '#f7eedd';
const INSIDE = '#5e1d22';

type Eye = 'open' | 'shut' | 'glad' | 'squeeze';
type Mouth = 'set' | 'tight' | 'shout' | 'grit' | 'grin' | 'rest';
/** `up` lifts his left brow by head heights, `narrow` closes the other eye that much more, `slant` cocks the mouth. */
interface Mood { eye: Eye; open: number; inner: number; outer: number; mouth: Mouth; up?: number; narrow?: number; slant?: number }

/** Brow ends as head heights above the chin. */
const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 0.82, inner: 0.492, outer: 0.497, mouth: 'rest', up: 0.05, narrow: 0.82, slant: -0.08 },
  fierce: { eye: 'open', open: 0.76, inner: 0.458, outer: 0.522, mouth: 'tight', up: 0.026, narrow: 0.82, slant: -0.07 },
  shout: { eye: 'open', open: 1.1, inner: 0.47, outer: 0.54, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, inner: 0.525, outer: 0.455, mouth: 'grit' },
  smile: { eye: 'glad', open: 1, inner: 0.51, outer: 0.505, mouth: 'grin' },
  closed: { eye: 'shut', open: 1, inner: 0.492, outer: 0.485, mouth: 'rest' },
};

/** One eye around the origin, the outer corner toward +x: narrow, under a flat lid, creased at the corner. */
function eye(g: CanvasRenderingContext2D, kind: Eye, open: number, mirror: number, look: Look): void {
  const w = 82;
  const h = 44 * open;
  if (kind === 'squeeze') {
    taper(g, LINE, [w * 0.55, -11], [0, -2], [-w * 0.42, 3], 3, 10, 5);
    taper(g, LINE, [-w * 0.42, 2], [0, 4], [w * 0.52, 12], 5, 8, 2);
  } else if (kind !== 'open') {
    const bend = kind === 'glad' ? -13 : 8;
    taper(g, LINE, [-w * 0.48, 2], [0, bend], [w * 0.55, 3], 3, 9, 4);
  } else {
    const outline = (): void => {
      g.moveTo(-w * 0.48, 2);
      g.bezierCurveTo(-w * 0.28, -h * 0.56, w * 0.2, -h * 0.6, w * 0.52, -h * 0.16);
      g.bezierCurveTo(w * 0.3, h * 0.5, -w * 0.24, h * 0.56, -w * 0.48, 2);
    };
    fill(g, '#f1e9e2', outline);
    const glance = look * mirror * w * GLANCE;
    clipped(g, outline, () => {
      g.translate(glance, 0);
      const r = 18.5;
      fill(g, DARK, () => g.arc(0, 0, r, 0, Math.PI * 2));
      fill(g, IRIS, () => g.arc(0, 1, r * 0.78, 0, Math.PI * 2));
      fill(g, LIGHT, () => g.ellipse(0, 9, r * 0.5, r * 0.28, 0, 0, Math.PI * 2));
      fill(g, '#131c2a', () => g.arc(0, 0, r * 0.42, 0, Math.PI * 2));
      g.translate(-glance, 0);
      fill(g, 'rgba(50,20,30,0.3)', () => g.rect(-w, -h, w * 2, h * 0.7));
      g.translate(glance, 0);
      fill(g, '#ffffff', () => g.ellipse(-mirror * 6.5, -4, 5.2, 5.4, 0, 0, Math.PI * 2));
    });
    taper(g, LINE, [-w * 0.52, 4], [-w * 0.04, -h * 0.78], [w * 0.58, -h * 0.12], 4, 14, 7);
    taper(g, CREASE, [w * 0.46, h * 0.14], [w * 0.14, h * 0.5], [-w * 0.2, h * 0.42], 3.4, 2, 0.4);
    taper(g, CREASE, [-w * 0.36, -h * 0.55 - 5], [0, -h * 0.82 - 6], [w * 0.5, -h * 0.5 - 2], 0.5, 3.2, 1);
  }
  // Under the eye, and the crow's feet of a man who squints at the sea.
  taper(g, SOFT, [-w * 0.3, 25], [w * 0.08, 32], [w * 0.46, 21], 0.5, 3.4, 0.5);
  taper(g, CREASE, [w * 0.66, -2], [w * 0.82, -6], [w * 0.98, -15], 3.6, 2.2, 0.4);
  taper(g, CREASE, [w * 0.7, 5], [w * 0.86, 7], [w * 1.02, 6], 3.6, 2.2, 0.4);
  taper(g, CREASE, [w * 0.67, 12], [w * 0.8, 17], [w * 0.93, 27], 3.6, 2.2, 0.4);
}

/** A heavy straight brow, blunt at the outer end. */
function brow(g: CanvasRenderingContext2D, side: number, mood: Mood): void {
  // The lifted brow takes a little from the other, which sits lower for it.
  const up = (mood.up ?? 0) * (side > 0 ? 1 : -0.35);
  const from: [number, number] = [px(side * 0.06), py(mood.inner + up * 0.6)];
  const to: [number, number] = [px(side * 0.285), py(mood.outer + up)];
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 7];
  taper(g, BROW, from, mid, to, 18, 19, 9);
  taper(g, BROW_LIGHT, [from[0] + side * 7, from[1] - 3], [mid[0], mid[1] - 3], [to[0] - side * 12, to[1] - 2], 4, 6, 1);
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  const x = CELL / 2;
  const y = py(0.148);
  if (kind === 'shout') {
    const shape = (): void => {
      g.moveTo(x - 42, y - 13);
      g.lineTo(x + 42, y - 13);
      g.quadraticCurveTo(x + 40, y + 32, x, y + 34);
      g.quadraticCurveTo(x - 40, y + 32, x - 42, y - 13);
    };
    fill(g, INSIDE, shape);
    clipped(g, shape, () => {
      fill(g, TEETH, () => g.rect(x - 50, y - 16, 100, 11));
      fill(g, TEETH, () => g.rect(x - 34, y + 25, 68, 14));
      fill(g, '#b4525a', () => g.ellipse(x, y + 25, 22, 10, 0, 0, Math.PI * 2));
    });
    taper(g, LINE, [x - 46, y - 13], [x, y - 19], [x + 46, y - 13], 2, 6, 2);
    taper(g, LINE, [x - 43, y - 13], [x - 40, y + 35], [x, y + 35], 2, 5, 4);
    taper(g, LINE, [x + 43, y - 13], [x + 40, y + 35], [x, y + 35], 2, 5, 4);
    return;
  }
  if (kind === 'grit') {
    const shape = (): void => {
      g.moveTo(x - 38, y + 6);
      g.quadraticCurveTo(x - 24, y - 12, x, y - 9);
      g.quadraticCurveTo(x + 26, y - 12, x + 40, y + 2);
      g.quadraticCurveTo(x, y + 15, x - 38, y + 6);
    };
    fill(g, TEETH, shape);
    taper(g, LINE, [x - 41, y + 8], [x - 22, y - 15], [x, y - 10], 2, 5.5, 3);
    taper(g, LINE, [x, y - 10], [x + 26, y - 15], [x + 43, y + 3], 3, 5.5, 2);
    taper(g, LINE, [x - 40, y + 7], [x, y + 19], [x + 42, y + 2], 2, 4.5, 2);
    taper(g, LINE, [x - 30, y + 1], [x, y + 1], [x + 30, y - 1], 0.5, 2.4, 0.5);
    return;
  }
  if (kind === 'grin') {
    // A warm lopsided smile with the teeth just showing.
    const shape = (): void => {
      g.moveTo(x - 42, y - 8);
      g.quadraticCurveTo(x, y, x + 45, y - 15);
      g.quadraticCurveTo(x + 24, y + 27, x, y + 24);
      g.quadraticCurveTo(x - 28, y + 22, x - 42, y - 8);
    };
    fill(g, INSIDE, shape);
    clipped(g, shape, () => fill(g, TEETH, () => g.ellipse(x, y - 6, 54, 14, -0.07, 0, Math.PI * 2)));
    taper(g, LINE, [x - 47, y - 10], [x, y + 3], [x + 50, y - 19], 2, 6, 2);
    taper(g, LINE, [x - 40, y - 4], [x - 8, y + 37], [x + 40, y - 9], 1.5, 4, 1.5);
    taper(g, CREASE, [x + 52, y - 27], [x + 57, y - 18], [x + 54, y - 8], 1, 3.6, 0.5);
    taper(g, CREASE, [x - 50, y - 18], [x - 53, y - 10], [x - 49, y - 2], 0.5, 3, 0.5);
    return;
  }
  if (kind === 'tight') {
    taper(g, LINE, [x - 40, y + 7], [x - 22, y - 6], [x, y - 4], 2, 7.5, 5);
    taper(g, LINE, [x, y - 4], [x + 22, y - 6], [x + 40, y + 7], 5, 7.5, 2);
    taper(g, SOFT, [x - 18, y + 14], [x, y + 9], [x + 18, y + 14], 0.5, 5, 0.5);
    return;
  }
  // Closed, straight and wide; the corners barely drop.
  const drop = kind === 'set' ? 3 : 0;
  taper(g, LINE, [x - 36, y + drop], [x, y - 3], [x + 36, y + drop], 2, 6.5, 2);
  taper(g, CREASE, [x + 37, y + drop - 5], [x + 41, y + drop + 1], [x + 40, y + drop + 7], 0.5, 3, 0.5);
  taper(g, 'rgba(160,70,56,0.6)', [x - 17, y + 12], [x, y + 15], [x + 17, y + 12], 0.5, 6, 0.5);
}

/** A soft round of colour. */
function blush(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  const fade = g.createRadialGradient(x, y, 0, x, y, r);
  fade.addColorStop(0, colour);
  fade.addColorStop(1, 'rgba(184,70,56,0)');
  fill(g, fade, () => g.arc(x, y, r, 0, Math.PI * 2));
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look = 0): void {
  const mood = MOODS[expression];
  const worked = expression === 'shout' || expression === 'hurt' || expression === 'fierce';
  if (worked) {
    for (const s of [-1, 1]) taper(g, CREASE, [px(s * 0.018), py(0.535)], [px(s * 0.032), py(0.49)], [px(s * 0.024), py(0.445)], 0.5, 4.5, 0.5);
  }
  for (const side of [-1, 1]) {
    // Weathered red high on the cheeks.
    blush(g, px(side * 0.215), py(0.27), 44, 'rgba(188,62,50,0.42)');
    g.save();
    g.translate(px(side * 0.165), py(0.39));
    g.scale(side, 1);
    const open = mood.open * (side < 0 ? (mood.narrow ?? 1) : 1);
    eye(g, blink && mood.eye === 'open' ? 'shut' : mood.eye, open, side, look);
    g.restore();
    brow(g, side, mood);
    // The line from the nose down past the mouth, and the hollow under the cheekbone.
    const wide = mood.mouth === 'grin' || mood.mouth === 'shout' ? 0.025 : 0;
    taper(g, CREASE, [px(side * 0.08), py(0.262)], [px(side * (0.145 + wide)), py(0.22)], [px(side * (0.14 + wide)), py(0.135)], 1, 4.5, 0.5);
    taper(g, SOFT, [px(side * 0.31), py(0.27)], [px(side * 0.25), py(0.16)], [px(side * 0.2), py(0.11)], 0.5, 6, 0.5);
    // The corner of the square jaw and chin.
    taper(g, SOFT, [px(side * 0.075), py(0.028)], [px(side * 0.1), py(0.05)], [px(side * 0.105), py(0.085)], 0.5, 4.5, 0.5);
  }
  // The nose: shade down one side over the knock, and a firm line under its end.
  taper(g, SOFT, [px(0.018), py(0.45)], [px(0.055), py(0.36)], [px(0.028), py(0.33)], 0.5, 9, 3);
  taper(g, SOFT, [px(0.028), py(0.33)], [px(0.03), py(0.29)], [px(0.05), py(0.252)], 3, 8, 2);
  taper(g, LINE, [px(0.035), py(0.215)], [px(0), py(0.205)], [px(-0.035), py(0.215)], 1, 5, 1);
  taper(g, SOFT, [px(-0.03), py(0.068)], [px(0), py(0.075)], [px(0.03), py(0.068)], 0.5, 4, 0.5);
  g.save();
  g.translate(CELL / 2, py(0.148));
  g.rotate(mood.slant ?? 0);
  g.translate(-CELL / 2, -py(0.148));
  mouth(g, mood.mouth);
  g.restore();
}

export const MARLO_FACE: FaceSpec = {
  irisDark: DARK, iris: IRIS, irisLight: LIGHT, lash: LINE, brow: BROW, line: LINE,
  eyeAspect: 0.48, eyeTilt: 0, freckles: false, fringe: [], fringeShade: 'rgba(0,0,0,0)', paint,
};
