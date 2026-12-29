import type { Expression } from '../../core/contracts';
import { CELL, GLANCE, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look } from '../faceTexture';

const LINE = '#3a1a10';
const LASH = '#24100c';
const BROW = '#4a1620';
const DARK = '#3b1708';
const IRIS = '#94501c';
const LIGHT = '#e9a94a';
const LIP = '#8c3238';
const LIP_LOW = '#b8545a';
const TEETH = '#fbf4e8';
const INSIDE = '#4e1420';
const TONGUE = '#cf5e66';
const SHADE = 'rgba(96,44,22,0.42)';

type Eye = 'open' | 'shut' | 'glad' | 'squeeze';
type Mouth = 'easy' | 'bare' | 'shout' | 'grit' | 'laugh' | 'soft';
/** Brow ends as head heights above the chin. */
/** `lift` raises the brow on the picture's right and `squint` narrows the eye on its left. */
interface Mood { eye: Eye; open: number; inner: number; outer: number; mouth: Mouth; lift?: number; squint?: number }

const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 0.92, inner: 0.5, outer: 0.505, mouth: 'easy', lift: 0.03, squint: 0.16 },
  fierce: { eye: 'open', open: 0.84, inner: 0.47, outer: 0.545, mouth: 'bare', lift: 0.022, squint: 0.14 },
  shout: { eye: 'open', open: 1.04, inner: 0.487, outer: 0.57, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, inner: 0.555, outer: 0.485, mouth: 'grit' },
  smile: { eye: 'glad', open: 1, inner: 0.54, outer: 0.535, mouth: 'laugh' },
  closed: { eye: 'shut', open: 1, inner: 0.522, outer: 0.51, mouth: 'soft' },
};

/** One eye around the origin, the outer corner toward +x: big and round with a warm iris. */
function eye(g: CanvasRenderingContext2D, kind: Eye, open: number, mirror: number, look: Look): void {
  const w = 66;
  const h = 50 * open;
  if (kind === 'squeeze') {
    taper(g, LASH, [w * 0.54, -h * 0.34], [0, -h * 0.08], [-w * 0.42, h * 0.02], 3, 13, 6);
    taper(g, LASH, [-w * 0.42, h * 0.01], [0, h * 0.08], [w * 0.5, h * 0.3], 6, 11, 2);
    return;
  }
  if (kind !== 'open') {
    const bend = kind === 'glad' ? -1 : 0.6;
    taper(g, LASH, [-w * 0.5, 6], [0, bend * h * 0.6], [w * 0.54, 2], 5, 14, 7);
    taper(g, LASH, [w * 0.44, bend * h * 0.1], [w * 0.62, 0], [w * 0.74, -9], 7, 4, 0.5);
    return;
  }
  const outline = (): void => {
    g.moveTo(-w * 0.5, h * 0.06);
    g.bezierCurveTo(-w * 0.4, -h * 0.58, w * 0.26, -h * 0.66, w * 0.54, -h * 0.24);
    g.bezierCurveTo(w * 0.48, h * 0.34, w * 0.2, h * 0.52, -w * 0.06, h * 0.5);
    g.bezierCurveTo(-w * 0.34, h * 0.48, -w * 0.48, h * 0.32, -w * 0.5, h * 0.06);
  };
  const white = g.createLinearGradient(0, -h * 0.55, 0, h * 0.4);
  white.addColorStop(0, '#c2b3c4');
  white.addColorStop(0.55, '#fff8ee');
  fill(g, white, outline);
  const glance = look * mirror * w * GLANCE;
  clipped(g, outline, () => {
    g.translate(glance, 0);
    const rx = 21.5;
    const ry = Math.max(22, h * 0.53);
    const disc = (): void => g.ellipse(0, 1, rx, ry, 0, 0, Math.PI * 2);
    const iris = g.createLinearGradient(0, 1 - ry, 0, 1 + ry);
    iris.addColorStop(0, DARK);
    iris.addColorStop(0.4, DARK);
    iris.addColorStop(0.66, IRIS);
    iris.addColorStop(1, LIGHT);
    fill(g, iris, disc);
    g.lineWidth = 3.6;
    g.strokeStyle = DARK;
    g.beginPath();
    disc();
    g.stroke();
    taper(g, LIGHT, [-rx * 0.62, ry * 0.52], [0, ry * 0.98], [rx * 0.62, ry * 0.52], 1, 5, 1);
    fill(g, '#1c0a06', () => g.ellipse(0, 0, 9.5, 12.5, 0, 0, Math.PI * 2));
    g.translate(-glance, 0);
    fill(g, 'rgba(48,16,28,0.3)', () => g.rect(-w, -h, w * 2, h * 0.72));
    g.translate(glance, 0);
    fill(g, '#ffffff', () => g.ellipse(-mirror * 9, -h * 0.13, 8.5, 9.5, -0.4, 0, Math.PI * 2));
    fill(g, 'rgba(255,255,255,0.92)', () => g.arc(mirror * 10, h * 0.23, 3.6, 0, Math.PI * 2));
  });
  fill(g, LASH, () => {
    g.moveTo(-w * 0.54, h * 0.09);
    g.bezierCurveTo(-w * 0.46, -h * 0.64, w * 0.26, -h * 0.78, w * 0.59, -h * 0.34);
    g.quadraticCurveTo(w * 0.7, -h * 0.36, w * 0.8, -h * 0.5);
    g.quadraticCurveTo(w * 0.76, -h * 0.24, w * 0.55, -h * 0.13);
    g.bezierCurveTo(w * 0.24, -h * 0.5, -w * 0.3, -h * 0.46, -w * 0.5, h * 0.09);
  });
  taper(g, LASH, [w * 0.54, -h * 0.14], [w * 0.4, h * 0.4], [0, h * 0.5], 4, 2.6, 0.4);
  taper(g, SHADE, [-w * 0.24, -h * 0.74], [w * 0.14, -h * 0.9], [w * 0.5, -h * 0.64], 0.4, 3.4, 0.6);
}

/** Strong brows: thick near the nose and well arched. */
function brow(g: CanvasRenderingContext2D, side: number, mood: Mood): void {
  const lift = side > 0 ? mood.lift ?? 0 : 0;
  const from: [number, number] = [px(side * 0.068), py(mood.inner + lift * 0.4)];
  const to: [number, number] = [px(side * 0.285), py(mood.outer - 0.012 + lift)];
  const mid: [number, number] = [px(side * 0.19), py((mood.inner + mood.outer) / 2 + 0.042 + lift * 1.2)];
  taper(g, BROW, from, mid, to, 14, 17, 2);
}

/** A mouth open in the given shape: upper teeth with their gap in the middle, the tongue low. */
function open(g: CanvasRenderingContext2D, shape: () => void, y: number, teeth: number, tongue: number): void {
  const x = CELL / 2;
  fill(g, INSIDE, shape);
  clipped(g, shape, () => {
    fill(g, TEETH, () => g.ellipse(x, y - 8, 64, teeth, 0, 0, Math.PI * 2));
    fill(g, INSIDE, () => g.roundRect(x - 3.5, y - 20, 7, teeth + 20, 2));
    fill(g, TONGUE, () => g.ellipse(x, y + tongue, 27, 15, 0, 0, Math.PI * 2));
  });
}

/** Teeth set together in the given shape, the gap showing between the two front ones. */
function teethSet(g: CanvasRenderingContext2D, shape: () => void, top: number, bite: number): void {
  const x = CELL / 2;
  fill(g, TEETH, shape);
  clipped(g, shape, () => {
    fill(g, INSIDE, () => g.rect(x - 3.5, top, 7, bite - top));
    taper(g, LINE, [x - 40, bite], [x, bite + 3], [x + 40, bite - 1], 0.8, 2.6, 0.8);
  });
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  const x = CELL / 2;
  const y = py(0.166);
  if (kind === 'shout') {
    open(g, () => {
      g.moveTo(x - 42, y - 12);
      g.quadraticCurveTo(x, y - 26, x + 42, y - 12);
      g.quadraticCurveTo(x + 34, y + 40, x, y + 42);
      g.quadraticCurveTo(x - 34, y + 40, x - 42, y - 12);
    }, y, 14, 36);
    taper(g, LIP, [x - 45, y - 12], [x, y - 29], [x + 45, y - 12], 2, 7, 2);
    taper(g, LIP, [x - 42, y - 11], [x - 34, y + 43], [x, y + 43], 2, 6, 4);
    taper(g, LIP, [x + 42, y - 11], [x + 34, y + 43], [x, y + 43], 2, 6, 4);
    return;
  }
  if (kind === 'grit') {
    const jaws = (): void => {
      g.moveTo(x - 36, y + 8);
      g.quadraticCurveTo(x - 20, y - 11, x, y - 9);
      g.quadraticCurveTo(x + 22, y - 11, x + 36, y + 6);
      g.quadraticCurveTo(x, y + 13, x - 36, y + 8);
    };
    g.lineWidth = 7;
    g.strokeStyle = LIP;
    g.beginPath();
    jaws();
    g.stroke();
    teethSet(g, jaws, y - 16, y + 1);
    return;
  }
  if (kind === 'bare') {
    // The fighting grin: wide, teeth together, one corner higher.
    const jaws = (): void => {
      g.moveTo(x - 47, y - 11);
      g.quadraticCurveTo(x, y - 3, x + 47, y - 16);
      g.quadraticCurveTo(x + 28, y + 19, x, y + 20);
      g.quadraticCurveTo(x - 28, y + 20, x - 47, y - 11);
    };
    g.lineWidth = 8;
    g.strokeStyle = LIP;
    g.beginPath();
    jaws();
    g.stroke();
    teethSet(g, jaws, y - 20, y + 6);
    return;
  }
  if (kind === 'laugh') {
    const shape = (): void => {
      g.moveTo(x - 54, y - 17);
      g.quadraticCurveTo(x, y - 6, x + 54, y - 17);
      g.quadraticCurveTo(x + 36, y + 38, x, y + 40);
      g.quadraticCurveTo(x - 36, y + 38, x - 54, y - 17);
    };
    open(g, shape, y, 13, 37);
    taper(g, LIP, [x - 59, y - 20], [x, y - 3], [x + 59, y - 20], 1.5, 7, 1.5);
    taper(g, LIP, [x - 53, y - 15], [x - 34, y + 41], [x, y + 41], 2, 7, 5);
    taper(g, LIP, [x + 53, y - 15], [x + 34, y + 41], [x, y + 41], 2, 7, 5);
    return;
  }
  if (kind === 'easy') {
    // Wide and crooked: one corner climbs the cheek, the other stays put.
    const shape = (): void => {
      g.moveTo(x - 51, y - 6);
      g.quadraticCurveTo(x, y - 1, x + 57, y - 23);
      g.quadraticCurveTo(x + 34, y + 20, x + 2, y + 22);
      g.quadraticCurveTo(x - 28, y + 20, x - 51, y - 6);
    };
    open(g, shape, y, 14, 30);
    taper(g, LIP, [x - 57, y - 7], [x, y + 3], [x + 63, y - 27], 1.5, 7, 1.5);
    fill(g, LIP_LOW, () => {
      g.moveTo(x - 34, y + 13);
      g.quadraticCurveTo(x, y + 26, x + 34, y + 12);
      g.quadraticCurveTo(x, y + 40, x - 34, y + 13);
    });
    return;
  }
  taper(g, LIP, [x - 34, y - 6], [x, y + 11], [x + 34, y - 8], 2, 8, 2);
  taper(g, LIP_LOW, [x - 20, y + 10], [x, y + 17], [x + 20, y + 9], 1, 9, 1);
}

/** The small hollow beside each corner of a smiling mouth. */
function dimple(g: CanvasRenderingContext2D, side: number, deep: number): void {
  taper(g, SHADE, [px(side * 0.19), py(0.21)], [px(side * 0.212), py(0.183)], [px(side * 0.196), py(0.153)], 0.5, deep, 0.5);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look = 0): void {
  const mood = MOODS[expression];
  for (const side of [-1, 1]) {
    g.save();
    g.translate(px(side * 0.162), py(0.38));
    g.scale(side, 1);
    g.rotate(-0.04);
    eye(g, blink && mood.eye === 'open' ? 'shut' : mood.eye, mood.open * (side < 0 ? 1 - (mood.squint ?? 0) : 1), side, look);
    g.restore();
    brow(g, side, mood);
    fill(g, 'rgba(198,84,50,0.16)', () => g.ellipse(px(side * 0.262), py(0.248), 30, 15, 0, 0, Math.PI * 2));
    if (mood.mouth === 'easy' || mood.mouth === 'laugh' || mood.mouth === 'bare') dimple(g, side, mood.mouth === 'laugh' ? 7 : 5);
  }
  // The broad nose: shade under the tip and round each wing, two nostrils, and no line down the bridge.
  fill(g, 'rgba(78,34,14,0.42)', () => {
    g.moveTo(px(-0.066), py(0.27));
    g.quadraticCurveTo(px(0), py(0.244), px(0.066), py(0.27));
    g.quadraticCurveTo(px(0), py(0.208), px(-0.066), py(0.27));
  });
  for (const side of [-1, 1]) {
    taper(g, 'rgba(84,36,16,0.55)', [px(side * 0.056), py(0.306)], [px(side * 0.09), py(0.272)], [px(side * 0.048), py(0.246)], 1, 6.5, 2);
    fill(g, 'rgba(60,20,10,0.6)', () => g.ellipse(px(side * 0.028), py(0.247), 6.5, 3.4, side * 0.3, 0, Math.PI * 2));
  }
  taper(g, 'rgba(255,214,160,0.45)', [px(-0.012), py(0.31)], [px(0), py(0.318)], [px(0.014), py(0.31)], 1, 8, 1);
  mouth(g, mood.mouth);
}

export const ODALYS_FACE: FaceSpec = {
  irisDark: DARK, iris: IRIS, irisLight: LIGHT, lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.84, eyeTilt: 0.04, freckles: false, fringe: [], fringeShade: 'rgba(0,0,0,0)', paint,
};
