/** Thick leggings in broad stripes of two greys. She sewed them herself: no stripe is quite level, and they wrinkle at knee and ankle. */
import { Vector3 } from 'three';
import { SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, shade, sheet } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { bell } from '../voss/figureForm';
import { C } from './build';
import { foot, footSkin } from './figureFoot';
import { leg, legSkin } from './figureForm';

const COLS = 20;
/** Where one stripe ends and the next begins, from under the shorts to the ankle. */
const BORDERS: readonly number[] = [0.69, 0.622, 0.562, 0.503, 0.446, 0.388, 0.33, 0.274, 0.217, 0.163];
/** Rows to a stripe; every other one lies closer to its lower border. */
const STEPS = 4;
/** The rest goes into the slipper, by the cut through the foot. */
const FEET = [0.3, 1, 1.7, 2.4, 3.2, 4.4] as const;

const HEIGHTS: readonly number[] = [
  ...BORDERS.slice(0, -1).flatMap((y, k) => Array.from({ length: STEPS }, (_, n) => y + ((BORDERS[k + 1]! - y) * n) / STEPS)), BORDERS[BORDERS.length - 1]!, 0.146, 0.13,
];
const LEG_ROWS = HEIGHTS.length;

/** How far from level a stripe runs at a height: each its own way, and never so that two meet. */
const crooked = (y: number, a: number, s: number): number => 0.0062 * Math.sin(a + y * 23 + s) + 0.0032 * Math.sin(a * 2 - y * 31 + s * 2);

const RADIUS = 0.04;
/** By the angle from the front to the outside: behind and under the knee, round the ankle, and two long ones on the thigh and calf. */
const FOLDS: Record<Side, readonly Fold[]> = {
  L: [
    [2.4, 0.47, 3.9, 0.458, 0.012, 0.003, 0.004], [2.7, 0.436, 4.1, 0.444, 0.011, 0.003, -0.003], [1.0, 0.407, -0.5, 0.415, 0.01, 0.002, -0.004], [1.25, 0.5, 0.35, 0.49, 0.01, 0.002, 0.003],
    [-0.9, 0.137, 1.1, 0.146, 0.01, 0.0028, -0.003], [1.9, 0.152, 3.9, 0.14, 0.01, 0.0028, 0.003], [0.7, 0.171, -0.7, 0.164, 0.009, 0.002, 0.003], [2.4, 0.182, 3.6, 0.19, 0.009, 0.002, 0.003],
  ],
  R: [
    [2.5, 0.464, 4.0, 0.474, 0.012, 0.003, -0.004], [2.5, 0.442, 3.8, 0.432, 0.011, 0.003, 0.003], [1.1, 0.412, -0.4, 0.404, 0.01, 0.002, -0.004], [1.3, 0.492, 0.4, 0.503, 0.01, 0.002, -0.003],
    [1.0, 0.139, -1.0, 0.148, 0.01, 0.0028, 0.003], [2.0, 0.143, 4.0, 0.153, 0.01, 0.0028, -0.003], [-0.6, 0.173, 0.8, 0.166, 0.009, 0.002, 0.003], [2.5, 0.192, 3.7, 0.183, 0.009, 0.002, -0.003],
  ],
};
/** The inside of the leg, away from the light. */
const INSIDE: readonly Fold[] = [[-1.75, 0.72, -1.6, 0.1, 0.05]];

/** Loose at the ankle, where it is pushed together. */
const slack = (y: number): number => 0.0026 + 0.0035 * bell(y - 0.148, 0.026) + 0.001 * bell(y - 0.45, 0.04);

const axis = new Vector3();

function legging(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const on: Surface = (h, a, off = 0) => {
    const p = leg(h, a, slack(h) + off);
    return p.setX(p.x * s);
  };
  sheet(b, {
    nu: COLS, nv: LEG_ROWS + FEET.length - 1, closed: true, flip: s > 0,
    color: (_, j) => (Math.floor(j / STEPS) % 2 === 0 ? C.stripe : C.stripeDeep),
    at: (i, j) => {
      const a = (i * Math.PI * 2) / COLS;
      if (j >= LEG_ROWS) {
        const cut = FEET[j - LEG_ROWS]!;
        const p = foot(cut, a, 0.001);
        p.x *= s;
        return { p, paint: cut > 1.8 ? 0.2 : shade(0.03 * Math.cos(a) + 0.012), skin: footSkin(side, cut, p) };
      }
      const y = HEIGHTS[j]! + (j > LEG_ROWS - 3 ? 0.4 : 1) * crooked(HEIGHTS[j]!, a, s);
      const calm = on(y, a);
      const { d } = folded(INSIDE, a, y, RADIUS);
      const { press } = folded(FOLDS[side], a, y, RADIUS);
      const p = calm.clone().addScaledVector(axis.copy(on(y, a + Math.PI)).sub(calm).setY(0).normalize(), press);
      // Under the edge of the shorts.
      return { p, calm, paint: shade(Math.min(d, 0.627 + 0.003 * Math.cos(a * 3) - y)), skin: legSkin(side, y) };
    },
  });
  const skin = (h: number): Skin => legSkin(side, h);
  creases(b, on, FOLDS[side], RADIUS, skin, C.stripeDeep, 0.0015);
}

export function leggings(b: MeshBuilder): void {
  for (const side of SIDES) legging(b, side);
}
