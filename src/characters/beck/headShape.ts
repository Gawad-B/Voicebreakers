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
 * Long and square: straight sides, a corner to the jaw and a broad flat chin.
 */
const PROFILE: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0.112, 0.312, 0.28, 0.245, 0.28], [0.018, 0.162, 0.342, 0.25, 0.18, 0.25], [0.042, 0.203, 0.35, 0.208, 0.1, 0.208],
  [0.068, 0.234, 0.341, 0.168, 0.035, 0.165], [0.096, 0.258, 0.332, 0.118, -0.03, 0.105], [0.132, 0.273, 0.331, 0.076, -0.12, 0.035],
  [0.18, 0.285, 0.333, 0.066, -0.2, -0.03], [0.23, 0.293, 0.335, 0.078, -0.27, -0.05], [0.28, 0.304, 0.335, 0.092, -0.32, -0.05],
  [0.33, 0.312, 0.334, 0.096, -0.36, -0.05], [0.38, 0.315, 0.338, 0.09, -0.39, -0.05], [0.44, 0.314, 0.354, 0.072, -0.415, -0.05],
  [0.51, 0.314, 0.366, 0.045, -0.435, -0.05], [0.6, 0.315, 0.366, 0.015, -0.445, -0.05], [0.68, 0.31, 0.354, 0, -0.437, -0.05],
  [0.76, 0.294, 0.33, -0.015, -0.412, -0.05], [0.83, 0.267, 0.294, -0.025, -0.376, -0.05], [0.89, 0.229, 0.245, -0.032, -0.33, -0.04],
  [0.94, 0.18, 0.182, -0.037, -0.268, -0.04], [0.975, 0.123, 0.108, -0.04, -0.2, -0.04], [0.993, 0.07, 0.038, -0.04, -0.135, -0.04],
  [1, 0.01, -0.05, -0.04, -0.06, -0.04],
];
const COLUMNS = [0, 1, 2, 3, 4, 5].map((k) => PROFILE.map((row) => row[k]!));

/** [height, how far out] of the ridge of the nose: long and straight, with the bump of an old break below the bridge. */
const NOSE: readonly (readonly [number, number])[] = [
  [0.148, 0], [0.159, 0.026], [0.171, 0.084], [0.187, 0.115], [0.206, 0.112], [0.235, 0.094], [0.262, 0.083], [0.286, 0.079], [0.308, 0.063], [0.336, 0.034], [0.37, 0.013], [0.41, 0.003], [0.45, 0],
];
const NOSE_AT = NOSE.map((row) => row[0]);
const NOSE_OUT = NOSE.map((row) => row[1]);

/** [across, how deep] of the hollow of an eye: deepest beside the nose, so that the ball stands before its inner corner and is a wedge from the side. */
const HOLLOW: readonly (readonly [number, number])[] = [[0, 0.004], [0.028, 0.014], [0.072, 0.056], [0.118, 0.045], [0.165, 0.031], [0.235, 0.024], [0.31, 0.012], [0.5, 0]];
const HOLLOW_AT = HOLLOW.map((row) => row[0]);
const HOLLOW_IN = HOLLOW.map((row) => row[1]);
/** How high the middle of an eye lies. */
export const EYES = 0.352;

const bell = (value: number, width: number): number => Math.exp(-((value / width) ** 2));

function along(values: readonly number[], at: readonly number[], x: number): number {
  let i = 0;
  while (i < at.length - 2 && at[i + 1]! < x) i++;
  return smooth(values, at, i, clamp01((x - at[i]!) / (at[i + 1]! - at[i]!)));
}

/** How far the face stands forward of the plain skull. */
function relief(x: number, h: number): number {
  const across = Math.abs(x);
  let out = -along(HOLLOW_IN, HOLLOW_AT, Math.min(across, 0.5)) * bell(h - EYES + 0.008, h > EYES - 0.008 ? 0.04 : 0.05);
  // The heavy ridge of the brow, the high cheekbone, and the hollow cheek under it.
  out += 0.03 * bell(h - 0.426, 0.03) * bell(across - 0.1, 0.13);
  out += 0.034 * bell(across - 0.205, 0.075) * bell(h - 0.278, 0.045) - 0.026 * bell(across - 0.215, 0.065) * bell(h - 0.175, 0.05);
  if (h > NOSE_AT[0]! && h < NOSE_AT[NOSE_AT.length - 1]!) {
    out += Math.max(0, along(NOSE_OUT, NOSE_AT, h)) * Math.exp(-((across / (h > 0.23 ? 0.03 : 0.036)) ** 2));
  }
  out += 0.034 * bell(h - 0.18, 0.018) * bell(across - 0.054, 0.02);
  out += 0.019 * bell(h - 0.114, 0.012) * bell(x, 0.07) + 0.02 * bell(h - 0.084, 0.012) * bell(x, 0.06);
  out -= 0.015 * bell(h - 0.06, 0.012) * bell(x, 0.08);
  // Two halves to the chin.
  return out + 0.02 * bell(h - 0.028, 0.024) * (bell(x, 0.1) - 0.5 * bell(x, 0.018));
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
 * socket under the brow is as deep as shade; the temple behind the brow and the hollow under the cheekbone stay a half tone.
 */
export function sideShade({ x, y: h, z }: Vector3): number {
  const oval = (atZ: number, atH: number, deep: number, high: number): number =>
    (Math.hypot((z - atZ) / deep, (h - atH) / high) - 1) * Math.min(deep, high);
  const socket = Math.max(0.03 - Math.abs(x), Math.min(oval(0.285, EYES + 0.04, 0.06, 0.022), oval(0.3, EYES + 0.012, 0.028, 0.046)));
  const temple = Math.hypot((z - 0.085 - 0.3 * (h - 0.52)) / 0.07, (h - 0.52) / 0.1) - 1;
  // Long and leaning, from before the ear down toward the corner of the mouth.
  const [back, up] = [z - 0.165, h - 0.178];
  const cheek = Math.hypot((back * 0.8 - up * 0.6) / 0.105, (back * 0.6 + up * 0.8) / 0.036) - 1;
  return Math.min(12 * socket, 0.19 * temple, 0.19 * cheek);
}

/**
 * The light sees the face as part of a plain egg, so that nothing breaks up the cheeks; its true shape shows only in the
 * outline. Returns how much of the egg's normal to take. `at` is in metres.
 */
export function egg(at: Vector3, out: Vector3): number {
  const h = (at.y - HEAD.chinY) / S;
  const z = at.z / S;
  // Tall as an egg never is: the face must not turn from the light toward the chin.
  out.set(at.x / S / 0.37 ** 2, (h - 0.45) / 1.3 ** 2, (z + 0.03) / 0.42 ** 2).normalize();
  const under = h < 0.3 ? smoothstep(clamp01((jawEdge(h) - z) / 0.04 + 0.5)) : 0;
  return 0.96 * (1 - under);
}
