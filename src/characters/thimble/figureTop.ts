/** Her black top: close, with a high rolled neck. Of it only what the open coat shows is built. */
import { Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { coatSkin, OPEN } from './figureCoat';
import { CHEST, NECKLINE, trunk, trunkSkin } from './figureForm';

const OFF = 0.003;
const COLS = 16;
const ROWS: readonly number[] = [0.88, 0.9, 0.918, 0.936, 0.954, 0.972, 0.99, 1.007, 1.024, 1.04, 1.054, CHEST, 1.09, 1.115, 1.14, 1.17, 1.2, 1.225, NECKLINE];

const RADIUS = 0.095;
/** Drawn round the waist, and up from there toward the bust. */
const FOLDS: readonly Fold[] = [
  [0.62, 0.958, -0.12, 0.972, 0.013, 0.0025, 0.004], [-0.66, 0.952, 0.02, 0.955, 0.012, 0.0025, -0.004], [-0.6, 0.982, -0.16, 0.996, 0.011, 0.002, -0.003],
  [0.6, 0.99, 0.24, 1.012, 0.012, 0.002, 0.003],
];
/** Under the bust, and where the coat lies over it on either side. */
const SHADES: readonly Fold[] = [[0.9, 1.21, 0.8, 0.86, 0.07], [-0.86, 1.21, -0.78, 0.86, 0.04], [0.46, 1.012, -0.4, 1.012, 0.014, 0, 0.002]];

const cloth: Surface = (h, a, off = 0) => trunk(h, a, OFF + off);

const axis = new Vector3();

function body(b: MeshBuilder): void {
  sheet(b, {
    nu: COLS, nv: ROWS.length - 1, color: C.top,
    at: (i, j) => {
      const h = ROWS[j]!;
      const a = (OPEN(h, 1) + 0.2) * ((i / COLS) * 2 - 1);
      const calm = cloth(h, a);
      const { d } = folded(SHADES, a, h, RADIUS);
      const { press } = folded(FOLDS, a, h, RADIUS);
      return { calm, p: calm.clone().addScaledVector(axis.set(0, calm.y, 0).sub(calm).normalize(), press), paint: shade(d), skin: coatSkin(h, a) };
    },
  });
  creases(b, cloth, FOLDS, RADIUS, (h) => trunkSkin(h), C.top, 0.0014);
}

/** The middle of her neck and its two radii by height, as `head.ts` builds it. */
const NECK = curves([[1.145, 0.052, 0.0494, -0.0225], [1.157, 0.0444, 0.0453, -0.02], [1.168, 0.0412, 0.0425, -0.0178], [1.189, 0.0394, 0.0409, -0.0148], [1.2035, 0.0389, 0.0408, -0.0138]]);
/** From the neckline up, into the roll and over it to its inner side: height and metres off the neck. */
const ROLL: readonly (readonly [y: number, off: number])[] = [
  [1.15, 0.009], [1.16, 0.0072], [1.1665, 0.0076], [1.169, 0.0118], [1.1745, 0.0142], [1.1845, 0.0142], [1.194, 0.0122], [1.2, 0.0088], [1.201, 0.005], [1.194, 0.002],
];

function neckSkin(y: number): Skin {
  if (y < 1.1665) return [B.spine3, B.neck, 0.35 + 0.65 * smoothstep((y - 1.141) / 0.0255)];
  return y < 1.19 ? rigid(B.neck) : [B.neck, B.head, 0.2];
}

function collar(b: MeshBuilder): void {
  const cols = 24;
  const place = (y: number, a: number, off: number): Vector3 => {
    const c = Math.cos(a);
    // Rolled by hand: it is not everywhere as high, and lies lower before the throat.
    const dip = y > 1.1665 ? 0.0025 * Math.sin(a * 2 + 0.6) - 0.005 * Math.max(0, c) : 0;
    // Behind, where the collar of the coat stands round it, it is pressed flat.
    const thick = off * (1 - 0.7 * smoothstep((0.3 - c) / 0.7) * (1 - smoothstep((y - 1.183) / 0.011)));
    return new Vector3(Math.sin(a) * (NECK(y, 1) + thick), y + dip, NECK(y, 3) + c * (NECK(y, 2) + thick));
  };
  sheet(b, {
    nu: cols, nv: ROLL.length, closed: true, color: C.top,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / cols;
      if (j === 0) return { p: cloth(NECKLINE - 0.006, a), skin: [B.spine3, B.neck, 0.12] };
      const [y, off] = ROLL[j - 1]!;
      return { p: place(y, a, off), skin: neckSkin(y), paint: j === 2 || j === 3 || j > 9 ? 0.2 : shade((Math.cos(a - 0.5) + 0.35) * 0.05) };
    },
  });
  // Two pulls in the roll, where it is doubled.
  const roll: Surface = (y, a, off = 0) => place(y, a, 0.0142 + off - 0.002 * smoothstep((y - 1.1845) / 0.0095));
  for (const [a, w] of [[0.5, 0.42], [-0.75, 0.36], [1.7, 0.4]] as const) {
    thread(b, roll, [[1.176, a], [1.181, a + w * 0.4], [1.187, a + w]], 0.0022, () => rigid(B.neck), C.ink, 0.0012);
  }
}

export function top(b: MeshBuilder): void {
  body(b);
  collar(b);
}
