/**
 * How their hair lies, in shares of the head from chin to crown: the hairline, and the rows that run from it over the skull
 * to the ring at the nape. The rows are one family of curves, so that each is just as wide as its neighbours leave room for.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { px, py } from '../faceTexture';
import { smooth } from '../shapes';
import { skull } from './headShape';

const RAD = Math.PI / 180;

/** Degrees from the front, the same on both sides, and how low the hair begins there: forehead, temple, over the ear, behind it, nape. */
const HAIRLINE: readonly (readonly [number, number])[] = [
  [0, 0.65], [18, 0.651], [36, 0.64], [52, 0.607], [66, 0.555], [80, 0.508], [96, 0.485], [112, 0.47], [126, 0.4], [142, 0.34], [160, 0.32], [180, 0.32],
];
const LINE_AT = HAIRLINE.map((row) => row[0]);
const LINE_H = HAIRLINE.map((row) => row[1]);

export function hairline(deg: number): number {
  const a = Math.min(180, Math.abs(deg));
  let i = 0;
  while (i < LINE_AT.length - 2 && LINE_AT[i + 1]! < a) i++;
  return smooth(LINE_H, LINE_AT, i, (a - LINE_AT[i]!) / (LINE_AT[i + 1]! - LINE_AT[i]!));
}

/** The middle of the hair's round mass. */
export const MIDDLE = new Vector3(0, 0.56, -0.04);
/** Where the ring sits. */
export const NAPE = new Vector3(0, 0.27, -0.385);

/** How far the hair stands off the skull, `t` of the way from the hairline to the ring. */
const lift = (t: number): number => lerp(0.012, 0.058, smoothstep(clamp01(t / 0.4))) + 0.042 * smoothstep(clamp01(t / 0.35)) * (1 - smoothstep(clamp01((t - 0.65) / 0.33)));

/** The place on the skull that is seen from the middle in the direction `to`. */
function seen(to: Vector3, grow: number): Vector3 {
  const angle = Math.atan2(to.x, to.z);
  const rise = Math.atan2(to.y, Math.hypot(to.x, to.z));
  let [low, high] = [0, 1];
  for (let i = 0; i < 8; i++) {
    const h = (low + high) / 2;
    const p = skull(h, angle, grow).sub(MIDDLE);
    if (Math.atan2(p.y, Math.hypot(p.x, p.z)) < rise) low = h;
    else high = h;
  }
  return skull((low + high) / 2, angle, grow);
}

/** On each side of the middle one. */
export const SIDE_ROWS = 7;
const SAMPLES = 22;

/** The curve of row `k`, which may be a fraction, from the middle one (0) to the lowest on their left (7) and on their right (-7). */
function curve(k: number): Vector3[] {
  const u = Math.abs(k) / SIDE_ROWS;
  const side = Math.sign(k);
  const deg = 92 * u;
  const from = skull(hairline(deg), deg * RAD * side).sub(MIDDLE).normalize();
  const over = 101 * RAD * u;
  const via = new Vector3(side * Math.sin(over), Math.cos(over), -0.12 - 0.42 * u * u).normalize();
  const to = NAPE.clone().setX(side * (0.02 + 0.1 * u)).sub(MIDDLE).normalize();
  // The curve goes through the middle place, not only near it.
  via.multiplyScalar(2).addScaledVector(from, -0.5).addScaledVector(to, -0.5);
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES;
    const at = from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(to, t * t);
    return seen(at, lift(t));
  });
}

/** The middle of a braid at even steps, and half its width there. */
export interface Row { path: readonly Vector3[]; half: readonly number[] }

/** Half the breadth of dark skin between two rows, `t` of the way back: more behind, where they are seen on a slant. */
const parting = (t: number): number => lerp(0.0055, 0.0145, smoothstep(clamp01((t - 0.3) / 0.35)));

export function rows(): Row[] {
  const curves = Array.from({ length: SIDE_ROWS * 2 + 3 }, (_, i) => curve(i - SIDE_ROWS - 1));
  return curves.slice(1, -1).map((path, i) => ({
    path,
    half: path.map((p, j) => {
      const along = path[Math.min(SAMPLES, j + 1)]!.clone().sub(path[Math.max(0, j - 1)]!).normalize();
      const room = [curves[i]!, curves[i + 2]!].map((next) => {
        const off = next[j]!.clone().sub(p);
        return off.addScaledVector(along, -off.dot(along)).length();
      });
      // The further to the side, the more a row hides the parting beside it from one who looks from behind.
      const aside = 1 + 0.7 * (Math.abs(i - SIDE_ROWS) / SIDE_ROWS);
      return Math.min(0.06, Math.max(0.009, (room[0]! + room[1]!) / 4 - parting(j / SAMPLES) * aside));
    }),
  }));
}

/** The shade the hair throws on the forehead: a narrow band along the hairline. */
export function browShade(g: CanvasRenderingContext2D, colour: string): void {
  const edge = Array.from({ length: 33 }, (_, i) => {
    const deg = -80 + i * 5;
    const h = hairline(deg) - 0.012 * clamp01((84 - Math.abs(deg)) / 20);
    return skull(h, deg * RAD);
  });
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(px(-0.45), py(0.9));
  for (const { x, y } of edge) g.lineTo(px(x), py(y));
  g.lineTo(px(0.45), py(0.9));
  g.closePath();
  g.fill();
}
