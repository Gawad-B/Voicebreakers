/** Her belts with their gears, pouch and chain, and the strap round her left thigh. */
import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { buckle, chain, gear, stud } from './clockwork';
import type { Knot } from './clockwork';
import { seatOn, shade, sheet, thread } from './figureCloth';
import type { Surface } from './figureCloth';
import { leg, trunk, trunkSkin } from './figureForm';

const HIPS = rigid(B.hips);
const body: Surface = (h, a, off = 0) => trunk(h, a, off);
const thigh: Surface = (h, a, off = 0) => leg(h, a, off);

/** The broad belt lies level, the narrow one hangs down to her left hip. */
const broad = (a: number): number => 1.112 - 0.008 * Math.cos(a);
export const slung = (a: number): number => 1.074 - 0.03 * Math.sin(a) + 0.006 * Math.cos(a);

/** A strap round a surface along a line of heights: its edges are rounded off toward the body. */
function strap(b: MeshBuilder, f: Surface, line: (a: number) => number, half: number, off: number, thick: number, cols: number,
  skin: (h: number, p: Vector3) => Skin, paint: (a: number) => number = () => 1): void {
  sheet(b, {
    nu: cols, nv: 3, closed: true, color: C.belt,
    at: (i, j) => {
      const turn = (i * Math.PI * 2) / cols;
      const a = turn > Math.PI ? turn - Math.PI * 2 : turn;
      const h = line(a) + half * [-1, -0.74, 0.74, 1][j]!;
      const p = f(h, a, j === 0 || j === 3 ? off - thick : off);
      return { p, paint: j === 0 ? 0.2 : paint(a), skin: skin(h, p) };
    },
  });
}

/** A small box of leather on the body: puffed up in the middle, flat at its edges, with a pointed flap over it. */
function pouch(b: MeshBuilder, f: Surface, h: number, a: number, wide: number, high: number, deep: number, off: number, skin: Skin): void {
  const puff = (u: number, t: number): number => off + deep * (clamp01(Math.min(u, 1 - u) * 6) * clamp01(Math.min(t * 5, (1 - t) * 8))) ** 0.45;
  const at = (u: number, t: number, more: number): Vector3 => f(h + (t - 1) * high, a + (u - 0.5) * wide * (1 - 0.12 * (1 - t)), puff(u, t) + more);
  sheet(b, { nu: 8, nv: 7, color: C.belt, at: (i, j) => ({ p: at(i / 8, j / 7, 0), paint: shade((j / 7 < 0.62 ? 0.52 - 0.12 * Math.abs(i / 8 - 0.5) - j / 7 : 0.4) * high), skin }) });
  sheet(b, {
    nu: 8, nv: 4, color: C.belt,
    at: (i, j) => {
      const u = i / 8;
      const low = 0.62 - 0.26 * (1 - Math.abs(u - 0.5) * 2) ** 0.8;
      return { p: at(lerp(-0.03, 1.03, u), lerp(low, 1.02, j / 4), 0.0035), skin };
    },
    back: { thickness: 0.003, color: C.belt, only: () => false },
  });
  stud(b, seatOn((y, x, o = 0) => at(x, y, o), 0.46, 0.5, 0.005, skin), 0.0052);
}

/**
 * A chain hung from one place on the belts to another, in one even bow `sag` deep. The lower it hangs the more it goes with
 * the thigh under it: a leg that rises carries the bow and neither swallows nor tears it.
 */
function bow(b: MeshBuilder, from: readonly [height: number, angle: number], to: readonly [height: number, angle: number], sag: number, off: number): void {
  const bone = from[1] + to[1] > 0 ? B.thighL : B.thighR;
  chain(b, Array.from({ length: 13 }, (_, k): Knot => {
    const t = k / 12;
    const deep = 4 * t * (1 - t);
    const h = lerp(from[0], to[0], t) - sag * deep;
    // Below the hips the thigh stands further forward than they do.
    const p = trunk(Math.max(1.0, h), lerp(from[1], to[1], t), off + 0.016 * deep + 0.14 * Math.max(0, 1.0 - h));
    return { p: p.setY(h), skin: [B.hips, bone, 0.62 * deep ** 1.3] };
  }), 0.016);
}

export function belts(b: MeshBuilder): void {
  const spine = (h: number): Skin => trunkSkin(h - 0.012);
  // Where the narrow one leaves from under the broad one it lies in its shade.
  strap(b, body, slung, 0.0165, 0.0135, 0.005, 44, () => HIPS, (a) => shade(broad(a) - 0.024 - slung(a) - 0.0165 + 0.012));
  strap(b, body, broad, 0.0215, 0.0148, 0.0055, 44, spine);
  // Stitches along the broad belt, and the loops that hold it.
  for (const s of [1, -1]) {
    const edge = Array.from({ length: 12 }, (_, k) => 0.36 + k * 0.23).map((a) => [broad(a) + s * 0.0155, a] as const);
    thread(b, body, edge, 0.0014, (p) => spine(p.y), C.ink, 0.0156);
    thread(b, body, edge.map(([h, a]) => [h, -a] as const), 0.0014, (p) => spine(p.y), C.ink, 0.0156);
  }
  for (const a of [0.62, -0.7, 2.3, -2.3]) {
    sheet(b, {
      nu: 2, nv: 1, color: C.belt,
      at: (i, j) => ({ p: trunk(broad(a) + (j - 0.5) * 0.049, a + (i - 1) * 0.055, i === 1 ? 0.0192 : 0.018), skin: spine(1.112) }),
      back: { thickness: 0.005, color: C.belt, only: () => false },
    });
  }
  gear(b, seatOn(body, broad(0) - 0.001, 0, 0.0195, spine(1.112)), { radius: 0.036, teeth: 8, depth: 0.011, star: true });
  gear(b, seatOn(body, slung(1.42) - 0.002, 1.42, 0.0195, HIPS), { radius: 0.031, teeth: 8, depth: 0.01 });

  pouch(b, body, 1.05, 1.0, 0.42, 0.058, 0.016, 0.01, [B.hips, B.thighL, 0.25]);
  bow(b, [1.084, 0.27], [1.034, 1.36], 0.098, 0.022);
  bow(b, [1.092, -0.42], [1.062, -1.24], 0.05, 0.021);

  // Round the left thigh.
  const thighBone = rigid(B.thighL);
  const tilt = (a: number): number => 0.775 - 0.008 * Math.cos(a) - 0.004 * Math.sin(a);
  strap(b, thigh, tilt, 0.0175, 0.008, 0.005, 26, () => thighBone);
  const low = (a: number): number => tilt(a) - 0.0125;
  const line = Array.from({ length: 14 }, (_, k) => k * 0.42 - 2.7);
  thread(b, thigh, line.map((a) => [low(a), a] as const), 0.0013, () => thighBone, C.ink, 0.0105);
  thread(b, thigh, line.map((a) => [low(a) + 0.025, a] as const), 0.0013, () => thighBone, C.ink, 0.0105);
  buckle(b, seatOn(thigh, tilt(0.1), 0.1, 0.013, thighBone), 0.036, 0.042);
  pouch(b, thigh, 0.798, 1.45, 0.52, 0.055, 0.011, 0.009, thighBone);
}

