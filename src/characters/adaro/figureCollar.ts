/** The jacket's high collar, which stands open under her chin with its white lining turned out along the edge, and the root of her neck in it. */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { deep, shade, sheet, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { neckline } from './figureJacket';

const CHEST_BONE = rigid(B.spine3);
const COLS = 28;
const ROWS = 5;
/** Where its two front corners stand, as an angle from the middle. */
const START = 0.36;

const foot = new Vector3();
const lip = new Vector3();
const turn = new Vector3();

/**
 * By the way round (0 at its left front corner, 1 at the right one) and up. It leaves the neck leaning outward and stays lower
 * at the sides and in front, so that the jaw passes over it when she looks aside.
 */
function collarAt(u: number, t: number): Vector3 {
  const a = lerp(START, Math.PI * 2 - START, u);
  const s = Math.sin(a);
  const c = Math.cos(a);
  const ahead = smoothstep((c + 0.5) / 1.3);
  foot.copy(neckline(wrapAngle(a), -0.001));
  const out = lerp(0.01, 0.019, ahead);
  // The two front corners are cut round and fall open.
  const corner = Math.max(0, 1 - Math.min(u, 1 - u) / 0.1);
  const high = lerp(0.022, 0.03, ahead) - 0.014 * corner * corner;
  lip.set(foot.x + s * out + Math.sign(s) * 0.007 * corner, foot.y + high, foot.z + c * out);
  turn.set(foot.x + s * (out * 0.6 + 0.004), foot.y + high * 0.5, foot.z + c * (out * 0.6 + 0.004));
  foot.y -= 0.005;
  return foot.clone().multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(lip, t * t);
}

export function collar(b: MeshBuilder): void {
  const bound = (i: number, j: number): boolean => i === 0 || i === COLS - 1 || j === ROWS - 1;
  const u = (i: number): number => (i === 0 ? 0 : i === COLS ? 1 : lerp(0.018, 0.982, (i - 1) / (COLS - 2)));
  const t = (j: number): number => (j === ROWS ? 1 : (j / (ROWS - 1)) * 0.86);
  sheet(b, {
    nu: COLS, nv: ROWS, loose: true, color: (i, j) => (bound(i, j) ? C.inner : C.saffron),
    at: (i, j) => ({ p: collarAt(u(i), t(j)), paint: shade(t(j) * 0.05 - 0.007), skin: CHEST_BONE }),
    back: { thickness: 0.0045, color: C.inner, hem: C.inner, paint: (_, j) => (j >= ROWS - 1 ? 0.9 : deep(t(j) * 0.07 - 0.02)) },
  });
  // The seam along the foot, where it is sewn on.
  const on: Surface = (h, a, off = 0) => {
    const p = collarAt(a, h);
    const out = lerp(START, Math.PI * 2 - START, a);
    return p.set(p.x + Math.sin(out) * off, p.y, p.z + Math.cos(out) * off);
  };
  thread(b, on, Array.from({ length: 25 }, (_, k) => [0.16, lerp(0.02, 0.98, k / 24)] as const), 0.0018, () => CHEST_BONE, C.ink, 0.0016);
  throat(b);
}

/** Skin from under the jacket's neckline up round the neck, which goes on from inside it. */
function throat(b: MeshBuilder): void {
  const cols = 24;
  sheet(b, {
    nu: cols, nv: 4, closed: true, color: C.skin,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / cols;
      const t = j / 4;
      const c = Math.cos(a);
      const edge = neckline(wrapAngle(a), -0.005);
      const p = new Vector3(Math.sin(a) * 0.0425, 1.29, -0.0165 + c * 0.0425);
      p.lerp(edge.setY(edge.y - 0.004), (1 - t) ** 1.6);
      // The hollow over the breast bone.
      p.z -= 0.004 * Math.exp(-((a > Math.PI ? a - 2 * Math.PI : a) ** 2) / 0.06) * (1 - t);
      return { p, paint: shade(0.4 * (0.6 - c) * -0.05 + (c > 0.2 ? 0.02 : -0.02)), skin: [B.spine3, B.neck, 0.7 * t] };
    },
  });
}
