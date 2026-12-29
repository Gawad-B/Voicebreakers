import type { Expression } from '../../core/contracts';
import { CELL, GLANCE, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look } from '../faceTexture';

const LINE = '#3a160f';
const CREASE = 'rgba(48,16,8,0.62)';
const SOFT = 'rgba(52,18,10,0.36)';
const LID = '#7a4529';
const BROW = '#e4dfd6';
const BROW_SHADE = '#a59d96';
const TEETH = '#f6ecdc';

type Eye = 'sleepy' | 'keen' | 'shut' | 'glad' | 'squeeze';
type Mouth = 'warm' | 'firm' | 'roar' | 'grit' | 'grin' | 'rest';
interface Mood {
  eye: Eye; open: number; inner: number; outer: number; mouth: Mouth;
  /** Off its symmetry, the picture's left first: brows moved up (head heights), eyes opened by a share, its right mouth corner dropped. */
  lop?: { brows: readonly [number, number]; lids: readonly [number, number]; mouth: number };
}

/** Brow ends as head heights above the chin. */
const MOODS: Record<Expression, Mood> = {
  // Tired: one brow hangs, the other is up to hold that eye open, and the mouth sags on one side.
  calm: { eye: 'sleepy', open: 0.72, inner: 0.515, outer: 0.488, mouth: 'warm', lop: { brows: [-0.018, 0.022], lids: [0.7, 1], mouth: 9 } },
  fierce: { eye: 'keen', open: 0.78, inner: 0.455, outer: 0.535, mouth: 'firm', lop: { brows: [-0.012, 0.024], lids: [0.72, 1.05], mouth: 10 } },
  shout: { eye: 'keen', open: 1, inner: 0.475, outer: 0.555, mouth: 'roar' },
  hurt: { eye: 'squeeze', open: 1, inner: 0.555, outer: 0.47, mouth: 'grit' },
  smile: { eye: 'glad', open: 1, inner: 0.545, outer: 0.525, mouth: 'grin' },
  closed: { eye: 'shut', open: 1, inner: 0.525, outer: 0.5, mouth: 'rest' },
};

/** One eye around the origin, the outer corner toward +x. Small under a heavy lid, the corner sloping down. */
function eye(g: CanvasRenderingContext2D, kind: Eye, open: number, mirror: number, look: Look): void {
  const w = 66;
  const h = 52 * open;
  // The hollow the eye lies in.
  taper(g, SOFT, [-w * 0.52, -19], [0, -37], [w * 0.62, -12], 1, 5, 1);
  if (kind === 'squeeze') {
    taper(g, LINE, [w * 0.55, -12], [0, -4], [-w * 0.42, 2], 3, 10, 5);
    taper(g, LINE, [-w * 0.42, 1], [0, 3], [w * 0.52, 13], 5, 8, 2);
    taper(g, CREASE, [w * 0.55, -2], [w * 0.72, -4], [w * 0.86, -12], 4, 2.5, 0.5);
  } else if (kind === 'shut' || kind === 'glad') {
    const bend = kind === 'glad' ? -15 : 10;
    taper(g, LINE, [-w * 0.48, 1], [0, bend], [w * 0.55, 5], 3, 9.5, 4);
    if (kind === 'shut') taper(g, SOFT, [-w * 0.34, -12], [0, -7], [w * 0.42, -9], 1, 4, 1);
  } else {
    const top = kind === 'keen' ? -h * 0.62 : -h * 0.36;
    const outline = (): void => {
      g.moveTo(-w * 0.45, 1);
      g.bezierCurveTo(-w * 0.28, top, w * 0.18, top, w * 0.5, 4);
      g.bezierCurveTo(w * 0.28, h * 0.62, -w * 0.2, h * 0.6, -w * 0.45, 1);
    };
    fill(g, '#efe4da', outline);
    const glance = look * mirror * w * GLANCE;
    clipped(g, outline, () => {
      g.translate(glance, 0);
      const r = 18;
      fill(g, '#3a1c10', () => g.arc(0, 2, r, 0, Math.PI * 2));
      fill(g, '#8a4c1e', () => g.arc(0, 4, r * 0.76, 0, Math.PI * 2));
      fill(g, '#180a06', () => g.arc(0, 3, r * 0.45, 0, Math.PI * 2));
      g.translate(-glance, 0);
      fill(g, 'rgba(60,20,20,0.3)', () => g.rect(-w, top - 4, w * 2, h * 0.3));
      g.translate(glance, 0);
      fill(g, '#ffffff', () => g.ellipse(-mirror * 6, -2, 4.4, 4.8, 0, 0, Math.PI * 2));
      fill(g, 'rgba(255,240,220,0.85)', () => g.arc(mirror * 6, 8, 2.2, 0, Math.PI * 2));
    });
    // The heavy upper lid: a band of skin over the eye with a dark edge.
    taper(g, LID, [-w * 0.46, -2], [0, top * 1.22 - 6], [w * 0.52, 0], 2, 11, 3);
    taper(g, LINE, [-w * 0.48, 2], [0, top * 0.86], [w * 0.56, 6], 3, 8.5, 4.5);
    taper(g, CREASE, [-w * 0.4, -10], [0, top * 1.35 - 11], [w * 0.55, -6], 0.5, 3.4, 1);
    taper(g, SOFT, [-w * 0.3, h * 0.44], [0, h * 0.62], [w * 0.38, h * 0.42], 0.5, 3, 0.5);
  }
  // The bag under it and the crow's feet of a man who has laughed a lot.
  taper(g, CREASE, [-w * 0.3, 22], [w * 0.05, 31], [w * 0.46, 20], 0.5, 3.4, 0.5);
  taper(g, CREASE, [w * 0.66, 2], [w * 0.8, -1], [w * 0.96, -9], 3.4, 2, 0.4);
  taper(g, CREASE, [w * 0.68, 11], [w * 0.82, 14], [w * 0.95, 21], 3.4, 2, 0.4);
}

/** A thick bushy grey brow of a few overlapping tufts. */
function brow(g: CanvasRenderingContext2D, side: number, mood: Mood): void {
  const up = mood.lop?.brows[side < 0 ? 0 : 1] ?? 0;
  const from: [number, number] = [px(side * 0.062), py(mood.inner + up)];
  const to: [number, number] = [px(side * 0.29), py(mood.outer + up)];
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 24];
  taper(g, BROW_SHADE, [from[0], from[1] + 4], [mid[0], mid[1] + 4], [to[0], to[1] + 5], 21, 24, 3);
  taper(g, BROW, from, mid, to, 17, 20, 2);
  for (let i = 0; i < 4; i++) {
    const t = 0.12 + i * 0.2;
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t - 24 * 2 * t * (1 - t);
    taper(g, BROW, [x - side * 8, y + 2], [x + side * 3, y - 13], [x + side * 19, y - 13 + i * 3], 9, 5, 0.5);
  }
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth, drop = 0): void {
  const x = CELL / 2;
  const y = py(0.158);
  const inside = '#5c1f24';
  const lip = 'rgba(150,66,58,0.9)';
  if (kind === 'roar') {
    const shape = (): void => {
      g.moveTo(x - 46, y - 14);
      g.quadraticCurveTo(x, y - 26, x + 46, y - 14);
      g.quadraticCurveTo(x + 34, y + 36, x, y + 38);
      g.quadraticCurveTo(x - 34, y + 36, x - 46, y - 14);
    };
    fill(g, inside, shape);
    clipped(g, shape, () => {
      fill(g, TEETH, () => g.rect(x - 50, y - 30, 100, 20));
      fill(g, TEETH, () => g.rect(x - 30, y + 28, 60, 14));
      fill(g, '#b85058', () => g.ellipse(x, y + 29, 24, 12, 0, 0, Math.PI * 2));
    });
    taper(g, LINE, [x - 49, y - 14], [x, y - 28], [x + 49, y - 14], 2, 6, 2);
    taper(g, LINE, [x - 47, y - 13], [x - 34, y + 39], [x, y + 39], 2, 5, 4);
    taper(g, LINE, [x + 47, y - 13], [x + 34, y + 39], [x, y + 39], 2, 5, 4);
    return;
  }
  if (kind === 'grit') {
    const shape = (): void => {
      g.moveTo(x - 40, y - 2);
      g.quadraticCurveTo(x, y - 16, x + 40, y - 2);
      g.quadraticCurveTo(x, y + 22, x - 40, y - 2);
    };
    fill(g, TEETH, shape);
    taper(g, LINE, [x - 42, y - 2], [x, y - 18], [x + 42, y - 2], 2, 5.5, 2);
    taper(g, LINE, [x - 40, y - 2], [x, y + 26], [x + 40, y - 2], 2, 5, 2);
    taper(g, LINE, [x - 32, y + 1], [x, y + 2], [x + 32, y + 1], 0.5, 2.4, 0.5);
    return;
  }
  if (kind === 'grin') {
    const shape = (): void => {
      g.moveTo(x - 48, y - 12);
      g.quadraticCurveTo(x, y - 2, x + 48, y - 12);
      g.quadraticCurveTo(x, y + 44, x - 48, y - 12);
    };
    fill(g, inside, shape);
    clipped(g, shape, () => fill(g, TEETH, () => g.ellipse(x, y - 8, 52, 14, 0, 0, Math.PI * 2)));
    taper(g, LINE, [x - 54, y - 17], [x, y + 3], [x + 54, y - 17], 1.5, 6, 1.5);
    taper(g, LINE, [x - 42, y - 6], [x, y + 36], [x + 42, y - 6], 1.5, 4, 1.5);
    taper(g, lip, [x - 16, y + 24], [x, y + 30], [x + 16, y + 24], 1, 7, 1);
    return;
  }
  const bend = kind === 'firm' ? -12 : kind === 'warm' ? 9 : 5;
  const half = kind === 'firm' ? 36 : 34;
  taper(g, LINE, [x - half, y - bend * 0.5], [x, y + bend], [x + half, y - bend * 0.5 + drop], 1.5, kind === 'firm' ? 7.5 : 6.5, 1.5);
  taper(g, lip, [x - 20, y + bend * 0.5 + 9], [x, y + bend * 0.5 + 15], [x + 20, y + bend * 0.5 + 9], 1, 10, 1);
  taper(g, SOFT, [x - 14, y + bend * 0.5 + 22], [x, y + bend * 0.5 + 26], [x + 14, y + bend * 0.5 + 22], 0.5, 4, 0.5);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look = 0): void {
  const mood = MOODS[expression];
  // Two forehead lines, deeper when the brows work.
  const worked = expression === 'shout' || expression === 'hurt';
  taper(g, worked ? CREASE : SOFT, [px(-0.17), py(0.625)], [px(0), py(0.652)], [px(0.17), py(0.625)], 0.5, 4, 0.5);
  taper(g, SOFT, [px(-0.12), py(0.675)], [px(0.01), py(0.698)], [px(0.13), py(0.675)], 0.5, 3.4, 0.5);
  if (expression === 'fierce' || expression === 'hurt' || expression === 'shout') {
    for (const s of [-1, 1]) taper(g, CREASE, [px(s * 0.02), py(0.54)], [px(s * 0.035), py(0.49)], [px(s * 0.028), py(0.44)], 0.5, 4.5, 0.5);
  }
  for (const side of [-1, 1]) {
    g.save();
    g.translate(px(side * 0.165), py(0.385));
    g.scale(side, 1);
    const open = mood.open * (mood.lop?.lids[side < 0 ? 0 : 1] ?? 1);
    eye(g, blink && (mood.eye === 'sleepy' || mood.eye === 'keen') ? 'shut' : mood.eye, open, side, look);
    g.restore();
    brow(g, side, mood);
    // Laugh lines from the nose round the mouth, and the round of the cheek above them.
    const wide = mood.mouth === 'grin' || mood.mouth === 'roar' ? 0.03 : 0;
    taper(g, CREASE, [px(side * 0.092), py(0.262)], [px(side * (0.17 + wide)), py(0.21)], [px(side * (0.165 + wide)), py(0.13)], 1, 4.5, 0.5);
    // The nose: broad wings with a shadow under them.
    taper(g, CREASE, [px(side * 0.055), py(0.298)], [px(side * 0.118), py(0.263)], [px(side * 0.075), py(0.228)], 0.5, 5.5, 2);
    taper(g, SOFT, [px(side * 0.025), py(0.4)], [px(side * 0.04), py(0.33)], [px(side * 0.055), py(0.298)], 0.5, 5, 1);
    taper(g, LINE, [px(side * 0.028), py(0.232)], [px(side * 0.055), py(0.224)], [px(side * 0.078), py(0.24)], 1.5, 7, 1.5);
  }
  mouth(g, mood.mouth, mood.lop?.mouth);
}

export const IBO_FACE: FaceSpec = {
  irisDark: '#3a1c10', iris: '#8a4c1e', irisLight: '#c98a3c', lash: LINE, brow: BROW, line: LINE,
  eyeAspect: 0.6, eyeTilt: -0.06, freckles: false, fringe: [], fringeShade: 'rgba(0,0,0,0)', paint,
};
