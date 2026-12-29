/** Her foot in its slipper as cuts from the ankle to the toes, for what lies round it. */
import { Vector3 } from 'three';
import { chainSkin } from '../body';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import type { Skin } from '../meshBuilder';
import { squared } from '../kettle/figureForm';
import type { Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';

/**
 * Number, the point in front or on top (forward, height), the one behind or below, half the width, where across the middle
 * lies, and how flat it is below.
 */
export const CUT = curves([
  [0, 0.03, 0.12, -0.0378, 0.12, 0.0268, 0.0849, 2.1], [1, 0.0342, 0.1015, -0.0412, 0.095, 0.0288, 0.0851, 2.1], [2, 0.041, 0.086, -0.0508, 0.0665, 0.0318, 0.0853, 2.2],
  [3, 0.0502, 0.075, -0.058, 0.04, 0.033, 0.0856, 2.4], [4, 0.0618, 0.066, -0.0562, 0.012, 0.0332, 0.086, 2.8], [5, 0.0758, 0.0582, -0.0188, 0.009, 0.0338, 0.0866, 3.2],
  [6, 0.0903, 0.0518, 0.028, 0.012, 0.0356, 0.0874, 3.6], [7, 0.1048, 0.0462, 0.0646, 0.01, 0.0376, 0.0882, 3.8], [8, 0.1188, 0.0416, 0.0936, 0.01, 0.0382, 0.0889, 3.8],
  [9, 0.132, 0.0372, 0.116, 0.01, 0.0356, 0.0895, 3.4], [10, 0.1432, 0.0318, 0.1348, 0.0105, 0.0282, 0.09, 2.9], [11, 0.1512, 0.0235, 0.1488, 0.012, 0.0128, 0.0903, 2.3],
]);

/** The left foot by the cut and the angle from in front or on top (0) to the outside (90 degrees). */
export function foot(cut: number, angle: number, off = 0, out = new Vector3()): Vector3 {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const [z0, y0, z1, y1] = [CUT(cut, 1), CUT(cut, 2), CUT(cut, 3), CUT(cut, 4)];
  const half = Math.hypot(z0 - z1, y0 - y1) / 2;
  const low = c < 0 ? CUT(cut, 7) : 2.1;
  const k = squared(c, low) * (1 + off / half);
  // The arch: on the inside the foot is hollow before the heel.
  const arch = s < 0 ? 0.0065 * s * s * Math.exp(-(((cut - 5.2) / 1.1) ** 2)) : 0;
  return out.set(CUT(cut, 6) + squared(s, low) * (CUT(cut, 5) + off) + arch, (y0 + y1) / 2 + (k * (y0 - y1)) / 2, (z0 + z1) / 2 + (k * (z0 - z1)) / 2);
}

export function footSkin(side: Side, cut: number, p: Vector3): Skin {
  const [shin, ankle, toe] = side === 'L' ? [B.shinL, B.footL, B.toeL] : [B.shinR, B.footR, B.toeR];
  if (cut < 4) return chainSkin(-(CUT(cut, 2) + CUT(cut, 4)) / 2, shin, [[ankle, -0.098]], 0.028);
  return chainSkin(p.z, ankle, [[toe, 0.082]], 0.018);
}

/** On the foot of one side, the angle from the front to the outside and the height counted in cuts downward. */
export const onFoot = (side: Side): Surface => (h, a, off = 0) => {
  const p = foot(-h, a, off);
  return p.setX(p.x * sideSign(side));
};
