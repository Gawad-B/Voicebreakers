import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Expression } from '../core/contracts';

export interface FaceSpec {
  irisDark: string; iris: string; irisLight: string;
  lash: string; brow: string; line: string;
  /** Eye height over width. */
  eyeAspect: number;
  /** Upward slant of the outer corner, radians. */
  eyeTilt: number;
  freckles: boolean;
  /** Widens the common mouth about its middle. */
  mouthWide?: number;
  /** Drawn over the common face: what is this fighter's alone. */
  over?: (g: CanvasRenderingContext2D, expression: Expression) => void;
  /** Lower points of the bangs as [across, height] in head heights, left of the picture to right: their shade on the forehead. */
  fringe: readonly (readonly [number, number])[];
  /** The colour of that shade, see-through. */
  fringeShade: string;
  /** Draws the whole face itself, in the same units, instead of the features above. */
  paint?: (g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look) => void;
}

/** Where the eyes point: toward the left of the picture, straight ahead or toward its right. */
export type Look = -1 | 0 | 1;

export const EXPRESSIONS: readonly Expression[] = ['calm', 'fierce', 'shout', 'hurt', 'smile', 'closed'];
export const ATLAS_COLUMNS = 4;
export const ATLAS_ROWS = 4;
/** The first cell of the glances: the first two expressions, each looking left then right. */
const GLANCES = EXPRESSIONS.length * 2;
/** How far the iris moves in a glance, in eye widths. */
export const GLANCE = 1 / 6;
/** Everything is drawn in units of a 384 wide cell and enlarged to the atlas's own. */
export const CELL = 384;
const ATLAS_CELL = 512;
/** Units per head height, and the head heights above the chin at the bottom edge of a cell. */
const SCALE = CELL / 0.8;
const BOTTOM = -0.07;

type EyeShape = 'open' | 'shut' | 'arc' | 'squeeze';
interface Mood { eye: EyeShape; open: number; browIn: number; browY: number; mouth: 'flat' | 'frown' | 'shout' | 'grit' | 'smile' | 'soft' }

const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 1, browIn: 0, browY: 0.58, mouth: 'flat' },
  fierce: { eye: 'open', open: 0.8, browIn: 0.06, browY: 0.56, mouth: 'frown' },
  shout: { eye: 'open', open: 0.92, browIn: 0.07, browY: 0.575, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, browIn: -0.05, browY: 0.575, mouth: 'grit' },
  smile: { eye: 'open', open: 0.86, browIn: -0.012, browY: 0.595, mouth: 'smile' },
  closed: { eye: 'shut', open: 1, browIn: -0.02, browY: 0.58, mouth: 'soft' },
};

export const py = (h: number): number => CELL - (h - BOTTOM) * SCALE;
export const px = (x: number): number => CELL / 2 + x * SCALE;

export type Point = readonly [number, number];

/** A line along a quadratic curve, as wide as `start`, `middle` and `end` say at those places. */
export function taper(g: CanvasRenderingContext2D, colour: string, from: Point, via: Point, to: Point, start: number, middle: number, end: number): void {
  const steps = 16;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = (1 - t) ** 2 * from[0] + 2 * t * (1 - t) * via[0] + t * t * to[0];
    const y = (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * via[1] + t * t * to[1];
    const dx = 2 * (1 - t) * (via[0] - from[0]) + 2 * t * (to[0] - via[0]);
    const dy = 2 * (1 - t) * (via[1] - from[1]) + 2 * t * (to[1] - via[1]);
    const length = Math.hypot(dx, dy) || 1;
    const half = (start * (1 - t) ** 2 + (2 * middle - (start + end) / 2) * 2 * t * (1 - t) + end * t * t) / 2;
    left.push([x - (dy / length) * half, y + (dx / length) * half]);
    right.push([x + (dy / length) * half, y - (dx / length) * half]);
  }
  fill(g, colour, () => {
    for (const [i, [x, y]] of [...left, ...right.reverse()].entries()) {
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  });
}

export function fill(g: CanvasRenderingContext2D, colour: string | CanvasGradient, path: () => void): void {
  g.fillStyle = colour;
  g.beginPath();
  path();
  g.fill();
}

export function clipped(g: CanvasRenderingContext2D, path: () => void, draw: () => void): void {
  g.save();
  g.beginPath();
  path();
  g.clip();
  draw();
  g.restore();
}

/** One eye drawn around the origin with the outer corner toward +x. `mirror` is -1 where that is the picture's left. */
function eye(g: CanvasRenderingContext2D, spec: FaceSpec, shape: EyeShape, open: number, mirror: number, look: Look = 0): void {
  const w = 0.14 * SCALE;
  const h = (w * spec.eyeAspect * open);
  if (shape === 'squeeze') {
    taper(g, spec.lash, [w * 0.56, -h * 0.34], [0, -h * 0.1], [-w * 0.42, h * 0.01], 3, 12, 6);
    taper(g, spec.lash, [-w * 0.42, -h * 0.01], [0, h * 0.06], [w * 0.52, h * 0.28], 6, 10, 2);
    return;
  }
  if (shape !== 'open') {
    const bend = shape === 'arc' ? -1 : 1;
    taper(g, spec.lash, [-w * 0.56, -1], [0, bend * h * 0.45], [w * 0.6, -4], 3, 13, 5);
    taper(g, spec.lash, [w * 0.44, bend * h * 0.14], [w * 0.62, h * 0.12], [w * 0.74, h * 0.1], 6, 3, 1);
    return;
  }
  const outline = (): void => {
    g.moveTo(-w * 0.52, h * 0.08);
    g.bezierCurveTo(-w * 0.42, -h * 0.55, w * 0.2, -h * 0.66, w * 0.56, -h * 0.3);
    g.bezierCurveTo(w * 0.52, h * 0.3, w * 0.25, h * 0.52, -w * 0.05, h * 0.52);
    g.bezierCurveTo(-w * 0.32, h * 0.5, -w * 0.48, h * 0.34, -w * 0.52, h * 0.08);
  };
  const white = g.createLinearGradient(0, -h * 0.55, 0, h * 0.4);
  white.addColorStop(0, '#c9bcd8');
  white.addColorStop(0.55, '#fdf8f2');
  fill(g, white, outline);
  const glance = look * mirror * w * GLANCE;
  clipped(g, outline, () => {
    g.translate(glance, 0);
    const ry = Math.max(h * 0.62, w * 0.4);
    const rx = w * 0.385;
    const y = h * 0.02;
    const disc = (): void => g.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
    const iris = g.createLinearGradient(0, y - ry, 0, y + ry);
    iris.addColorStop(0, spec.irisDark);
    iris.addColorStop(0.42, spec.irisDark);
    iris.addColorStop(0.62, spec.iris);
    iris.addColorStop(1, spec.irisLight);
    fill(g, iris, disc);
    clipped(g, disc, () => {
      // Spokes, and the light that comes through from below.
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.12 + (i * 0.76) / 8);
        taper(g, 'rgba(255,240,200,0.28)', [Math.cos(a) * rx * 0.3, y + Math.sin(a) * ry * 0.45],
          [Math.cos(a) * rx * 0.6, y + Math.sin(a) * ry * 0.6], [Math.cos(a) * rx * 0.9, y + Math.sin(a) * ry * 0.88], 0.5, 2.6, 0.5);
      }
      taper(g, spec.irisLight, [-rx * 0.66, y + ry * 0.46], [0, y + ry * 0.98], [rx * 0.66, y + ry * 0.46], 1, ry * 0.19, 1);
    });
    taper(g, spec.irisDark, [-rx, y], [-rx, y + ry * 1.34], [0, y + ry], 3, 6, 5);
    taper(g, spec.irisDark, [rx, y], [rx, y + ry * 1.34], [0, y + ry], 3, 6, 5);
    g.lineWidth = 3.5;
    g.strokeStyle = spec.irisDark;
    g.beginPath();
    disc();
    g.stroke();
    fill(g, spec.lash, () => g.ellipse(0, y - ry * 0.04, w * 0.15, ry * 0.45, 0, 0, Math.PI * 2));
    // The lid's shade over the top of the eye, which stays where it is.
    g.translate(-glance, 0);
    fill(g, 'rgba(40,14,34,0.34)', () => {
      g.moveTo(-w, -h);
      g.lineTo(w, -h);
      g.lineTo(w, -h * 0.26);
      g.quadraticCurveTo(0, -h * 0.34, -w, -h * 0.02);
    });
    // Highlights sit on the same side of both eyes, as one light would put them.
    g.translate(glance, 0);
    fill(g, '#ffffff', () => g.ellipse(-mirror * w * 0.14, -h * 0.17, w * 0.115, w * 0.138, -0.4, 0, Math.PI * 2));
    fill(g, 'rgba(255,255,255,0.9)', () => g.ellipse(mirror * w * 0.14, h * 0.25, w * 0.055, w * 0.048, 0, 0, Math.PI * 2));
  });
  // Upper lashes: heavy, thin toward the nose, with a flick at the outer corner.
  fill(g, spec.lash, () => {
    g.moveTo(-w * 0.56, h * 0.1);
    g.bezierCurveTo(-w * 0.46, -h * 0.58, w * 0.2, -h * 0.76, w * 0.6, -h * 0.4);
    g.quadraticCurveTo(w * 0.68, -h * 0.44, w * 0.79, -h * 0.56);
    g.quadraticCurveTo(w * 0.72, -h * 0.34, w * 0.66, -h * 0.27);
    g.quadraticCurveTo(w * 0.72, -h * 0.25, w * 0.75, -h * 0.26);
    g.quadraticCurveTo(w * 0.66, -h * 0.13, w * 0.54, -h * 0.17);
    g.bezierCurveTo(w * 0.22, -h * 0.5, -w * 0.3, -h * 0.42, -w * 0.52, h * 0.1);
  });
  taper(g, spec.lash, [w * 0.56, -h * 0.18], [w * 0.38, h * 0.5], [-w * 0.08, h * 0.52], 4.5, 2.6, 0.4);
  taper(g, spec.line, [-w * 0.26, -h * 0.74], [w * 0.14, -h * 0.94], [w * 0.5, -h * 0.66], 0.4, 3, 0.6);
}

function mouth(g: CanvasRenderingContext2D, spec: FaceSpec, kind: Mood['mouth']): void {
  const x = CELL / 2;
  const y = py(0.165);
  const inside = '#7a2a35';
  if (kind === 'shout') {
    const shape = (): void => {
      g.moveTo(x - 34, y - 14);
      g.quadraticCurveTo(x, y - 24, x + 34, y - 14);
      g.quadraticCurveTo(x + 24, y + 38, x, y + 40);
      g.quadraticCurveTo(x - 24, y + 38, x - 34, y - 14);
    };
    fill(g, inside, shape);
    clipped(g, shape, () => {
      fill(g, '#fff6ee', () => g.rect(x - 40, y - 30, 80, 20));
      fill(g, '#d9606a', () => g.ellipse(x, y + 36, 24, 16, 0, 0, Math.PI * 2));
    });
    taper(g, spec.line, [x - 36, y - 15], [x, y - 25], [x + 36, y - 15], 2, 6, 2);
    taper(g, spec.line, [x - 34, y - 13], [x - 22, y + 40], [x, y + 40], 2, 4, 3);
    taper(g, spec.line, [x + 34, y - 13], [x + 22, y + 40], [x, y + 40], 2, 4, 3);
    return;
  }
  if (kind === 'grit') {
    fill(g, '#fff6ee', () => {
      g.moveTo(x - 30, y - 6);
      g.quadraticCurveTo(x, y - 14, x + 30, y - 4);
      g.quadraticCurveTo(x + 18, y + 16, x, y + 12);
      g.quadraticCurveTo(x - 20, y + 18, x - 30, y - 6);
    });
    taper(g, spec.line, [x - 32, y - 6], [x, y - 15], [x + 32, y - 4], 2, 5.5, 2);
    taper(g, spec.line, [x - 30, y - 6], [x - 14, y + 23], [x + 30, y - 4], 2, 4.5, 2);
    taper(g, spec.line, [x - 25, y + 2], [x, y], [x + 25, y + 1], 0.5, 2.2, 0.5);
    return;
  }
  if (kind === 'smile') {
    fill(g, inside, () => {
      g.moveTo(x - 30, y - 8);
      g.quadraticCurveTo(x, y - 1, x + 30, y - 8);
      g.quadraticCurveTo(x, y + 30, x - 30, y - 8);
    });
    taper(g, spec.line, [x - 37, y - 12], [x, y + 3], [x + 37, y - 12], 1, 6, 1);
    taper(g, spec.line, [x - 14, y + 15], [x, y + 20], [x + 14, y + 15], 0.5, 3, 0.5);
    return;
  }
  const bend = kind === 'frown' ? -11 : kind === 'soft' ? 6 : 2.5;
  const half = kind === 'frown' ? 24 : 19;
  taper(g, spec.line, [x - half, y - bend * 0.3], [x, y + bend], [x + half, y - bend * 0.3], 1, kind === 'frown' ? 7 : 5.5, 1);
  // The lower lip's small shade.
  taper(g, 'rgba(150,60,60,0.35)', [x - 9, y + 13], [x, y + 16], [x + 9, y + 13], 0.5, 3.5, 0.5);
}

/** The bangs' soft shade on the forehead. */
function fringe(g: CanvasRenderingContext2D, spec: FaceSpec): void {
  g.save();
  g.shadowColor = spec.fringeShade;
  g.shadowBlur = 5;
  fill(g, spec.fringeShade, () => {
    g.moveTo(px(-0.46), py(0.72));
    let last: Point = [-0.46, 0.5];
    for (const [x, h] of spec.fringe) {
      g.quadraticCurveTo(px((last[0] + x) / 2), py(Math.max(last[1], h) + 0.055), px(x), py(h));
      last = [x, h];
    }
    g.quadraticCurveTo(px(0.42), py(0.56), px(0.46), py(0.5));
    g.lineTo(px(0.46), py(0.72));
  });
  g.restore();
}

function face(g: CanvasRenderingContext2D, spec: FaceSpec, expression: Expression, blink: boolean, look: Look = 0): void {
  if (spec.paint) {
    spec.paint(g, expression, blink, look);
    return;
  }
  const mood = MOODS[expression];
  fringe(g, spec);
  for (const side of [-1, 1]) {
    g.save();
    g.translate(px(side * 0.155), py(0.385));
    g.scale(side, 1);
    g.rotate(-spec.eyeTilt);
    eye(g, spec, blink && mood.eye === 'open' ? 'shut' : mood.eye, mood.open, side, look);
    g.restore();
    // Brows: browIn > 0 pulls the inner end down (anger), < 0 lifts it (worry, ease).
    const inner = px(side * 0.07);
    const outer = px(side * 0.27);
    const y = py(mood.browY);
    taper(g, spec.brow, [inner, y + mood.browIn * SCALE * 0.75], [(inner + outer) / 2, y - 14 + mood.browIn * SCALE * 0.1],
      [outer, y - mood.browIn * SCALE * 0.2 + 2], 8, 10, 1);
    fill(g, 'rgba(232,108,100,0.2)', () => g.ellipse(px(side * 0.25), py(0.235), 30, 13, 0, 0, Math.PI * 2));
    if (spec.freckles) {
      for (const [dx, dy] of [[-0.05, 0], [-0.015, -0.022], [0.012, 0.006], [0.042, -0.014], [-0.03, 0.02]]) {
        fill(g, 'rgba(160,82,52,0.75)', () => g.arc(px(side * 0.2 + dx), py(0.265 + dy), 3.4, 0, Math.PI * 2));
      }
    }
  }
  taper(g, spec.line, [px(0.012), py(0.239)], [px(0.004), py(0.228)], [px(-0.01), py(0.228)], 0.5, 3.6, 1);
  const wide = spec.mouthWide ?? 1;
  g.save();
  g.translate(CELL / 2, 0);
  g.scale(wide, 1);
  g.translate(-CELL / 2, 0);
  mouth(g, spec, mood.mouth);
  g.restore();
  spec.over?.(g, expression);
}

/** How a face is put off its symmetry. Sides are -1 for the picture's left and 1 for its right; heights in head heights. */
export interface Uneven {
  /** How far each brow is moved up from where both sit, left and right. */
  brows: readonly [number, number];
  /** The narrower eye, and how far down over it the lid comes, in eye heights. */
  eye: -1 | 1;
  lid: number;
  /** The mouth's left corner, middle and right corner from where it sits, in drawing units (down is positive). */
  calm: readonly [number, number, number];
  fierce: readonly [number, number, number];
}

/**
 * Drawn over the common calm and fierce face, which are level: one brow lifted or lowered, a lid lower over one eye and
 * a mouth that is not straight. What it wipes of the common features gets the bangs' shade back.
 */
export function uneven(g: CanvasRenderingContext2D, face: Omit<FaceSpec, 'over'>, expression: Expression, u: Uneven): void {
  if (expression !== 'calm' && expression !== 'fierce') return;
  const fierce = expression === 'fierce';
  // As the common face has them.
  const browIn = fierce ? 0.06 : 0;
  const browY = py(fierce ? 0.56 : 0.58);
  const scale = CELL / 0.8;
  const w = 0.14 * scale;
  const h = w * face.eyeAspect * (fierce ? 0.8 : 1);
  /** The bangs' shade, put under what has just been wiped. */
  const reshade = (shape: (colour: string) => void): void => {
    g.save();
    g.beginPath();
    g.moveTo(px(-0.46), py(0.72));
    for (const [x, at] of face.fringe) g.lineTo(px(x), py(at));
    g.lineTo(px(0.46), py(0.5));
    g.lineTo(px(0.46), py(0.72));
    g.clip();
    g.globalCompositeOperation = 'destination-over';
    shape(face.fringeShade);
    g.restore();
  };
  for (const side of [-1, 1] as const) {
    const inner = px(side * 0.07);
    const outer = px(side * 0.27);
    const from: Point = [inner, browY + browIn * scale * 0.75];
    const via: Point = [(inner + outer) / 2, browY - 14 + browIn * scale * 0.1];
    const to: Point = [outer, browY - browIn * scale * 0.2 + 2];
    const old = (colour: string): void => taper(g, colour, from, via, to, 13, 15, 5);
    g.globalCompositeOperation = 'destination-out';
    old('#000');
    g.globalCompositeOperation = 'source-over';
    reshade(old);
    const up = u.brows[side < 0 ? 0 : 1] * scale;
    // A lifted brow arches, a lowered one flattens.
    taper(g, face.brow, [from[0], from[1] - up * 0.5], [via[0], via[1] - up * 1.3], [to[0], to[1] - up], 8, 10, 1);
  }
  g.save();
  g.translate(px(u.eye * 0.155), py(0.385));
  g.scale(u.eye, 1);
  g.rotate(-face.eyeTilt);
  const lid = -h * (0.62 - u.lid);
  const cut = (colour: string): void => fill(g, colour, () => {
    g.moveTo(-w * 0.62, lid + h * 0.3);
    g.quadraticCurveTo(w * 0.05, lid - h * 0.22, w * 0.86, lid);
    g.lineTo(w * 0.86, -h * 1.1);
    g.lineTo(-w * 0.62, -h * 1.1);
  });
  g.globalCompositeOperation = 'destination-out';
  cut('#000');
  // Only where the eye still is, so that a shut one gets no second line.
  g.globalCompositeOperation = 'source-atop';
  taper(g, face.lash, [-w * 0.58, lid + h * 0.34], [w * 0.05, lid - h * 0.06], [w * 0.72, lid + h * 0.08], 6, 17, 6);
  g.restore();

  const x = CELL / 2;
  const y = py(0.165);
  g.globalCompositeOperation = 'destination-out';
  fill(g, '#000', () => g.ellipse(x, y + 4, 42, 22, 0, 0, Math.PI * 2));
  g.globalCompositeOperation = 'source-over';
  const [a, b, c] = fierce ? u.fierce : u.calm;
  const half = fierce ? 25 : 22;
  taper(g, face.line, [x - half, y + a], [x, y + b], [x + half, y + c], 1, fierce ? 7 : 6, fierce ? 1 : 2.5);
  taper(g, 'rgba(150,60,60,0.35)', [x - 9, y + 13], [x + 1, y + 16], [x + 11, y + 11], 0.5, 3.5, 0.5);
}

/**
 * Cell index is expression * 2, plus 1 for its blink frame. After those come the glances of the first two expressions;
 * with the eyes shut, or in any other, there is none.
 */
export function faceCellOf(expression: number, blink: boolean, look: Look): number {
  if (blink || look === 0 || expression > 1) return expression * 2 + (blink ? 1 : 0);
  return GLANCES + expression * 2 + (look > 0 ? 1 : 0);
}

export function drawFaceAtlas(spec: FaceSpec): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_CELL * ATLAS_COLUMNS;
  canvas.height = ATLAS_CELL * ATLAS_ROWS;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is unavailable');
  const draw = (expression: number, blink: boolean, look: Look): void => {
    const cell = faceCellOf(expression, blink, look);
    g.save();
    g.translate((cell % ATLAS_COLUMNS) * ATLAS_CELL, Math.floor(cell / ATLAS_COLUMNS) * ATLAS_CELL);
    g.scale(ATLAS_CELL / CELL, ATLAS_CELL / CELL);
    face(g, spec, EXPRESSIONS[expression]!, blink, look);
    g.restore();
  };
  for (let e = 0; e < EXPRESSIONS.length; e++) {
    draw(e, false, 0);
    draw(e, true, 0);
  }
  for (let e = 0; e < 2; e++) {
    draw(e, false, -1);
    draw(e, false, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
