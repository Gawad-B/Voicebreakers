/**
 * The form of their head as one function of height and angle. All measures are shares of the head from chin to crown:
 * `x` toward their left, `h` up from the chin, `z` forward from the middle of the skull.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { smooth } from '../shapes';
import { HEAD } from './build';

const S = HEAD.height;

/** From shares of the head to metres in the rest pose. */
export const place = (x: number, h: number, z: number): Vector3 => new Vector3(x * S, HEAD.chinY + h * S, z * S);

/**
 * Height; half width; front of the middle line without the nose; how far forward the head is widest, which is the
 * cheekbone and, below it, the edge of the jaw; the back, which below the cheek is how far the underside of the jaw
 * reaches; and where the side of the face ends and that underside begins. Broad cheekbones, full cheeks and a round jaw with a firm chin.
 */
const PROFILE: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0.062, 0.306, 0.283, 0.26, 0.283], [0.013, 0.114, 0.329, 0.26, 0.215, 0.26], [0.033, 0.165, 0.339, 0.23, 0.15, 0.23],
  [0.065, 0.214, 0.334, 0.17, 0.06, 0.17], [0.093, 0.246, 0.327, 0.115, -0.01, 0.115], [0.124, 0.273, 0.33, 0.07, -0.08, 0.06],
  [0.18, 0.305, 0.333, 0.06, -0.17, -0.01], [0.229, 0.323, 0.333, 0.08, -0.23, -0.04], [0.283, 0.332, 0.331, 0.1, -0.29, -0.05],
  [0.338, 0.334, 0.328, 0.112, -0.34, -0.05], [0.392, 0.33, 0.333, 0.112, -0.38, -0.05], [0.45, 0.323, 0.351, 0.103, -0.405, -0.05],
  [0.52, 0.315, 0.366, 0.08, -0.427, -0.05], [0.61, 0.311, 0.367, 0.03, -0.435, -0.05], [0.7, 0.3, 0.344, 0, -0.425, -0.05],
  [0.8, 0.27, 0.29, -0.03, -0.38, -0.05], [0.88, 0.218, 0.224, -0.045, -0.31, -0.045], [0.94, 0.155, 0.158, -0.04, -0.23, -0.04],
  [0.98, 0.09, 0.088, -0.035, -0.15, -0.035], [1, 0.012, -0.01, -0.03, -0.05, -0.03],
];
const COLUMNS = [0, 1, 2, 3, 4, 5].map((k) => PROFILE.map((row) => row[k]!));

/** [height, how far out] of the ridge of the nose: strong, from a low bridge to a full round tip, a short way back under it. */
const NOSE: readonly (readonly [number, number])[] = [
  [0.156, 0], [0.166, 0.03], [0.178, 0.064], [0.192, 0.08], [0.211, 0.083], [0.232, 0.076], [0.262, 0.058], [0.3, 0.039], [0.345, 0.021], [0.39, 0.008], [0.43, 0],
];
const NOSE_AT = NOSE.map((row) => row[0]);
const NOSE_OUT = NOSE.map((row) => row[1]);

/** [across, how deep] of the hollow of an eye: deepest beside the nose, so that the ball stands before its inner corner and is a wedge from the side. */
const HOLLOW: readonly (readonly [number, number])[] = [[0, 0], [0.025, 0.01], [0.068, 0.054], [0.115, 0.04], [0.16, 0.027], [0.24, 0.02], [0.31, 0.012], [0.5, 0]];
const HOLLOW_AT = HOLLOW.map((row) => row[0]);
const HOLLOW_IN = HOLLOW.map((row) => row[1]);
/** How high the middle of an eye lies. */
export const EYES = 0.385;
/** And the upper lid above that. */
const LID = 0.05;

const bell = (value: number, width: number): number => Math.exp(-((value / width) ** 2));

function along(values: readonly number[], at: readonly number[], x: number): number {
  let i = 0;
  while (i < at.length - 2 && at[i + 1]! < x) i++;
  return smooth(values, at, i, clamp01((x - at[i]!) / (at[i + 1]! - at[i]!)));
}

/** How far the face stands forward of the plain skull. */
function relief(x: number, h: number): number {
  const across = Math.abs(x);
  // The hollow of the eyes, gone again where the brow lies, or it would bend that; from beside the nose out to the temple, and the full cheek below it.
  let out = -along(HOLLOW_IN, HOLLOW_AT, Math.min(across, 0.5)) * bell(h - EYES + 0.012, h > EYES - 0.012 ? 0.038 : 0.05);
  out += 0.036 * bell(across - 0.2, 0.09) * bell(h - 0.262, 0.06);
  if (h > NOSE_AT[0]! && h < NOSE_AT[NOSE_AT.length - 1]!) {
    out += Math.max(0, along(NOSE_OUT, NOSE_AT, h)) * Math.exp(-((across / lerp(0.05, 0.03, smoothstep((h - 0.2) / 0.08))) ** 2));
  }
  // The upper lip, and the lower one, fuller; the hollow under it, and the chin.
  out += 0.02 * bell(h - 0.133, 0.0125) * bell(x, 0.06) + 0.022 * bell(h - 0.103, 0.014) * bell(x, 0.055);
  out -= 0.013 * bell(h - 0.074, 0.013) * bell(x, 0.062);
  return out + 0.016 * bell(h - 0.034, 0.021) * bell(x, 0.062);
}

/** A point of the skin. `angle` runs from their front toward their left; `grow` stands off it. */
export function skull(h: number, angle: number, grow = 0): Vector3 {
  const at = (k: 1 | 2 | 3 | 4): number => along(COLUMNS[k]!, COLUMNS[0]!, clamp01(h));
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const front = cos >= 0;
  const soft = (c: number): number => Math.sign(c) * Math.abs(c) ** (front ? 0.98 : 0.94);
  const middle = at(3);
  const x = soft(sin) * (at(1) + grow);
  let z = middle + (front ? soft(cos) * (at(2) - middle + grow) : -Math.abs(soft(cos)) * (middle - at(4) + grow));
  if (front) z += relief(x, h) * smoothstep(clamp01(cos * 2.5));
  return new Vector3(x, h + grow * smoothstep(clamp01((h - 0.75) / 0.25)), z);
}

/** Where the side of the face ends and the underside of the jaw begins. */
export const jawEdge = (h: number): number => along(COLUMNS[5]!, COLUMNS[0]!, clamp01(h));

/**
 * Where the planes of their face lie in shade from the side: below 0 in it, and by how much, as `skull` places a point. Three
 * large shapes: the socket between brow, nose and eye, the deepest; the temple, on a slant from the ear to the forehead; and
 * a slim curve from the ear under the cheekbone, that runs out along the jaw before it comes below the eye.
 */
export function sideShade({ x, y: h, z }: Vector3): number {
  const oval = (atZ: number, atH: number, deep: number, high: number): number =>
    (Math.hypot((z - atZ) / deep, (h - atH) / high) - 1) * Math.min(deep, high);
  const socket = Math.max(0.022 - Math.abs(x), Math.min(oval(0.285, EYES + LID, 0.055, 0.026), oval(0.3, EYES + LID * 0.45, 0.03, 0.05)));
  const temple = (z - 0.03 - 0.72 * (h - EYES - 0.06)) * 0.8;
  // One smooth line and no lower edge of its own: below it comes the shade of the jaw.
  const run = Math.min(1.2, (0.21 - z) / 0.26);
  const cheek = h - 0.05 - 0.26 * Math.sign(run) * Math.abs(run) ** 1.25;
  return Math.min(12 * socket, 3 * temple, 3 * cheek);
}

/**
 * The light sees the face as part of a plain egg, so that nothing breaks up the cheeks; its true shape shows only in the
 * outline. Returns how much of the egg's normal to take. `at` is in metres.
 */
export function egg(at: Vector3, out: Vector3): number {
  const h = (at.y - HEAD.chinY) / S;
  const z = at.z / S;
  // Tall as an egg never is: the face must not turn from the light toward the chin.
  out.set(at.x / S / 0.36 ** 2, (h - 0.45) / 1.3 ** 2, (z + 0.02) / 0.4 ** 2).normalize();
  const under = h < 0.3 ? smoothstep(clamp01((jawEdge(h) - z) / 0.04 + 0.5)) : 0;
  return 0.96 * (1 - under);
}
