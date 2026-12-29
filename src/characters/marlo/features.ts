import { B } from '../bones';
import { headPoint, headShape } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ellipsoid, loft, v } from '../shapes';
import type { Ring } from '../shapes';
import { HEAD as D } from './build';
import { MARLO_COLOURS as C } from './colours';

const bone = rigid(B.head);

/** A long straight nose with a knock below the bridge, red at its end, and big ears red from the wind. */
export function features(b: MeshBuilder): void {
  b.face = true;
  b.line = 0.6;
  b.shaped((at, out) => headShape(D, at, out) * 0.4, () => {
    const ring = (h: number, grow: number, rx: number, rz: number, color: number = C.skin, x = 0): Ring => {
      const p = headPoint(D, h, 0, grow);
      p.x += x;
      return { p, rx, rz, color, skin: bone };
    };
    loft(b, [ring(0.46, -0.008, 0.007, 0.006), ring(0.4, 0.004, 0.0085, 0.008), ring(0.365, 0.014, 0.0115, 0.01, C.skin, 0.002), ring(0.33, 0.014, 0.0095, 0.009),
      ring(0.28, 0.022, 0.0115, 0.012), ring(0.25, 0.022, 0.015, 0.012, C.ruddy), ring(0.228, 0.004, 0.009, 0.008, C.ruddy)],
    { segments: 12, capStart: true, capEnd: true, spacing: 0.012 });
    for (const s of [1, -1]) ellipsoid(b, headPoint(D, 0.25, s * 0.11, 0.002), 0.0095, 0.009, 0.01, C.skin, bone, 9, 6);
  });
  b.face = false;
  for (const s of [1, -1]) {
    const e = headPoint(D, 0.375, s * 1.68, 0.006);
    const ring = (dy: number, dz: number, out: number): Ring => ({ p: v(e.x + s * out, e.y + dy, e.z + dz), rx: 0.0095, rz: 0.0095, color: C.ruddy, skin: bone });
    ellipsoid(b, e, 0.01, 0.034, 0.022, C.ruddy, bone, 12, 9, 0, 0.8);
    loft(b, [ring(-0.014, 0.012, 0.003), ring(0.008, 0.017, 0.01), ring(0.032, 0.004, 0.011), ring(0.021, -0.019, 0.011), ring(-0.007, -0.014, 0.007),
      ring(-0.03, 0, 0.005)], { segments: 8, capStart: true, capEnd: true, spacing: 0.02, thin: [0.8, 0.8] });
    ellipsoid(b, v(e.x + s * 0.008, e.y - 0.003, e.z + 0.002), 0.006, 0.018, 0.01, C.skinDeep, bone, 8, 6, 0, 0.7);
  }
  b.line = 1;
}
