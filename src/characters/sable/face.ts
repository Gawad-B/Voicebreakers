import type { Expression } from '../../core/contracts';
import { CELL, GLANCE, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look } from '../faceTexture';

const LINE = '#21120e';
const LID = 'rgba(38,21,16,0.6)';
const SOFT = 'rgba(34,20,16,0.34)';
const BROW = '#c3c2d0';
const BROW_DEEP = '#6d6778';
const DARK = '#2e3440';
const IRIS = '#8796a8';
const LIGHT = '#cbd8e4';
const LIP = '#512a2a';
const LIP_LOW = '#80483f';
const SCAR = '#bd998a';

type Eye = 'open' | 'shut' | 'glad' | 'squeeze';
type Mouth = 'rest' | 'firm' | 'shout' | 'grit' | 'dry' | 'soft';
/** `open` is how far the heavy lids are raised, `inner` and `outer` the brow ends in head heights above the chin. */
interface Mood {
  eye: Eye; open: number; inner: number; outer: number; mouth: Mouth;
  /** What the face does not do evenly: how far one brow sits above the other, and how much narrower the other eye is. */
  lift?: number; squint?: number;
  /** The corners of the mouth, pixels down, the picture's left and right. */
  corners?: readonly [number, number];
}

const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 0.78, inner: 0.488, outer: 0.5, mouth: 'rest', lift: 0.022, squint: 0.14, corners: [3, -7] },
  fierce: { eye: 'open', open: 0.74, inner: 0.46, outer: 0.52, mouth: 'firm', lift: 0.026, squint: 0.18, corners: [10, 2] },
  shout: { eye: 'open', open: 1.05, inner: 0.468, outer: 0.532, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, inner: 0.52, outer: 0.462, mouth: 'grit' },
  smile: { eye: 'open', open: 0.6, inner: 0.498, outer: 0.508, mouth: 'dry' },
  closed: { eye: 'shut', open: 1, inner: 0.494, outer: 0.49, mouth: 'soft' },
};

/** One eye around the origin, the outer corner toward +x: long and narrow under a heavy lid. */
function eye(g: CanvasRenderingContext2D, kind: Eye, open: number, mirror: number, look: Look): void {
  const w = 74;
  const h = 40 * open;
  if (kind === 'squeeze') {
    taper(g, LINE, [w * 0.54, -12], [0, -1], [-w * 0.44, 3], 3, 11, 5);
    taper(g, LINE, [-w * 0.44, 2], [0, 5], [w * 0.5, 13], 5, 9, 2);
    taper(g, LID, [-w * 0.34, -17], [w * 0.06, -24], [w * 0.46, -23], 0.5, 4, 0.5);
    return;
  }
  if (kind !== 'open') {
    const bend = kind === 'glad' ? -10 : 11;
    taper(g, LINE, [-w * 0.5, 0], [0, bend], [w * 0.56, -2], 3, 10, 5);
    taper(g, LID, [-w * 0.4, -16], [w * 0.06, -20], [w * 0.5, -15], 0.5, 4, 0.5);
    return;
  }
  const top = -h * 0.42;
  const outline = (): void => {
    g.moveTo(-w * 0.5, 4);
    g.bezierCurveTo(-w * 0.3, top, w * 0.2, top - 3, w * 0.53, -7);
    g.bezierCurveTo(w * 0.3, h * 0.46, -w * 0.22, h * 0.56, -w * 0.5, 4);
  };
  fill(g, '#ded5d2', outline);
  const glance = look * mirror * w * GLANCE;
  clipped(g, outline, () => {
    // High under the lid: they look up from under their brows.
    g.translate(glance, -3);
    const r = 18;
    fill(g, DARK, () => g.arc(0, -1, r, 0, Math.PI * 2));
    fill(g, IRIS, () => g.arc(0, 0, r * 0.82, 0, Math.PI * 2));
    fill(g, LIGHT, () => g.ellipse(0, 8, r * 0.55, r * 0.3, 0, 0, Math.PI * 2));
    fill(g, '#171b24', () => g.arc(0, -1, r * 0.4, 0, Math.PI * 2));
    g.translate(-glance, 3);
    fill(g, 'rgba(30,8,20,0.36)', () => g.rect(-w, top - 6, w * 2, h * 0.34 + 4));
    g.translate(glance, -3);
    fill(g, '#ffffff', () => g.ellipse(-mirror * 6, -3, 4.6, 4.8, 0, 0, Math.PI * 2));
  });
  // The heavy upper lid: its edge, the fold of skin over it, and the lashes past the corner.
  taper(g, LINE, [-w * 0.53, 5], [-w * 0.06, top - 9], [w * 0.55, -7], 4, 12, 9);
  taper(g, LINE, [w * 0.52, -7], [w * 0.62, -6], [w * 0.72, -11], 7, 4, 1);
  taper(g, LID, [-w * 0.46, top - 6], [0, top - 21], [w * 0.55, top - 8], 0.5, 5, 1);
  taper(g, LINE, [w * 0.46, h * 0.1], [w * 0.14, h * 0.46], [-w * 0.2, h * 0.42], 3.2, 2, 0.4);
  taper(g, SOFT, [-w * 0.34, 24], [w * 0.06, 30], [w * 0.44, 18], 0.5, 3, 0.5);
}

/** Long, narrow brows, silver like the braids, with a dark underside so they show on the skin. */
function brow(g: CanvasRenderingContext2D, side: number, mood: Mood): void {
  const lift = side > 0 ? mood.lift ?? 0 : 0;
  const from: [number, number] = [px(side * 0.055), py(mood.inner + lift * 0.4)];
  const to: [number, number] = [px(side * 0.262), py(mood.outer - 0.008 + lift)];
  const mid: [number, number] = [px(side * 0.175), py((mood.inner + mood.outer) / 2 + 0.028 + lift * 1.3)];
  taper(g, BROW_DEEP, [from[0], from[1] + 3], [mid[0], mid[1] + 3], [to[0], to[1] + 2], 10, 11, 1);
  taper(g, BROW, from, mid, to, 9, 8.5, 1);
}

/** A full mouth: the upper lip's two peaks, the line, and a deep lower lip with light on it. */
function lips(g: CanvasRenderingContext2D, x: number, y: number, left: number, right: number, dip: number): void {
  fill(g, LIP, () => {
    g.moveTo(x - 40, y + left);
    g.quadraticCurveTo(x - 22, y - 12, x - 9, y - 13);
    g.quadraticCurveTo(x, y - 8, x + 9, y - 13);
    g.quadraticCurveTo(x + 22, y - 12, x + 40, y + right);
    g.quadraticCurveTo(x, y + dip + 3, x - 40, y + left);
  });
  fill(g, LIP_LOW, () => {
    g.moveTo(x - 34, y + left + 2);
    g.quadraticCurveTo(x, y + dip + 3, x + 34, y + right + 2);
    g.quadraticCurveTo(x + 18, y + 20, x, y + 21);
    g.quadraticCurveTo(x - 18, y + 20, x - 34, y + left + 2);
  });
  taper(g, 'rgba(232,160,140,0.6)', [x - 13, y + 12], [x, y + 15], [x + 13, y + 12], 0.5, 6, 0.5);
  taper(g, LINE, [x - 42, y + left], [x, y + dip + 3], [x + 42, y + right], 2, 5, 2);
  taper(g, SOFT, [x - 19, y + 29], [x, y + 25], [x + 19, y + 29], 0.5, 5, 0.5);
}

function mouth(g: CanvasRenderingContext2D, kind: Mouth, corners?: readonly [number, number]): void {
  const x = CELL / 2;
  const y = py(0.152);
  if (kind === 'shout') {
    const shape = (): void => {
      g.moveTo(x - 34, y - 8);
      g.quadraticCurveTo(x, y - 18, x + 34, y - 8);
      g.quadraticCurveTo(x + 28, y + 32, x, y + 34);
      g.quadraticCurveTo(x - 28, y + 32, x - 34, y - 8);
    };
    g.lineWidth = 11;
    g.strokeStyle = LIP_LOW;
    g.beginPath();
    shape();
    g.stroke();
    fill(g, '#3d1015', shape);
    clipped(g, shape, () => {
      fill(g, '#f2e6dc', () => g.rect(x - 40, y - 24, 80, 16));
      fill(g, '#a9484c', () => g.ellipse(x, y + 31, 22, 13, 0, 0, Math.PI * 2));
    });
    return;
  }
  if (kind === 'grit') {
    const shape = (): void => {
      g.moveTo(x - 36, y + 5);
      g.quadraticCurveTo(x - 20, y - 11, x, y - 8);
      g.quadraticCurveTo(x + 24, y - 11, x + 37, y + 2);
      g.quadraticCurveTo(x, y + 15, x - 36, y + 5);
    };
    g.lineWidth = 10;
    g.strokeStyle = LIP;
    g.beginPath();
    shape();
    g.stroke();
    fill(g, '#f2e6dc', shape);
    taper(g, LINE, [x - 29, y + 2], [x, y + 3], [x + 29, y], 0.5, 2.2, 0.5);
    return;
  }
  // Closed leaves the corners level; calm and fierce are a little crooked; the dry smile lifts only one.
  if (kind === 'dry') {
    lips(g, x, y, 1, -11, 4);
    taper(g, LID, [x + 42, y - 19], [x + 49, y - 12], [x + 46, y - 3], 0.5, 3.4, 0.5);
    return;
  }
  const [left, right] = corners ?? [0, 0];
  lips(g, x, y, left, right, kind === 'firm' ? -5 : kind === 'soft' ? 4 : 1);
}

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look = 0): void {
  const mood = MOODS[expression];
  if (expression === 'fierce' || expression === 'shout' || expression === 'hurt') {
    for (const s of [-1, 1]) taper(g, LID, [px(s * 0.016), py(0.53)], [px(s * 0.03), py(0.49)], [px(s * 0.022), py(0.452)], 0.5, 4, 0.5);
  }
  for (const side of [-1, 1]) {
    // High cheekbones: only the fine shade under each.
    taper(g, 'rgba(34,20,16,0.2)', [px(side * 0.31), py(0.318)], [px(side * 0.27), py(0.258)], [px(side * 0.19), py(0.232)], 0.5, 7, 0.5);
    g.save();
    g.translate(px(side * 0.15), py(0.397));
    g.scale(side, 1);
    g.rotate(-0.05);
    eye(g, blink && mood.eye === 'open' ? 'shut' : mood.eye, mood.open * (side < 0 ? 1 - (mood.squint ?? 0) : 1), side, look);
    g.restore();
    brow(g, side, mood);
  }
  // The nose: shade down one side and a short line under its tip.
  taper(g, SOFT, [px(0.016), py(0.43)], [px(0.044), py(0.34)], [px(0.03), py(0.3)], 0.5, 9, 4);
  taper(g, SOFT, [px(0.03), py(0.3)], [px(0.04), py(0.265)], [px(0.058), py(0.245)], 4, 9, 1);
  taper(g, LID, [px(-0.03), py(0.222)], [px(0), py(0.211)], [px(0.03), py(0.222)], 1, 5, 1);
  // The old scar, straight over the bridge, not quite evenly.
  taper(g, SCAR, [px(-0.092), py(0.327)], [px(-0.06), py(0.335)], [px(-0.03), py(0.336)], 1, 3.6, 3);
  taper(g, SCAR, [px(0.03), py(0.345)], [px(0.062), py(0.358)], [px(0.096), py(0.359)], 3, 3.6, 1);
  mouth(g, mood.mouth, mood.corners);
}

export const SABLE_FACE: FaceSpec = {
  irisDark: DARK, iris: IRIS, irisLight: LIGHT, lash: LINE, brow: BROW, line: LINE,
  eyeAspect: 0.5, eyeTilt: 0.05, freckles: false, fringe: [], fringeShade: 'rgba(0,0,0,0)', paint,
};
