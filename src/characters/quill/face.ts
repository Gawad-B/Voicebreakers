import type { Expression } from '../../core/contracts';
import { CELL, GLANCE, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look } from '../faceTexture';

const LINE = '#4a1d16';
const LASH = '#141532';
const BROW = '#1d2752';
const LID = 'rgba(120,52,32,0.55)';
const DARK = '#24403c';
const IRIS = '#6c9883';
const LIGHT = '#c3dfbc';
const TEETH = '#fbf3e6';
const INSIDE = '#6d2430';
const TONGUE = '#d8666a';

type Eye = 'open' | 'shut' | 'glad' | 'squeeze';
type Mouth = 'sly' | 'bite' | 'shout' | 'grit' | 'grin' | 'rest';
interface Mood { eye: Eye; open: number; inner: number; left: number; outer: number; mouth: Mouth }

/** Brow ends as head heights above the chin; `left` raises the brow on the viewer's left, which is what looks amused. */
const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 0.92, inner: 0.525, outer: 0.522, left: 0.018, mouth: 'sly' },
  fierce: { eye: 'open', open: 0.8, inner: 0.475, outer: 0.555, left: 0.004, mouth: 'bite' },
  shout: { eye: 'open', open: 1.04, inner: 0.488, outer: 0.578, left: 0.006, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, inner: 0.565, outer: 0.49, left: 0, mouth: 'grit' },
  smile: { eye: 'glad', open: 1, inner: 0.545, outer: 0.542, left: 0.01, mouth: 'grin' },
  closed: { eye: 'shut', open: 1, inner: 0.525, outer: 0.515, left: 0, mouth: 'rest' },
};

/** One eye around the origin, the outer corner toward +x: a long almond under a lazy, nearly level lid. */
function eye(g: CanvasRenderingContext2D, kind: Eye, open: number, mirror: number, look: Look): void {
  const w = 72;
  const h = 52 * open;
  if (kind === 'squeeze') {
    taper(g, LASH, [w * 0.52, -h * 0.4], [0, -h * 0.08], [-w * 0.4, h * 0.04], 3, 12, 6);
    taper(g, LASH, [-w * 0.4, h * 0.03], [0, h * 0.08], [w * 0.5, h * 0.3], 6, 10, 2);
    return;
  }
  if (kind !== 'open') {
    const bend = kind === 'glad' ? -1 : 0.62;
    taper(g, LASH, [-w * 0.5, 4], [0, bend * h * 0.52], [w * 0.55, -2], 4, 12.5, 6);
    taper(g, LASH, [w * 0.42, bend * h * 0.08], [w * 0.6, -4], [w * 0.74, -13], 7, 4, 0.5);
    if (kind === 'glad') taper(g, LID, [-w * 0.32, -h * 0.5], [0, -h * 0.66], [w * 0.38, -h * 0.5], 0.5, 3, 0.5);
    return;
  }
  const outline = (): void => {
    g.moveTo(-w * 0.5, h * 0.1);
    g.bezierCurveTo(-w * 0.34, -h * 0.5, w * 0.16, -h * 0.55, w * 0.55, -h * 0.34);
    g.bezierCurveTo(w * 0.44, h * 0.24, w * 0.18, h * 0.5, -w * 0.08, h * 0.48);
    g.bezierCurveTo(-w * 0.3, h * 0.46, -w * 0.46, h * 0.32, -w * 0.5, h * 0.1);
  };
  const white = g.createLinearGradient(0, -h * 0.5, 0, h * 0.4);
  white.addColorStop(0, '#c4bcd6');
  white.addColorStop(0.55, '#fffaf2');
  fill(g, white, outline);
  const glance = look * mirror * w * GLANCE;
  clipped(g, outline, () => {
    g.translate(glance, 0);
    const rx = 21.5;
    const ry = Math.max(22, h * 0.5);
    const y = 1;
    const disc = (): void => g.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
    const iris = g.createLinearGradient(0, y - ry, 0, y + ry);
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
    taper(g, LIGHT, [-rx * 0.62, y + ry * 0.5], [0, y + ry * 0.95], [rx * 0.62, y + ry * 0.5], 1, 5, 1);
    fill(g, '#111a24', () => g.ellipse(0, y - 1, 8, 10.5, 0, 0, Math.PI * 2));
    g.translate(-glance, 0);
    fill(g, 'rgba(40,16,40,0.3)', () => g.rect(-w, -h, w * 2, h * 0.72));
    g.translate(glance, 0);
    fill(g, '#ffffff', () => g.ellipse(-mirror * 9, -h * 0.1, 7.5, 8.5, -0.4, 0, Math.PI * 2));
    fill(g, 'rgba(255,255,255,0.92)', () => g.arc(mirror * 9, h * 0.24, 3.2, 0, Math.PI * 2));
  });
  // The lid: one long stroke, thick at the outer end, with two short flicks.
  fill(g, LASH, () => {
    g.moveTo(-w * 0.54, h * 0.13);
    g.bezierCurveTo(-w * 0.4, -h * 0.58, w * 0.14, -h * 0.68, w * 0.58, -h * 0.44);
    g.quadraticCurveTo(w * 0.68, -h * 0.5, w * 0.76, -h * 0.64);
    g.quadraticCurveTo(w * 0.74, -h * 0.42, w * 0.66, -h * 0.34);
    g.quadraticCurveTo(w * 0.76, -h * 0.34, w * 0.82, -h * 0.4);
    g.quadraticCurveTo(w * 0.7, -h * 0.18, w * 0.52, -h * 0.22);
    g.bezierCurveTo(w * 0.14, -h * 0.46, -w * 0.28, -h * 0.38, -w * 0.5, h * 0.13);
  });
  taper(g, LASH, [w * 0.52, -h * 0.2], [w * 0.36, h * 0.38], [w * 0.02, h * 0.49], 4, 2.4, 0.4);
  taper(g, LID, [-w * 0.24, -h * 0.66], [w * 0.12, -h * 0.8], [w * 0.46, -h * 0.64], 0.4, 3, 0.6);
  taper(g, LID, [-w * 0.18, h * 0.66], [w * 0.04, h * 0.7], [w * 0.28, h * 0.62], 0.3, 2.4, 0.3);
}

/** A mouth that opens, its teeth along the top and the tongue low. */
function open(g: CanvasRenderingContext2D, shape: () => void, y: number, teeth: number, low: number): void {
  const x = CELL / 2;
  fill(g, INSIDE, shape);
  clipped(g, shape, () => {
    fill(g, TEETH, () => g.ellipse(x, y - teeth, 60, 14, 0, 0, Math.PI * 2));
    fill(g, TONGUE, () => g.ellipse(x + 4, y + low, 24, 13, 0, 0, Math.PI * 2));
  });
}

/** The wide mouth: nearly half again as wide as the other fighters'. */
function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  const x = CELL / 2;
  const y = py(0.158);
  if (kind === 'shout') {
    open(g, () => {
      g.moveTo(x - 44, y - 10);
      g.quadraticCurveTo(x, y - 26, x + 44, y - 12);
      g.quadraticCurveTo(x + 34, y + 44, x + 2, y + 46);
      g.quadraticCurveTo(x - 34, y + 44, x - 44, y - 10);
    }, y, 16, 38);
    taper(g, LINE, [x - 47, y - 10], [x, y - 29], [x + 47, y - 12], 2, 6, 2);
    taper(g, LINE, [x - 44, y - 9], [x - 34, y + 47], [x + 2, y + 47], 2, 4.5, 3);
    taper(g, LINE, [x + 44, y - 11], [x + 34, y + 47], [x + 2, y + 47], 2, 4.5, 3);
    return;
  }
  if (kind === 'grit') {
    // Teeth set hard, the corners pulled down and to one side.
    const jaws = (): void => {
      g.moveTo(x - 37, y + 9);
      g.quadraticCurveTo(x - 22, y - 9, x, y - 7);
      g.quadraticCurveTo(x + 24, y - 10, x + 36, y + 3);
      g.quadraticCurveTo(x + 18, y + 10, x + 2, y + 8);
      g.quadraticCurveTo(x - 20, y + 9, x - 37, y + 9);
    };
    fill(g, TEETH, jaws);
    taper(g, LINE, [x - 40, y + 11], [x - 24, y - 12], [x, y - 8], 2, 5.5, 4);
    taper(g, LINE, [x, y - 8], [x + 24, y - 11], [x + 39, y + 5], 4, 5.5, 2);
    taper(g, LINE, [x - 39, y + 10], [x, y + 8], [x + 39, y + 4], 2, 4.5, 2);
    taper(g, LINE, [x - 28, y + 2], [x - 8, y - 3], [x + 1, y + 1], 0.5, 2.4, 1.5);
    taper(g, LINE, [x + 1, y + 1], [x + 12, y - 3], [x + 28, y], 1.5, 2.4, 0.5);
    return;
  }
  if (kind === 'bite') {
    const lift = 9;
    const wide = 47;
    g.save();
    g.translate(x, y);
    g.rotate(-0.08);
    g.translate(-x, -y);
    fill(g, TEETH, () => {
      g.moveTo(x - wide, y - lift);
      g.quadraticCurveTo(x, y - 4, x + wide, y - lift - 3);
      g.quadraticCurveTo(x + wide * 0.5, y + 19, x, y + 19);
      g.quadraticCurveTo(x - wide * 0.5, y + 19, x - wide, y - lift);
    });
    taper(g, LINE, [x - wide - 3, y - lift - 1], [x, y - 7], [x + wide + 3, y - lift - 5], 2, 6, 2);
    taper(g, LINE, [x - wide, y - lift], [x, y + 36], [x + wide, y - lift - 3], 2, 5, 2);
    taper(g, LINE, [x - wide * 0.82, y + 4 - lift * 0.3], [x, y + 9], [x + wide * 0.82, y + 2 - lift * 0.3], 0.5, 2.4, 0.5);
    fill(g, TEETH, () => { g.moveTo(x + 18, y - 2); g.lineTo(x + 29, y - 3); g.lineTo(x + 23, y + 10); });
    g.restore();
    return;
  }
  if (kind === 'grin') {
    open(g, () => {
      g.moveTo(x - 50, y - 13);
      g.quadraticCurveTo(x, y - 2, x + 50, y - 16);
      g.quadraticCurveTo(x + 30, y + 30, x + 2, y + 31);
      g.quadraticCurveTo(x - 30, y + 30, x - 50, y - 13);
    }, y, 9, 29);
    taper(g, LINE, [x - 56, y - 17], [x, y + 4], [x + 56, y - 20], 1.5, 6, 1.5);
    taper(g, LINE, [x - 48, y - 11], [x - 24, y + 33], [x + 2, y + 32], 1.5, 4, 3);
    taper(g, LINE, [x + 48, y - 14], [x + 28, y + 33], [x + 2, y + 32], 1.5, 4, 3);
    return;
  }
  if (kind === 'sly') {
    // Closed and crooked: one corner climbs higher than the other.
    taper(g, LINE, [x - 40, y - 4], [x - 4, y + 17], [x + 43, y - 13], 1.5, 6.5, 2.5);
    taper(g, LINE, [x + 40, y - 17], [x + 47, y - 13], [x + 48, y - 5], 1, 3.4, 0.5);
  } else {
    taper(g, LINE, [x - 30, y - 1], [x, y + 9], [x + 30, y - 3], 1.5, 5.5, 1.5);
  }
  taper(g, 'rgba(165,66,58,0.45)', [x - 13, y + 17], [x, y + 21], [x + 13, y + 16], 0.5, 5, 0.5);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look = 0): void {
  const mood = MOODS[expression];
  // The shade of the hair that falls across the forehead toward their left.
  fill(g, 'rgba(110,44,50,0.3)', () => {
    g.moveTo(px(-0.2), py(0.74));
    g.quadraticCurveTo(px(0.04), py(0.65), px(0.16), py(0.56));
    g.quadraticCurveTo(px(0.27), py(0.49), px(0.31), py(0.37));
    g.lineTo(px(0.46), py(0.3));
    g.lineTo(px(0.46), py(0.74));
  });
  for (const side of [-1, 1]) {
    g.save();
    // Set a little apart, the outer corners tipped up.
    g.translate(px(side * 0.172), py(0.382));
    g.scale(side, 1);
    g.rotate(-0.07);
    // Watchful, never quite level: the eye under the lower brow is the narrower.
    const narrow = side > 0 && (expression === 'calm' || expression === 'fierce') ? 0.82 : 1;
    eye(g, blink && mood.eye === 'open' ? 'shut' : mood.eye, mood.open * narrow, side, look);
    g.restore();
    // High thin brows, well clear of the lids.
    const lift = side < 0 ? mood.left : 0;
    const inner = px(side * 0.082);
    const outer = px(side * 0.285);
    const from = py(mood.inner + lift);
    const to = py(mood.outer + lift);
    taper(g, BROW, [inner, from], [(inner + outer) / 2 + side * 6, (from + to) / 2 - 17], [outer, to + 5], 6.5, 9, 0.8);
    // A dot of paper-white paint under each eye.
    fill(g, 'rgba(110,50,30,0.35)', () => g.arc(px(side * 0.176) + 1, py(0.272) + 1.5, 9, 0, Math.PI * 2));
    fill(g, '#fbf8ee', () => g.arc(px(side * 0.176), py(0.272), 8.5, 0, Math.PI * 2));
    fill(g, 'rgba(226,96,82,0.2)', () => g.ellipse(px(side * 0.235), py(0.232), 24, 11, 0, 0, Math.PI * 2));
  }
  // The nose: a shade down one side of its tip and a short line under it, which warm light does not wash out.
  fill(g, 'rgba(150,66,40,0.5)', () => {
    g.moveTo(px(0.006), py(0.33));
    g.quadraticCurveTo(px(0.03), py(0.27), px(0.036), py(0.246));
    g.quadraticCurveTo(px(0.022), py(0.236), px(0.004), py(0.243));
    g.quadraticCurveTo(px(0.02), py(0.26), px(0.006), py(0.33));
  });
  taper(g, LINE, [px(0.022), py(0.236)], [px(0), py(0.224)], [px(-0.022), py(0.236)], 1, 4.6, 1);
  // A dimple at the higher corner of the grin.
  if (mood.mouth === 'sly' || mood.mouth === 'grin') taper(g, LID, [px(0.118), py(0.2)], [px(0.132), py(0.182)], [px(0.124), py(0.162)], 0.5, 3.6, 0.5);
  mouth(g, mood.mouth);
}

export const QUILL_FACE: FaceSpec = {
  irisDark: DARK, iris: IRIS, irisLight: LIGHT, lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.66, eyeTilt: 0.07, freckles: false, fringe: [], fringeShade: 'rgba(0,0,0,0)', paint,
};
