/** The short shoulder cape with its pale band, drawn over shoulders and hanging arms, and the high open collar of the coat above it. */
import { Vector3 } from 'three';
import { lerp, smoothstep, wrapAngle } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { creases, folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { coat, coatAt } from './figureCoat';
import { HANGING, NECKLINE, SHOULDER, trunk, unhang } from './figureForm';
import { button } from './figureKit';

/** By the angle from the front, the same on both sides: the hem (aside, height, forward), then where it goes over the shoulder. */
const LINES = curves([
  [0.45, 0.068, 1.232, 0.112, 0.055, 1.355, 0.072], [0.85, 0.137, 1.243, 0.127, 0.1, 1.392, 0.064], [1.2, 0.224, 1.28, 0.114, 0.145, 1.42, 0.042], [1.5, 0.286, 1.31, 0.04, 0.17, 1.434, 0.012],
  [1.68, 0.292, 1.312, -0.006, 0.172, 1.435, -0.01], [1.95, 0.27, 1.296, -0.062, 0.158, 1.427, -0.045], [2.35, 0.188, 1.25, -0.118, 0.11, 1.402, -0.08], [2.75, 0.092, 1.218, -0.136, 0.055, 1.39, -0.098],
  [Math.PI, 0, 1.208, -0.139, 0, 1.386, -0.102],
]);
/** The front edges: closer together at the neck. */
const edgeAt = (t: number): number => lerp(0.6, 0.62, t);

const off = new Vector3();
const inner = new Vector3();

/** Pushes a point of the cape off the coat and the sleeve under it. */
function clear(p: Vector3): Vector3 {
  if (p.y < 1.3) {
    trunk(Math.min(p.y, 1.29), Math.atan2(p.x, p.z), 0.024, inner);
    const far = Math.max(1, Math.hypot(inner.x, inner.z) / Math.hypot(p.x, p.z));
    p.x *= far;
    p.z *= far;
  }
  off.copy(p).sub(SHOULDER);
  const along = off.dot(HANGING);
  off.addScaledVector(HANGING, -Math.max(0, along));
  const away = off.length();
  if (away < 0.06) p.addScaledVector(off, 0.06 / away - 1);
  return p;
}

const start = new Vector3();
const via = new Vector3();
const goal = new Vector3();

/** The cape on their left with the arm hanging: the angle from the front to the back, `t` from the neck to the hem. */
function draped(a: number, t: number): Vector3 {
  coat(NECKLINE - 0.012, a, 0.006, start);
  goal.set(LINES(a, 1), LINES(a, 2), LINES(a, 3));
  via.set(LINES(a, 4), LINES(a, 5), LINES(a, 6)).multiplyScalar(2).addScaledVector(start, -0.5).addScaledVector(goal, -0.5);
  return clear(new Vector3().addScaledVector(start, (1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(goal, t * t));
}

/**
 * How much of the upper arm is in it: none by the neck and down the middle, nearly all on top of the arm, so that it rises with it.
 * Behind the arm it is less and before it least: an arm that swings back or turns about itself would pull the front inside out.
 */
const shareAt = (p: Vector3): number =>
  smoothstep((p.x - 0.06) / 0.16) * lerp(0.95, p.z > 0 ? 0.36 : 0.57, smoothstep((Math.abs(p.z) - 0.03) / 0.07));

/** The cape as it lies at rest. */
const cape: Surface = (t, angle, out = 0) => {
  const turn = wrapAngle(angle);
  const s = turn < 0 ? -1 : 1;
  const a = Math.abs(turn);
  const p = draped(a, t);
  const share = shareAt(p);
  if (out !== 0) {
    const [da, dt] = [a > 3 ? -0.03 : 0.03, t > 0.9 ? -0.03 : 0.03];
    const across = draped(a + da, t).sub(p);
    const down = draped(a, t + dt).sub(p);
    p.addScaledVector(down.cross(across).normalize(), da * dt > 0 ? out : -out);
  }
  unhang(p, share);
  return p.setX(p.x * s);
};
const capeSkin = (t: number, angle: number): Skin => {
  const turn = wrapAngle(angle);
  return [B.spine3, turn < 0 ? B.upperArmR : B.upperArmL, shareAt(draped(Math.abs(turn), t))];
};

const RADIUS = 0.17;
/** About how far it is from the neck to the hem: folds are measured in metres. */
const LONG = 0.25;
/** Few long folds from the band up toward the points of the shoulders, by the angle and the metres down from the neck. */
const FOLDS: readonly Fold[] = [
  [0.92, 0.205, 1.2, 0.035, 0.015, 0.004, 0.008], [-0.94, 0.205, -1.26, 0.03, 0.015, 0.004, -0.008], [2.3, 0.2, 2.02, 0.045, 0.02, 0.004, -0.008], [-2.24, 0.2, -1.96, 0.07, 0.023, 0.004, 0.008],
  [2.72, 0.2, 2.6, 0.105, 0.017, 0.003, -0.004], [-2.8, 0.2, -2.62, 0.095, 0.017, 0.003, 0.004],
];
const measured: Surface = (h, a, out = 0) => cape(h / LONG, a, out);

const ROWS: readonly number[] = [0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.69, 0.79, 0.86, 0.95, 1];
const COLS = 40;

function capeSheet(b: MeshBuilder): void {
  const last = ROWS.length - 1;
  const angle = (i: number, t: number): number => {
    const edge = edgeAt(t);
    const u = i / COLS;
    // Closer together over the shoulders.
    return lerp(edge, Math.PI * 2 - edge, u) - 0.09 * Math.sin(u * Math.PI * 4);
  };
  sheet(b, {
    nu: COLS, nv: last, loose: true, flip: true, color: (_, j) => (j === last - 2 ? C.band : C.cape),
    at: (i, j) => {
      const t = ROWS[j]!;
      const a = angle(i, t);
      const { press } = folded(FOLDS, a, t * LONG, RADIUS);
      const calm = cape(t, a);
      return { p: press > 1e-4 || press < -1e-4 ? cape(t, a, -press * Math.min(1, t * 2)) : calm, calm, paint: shade((t - 0.12) * 0.2), skin: capeSkin(t, a) };
    },
    back: { thickness: 0.007, color: C.lining, hem: C.cape, paint: () => 0.3 },
  });
  const sewn = (_: Vector3, t: number, a: number): Skin => capeSkin(t, a);
  // Stitched on both edges of the band, and the yoke seam over the shoulders.
  const round = (t: number, step: number): (readonly [number, number])[] => Array.from({ length: COLS / step + 1 }, (_, k) => [t, angle(k * step, t)] as const);
  thread(b, cape, round(0.985, 1), 0.0016, sewn, C.ink, 0.0022);
  thread(b, cape, round(0.4, 1), 0.0022, sewn, C.ink, 0.0024);
  thread(b, cape, [0.42, 0.52, 0.62, 0.72, 0.8, 0.86].map((t) => [t, Math.PI] as const), 0.002, sewn, C.ink, 0.0024);
}

/** The collar of the coat: it stands round the neck, leans a little away from it and is open in front. */
function collar(b: MeshBuilder): void {
  const cols = 26;
  const rows = [0, 0.3, 0.62, 0.9, 1] as const;
  const first = 0.84;
  const skin = rigid(B.spine3);
  const at: Surface = (t, a, more = 0) => {
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const ahead = smoothstep((c + 0.3) / 1.1);
    const foot = coatAt(NECKLINE, a, 0.001);
    const high = lerp(0.036, 0.042, ahead);
    const out = lerp(0.009, 0.024, ahead) * t ** 1.4 + more;
    return foot.set(foot.x + s * out, foot.y - 0.008 + (high + 0.008) * t, foot.z + c * out);
  };
  sheet(b, {
    nu: cols, nv: rows.length - 1, loose: true, flip: true, color: C.slate,
    at: (i, j) => {
      const a = lerp(first, Math.PI * 2 - first, i / cols);
      // The front corners are cut aslant.
      const cut = 1 - 0.2 * smoothstep((0.12 - Math.min(i, cols - i) / cols) / 0.12);
      return { p: at((1 - rows[j]!) * cut, a), paint: 1, skin };
    },
    back: { thickness: 0.005, color: C.lining, hem: C.slateDeep, paint: (_, j) => (j < 2 ? 0.8 : 0.3) },
  });
  thread(b, at, Array.from({ length: 19 }, (_, k) => [0.82, lerp(first + 0.25, Math.PI * 2 - first - 0.25, k / 18)] as const), 0.0015, () => skin, C.ink, 0.0018);
  // The throat latch, buttoned back on their left side.
  sheet(b, {
    nu: 5, nv: 2, color: C.slateDeep,
    at: (i, j) => ({ p: at(lerp(0.38, 0.68, j / 2), lerp(first - 0.03, 1.4, i / 5), 0.004), skin }),
    back: { thickness: 0.003, color: C.slateDeep, only: () => false },
  });
  button(b, seatOn(at, 0.53, 1.28, 0.006, skin), 0.0062);
}

export function capeAndCollar(b: MeshBuilder): void {
  capeSheet(b);
  creases(b, measured, FOLDS, RADIUS, (h, a) => capeSkin(h / LONG, a), C.cape, 0.0028);
  collar(b);
}
