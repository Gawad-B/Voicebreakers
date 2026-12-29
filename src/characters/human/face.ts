/**
 * A grown face drawn for the form under it: narrow eyes with the iris cut by the lid, brows with a body and an end,
 * lips. Places are in head heights from the chin, as the skull has them.
 */
import { CELL, clipped, fill, GLANCE, px, py, taper } from '../faceTexture';
import type { FaceSpec, Look, Point, Uneven } from '../faceTexture';
import type { Expression } from '../../core/contracts';

/** Units per head height. */
const SCALE = CELL / 0.8;
const EYE_X = 0.133;
const EYE_Y = 0.455;
const EYE_WIDE = 0.128;
const BROW_Y = 0.548;
const MOUTH_Y = 0.178;

export interface HumanFaceColours {
  white: string;
  lid: string;
  lip: string;
  lipLight: string;
  shade: string;
}

type EyeShape = 'open' | 'shut' | 'arc' | 'squeeze';
type MouthShape = 'flat' | 'frown' | 'shout' | 'grit' | 'smile' | 'soft';
interface Mood { eye: EyeShape; open: number; browIn: number; browUp: number; mouth: MouthShape }

const MOODS: Record<Expression, Mood> = {
  calm: { eye: 'open', open: 1, browIn: 0, browUp: 0, mouth: 'flat' },
  fierce: { eye: 'open', open: 0.82, browIn: 0.03, browUp: -0.012, mouth: 'frown' },
  shout: { eye: 'open', open: 1.05, browIn: 0.035, browUp: 0.004, mouth: 'shout' },
  hurt: { eye: 'squeeze', open: 1, browIn: -0.028, browUp: 0, mouth: 'grit' },
  smile: { eye: 'open', open: 0.86, browIn: -0.006, browUp: 0.01, mouth: 'smile' },
  closed: { eye: 'shut', open: 1, browIn: -0.008, browUp: 0, mouth: 'soft' },
};

/** A filled path through cubic curves: [from, then control, control, to for each]. */
function curves(g: CanvasRenderingContext2D, colour: string, from: Point, ...rest: readonly (readonly [Point, Point, Point])[]): void {
  fill(g, colour, () => {
    g.moveTo(from[0], from[1]);
    for (const [a, b, c] of rest) g.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]);
  });
}

/** One eye round the origin, the outer corner toward +x. `mirror` is -1 where that is the picture's left. */
function eye(g: CanvasRenderingContext2D, spec: FaceSpec, c: HumanFaceColours, shape: EyeShape, open: number, mirror: number, look: Look): void {
  const w = EYE_WIDE * SCALE;
  const h = w * spec.eyeAspect * open;
  if (shape === 'squeeze') {
    taper(g, spec.lash, [w * 0.52, -h * 0.4], [0, -h * 0.12], [-w * 0.44, h * 0.02], 1.5, 6.5, 3);
    taper(g, spec.lash, [-w * 0.44, 0], [0, h * 0.1], [w * 0.5, h * 0.3], 3, 5, 1);
    return;
  }
  if (shape !== 'open') {
    const bend = shape === 'arc' ? -1 : 1;
    taper(g, spec.lash, [-w * 0.52, 0], [0, bend * h * 0.62], [w * 0.58, -h * 0.08], 2, 7.5, 2.5);
    taper(g, spec.lash, [w * 0.42, bend * h * 0.18], [w * 0.56, h * 0.22], [w * 0.68, h * 0.24], 3.5, 2, 0.5);
    taper(g, c.lid, [-w * 0.34, -h * 0.42], [w * 0.1, -h * 0.62], [w * 0.48, -h * 0.34], 0.4, 2.2, 0.4);
    return;
  }
  const inner: Point = [-w * 0.5, h * 0.14];
  const outer: Point = [w * 0.52, -h * 0.16];
  const outline = (): void => {
    g.moveTo(inner[0], inner[1]);
    g.bezierCurveTo(-w * 0.34, -h * 0.46, w * 0.16, -h * 0.64, outer[0], outer[1]);
    g.bezierCurveTo(w * 0.34, h * 0.3, -w * 0.2, h * 0.56, inner[0], inner[1]);
  };
  const white = g.createLinearGradient(0, -h * 0.55, 0, h * 0.4);
  white.addColorStop(0, '#a98d9a');
  white.addColorStop(0.5, c.white);
  fill(g, white, outline);
  const glance = look * mirror * w * GLANCE;
  clipped(g, outline, () => {
    g.translate(glance, 0);
    const r = w * 0.235;
    const y = -h * 0.04;
    const disc = (): void => g.ellipse(0, y, r, r * 1.06, 0, 0, Math.PI * 2);
    const iris = g.createLinearGradient(0, y - r, 0, y + r);
    // Darkest under the lid, so the look reads from across the arena.
    iris.addColorStop(0, spec.lash);
    iris.addColorStop(0.45, spec.irisDark);
    iris.addColorStop(0.7, spec.iris);
    iris.addColorStop(1, spec.irisLight);
    fill(g, iris, disc);
    g.lineWidth = 2;
    g.strokeStyle = spec.irisDark;
    g.beginPath();
    disc();
    g.stroke();
    fill(g, spec.lash, () => g.ellipse(0, y, r * 0.42, r * 0.46, 0, 0, Math.PI * 2));
    taper(g, spec.irisLight, [-r * 0.5, y + r * 0.55], [0, y + r * 0.95], [r * 0.5, y + r * 0.55], 0.5, r * 0.2, 0.5);
    // The lid's shade stays where it is.
    g.translate(-glance, 0);
    taper(g, 'rgba(45,16,30,0.4)', [-w * 0.52, -h * 0.06], [0, -h * 0.72], [w * 0.56, -h * 0.22], 2, h * 0.36, 2);
    g.translate(glance, 0);
    fill(g, '#ffffff', () => g.ellipse(-mirror * r * 0.42, y - r * 0.2, r * 0.26, r * 0.24, 0, 0, Math.PI * 2));
  });
  // The upper lashes as one line, thin by the nose, heaviest near the outer corner and drawn out into a point.
  curves(g, spec.lash, inner,
    [[-w * 0.36, -h * 0.6], [w * 0.18, -h * 0.84], [w * 0.56, -h * 0.4]],
    [[w * 0.63, -h * 0.38], [w * 0.69, -h * 0.4], [w * 0.76, -h * 0.5]],
    [[w * 0.68, -h * 0.2], [w * 0.6, -h * 0.1], [w * 0.5, -h * 0.08]],
    [[w * 0.18, -h * 0.5], [-w * 0.26, -h * 0.4], [inner[0], inner[1]]]);
  taper(g, spec.lash, [w * 0.5, -h * 0.1], [w * 0.3, h * 0.34], [-w * 0.04, h * 0.42], 3.2, 2, 0.2);
  // The fold above the lid.
  taper(g, c.lid, [-w * 0.32, -h * 0.8], [w * 0.14, -h * 1.08], [w * 0.52, -h * 0.72], 0.3, 2.6, 0.4);
}

/** A brow from its thick inner end over the arch to a point. */
function brow(g: CanvasRenderingContext2D, colour: string, side: -1 | 1, mood: Mood, lift: number): void {
  const x = (at: number): number => px(side * at);
  const inner = BROW_Y + mood.browUp - mood.browIn + lift * 0.4;
  const arch = BROW_Y + 0.028 + mood.browUp - mood.browIn * 0.15 + lift * 1.2;
  const end = BROW_Y - 0.004 + mood.browUp + mood.browIn * 0.25 + lift;
  const thick = 0.027;
  curves(g, colour, [x(0.062), py(inner - thick * 0.45)],
    [[x(0.056), py(inner + thick * 0.2)], [x(0.062), py(inner + thick * 0.55)], [x(0.08), py(inner + thick * 0.55)]],
    [[x(0.125), py(inner + thick * 0.7)], [x(0.165), py(arch + thick * 0.45)], [x(0.192), py(arch + thick * 0.35)]],
    [[x(0.225), py(arch)], [x(0.24), py(end + 0.008)], [x(0.256), py(end)]],
    [[x(0.232), py(end + 0.004)], [x(0.212), py(arch - thick * 0.35)], [x(0.188), py(arch - thick * 0.3)]],
    [[x(0.14), py(inner - thick * 0.2)], [x(0.096), py(inner - thick * 0.6)], [x(0.062), py(inner - thick * 0.45)]]);
}

/** Lips and the line between them. `a`, `m` and `z` move the left corner, the middle and the right one. */
function mouth(g: CanvasRenderingContext2D, spec: FaceSpec, c: HumanFaceColours, kind: MouthShape, a: number, m: number, z: number): void {
  const x = CELL / 2;
  const y = py(MOUTH_Y);
  const inside = '#4a1620';
  if (kind === 'shout' || kind === 'grit') {
    const shout = kind === 'shout';
    const wide = shout ? 27 : 31;
    const top = y - (shout ? 9 : 7);
    const low = y + (shout ? 25 : 9);
    const shape = (): void => {
      g.moveTo(x - wide, y - 3);
      g.bezierCurveTo(x - 16, top - 3, x + 16, top - 3, x + wide, y - 3);
      g.bezierCurveTo(x + 19, low + 4, x - 19, low + 4, x - wide, y - 3);
    };
    fill(g, shout ? inside : '#f3e6dc', shape);
    clipped(g, shape, () => {
      if (shout) {
        fill(g, '#f3e6dc', () => g.rect(x - 40, top - 8, 80, 12));
        fill(g, '#a8434c', () => g.ellipse(x, low + 3, 17, 11, 0, 0, Math.PI * 2));
      } else taper(g, spec.line, [x - wide, y], [x, y + 2], [x + wide, y], 0.5, 2, 0.5);
    });
    taper(g, spec.line, [x - wide - 3, y - 3], [x, top - 8], [x + wide + 3, y - 3], 1.5, 4, 1.5);
    taper(g, c.lip, [x - wide, y], [x, low + 9], [x + wide, y], 1, 8, 1);
    return;
  }
  const bend = kind === 'frown' ? -6 : kind === 'smile' ? 8 : kind === 'soft' ? 3 : 0;
  const half = kind === 'smile' ? 38 : 34;
  const left: Point = [x - half, y + a - bend * 0.45];
  const right: Point = [x + half, y + z - bend * 0.45];
  const mid = y + m + bend * 0.55;
  // The upper lip, darker: two peaks over the line.
  curves(g, c.lip, left,
    [[x - half * 0.6, mid - 9], [x - 12, mid - 13], [x - 6, mid - 10]],
    [[x - 2, mid - 7], [x + 2, mid - 7], [x + 6, mid - 10]],
    [[x + 12, mid - 13], [x + half * 0.6, mid - 9], right],
    [[x + half * 0.4, mid + 3], [x - half * 0.4, mid + 3], left]);
  // The lower lip, lighter, and the shade it throws.
  curves(g, c.lipLight, [left[0] + 7, left[1] + 1],
    [[x - 12, mid + 15], [x + 12, mid + 15], [right[0] - 7, right[1] + 1]],
    [[x + 10, mid + 2], [x - 10, mid + 2], [left[0] + 7, left[1] + 1]]);
  taper(g, c.shade, [x - 15, mid + 18], [x + 1, mid + 22], [x + 16, mid + 17], 0.5, 4.5, 0.5);
  taper(g, spec.line, left, [x - half * 0.42, mid + 3], [x + 1, mid], 1.2, 3.6, 3);
  taper(g, spec.line, [x - 1, mid], [x + half * 0.45, mid + 3], right, 3, 3.6, 1.2);
}

/** A face of one's own drawn whole, for `FaceSpec.paint`. */
export function humanFace(base: FaceSpec, c: HumanFaceColours, u: Uneven): FaceSpec {
  const paint = (g: CanvasRenderingContext2D, expression: Expression, blink: boolean, look: Look): void => {
    const mood = MOODS[expression];
    const level = expression === 'calm' || expression === 'fierce';
    // A soft band under the fringe: where the hair parts, the forehead above it stays clear.
    g.save();
    g.shadowColor = base.fringeShade;
    g.shadowBlur = 9;
    fill(g, base.fringeShade, () => {
      for (const [x, h] of base.fringe) g.lineTo(px(x), py(h));
      for (let i = base.fringe.length - 1; i >= 0; i--) g.lineTo(px(base.fringe[i]![0]), py(base.fringe[i]![1] + 0.035));
    });
    g.restore();
    for (const side of [-1, 1] as const) {
      // The hollow beside the nose's root and over the lid.
      taper(g, c.shade, [px(side * 0.062), py(0.5)], [px(side * 0.13), py(0.525)], [px(side * 0.215), py(0.498)], 1, 7, 0.5);
      const narrow = level && u.eye === side ? 1 - u.lid : 1;
      g.save();
      g.translate(px(side * EYE_X), py(EYE_Y));
      g.scale(side, 1);
      g.rotate(-base.eyeTilt);
      eye(g, base, c, blink && mood.eye === 'open' ? 'shut' : mood.eye, mood.open * narrow, side, look);
      g.restore();
      brow(g, base.brow, side, mood, level ? u.brows[side < 0 ? 0 : 1] : 0);
    }
    // The nose: the shade under its tip, the nostrils and a touch down the side away from the sun.
    taper(g, c.shade, [px(-0.04), py(0.277)], [px(0), py(0.252)], [px(0.042), py(0.277)], 1, 8, 1);
    for (const side of [-1, 1]) {
      taper(g, base.line, [px(side * 0.018), py(0.272)], [px(side * 0.034), py(0.282)], [px(side * 0.052), py(0.272)], 0.6, 3.2, 0.6);
    }
    taper(g, c.shade, [px(0.028), py(0.445)], [px(0.028), py(0.36)], [px(0.046), py(0.305)], 0.3, 6, 0.5);
    const off = expression === 'fierce' ? u.fierce : expression === 'calm' ? u.calm : [0, 0, 0] as const;
    mouth(g, base, c, mood.mouth, off[0], off[1], off[2]);
  };
  return { ...base, paint };
}
