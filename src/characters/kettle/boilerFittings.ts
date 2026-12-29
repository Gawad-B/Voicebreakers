/** What is mounted on the barrel: the dial, the fire door, the two chimneys and the bent pipe with its valve. */
import { Vector2, Vector3 } from 'three';
import type { MeshBuilder } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { facet, lathe, normalOf, plate, spot } from '../voss/clockworkKit';
import { shade } from '../voss/figureCloth';
import { BEHIND, SKIN, onDrum } from './boilerBarrel';
import { C } from './build';
import { rivet, valveWheel } from './figureFittings';
import { fine, grid, tube } from './gauntletsForm';

const TURN = Math.PI * 2;
const BACK = { u: new Vector3(-1, 0, 0), w: new Vector3(0, 1, 0) };
const facingBack = (y: number, z: number): Seat => ({ at: new Vector3(0, y, z), ...BACK, skin: SKIN });
const rect = (x0: number, y0: number, x1: number, y1: number): Vector2[] => [new Vector2(x0, y0), new Vector2(x1, y0), new Vector2(x1, y1), new Vector2(x0, y1)];

/** A pointed needle or mark on the face, at a clock angle from `from` to `to` out from the middle. */
function hand(b: MeshBuilder, s: Seat, a: number, from: number, to: number, half: number, h: number, color: number): void {
  const n = normalOf(s);
  const p = (along: number, side: number, up: number): Vector3 => spot(s, n, Math.sin(a) * along + Math.cos(a) * side, Math.cos(a) * along - Math.sin(a) * side, h + up);
  const near = from + (to - from) * 0.25;
  const [tail, tip, right, left, ridge] = [p(from, 0, 0), p(to, 0, 0), p(near, half, 0), p(near, -half, 0), p(near, 0, 0.0016)];
  for (const [u, v] of [[tail, right], [right, tip], [tip, left], [left, tail]] as const) facet(b, u, v, ridge, color, s.skin);
}

/** The white dial, 12 cm across, with its marks and the red needle high up toward the end of them. */
function dial(b: MeshBuilder): void {
  const s = facingBack(1.152, BEHIND - 0.137);
  fine(b, 0.55, () => {
    lathe(b, s, [[0.064, -0.02], [0.064, 0.006, C.brassDeep], [0.06, 0.013, C.brassPale], [0.0525, 0.013], [0.0485, 0.007, C.brassDeep], [0, 0.007, C.dial]], 30, C.brass, SKIN);
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10 - 0.5) * 4.4;
      const long = i % 5 === 0;
      hand(b, s, a, long ? 0.029 : 0.035, 0.046, long ? 0.0032 : 0.0019, 0.0078, i > 7 ? C.plate : C.ink);
    }
    hand(b, s, 0.85, -0.012, 0.042, 0.0045, 0.0092, C.plate);
    lathe(b, { ...s, at: spot(s, normalOf(s), 0, 0, 0.007) }, [[0.0075, 0], [0.0065, 0.0055, C.ink], [0, 0.007, C.brassPale]], 10, C.ink, SKIN);
    for (let k = 0; k < 4; k++) {
      const a = ((k + 0.5) * TURN) / 4;
      rivet(b, { ...s, at: spot(s, normalOf(s), Math.cos(a) * 0.0565, Math.sin(a) * 0.0565, 0.0125) }, 0.0036, C.brass);
    }
  });
}

/** The round fire door low at the back, its grille glowing. */
function door(b: MeshBuilder): void {
  const s = facingBack(1.027, BEHIND - 0.138);
  fine(b, 0.6, () => {
    lathe(b, s, [[0.052, -0.02], [0.052, 0.005, C.ironDeep], [0.048, 0.011, C.iron], [0.037, 0.011, C.iron], [0.034, 0.004, C.ironDeep]], 24, C.iron, SKIN);
    lathe(b, s, [[0.035, 0.0045], [0, 0.0045, C.ink]], 24, C.ink, SKIN);
    const n = normalOf(s);
    // The fire behind the bars.
    const fire = Array.from({ length: 17 }, (_, i) => {
      const a = (i * TURN) / 16;
      return spot(s, n, Math.cos(a) * 0.029, Math.sin(a) * 0.029, 0.0052);
    });
    grid(b, [fire, fire.map(() => spot(s, n, 0, 0, 0.0056))], C.plate, SKIN, { glow: 1, paint: () => 0.9 });
    for (const x of [-0.0165, 0, 0.0165]) {
      const half = Math.sqrt(0.035 ** 2 - x * x);
      plate(b, s, [rect(x - 0.0033, -half, x + 0.0033, half)], { h0: 0.005, h1: 0.0095, bevel: 0.0012, color: C.iron, skin: SKIN });
    }
    // Its hinge and the latch.
    plate(b, s, [rect(0.043, -0.02, 0.06, 0.02)], { h0: 0.004, h1: 0.013, bevel: 0.0025, color: C.ironDeep, edge: C.iron, skin: SKIN });
    plate(b, s, [rect(-0.064, -0.006, -0.038, 0.006)], { h0: 0.008, h1: 0.017, bevel: 0.0025, color: C.brass, edge: C.brassPale, skin: SKIN });
    for (let k = 0; k < 6; k++) {
      const a = ((k + 0.5) * TURN) / 6;
      rivet(b, { ...s, at: spot(s, n, Math.cos(a) * 0.043, Math.sin(a) * 0.043, 0.0112) }, 0.0035, C.brassPale);
    }
  });
}

/** The chimneys' mouths, the highest the boiler reaches. */
export const CHIMNEY_TOP = 1.455;

/** A short iron chimney that leans outward and back, out of the way of her bun, with a collar at its foot and a flared brass rim; its mouth glows. */
function chimney(b: MeshBuilder, side: number): void {
  const foot = new Vector3(side * 0.085, 1.279, BEHIND - 0.045);
  const mouth = new Vector3(side * 0.172, CHIMNEY_TOP - 0.008, BEHIND - 0.12);
  const axis = mouth.clone().sub(foot);
  const long = axis.length();
  axis.normalize();
  const u = new Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  const f: Seat = { at: foot, u, w: new Vector3().crossVectors(axis, u), skin: SKIN };
  lathe(b, f, [[0.036, 0], [0.036, 0.04, C.brassDeep], [0.032, 0.049, C.brassPale], [0.027, 0.052]], 14, C.brass, SKIN);
  lathe(b, f, [[0.027, 0.045], [0.0285, long - 0.03, C.iron]], 14, C.iron, SKIN);
  lathe(b, f, [[0.031, long * 0.62], [0.031, long * 0.62 + 0.012, C.ironDeep], [0.0285, long * 0.62 + 0.014, C.iron]], 14, C.ironDeep, SKIN);
  lathe(b, f, [[0.028, long - 0.035], [0.033, long - 0.03, C.brassDeep], [0.033, long - 0.018], [0.041, long - 0.002], [0.04, long + 0.004, C.brassPale],
    [0.031, long + 0.004, C.brassPale], [0.025, long - 0.006, C.brassDeep], [0.023, long - 0.02, C.ironDeep]], 14, C.brass, SKIN);
  const n = normalOf(f);
  const ring = (r: number, h: number): Vector3[] => Array.from({ length: 11 }, (_, i) => {
    const a = (i * TURN) / 10;
    return spot(f, n, Math.cos(a) * r, Math.sin(a) * r, h);
  });
  grid(b, [ring(0.0235, long - 0.019), ring(0.0005, long - 0.019)], C.ink, SKIN, { glow: 1 });
}

/** A round collar where the pipe leaves the barrel. */
function flange(b: MeshBuilder, at: Vector3, toward: Vector3): void {
  const axis = toward.clone().sub(at).normalize();
  const u = new Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize();
  lathe(b, { at, u, w: new Vector3().crossVectors(axis, u) }, [[0.026, -0.004], [0.026, 0.012, C.brassDeep], [0.021, 0.018, C.brassPale], [0.015, 0.018]], 14, C.brass, SKIN);
}

/** The bent pipe from the top of the barrel down to its side, over her right shoulder blade, with a valve wheel on it. */
function pipe(b: MeshBuilder): void {
  const bends = ([[-0.092, 1.292, BEHIND + 0.035], [-0.122, 1.34, BEHIND + 0.042], [-0.168, 1.343, BEHIND + 0.042], [-0.195, 1.315, BEHIND + 0.037],
    [-0.2, 1.262, BEHIND + 0.025], [-0.188, 1.218, BEHIND + 0.012], [-0.132, 1.207, BEHIND]] as const).map(([x, y, z]) => new Vector3(x, y, z));
  const path: Vector3[] = [];
  const pick = (i: number): Vector3 => bends[Math.max(0, Math.min(bends.length - 1, i))]!;
  for (let i = 0; i + 1 < bends.length; i++) {
    for (let k = i === 0 ? 0 : 1; k <= 3; k++) {
      const t = k / 3;
      const [p, q, r, s] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
      path.push(new Vector3(...(['x', 'y', 'z'] as const).map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t
        + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t))));
    }
  }
  tube(b, path, path.map(() => 0.0155), { sides: 10, color: C.brassDeep, skin: SKIN, paint: (i) => shade((Math.cos((i * TURN) / 10 - 2.4) + 0.5) * 0.03) });
  // The sockets that join its lengths.
  for (const at of [4, 13]) {
    tube(b, [path[at - 1]!, path[at - 1]!, path[at + 1]!, path[at + 1]!], [0.015, 0.0195, 0.0195, 0.015], { sides: 10, color: C.brass, skin: SKIN });
  }
  flange(b, bends[0]!, bends[1]!);
  flange(b, onDrum(1.207, 1.55, -0.002).at, bends[5]!);
  const n = new Vector3(-0.55, 0, -0.83);
  const u = new Vector3(-n.z, 0, n.x);
  const seat: Seat = { at: path[11]!.clone().addScaledVector(n, 0.016), u, w: new Vector3(0, 1, 0), skin: SKIN };
  lathe(b, { ...seat, at: path[11]! }, [[0.019, -0.017], [0.019, 0.019, C.brass], [0.008, 0.022, C.brassPale], [0.006, 0.024]], 10, C.brass, SKIN);
  valveWheel(b, { ...seat, at: path[11]!.clone().addScaledVector(normalOf(seat), 0.012) }, 0.033);
}

export function fittings(b: MeshBuilder): void {
  dial(b);
  door(b);
  for (const side of [-1, 1]) chimney(b, side);
  pipe(b);
}
