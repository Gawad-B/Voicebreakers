/** The dark close top under the jacket: seen where the jacket stands open, round the neck, and as a band above the trousers. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { creases, folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { C } from './build';
import { NECKLINE, trunk, trunkSkin } from './figureForm';
import { edgeAngle } from './figureJacket';

const OFF = 0.0035;
const COLS = 12;
const ROWS = 20;
const LOW = 1.012;
const HIGH = NECKLINE - 0.004;

const topAt: Surface = (h, a, off = 0) => trunk(h, a, OFF + off);

/** Pulled from under the arms to the middle, and up from the belt. */
const FOLDS: readonly Fold[] = [
  [0.8, 1.108, -0.05, 1.092, 0.03, 0.002, 0.008], [-0.8, 1.104, -0.12, 1.094, 0.024, 0.002, -0.006],
  [0.34, 1.02, 0.16, 1.078, 0.013, 0.002, 0.003], [-0.2, 1.02, -0.36, 1.07, 0.012, 0.002, -0.003],
];

const middle = new Vector3();

function front(b: MeshBuilder): void {
  sheet(b, {
    nu: COLS, nv: ROWS, loose: true, color: C.top,
    at: (i, j) => {
      const h = lerp(LOW, HIGH, j / ROWS);
      // Narrow beside the arms, where the jacket moves with them, and closed round the root of the neck.
      const side = edgeAngle(h) + (h > 1.187 ? 0.08 + 0.34 * smoothstep((h - 1.3) / 0.07) : 0.16);
      const a = lerp(-side, side, i / COLS);
      const calm = topAt(h, a);
      const { press } = folded(FOLDS, a, h, 0.12);
      // The jacket's edges and the collar throw their shade on it, from her right a broader one.
      const edge = (edgeAngle(h) - Math.abs(a)) * 0.12 - (a > 0 ? 0.004 : 0.012);
      return {
        p: calm.clone().addScaledVector(middle.set(0, h, 0).sub(calm).normalize(), press), calm,
        paint: shade(Math.min(edge, 1.284 + 0.05 * Math.abs(a) - h)), skin: trunkSkin(h),
      };
    },
  });
  creases(b, topAt, FOLDS, 0.12, (h) => trunkSkin(h), C.top, 0.003);
}

/** All round above the trousers, under the hem of the jacket and in its shade. */
function band(b: MeshBuilder): void {
  const cols = 34;
  sheet(b, {
    nu: cols, nv: 5, color: C.top,
    at: (i, j) => {
      const h = lerp(LOW, 1.092, j / 5);
      const a = lerp(0.42, Math.PI * 2 - 0.42, i / cols);
      return { p: trunk(h, a, OFF - 0.001), paint: shade(1.022 - h), skin: trunkSkin(h) };
    },
  });
}

/** Round the neck by an angle from the front, from inside the top to its rolled edge. */
const bandAt: Surface = (y, a, off = 0) => {
  const k = smoothstep((y - 1.292) / 0.035);
  const c = Math.cos(a);
  return new Vector3(Math.sin(a) * (lerp(0.06, 0.0515, k) + off), y - (1 - k) * 0.006 * c, -0.0175 + 0.003 * k + c * (lerp(0.0595, 0.0535, k) + off));
};

function neckBand(b: MeshBuilder): void {
  const cols = 24;
  const topOf = (a: number): number => 1.327 - 0.013 * Math.cos(a);
  sheet(b, {
    nu: cols, nv: 4, closed: true, color: C.top,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / cols;
      const y = lerp(1.268, topOf(a), j / 4);
      return { p: bandAt(y, a, j === 4 ? -0.0012 : 0), paint: shade((Math.cos(a) - 0.1) * 0.05), skin: rigid(B.neck) };
    },
    back: { thickness: 0.0035, color: C.top, paint: () => 0.2, only: (_, j) => j > 2 },
  });
  const seam = Array.from({ length: 15 }, (_, k) => (k - 7) * 0.2);
  thread(b, bandAt, seam.map((a) => [topOf(a) - 0.0095, a] as const), 0.0013, () => rigid(B.neck), C.ink);
}

export function top(b: MeshBuilder): void {
  front(b);
  band(b);
  neckBand(b);
}
