import type { Expression } from '../../core/contracts';
import { CELL, GLANCE, clipped, fill, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look } from '../faceTexture';

const LINE = '#5a2618';
const LASH = '#2c180e';
const BROW = '#7d5424';
const DARK = '#163f26';
const IRIS = '#3f9a48';
const LIGHT = '#c2ea6a';
const LIP = '#94453a';
const TEETH = '#fffaf0';
const INSIDE = '#63222a';
const TONGUE = '#d8686a';
const SHADE = 'rgba(122,70,30,0.45)';
const FRECKLE = 'rgba(132,66,22,0.72)';

type Eye = 'open' | 'shut' | 'glad' | 'squeeze';
type Mouth = 'cheek' | 'set' | 'shout' | 'grit' | 'grin' | 'rest';
/** Brow ends as head heights above the chin; `cock` raises the brow over their left eye. */
/** `squint` narrows the eye under the brow that stays down. */
interface Mood { eye: Eye; open: number; inner: number; outer: number; cock: number; mouth: Mouth; squint?: number }

const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 0.92, inner: 0.502, outer: 0.516, cock: 0.048, mouth: 'cheek', squint: 0.18 },
  fierce: { eye: 'open', open: 0.8, inner: 0.466, outer: 0.546, cock: 0.024, mouth: 'set', squint: 0.12 },
  shout: { eye: 'open', open: 1.04, inner: 0.482, outer: 0.572, cock: 0.006, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, inner: 0.558, outer: 0.484, cock: 0, mouth: 'grit' },
  smile: { eye: 'glad', open: 1, inner: 0.542, outer: 0.548, cock: 0.02, mouth: 'grin' },
  closed: { eye: 'shut', open: 1, inner: 0.518, outer: 0.516, cock: 0.006, mouth: 'rest' },
};

/** One eye around the origin, the outer corner toward +x: quick and clear, the lid flat and the outer corner sharp. */
function eye(g: CanvasRenderingContext2D, kind: Eye, open: number, mirror: number, look: Look): void {
  const w = 66;
  const h = 52 * open;
  if (kind === 'squeeze') {
    taper(g, LASH, [w * 0.54, -h * 0.34], [0, -h * 0.08], [-w * 0.42, h * 0.02], 3, 12, 6);
    taper(g, LASH, [-w * 0.42, h * 0.01], [0, h * 0.08], [w * 0.5, h * 0.3], 6, 10, 2);
    return;
  }
  if (kind !== 'open') {
    const bend = kind === 'glad' ? -1 : 0.55;
    taper(g, LASH, [-w * 0.5, 5], [0, bend * h * 0.58], [w * 0.56, -3], 3.5, 12.5, 7);
    taper(g, LASH, [w * 0.46, bend * h * 0.06], [w * 0.62, -5], [w * 0.74, -12], 7, 4, 0.5);
    return;
  }
  const outline = (): void => {
    g.moveTo(-w * 0.48, h * 0.04);
    g.bezierCurveTo(-w * 0.36, -h * 0.56, w * 0.24, -h * 0.6, w * 0.58, -h * 0.38);
    g.bezierCurveTo(w * 0.46, h * 0.28, w * 0.2, h * 0.52, -w * 0.06, h * 0.5);
    g.bezierCurveTo(-w * 0.3, h * 0.48, -w * 0.45, h * 0.3, -w * 0.48, h * 0.04);
  };
  const white = g.createLinearGradient(0, -h * 0.55, 0, h * 0.4);
  white.addColorStop(0, '#c6bccb');
  white.addColorStop(0.55, '#fffbf2');
  fill(g, white, outline);
  const glance = look * mirror * w * GLANCE;
  clipped(g, outline, () => {
    g.translate(glance, 0);
    const rx = 20;
    const ry = Math.max(21, h * 0.52);
    const disc = (): void => g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    const iris = g.createLinearGradient(0, -ry, 0, ry);
    iris.addColorStop(0, DARK);
    iris.addColorStop(0.36, DARK);
    iris.addColorStop(0.62, IRIS);
    iris.addColorStop(1, LIGHT);
    fill(g, iris, disc);
    g.lineWidth = 3.6;
    g.strokeStyle = DARK;
    g.beginPath();
    disc();
    g.stroke();
    taper(g, LIGHT, [-rx * 0.62, ry * 0.5], [0, ry * 0.96], [rx * 0.62, ry * 0.5], 1, 5, 1);
    fill(g, '#0c1c10', () => g.ellipse(0, -1, 7.5, 10, 0, 0, Math.PI * 2));
    g.translate(-glance, 0);
    fill(g, 'rgba(48,24,16,0.28)', () => g.rect(-w, -h, w * 2, h * 0.7));
    g.translate(glance, 0);
    fill(g, '#ffffff', () => g.ellipse(-mirror * 8, -h * 0.13, 7.5, 9, -0.4, 0, Math.PI * 2));
    fill(g, 'rgba(255,255,255,0.92)', () => g.arc(mirror * 9, h * 0.22, 3.4, 0, Math.PI * 2));
  });
  fill(g, LASH, () => {
    g.moveTo(-w * 0.52, h * 0.06);
    g.bezierCurveTo(-w * 0.4, -h * 0.64, w * 0.22, -h * 0.72, w * 0.62, -h * 0.46);
    g.lineTo(w * 0.77, -h * 0.55);
    g.quadraticCurveTo(w * 0.68, -h * 0.28, w * 0.52, -h * 0.23);
    g.bezierCurveTo(w * 0.2, -h * 0.47, -w * 0.28, -h * 0.42, -w * 0.48, h * 0.06);
  });
  taper(g, LASH, [w * 0.55, -h * 0.26], [w * 0.4, h * 0.36], [w * 0.04, h * 0.5], 3.6, 2.2, 0.4);
  taper(g, SHADE, [-w * 0.2, -h * 0.72], [w * 0.14, -h * 0.86], [w * 0.48, -h * 0.68], 0.4, 3, 0.6);
}

/** Their brows: straight and thick, with a kink over the middle. */
function brow(g: CanvasRenderingContext2D, side: number, mood: Mood): void {
  const lift = side > 0 ? mood.cock : 0;
  const inner = py(mood.inner + lift * 0.4);
  const outer = py(mood.outer + lift);
  const bend: [number, number] = [px(side * 0.205), outer + (inner - outer) * 0.2 - 11];
  taper(g, BROW, [px(side * 0.08), inner], [px(side * 0.145), (inner + bend[1]) / 2 - 2], bend, 10, 11.5, 9);
  taper(g, BROW, bend, [px(side * 0.255), bend[1] + 1], [px(side * 0.297), outer + 4], 9, 6, 1);
}

/** The upper row of teeth, the chip out of the corner of one front tooth. */
function upperTeeth(g: CanvasRenderingContext2D, top: number, bottom: number): void {
  const x = CELL / 2;
  fill(g, TEETH, () => {
    g.moveTo(x - 62, top);
    g.lineTo(x + 62, top);
    g.lineTo(x + 62, bottom - 3);
    g.lineTo(x + 13, bottom);
    g.lineTo(x + 8, bottom - 7);
    g.lineTo(x + 2, bottom);
    g.lineTo(x - 62, bottom - 2);
  });
  taper(g, 'rgba(130,90,70,0.6)', [x + 0.5, top], [x + 0.5, (top + bottom) / 2], [x + 0.5, bottom], 1.6, 1.6, 1.6);
}

/** The mouth: their left corner always rides higher than the right. */
function mouth(g: CanvasRenderingContext2D, kind: Mouth): void {
  const x = CELL / 2;
  const y = py(0.163);
  const open = (shape: () => void, teeth: number, tongue: number): void => {
    fill(g, INSIDE, shape);
    clipped(g, shape, () => {
      upperTeeth(g, y - 34, y + teeth);
      fill(g, TONGUE, () => g.ellipse(x + 3, y + tongue, 22, 12, 0, 0, Math.PI * 2));
    });
  };
  if (kind === 'cheek') {
    const shape = (): void => {
      g.moveTo(x - 30, y + 2);
      g.quadraticCurveTo(x + 4, y + 2, x + 40, y - 17);
      g.quadraticCurveTo(x + 26, y + 15, x + 3, y + 17);
      g.quadraticCurveTo(x - 17, y + 16, x - 30, y + 2);
    };
    open(shape, 10, 24);
    taper(g, LINE, [x - 37, y + 1], [x + 4, y + 3], [x + 44, y - 20], 1.5, 5.5, 2.5);
    taper(g, LIP, [x - 29, y + 3], [x + 2, y + 28], [x + 40, y - 16], 1, 3.6, 1.5);
    taper(g, LINE, [x + 40, y - 24], [x + 48, y - 20], [x + 49, y - 11], 1, 3.6, 0.5);
    return;
  }
  if (kind === 'grin') {
    const shape = (): void => {
      g.moveTo(x - 46, y - 8);
      g.quadraticCurveTo(x, y - 3, x + 50, y - 22);
      g.quadraticCurveTo(x + 32, y + 30, x + 2, y + 32);
      g.quadraticCurveTo(x - 30, y + 29, x - 46, y - 8);
    };
    open(shape, 12, 31);
    taper(g, LINE, [x - 52, y - 12], [x, y - 1], [x + 56, y - 27], 1.5, 6, 1.5);
    taper(g, LIP, [x - 45, y - 7], [x - 26, y + 33], [x + 2, y + 33], 1.5, 5, 3.5);
    taper(g, LIP, [x + 49, y - 21], [x + 32, y + 33], [x + 2, y + 33], 1.5, 5, 3.5);
    return;
  }
  if (kind === 'shout') {
    const shape = (): void => {
      g.moveTo(x - 36, y - 8);
      g.quadraticCurveTo(x + 2, y - 24, x + 40, y - 16);
      g.quadraticCurveTo(x + 32, y + 36, x + 3, y + 40);
      g.quadraticCurveTo(x - 28, y + 38, x - 36, y - 8);
    };
    open(shape, -5, 35);
    taper(g, LINE, [x - 39, y - 8], [x + 2, y - 27], [x + 43, y - 16], 2, 6, 2);
    taper(g, LIP, [x - 36, y - 7], [x - 28, y + 41], [x + 3, y + 41], 2, 5, 3.5);
    taper(g, LIP, [x + 40, y - 15], [x + 33, y + 40], [x + 3, y + 41], 2, 5, 3.5);
    return;
  }
  if (kind === 'set' || kind === 'grit') {
    const jaws = (): void => {
      if (kind === 'set') {
        g.moveTo(x - 40, y - 3);
        g.quadraticCurveTo(x, y - 3, x + 43, y - 18);
        g.quadraticCurveTo(x + 26, y + 17, x + 1, y + 18);
        g.quadraticCurveTo(x - 24, y + 18, x - 40, y - 3);
        return;
      }
      g.moveTo(x - 36, y + 10);
      g.quadraticCurveTo(x - 20, y - 10, x, y - 8);
      g.quadraticCurveTo(x + 22, y - 12, x + 36, y + 2);
      g.quadraticCurveTo(x, y + 13, x - 36, y + 10);
    };
    g.lineWidth = 6;
    g.strokeStyle = LIP;
    g.beginPath();
    jaws();
    g.stroke();
    fill(g, TEETH, jaws);
    clipped(g, jaws, () => {
      upperTeeth(g, y - 34, y + 3);
      taper(g, LINE, [x - 44, y + 3], [x, y + 7], [x + 46, y - 5], 1, 2.8, 1);
    });
    return;
  }
  taper(g, LINE, [x - 27, y + 3], [x + 2, y + 10], [x + 33, y - 9], 1.5, 5.5, 2);
  taper(g, 'rgba(150,66,48,0.45)', [x - 11, y + 17], [x + 2, y + 20], [x + 15, y + 14], 0.5, 4.5, 0.5);
}

/** Freckles in a warm band over the nose and both cheeks: [across, height, size]. */
const FRECKLES: readonly (readonly [number, number, number])[] = [
  [0.028, 0.3, 3.4], [0.062, 0.272, 2.8], [0.09, 0.296, 3], [0.1, 0.252, 3.8], [0.132, 0.278, 3.2], [0.15, 0.244, 2.8], [0.168, 0.286, 3.6],
  [0.196, 0.256, 3.2], [0.214, 0.29, 2.6], [0.232, 0.246, 3.4], [0.262, 0.274, 2.8], [0.125, 0.226, 2.4], [0.012, 0.336, 2.6],
];

function paint(g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look = 0): void {
  const mood = MOODS[expression];
  for (const side of [-1, 1]) {
    // The warm band under and between the eyes.
    fill(g, 'rgba(190,98,40,0.2)', () => g.ellipse(px(side * 0.15), py(0.268), 46, 17, side * -0.08, 0, Math.PI * 2));
    g.save();
    // Set wide, the outer corners tipped up.
    g.translate(px(side * 0.174), py(0.382));
    g.scale(side, 1);
    g.rotate(-0.09);
    eye(g, blink && mood.eye === 'open' ? 'shut' : mood.eye, mood.open * (side < 0 ? 1 - (mood.squint ?? 0) : 1), side, look);
    g.restore();
    brow(g, side, mood);
    for (const [dx, h, r] of FRECKLES) fill(g, FRECKLE, () => g.arc(px(side * dx + (side < 0 ? 0.007 : 0)), py(h + (side < 0 ? 0.006 : 0)), r, 0, Math.PI * 2));
  }
  fill(g, FRECKLE, () => g.arc(px(-0.004), py(0.306), 2.6, 0, Math.PI * 2));
  // The pointed nose: a shade on one flank of the tip and the line under it.
  fill(g, SHADE, () => {
    g.moveTo(px(0.008), py(0.345));
    g.quadraticCurveTo(px(0.03), py(0.28), px(0.04), py(0.25));
    g.quadraticCurveTo(px(0.022), py(0.238), px(0.006), py(0.252));
    g.quadraticCurveTo(px(0.018), py(0.28), px(0.008), py(0.345));
  });
  taper(g, 'rgba(96,42,20,0.75)', [px(0.03), py(0.24)], [px(0.002), py(0.222)], [px(-0.026), py(0.24)], 1, 4.4, 1);
  // The dimple at the higher corner.
  if (mood.mouth === 'cheek' || mood.mouth === 'grin') taper(g, SHADE, [px(0.118), py(0.214)], [px(0.138), py(0.196)], [px(0.132), py(0.17)], 0.5, 4, 0.5);
  mouth(g, mood.mouth);
}

export const TAVI_FACE: FaceSpec = {
  irisDark: DARK, iris: IRIS, irisLight: LIGHT, lash: LASH, brow: BROW, line: LINE,
  eyeAspect: 0.78, eyeTilt: 0.09, freckles: true, fringe: [], fringeShade: 'rgba(0,0,0,0)', paint,
};
