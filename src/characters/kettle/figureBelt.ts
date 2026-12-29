/** The broad belt with the valve wheel for a buckle, and what hangs from it on her right hip: a spanner and a pouch. */
import { Vector2, Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { plate } from '../voss/clockworkKit';
import { seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { button, fine, rivet, strap, valveWheel } from './figureFittings';
import { trunk, trunkSkin } from './figureForm';

const body: Surface = (h, a, off = 0) => trunk(h, a, off);
/** Its middle: a little lower in front. */
const line = (a: number): number => 0.984 - 0.006 * Math.cos(a);
const HALF = 0.0225;
const OFF = 0.0145;
const beltSkin = (h: number): Skin => trunkSkin(h - 0.012);

function leather(b: MeshBuilder): void {
  strap(b, body, { line, half: HALF, off: OFF, thick: 0.006, cols: 36, color: C.belt, skin: (h) => beltSkin(h) });
  for (const s of [1, -1]) {
    const edge = Array.from({ length: 27 }, (_, k) => lerp(0.4, Math.PI * 2 - 0.4, k / 26)).map((a) => [line(a) + s * 0.0155, a] as const);
    thread(b, body, edge, 0.0014, (p) => beltSkin(p.y), C.ink, OFF + 0.0008);
  }
  // Loops of the trousers that hold it.
  for (const a of [0.72, -0.72, 2.35, -2.35]) {
    sheet(b, {
      nu: 2, nv: 1, color: C.trousers,
      at: (i, j) => ({ p: trunk(line(a) + (j - 0.5) * 0.054, a + (i - 1) * 0.055, i === 1 ? OFF + 0.0042 : OFF + 0.003), skin: beltSkin(line(a)) }),
      back: { thickness: 0.004, color: C.trousers, only: () => false },
    });
  }
  // Behind the wheel an iron plate, wider than it is high.
  const seat = seatOn(body, line(0), 0, OFF + 0.001, beltSkin(line(0)));
  const [w, h, cut] = [0.031, 0.0205, 0.007];
  const shape = [[-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]].map(([x, y]) => new Vector2(x!, y!));
  fine(b, 0.5, () => plate(b, seat, [shape], { h0: -0.006, h1: 0.002, bevel: 0.0014, color: C.iron, edge: C.iron, skin: seat.skin }));
  valveWheel(b, { ...seat, at: body(line(0), 0, OFF + 0.002) }, 0.04);
}

/** Hung things go a little with the thigh under them. */
const HUNG: Skin = [B.hips, B.thighR, 0.42];

/** A small open-ended spanner through a leather loop: ring up, jaw down. */
function spanner(b: MeshBuilder): void {
  const seat: Seat = seatOn(body, 0.917, -0.98, 0.0165, HUNG, Math.PI + 0.12);
  const outline = [[-0.0042, -0.04], [0.0042, -0.04], [0.0052, 0.036], [0.013, 0.043], [0.0145, 0.053], [0.0095, 0.0645], [0.0045, 0.0625], [0.0045, 0.0515], [-0.0045, 0.0515], [-0.0045, 0.0625], [-0.0095, 0.0645], [-0.0145, 0.053], [-0.013, 0.043], [-0.0052, 0.036]]
    .map(([x, y]) => new Vector2(x!, y!));
  const ring = (r: number, back: boolean): Vector2[] => {
    const points = Array.from({ length: 12 }, (_, k) => new Vector2(Math.cos((k * Math.PI) / 6) * r, -0.049 + Math.sin((k * Math.PI) / 6) * r));
    return back ? points.reverse() : points;
  };
  fine(b, 0.5, () => {
    plate(b, seat, [outline], { h0: 0, h1: 0.0055, bevel: 0.0014, color: C.brass, edge: C.brassPale, skin: HUNG });
    plate(b, seat, [ring(0.0118, false), ring(0.0058, true)], { h0: 0, h1: 0.0062, bevel: 0.0013, color: C.brass, edge: C.brassPale, skin: HUNG });
  });
  // The loop from the belt that holds it.
  sheet(b, {
    nu: 3, nv: 3, color: C.belt,
    at: (i, j) => ({ p: trunk(lerp(0.931, 0.978, j / 3), -0.985 + (i / 3 - 0.5) * 0.2, i === 0 || i === 3 ? 0.0185 : 0.0245), skin: HUNG, paint: shade(0.958 - lerp(0.931, 0.978, j / 3)) }),
    back: { thickness: 0.004, color: C.belt, only: () => false },
  });
}

/** Puffed up in the middle, flat at its edges, with a flap over it and a brass knob. */
function pouch(b: MeshBuilder): void {
  const [top, mid, wide, high, deep, off] = [0.968, -1.72, 0.52, 0.084, 0.026, 0.017];
  const puff = (u: number, t: number): number => off + deep * (clamp01(Math.min(u, 1 - u) * 6) * clamp01(Math.min(t * 5, (1 - t) * 8))) ** 0.45;
  const at = (u: number, t: number, more: number): Vector3 => trunk(top + (t - 1) * high, mid + (u - 0.5) * wide * (1 - 0.1 * (1 - t)), puff(u, t) + more);
  const flap = (u: number): number => 0.5 - 0.16 * (1 - Math.abs(u - 0.5) * 2) ** 0.7;
  sheet(b, { nu: 9, nv: 8, color: C.belt, at: (i, j) => ({ p: at(i / 9, j / 8, 0), paint: shade((flap(i / 9) - 0.1 - j / 8) * high), skin: HUNG }) });
  sheet(b, {
    nu: 9, nv: 4, color: C.belt,
    at: (i, j) => ({ p: at(lerp(-0.03, 1.03, i / 9), lerp(flap(i / 9), 1.02, j / 4), 0.0036), skin: HUNG }),
    back: { thickness: 0.0032, color: C.belt, only: () => false },
  });
  const on: Surface = (y, x, o = 0) => at(x, y, o);
  thread(b, on, Array.from({ length: 11 }, (_, k) => [flap(k / 10) + 0.06, lerp(0.02, 0.98, k / 10)] as const), 0.0013, () => HUNG, C.ink, 0.0046);
  button(b, seatOn(on, 0.45, 0.5, 0.005, HUNG), 0.0068);
  for (const u of [0.2, 0.8]) rivet(b, seatOn(on, 0.9, u, 0.004, HUNG), 0.0036, C.brass);
}

export function belt(b: MeshBuilder): void {
  leather(b);
  spanner(b);
  pouch(b);
}
