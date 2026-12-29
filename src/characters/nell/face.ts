import type { Expression } from '../../core/contracts';
import { CELL, clipped, fill, px, py, taper, uneven } from '../faceTexture';
import type { FaceSpec, Uneven } from '../faceTexture';

const LINE = '#5c241a';

/** A wide open grin showing the upper teeth, laid over the common smile. */
function grin(g: CanvasRenderingContext2D): void {
  const x = CELL / 2;
  const y = py(0.165);
  const mouth = (): void => {
    g.moveTo(x - 46, y - 12);
    g.quadraticCurveTo(x, y - 3, x + 46, y - 14);
    g.quadraticCurveTo(x + 26, y + 25, x, y + 25);
    g.quadraticCurveTo(x - 26, y + 25, x - 46, y - 12);
  };
  fill(g, '#7a2a35', mouth);
  clipped(g, mouth, () => {
    fill(g, '#fff6ee', () => {
      g.moveTo(x - 50, y - 22);
      g.lineTo(x + 50, y - 22);
      g.lineTo(x + 46, y - 4);
      g.quadraticCurveTo(x, y + 13, x - 46, y - 2);
    });
    fill(g, '#d9606a', () => g.ellipse(x, y + 25, 21, 10, 0, 0, Math.PI * 2));
  });
  taper(g, LINE, [x - 51, y - 15], [x, y - 1], [x + 52, y - 18], 1.5, 6, 1.5);
  taper(g, LINE, [x - 46, y - 12], [x - 28, y + 26], [x, y + 25], 1, 3.6, 2.5);
  taper(g, LINE, [x + 46, y - 14], [x + 28, y + 26], [x, y + 25], 1, 3.6, 2.5);
}

const FACE: Omit<FaceSpec, 'over'> = {
  irisDark: '#2b120b', iris: '#6e3820', irisLight: '#d2904f', lash: '#180d14', brow: '#221720', line: LINE,
  eyeAspect: 0.9, eyeTilt: 0.03, freckles: false,
  fringe: [[-0.34, 0.52], [-0.24, 0.64], [-0.1, 0.67], [0.06, 0.66], [0.2, 0.63], [0.36, 0.54]], fringeShade: 'rgba(100,36,30,0.34)',
  mouthWide: 1.4,
};

/** She knows something: one brow up, and a smile that only one corner of the mouth is in on. */
const KNOWING: Uneven = { brows: [0.034, -0.012], eye: -1, lid: 0.2, calm: [-18, 5, 1], fierce: [-13, 0, 8] };

/** Her own touches over the common face: the uneven look, a nose that warm light cannot wash out, a mouth always ready to grin. */
function over(g: CanvasRenderingContext2D, expression: Expression): void {
  uneven(g, FACE, expression, KNOWING);
  taper(g, 'rgba(130,52,30,0.55)', [px(0.012), py(0.3)], [px(0.03), py(0.254)], [px(0.026), py(0.236)], 0.5, 6, 2);
  taper(g, LINE, [px(0.02), py(0.228)], [px(0), py(0.219)], [px(-0.018), py(0.228)], 1, 4.2, 1);
  if (expression === 'smile') grin(g);
  if (expression !== 'closed') return;
  // Both corners of the closed mouth curl up, the one on her left higher.
  for (const [side, lift] of [[-1, 0.015], [1, 0.027]] as const) {
    taper(g, LINE, [px(side * 0.052), py(0.166)], [px(side * 0.072), py(0.166)], [px(side * 0.082), py(0.166 + lift)], 4.5, 3.4, 0.8);
  }
}

export const NELL_FACE: FaceSpec = { ...FACE, over };
