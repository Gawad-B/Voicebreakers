/**
 * The form of his head as one function of height and angle. All measures are shares of the head from chin to crown:
 * `x` toward his left, `h` up from the chin, `z` forward from the middle of the skull.
 */
import { Vector3 } from 'three';
import { clamp01, smoothstep } from '../../core/math';
import { smooth } from '../shapes';
import { HEAD } from './build';

const S = HEAD.height;

/** From shares of the head to metres in the rest pose. */
export const place = (x: number, h: number, z: number): Vector3 => new Vector3(x * S, HEAD.chinY + h * S, z * S);

/**
 * Height; half width; front of the middle line without the nose; how far forward the head is widest; the back, which below
 * the cheek is how far the underside of the jaw reaches; and where the side of the face ends and that underside begins.
 * Broad and square below, and a full round dome above: no hair hides it.
 */
const PROFILE: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0.1, 0.3, 0.27, 0.24, 0.27], [0.02, 0.15, 0.328, 0.24, 0.17, 0.24], [0.045, 0.19, 0.336, 0.2, 0.09, 0.2],
  [0.07, 0.22, 0.334, 0.165, 0.03, 0.165], [0.1, 0.246, 0.33, 0.12, -0.04, 0.11], [0.14, 0.272, 0.33, 0.085, -0.12, 0.05],
  [0.19, 0.297, 0.334, 0.072, -0.2, -0.01], [0.24, 0.318, 0.337, 0.078, -0.27, -0.04], [0.29, 0.334, 0.338, 0.088, -0.33, -0.05],
  [0.345, 0.346, 0.337, 0.09, -0.38, -0.05], [0.4, 0.35, 0.34, 0.084, -0.415, -0.05], [0.46, 0.348, 0.354, 0.068, -0.443, -0.05],
  [0.52, 0.347, 0.368, 0.045, -0.463, -0.05], [0.6, 0.345, 0.369, 0.015, -0.475, -0.05], [0.68, 0.337, 0.359, 0, -0.465, -0.05],
  [0.76, 0.318, 0.337, -0.015, -0.442, -0.05], [0.83, 0.289, 0.301, -0.025, -0.406, -0.05], [0.89, 0.249, 0.252, -0.032, -0.357, -0.04],
  [0.94, 0.196, 0.188, -0.037, -0.291, -0.04], [0.975, 0.134, 0.113, -0.04, -0.215, -0.04], [0.993, 0.075, 0.041, -0.04, -0.143, -0.04],
  [1, 0.01, -0.05, -0.04, -0.06, -0.04],
];
const COLUMNS = [0, 1, 2, 3, 4, 5].map((k) => PROFILE.map((row) => row[k]!));

/** [height, how far out] of the ridge of the nose: broad and a little bent, with a heavy round tip. */
const NOSE: readonly (readonly [number, number])[] = [
  [0.196, 0], [0.208, 0.022], [0.221, 0.082], [0.238, 0.114], [0.258, 0.116], [0.285, 0.09], [0.325, 0.06], [0.365, 0.034], [0.405, 0.014], [0.45, 0.004], [0.49, 0],
];
const NOSE_AT = NOSE.map((row) => row[0]);
const NOSE_OUT = NOSE.map((row) => row[1]);

/** [across, how deep] of the hollow of an eye: deepest beside the nose, so that the ball stands before its inner corner and is a wedge from the side. */
const HOLLOW: readonly (readonly [number, number])[] = [[0, 0.004], [0.03, 0.014], [0.078, 0.054], [0.125, 0.044], [0.175, 0.03], [0.25, 0.022], [0.33, 0.01], [0.5, 0]];
const HOLLOW_AT = HOLLOW.map((row) => row[0]);
const HOLLOW_IN = HOLLOW.map((row) => row[1]);
/** How high the middle of an eye lies. */
export const EYES = 0.415;

const bell = (value: number, width: number): number => Math.exp(-((value / width) ** 2));

function along(values: readonly number[], at: readonly number[], x: number): number {
  let i = 0;
  while (i < at.length - 2 && at[i + 1]! < x) i++;
  return smooth(values, at, i, clamp01((x - at[i]!) / (at[i + 1]! - at[i]!)));
}

/** How far the face stands forward of the plain skull. */
function relief(x: number, h: number): number {
  const across = Math.abs(x);
  let out = -along(HOLLOW_IN, HOLLOW_AT, Math.min(across, 0.5)) * bell(h - EYES + 0.008, h > EYES - 0.008 ? 0.04 : 0.052);
  // The heavy ridge the brows grow on, the cheekbone, and the cheek under it, that has sunk a little.
  out += 0.034 * bell(h - 0.492, 0.034) * bell(across - 0.1, 0.13);
  out += 0.03 * bell(across - 0.21, 0.085) * bell(h - 0.315, 0.055) - 0.016 * bell(across - 0.24, 0.07) * bell(h - 0.2, 0.05);
  if (h > NOSE_AT[0]! && h < NOSE_AT[NOSE_AT.length - 1]!) {
    out += Math.max(0, along(NOSE_OUT, NOSE_AT, h)) * Math.exp(-((across / (h > 0.29 ? 0.036 : 0.05)) ** 2));
  }
  out += 0.046 * bell(h - 0.236, 0.022) * bell(across - 0.07, 0.024);
  out += 0.02 * bell(h - 0.146, 0.014) * bell(x, 0.075) + 0.022 * bell(h - 0.108, 0.014) * bell(x, 0.062);
  out -= 0.012 * bell(h - 0.078, 0.014) * bell(x, 0.08);
  return out + 0.018 * bell(h - 0.036, 0.026) * bell(x, 0.085);
}

/** A point of the skin. `angle` runs from his front toward his left; `grow` stands off it. */
export function skull(h: number, angle: number, grow = 0): Vector3 {
  const at = (k: 1 | 2 | 3 | 4): number => along(COLUMNS[k]!, COLUMNS[0]!, clamp01(h));
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const front = cos >= 0;
  const soft = (c: number): number => Math.sign(c) * Math.abs(c) ** (front ? 0.95 : 0.94);
  const middle = at(3);
  const x = soft(sin) * (at(1) + grow);
  let z = middle + (front ? soft(cos) * (at(2) - middle + grow) : -Math.abs(soft(cos)) * (middle - at(4) + grow));
  if (front) z += relief(x, h) * smoothstep(clamp01(cos * 2.5));
  return new Vector3(x, h + grow * smoothstep(clamp01((h - 0.75) / 0.25)), z);
}

/** The point of the face that is seen from the front at `x`, `grow` before it. */
export function faceAt(x: number, h: number, grow = 0): Vector3 {
  const half = along(COLUMNS[1]!, COLUMNS[0]!, clamp01(h));
  const p = skull(h, Math.asin(Math.sign(x) * Math.min(1, Math.abs(x) / half) ** (1 / 0.95)));
  p.z += grow;
  return p;
}

/** Where the side of the face ends and the underside of the jaw begins. */
export const jawEdge = (h: number): number => along(COLUMNS[5]!, COLUMNS[0]!, clamp01(h));

/**
 * Where the planes of his face lie in shade from the side: below 0 in it, and by how much, as `skull` places a point. The
 * socket under the brow, the deepest; the temple, from the wreath down to the sideburn; and the sunken cheek under the cheekbone, down to
 * the beard. Each ends by itself: behind them the bald head is bare and lies in the light.
 */
export function sideShade({ x, y: h, z }: Vector3): number {
  const oval = (atZ: number, atH: number, deep: number, high: number): number =>
    (Math.hypot((z - atZ) / deep, (h - atH) / high) - 1) * Math.min(deep, high);
  const socket = Math.max(0.03 - Math.abs(x), Math.min(oval(0.29, EYES + 0.042, 0.062, 0.024), oval(0.3, EYES + 0.012, 0.03, 0.05)));
  // The hollow behind the end of the brow: a round one, that leans back as the bone does.
  const temple = Math.hypot((z - 0.075 - 0.3 * (h - 0.57)) / 0.075, (h - 0.565) / 0.105) - 1;
  const run = Math.min(1.2, (0.22 - z) / 0.24);
  const cheek = Math.max(h - 0.08 - 0.24 * Math.sign(run) * Math.abs(run) ** 1.2, -0.08 - z);
  return Math.min(12 * socket, 0.24 * temple, 2 * cheek);
}

/**
 * The light sees the face as part of a plain egg, so that nothing breaks up the cheeks; its true shape shows only in the
 * outline. Returns how much of the egg's normal to take. `at` is in metres.
 */
export function egg(at: Vector3, out: Vector3): number {
  const h = (at.y - HEAD.chinY) / S;
  const z = at.z / S;
  // Tall as an egg never is, but round on the crown, which is bare.
  const tall = 1.3 - 0.55 * smoothstep(clamp01((h - 0.6) / 0.4));
  out.set(at.x / S / 0.39 ** 2, (h - 0.45) / tall ** 2, (z + 0.03) / 0.42 ** 2).normalize();
  const under = h < 0.3 ? smoothstep(clamp01((jawEdge(h) - z) / 0.04 + 0.5)) : 0;
  return 0.96 * (1 - under);
}
