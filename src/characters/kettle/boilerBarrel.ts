/** The barrel on her back: a domed drum of riveted brass sheet with its two iron hoops, plate seams and side slits. */
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { shade } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';
import { rivet } from './figureFittings';
import { fine, grid } from './gauntletsForm';

export const SKIN: Skin = [B.spine2, B.spine3, 0.6];
/** How far behind the middle of her the barrel stands. */
export const BEHIND = -0.235;
const BOTTOM = 0.91;
const TOP = 1.33;
const HOOPS = [0.952, 1.247] as const;
const AROUND = 32;
const TURN = Math.PI * 2;

/** Height, half width, half depth. */
const DRUM = curves([
  [BOTTOM, 0, 0], [0.915, 0.07, 0.06], [0.928, 0.116, 0.1], [0.95, 0.14, 0.12], [0.99, 0.149, 0.129], [1.06, 0.155, 0.134], [1.12, 0.156, 0.135],
  [1.18, 0.153, 0.133], [1.25, 0.146, 0.126], [1.283, 0.131, 0.113], [1.308, 0.102, 0.088], [1.325, 0.056, 0.049], [TOP, 0, 0],
]);

/** A place on the barrel by height and the angle from the middle of its back toward her right, `off` metres out. */
export function drum(y: number, a: number, off = 0, out = new Vector3()): Vector3 {
  return out.set(-Math.sin(a) * (DRUM(y, 1) + off), y, BEHIND - Math.cos(a) * (DRUM(y, 2) + off));
}

/** A flat place on the barrel, `u` round it and `w` up, its normal out of it. */
export function onDrum(y: number, a: number, off: number): { at: Vector3; u: Vector3; w: Vector3; skin: Skin } {
  const at = drum(y, a, off);
  const u = drum(y, a + 0.02, off).sub(drum(y, a - 0.02, off)).normalize();
  const w = drum(y + 0.005, a, off).sub(drum(y - 0.005, a, off));
  w.addScaledVector(u, -u.dot(w)).normalize();
  return { at, u, w, skin: SKIN };
}

/** The shade painted on the drum: under it, under each hoop, toward her back, and one long shape down her right side. */
function painted(y: number, a: number): number {
  const front = (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - 2.05) * -0.11;
  const under = y - 0.976 - 0.004 * Math.cos(a);
  const hoop = Math.min(...HOOPS.map((h) => (y > h ? 1 : h - 0.026 - 0.006 * Math.sin(a * 2 + 1) - y)));
  const side = Math.abs(Math.atan2(Math.sin(a - 1.02), Math.cos(a - 1.02))) * 0.135 - 0.032 * bell(y - 1.09, 0.11);
  // A glint on the dome would be a broad white spot: kept under what glints, it has none, and the drum its narrow streaks.
  return Math.min(shade(Math.min(front, under, hoop, side)), y > HOOPS[1] ? 0.94 : 1);
}

/** Rows by height; the domes are cut finer. */
const ROWS = [BOTTOM, 0.914, 0.924, 0.938, 0.952, 0.966, 0.98, 1.0, 1.03, 1.065, 1.09, 1.12, 1.15, 1.18, 1.205, 1.225, 1.25, 1.27, 1.29, 1.308, 1.32, TOP];

const ringAt = (y: number, off: number, count = AROUND): Vector3[] => Array.from({ length: count }, (_, i) => drum(y, (i * TURN) / count, off));

function hoop(b: MeshBuilder, y: number): void {
  const paint = (i: number): number => Math.min(0.94, shade((2.2 - Math.abs(Math.atan2(Math.sin((i * TURN) / AROUND), Math.cos((i * TURN) / AROUND)))) * 0.12));
  const step = (dy: number, off: number): Vector3[] => ringAt(y + dy, off);
  grid(b, [step(-0.017, -0.002), step(-0.015, 0.008)], C.ironDeep, SKIN, { closed: true, paint: () => 0.25 });
  grid(b, [step(-0.015, 0.008), step(0, 0.011), step(0.015, 0.008)], C.iron, SKIN, { closed: true, paint });
  grid(b, [step(0.015, 0.008), step(0.017, -0.002)], C.iron, SKIN, { closed: true, paint: () => 0.9 });
  // Not where it lies against her.
  for (let k = -4; k <= 4; k++) rivet(b, onDrum(y, k * 0.5, 0.0105), 0.0068, C.brassPale);
}

/** A thin line lying on the drum, from one place to another. */
function seam(b: MeshBuilder, from: readonly [y: number, a: number], to: readonly [y: number, a: number], color: number, half: number, off: number): void {
  const rows = Array.from({ length: 7 }, (_, k) => {
    const y = lerp(from[0], to[0], k / 6);
    const a = lerp(from[1], to[1], k / 6);
    const along = drum(to[0], to[1]).sub(drum(from[0], from[1]));
    const out = drum(y, a, 0.01).sub(drum(y, a));
    const side = out.cross(along).normalize().multiplyScalar(half);
    const at = drum(y, a, off);
    return [at.clone().sub(side), at.clone().add(side)];
  });
  grid(b, rows.map((r) => [r[1]!, r[0]!]), color, SKIN, { paint: () => 0.9 });
}

function seams(b: MeshBuilder): void {
  fine(b, 0, () => {
    // Where the sheets of brass are lapped, with a pale edge beside each joint.
    for (const a of [-2.2, -0.82, 0.82, 2.2]) {
      for (const [y0, y1] of [[0.97, 1.228], [1.266, 1.305]] as const) {
        seam(b, [y0, a], [y1, a], C.ink, 0.0016, 0.0016);
        seam(b, [y0, a - 0.028], [y1, a - 0.028], C.brassPale, 0.0017, 0.0014);
      }
    }
  });
  fine(b, 0.3, () => {
    for (const a of [-2.2, -0.82, 0.82, 2.2]) {
      for (const y of [1.02, 1.18]) rivet(b, onDrum(y, a + 0.085, 0.001), 0.0052, C.brassPale);
    }
  });
}

/** Three slits on each side that the fire glows through. */
function slits(b: MeshBuilder): void {
  for (const s of [-1, 1]) {
    for (const y of [1.075, 1.12, 1.165]) {
      const layer = (half: number, wide: number, off: number, color: number, glow: number): void => {
        const rows = [-1, -0.82, -0.4, 0, 0.4, 0.82, 1].map((t) => {
          const h = half * (Math.abs(t) === 1 ? 0.3 : 1);
          return [drum(y - h, s * 1.55 - t * wide, off), drum(y + h, s * 1.55 - t * wide, off)];
        });
        grid(b, rows, color, SKIN, { paint: () => 0.9, glow });
      };
      fine(b, 0.4, () => {
        layer(0.0145, 0.37, 0.005, C.brassPale, 0);
        layer(0.0095, 0.33, 0.0066, C.ink, 0);
        layer(0.0045, 0.27, 0.0082, C.plate, 1);
      });
    }
  }
}

export function barrel(b: MeshBuilder): void {
  grid(b, ROWS.map((y) => ringAt(y, 0)), C.brass, SKIN, { closed: true, paint: (i, j) => painted(ROWS[j]!, (i * TURN) / AROUND) });
  for (const y of HOOPS) hoop(b, y);
  seams(b);
  slits(b);
}
