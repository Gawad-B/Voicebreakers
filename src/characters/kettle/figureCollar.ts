/** The jacket's short stand-up collar and the two buttons on her right edge. */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { deep, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { button } from './figureFittings';
import { NECKLINE } from './figureForm';
import { BINDING, edgeAngle, jacket, jacketSkin, onJacket } from './figureJacket';

const CHEST_BONE = rigid(B.spine3);
const COLS = 30;
const ROWS = 6;
const START = edgeAngle(NECKLINE);

const foot = new Vector3();
const lip = new Vector3();
const turn = new Vector3();

/**
 * By the way round (0 at her left front edge, 1 at her right one) and up. Padded, it leaves the neck leaning outward and
 * stays low at the sides and in front, so that the jaw passes over it when she looks aside.
 */
function collarAt(u: number, t: number): Vector3 {
  const a = lerp(START, Math.PI * 2 - START, u);
  const s = Math.sin(a);
  const c = Math.cos(a);
  const ahead = smoothstep((c + 0.5) / 1.2);
  jacket(NECKLINE, wrapAngle(a), -0.002, foot);
  const out = lerp(0.014, 0.025, ahead);
  // Its two front corners are cut round.
  const corner = Math.max(0, 1 - Math.min(u, 1 - u) / 0.12);
  const high = lerp(0.036, 0.034, ahead) - 0.026 * corner * corner;
  lip.set(foot.x + s * out, foot.y + high, foot.z + c * out);
  turn.set(foot.x + s * (out * 0.75 + 0.004), foot.y + high * 0.45, foot.z + c * (out * 0.75 + 0.004));
  foot.y -= 0.006;
  return foot.clone().multiplyScalar((1 - t) ** 2).addScaledVector(turn, 2 * t * (1 - t)).addScaledVector(lip, t * t);
}

function collar(b: MeshBuilder): void {
  const bound = (i: number, j: number): boolean => i === 0 || i === COLS - 1 || j === ROWS - 1;
  const u = (i: number): number => (i === 0 ? 0 : i === COLS ? 1 : lerp(0.024, 0.976, (i - 1) / (COLS - 2)));
  const t = (j: number): number => (j === ROWS ? 1 : (j / (ROWS - 1)) * 0.8);
  sheet(b, {
    nu: COLS, nv: ROWS, loose: true, color: (i, j) => (bound(i, j) ? C.redDeep : C.cream),
    at: (i, j) => ({ p: collarAt(u(i), t(j)), paint: shade(t(j) * 0.05 - 0.012), skin: CHEST_BONE }),
    back: {
      thickness: 0.0055, color: (i, j) => (bound(i, j) ? C.redDeep : C.top), hem: C.redDeep,
      paint: (_, j) => (j >= ROWS - 1 ? 0.9 : deep(t(j) * 0.06 - 0.02)),
    },
  });
  // The seam along the foot, where it is sewn on.
  const on: Surface = (h, a, off = 0) => {
    const p = collarAt(a, h);
    const out = lerp(START, Math.PI * 2 - START, a);
    return p.set(p.x + Math.sin(out) * off, p.y, p.z + Math.cos(out) * off);
  };
  thread(b, on, Array.from({ length: 23 }, (_, k) => [0.72, lerp(0.05, 0.95, k / 22)] as const), 0.0014, () => CHEST_BONE, C.ink, 0.0014);
}

export function jacketTrim(b: MeshBuilder): void {
  collar(b);
  const on: Surface = (h, a, off = 0) => onJacket(h, a, off).p;
  for (const h of [1.176, 1.098]) {
    const a = -(edgeAngle(h) + (BINDING + 0.016) / 0.13);
    button(b, seatOn(on, h, a, 0.003, jacketSkin(h, a)), 0.0098);
  }
}
