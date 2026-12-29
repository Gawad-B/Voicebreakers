/** The flat wooden case for her puppets, high on her back on a leather strap: two rods look out of it, a paper moon is pasted on its lid. */
import { Vector2, Vector3 } from 'three';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { band } from '../adaro/figureKit';
import { fine } from '../kettle/figureFittings';
import { lathe, normalOf, plate, spot } from '../voss/clockworkKit';
import type { Seat } from '../voss/clockwork';
import { seatOn, thread } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { coatAt } from './figureCoat';
import { trunkSkin } from './figureForm';
import { tube } from './figureKit';

const SKIN: Skin = [B.spine2, B.spine3, 0.6];
const HALF = 0.078;
const HIGH = 0.058;
const DEEP = 0.032;
/** Its back lies on the coat, a little askew. */
const TILT = 0.07;
const SEAT: Seat = {
  at: new Vector3(0, 1.032, -0.0885), skin: SKIN,
  u: new Vector3(-Math.cos(TILT), Math.sin(TILT), 0), w: new Vector3(Math.sin(TILT), Math.cos(TILT), 0),
};

/** A square with its corners cut off. */
const square = (x: number, y: number, cut: number): Vector2[] =>
  ([[x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut], [-x + cut, -y], [x - cut, -y]] as const).map(([p, q]) => new Vector2(p, q));

/** The moon: a sickle, open toward the upper right. */
function moon(): Vector2[] {
  const n = 9;
  const outer = Array.from({ length: n + 1 }, (_, k) => {
    const a = 1.15 + (k * 4.1) / n;
    return new Vector2(Math.cos(a) * 0.031, Math.sin(a) * 0.031);
  });
  const [from, to] = [outer[n]!, outer[0]!];
  const inner = Array.from({ length: n - 2 }, (_, k) => {
    const t = (k + 1) / (n - 1);
    const p = from.clone().lerp(to, t);
    return p.addScaledVector(new Vector2(from.y - to.y, to.x - from.x).normalize(), 0.0165 * Math.sin(Math.PI * t));
  });
  return [...outer, ...inner];
}

function box(b: MeshBuilder): void {
  const n = normalOf(SEAT);
  plate(b, SEAT, [square(HALF, HIGH, 0.009)], { h0: 0, h1: DEEP * 0.66, bevel: 0.001, color: C.wood, edge: C.woodDeep, skin: SKIN });
  // The lid stands over a little.
  plate(b, SEAT, [square(HALF + 0.0025, HIGH + 0.0025, 0.01)], { h0: DEEP * 0.68, h1: DEEP, bevel: 0.0028, color: C.wood, edge: C.woodDeep, skin: SKIN });
  const lid: Surface = (y, x, off = 0) => spot(SEAT, n, x, y, DEEP + off);
  // The joints between its three boards, and some grain.
  for (const [y, from, to, wide] of [[0.021, -0.07, 0.07, 0.0019], [-0.02, -0.07, 0.07, 0.0019], [0.036, -0.055, -0.01, 0.0012], [-0.038, 0.012, 0.062, 0.0012], [0.004, 0.044, 0.068, 0.0012]] as const) {
    thread(b, lid, [0, 0.25, 0.5, 0.75, 1].map((t) => [y + 0.0008 * Math.sin(t * 9 + y * 200), from + (to - from) * t] as const), wide, () => SKIN, C.woodDeep, 0.0008);
  }
  fine(b, 0.35, () => plate(b, { ...SEAT, at: spot(SEAT, n, -0.012, 0.002, DEEP) }, [moon()], { h0: -0.0005, h1: 0.0014, bevel: 0.0003, color: C.rim, skin: SKIN }));
  // The catch, on the side toward her right hand.
  fine(b, 0.5, () => {
    const at = { ...SEAT, at: spot(SEAT, n, HALF - 0.011, 0.001, DEEP) };
    plate(b, at, [square(0.0085, 0.011, 0.003)], { h0: -0.001, h1: 0.0026, bevel: 0.0008, color: C.brass, skin: SKIN });
    lathe(b, at, [[0.0042, 0.002], [0.0042, 0.0052, C.gold], [0, 0.006, C.goldPale]], 8, C.brass, SKIN);
  });
}

/** Two rods out of the top, leaning past her neck on the right. */
function rods(b: MeshBuilder): void {
  const n = normalOf(SEAT);
  for (const [x, lean, length, deep] of [[0.03, 0.05, 0.105, 0.009], [0.052, 0.062, 0.08, 0.013]] as const) {
    const [from, to] = [spot(SEAT, n, x, HIGH - 0.012, deep), spot(SEAT, n, x + lean, HIGH + length, deep + 0.012)];
    const steps = [0, 0.86, 0.87, 0.94, 1, 1.005] as const;
    fine(b, 0.6, () => tube(b, {
      line: steps.map((t) => from.clone().lerp(to, t)), radius: (j) => [0.0036, 0.0034, 0.0052, 0.0056, 0.0036, 0.0003][j]!, round: 7,
      color: (_, j) => (j > 0 ? C.brass : C.wood), skin: () => SKIN, out: n,
    }));
  }
}

/** From the case over her right shoulder, across the breast and under her left arm back to it. */
const WAY: readonly (readonly [h: number, a: number])[] = [
  [1.07, -2.72], [1.095, -2.58], [1.13, -2.4], [1.165, -2.18], [1.19, -1.9], [1.198, -1.6], [1.188, -1.3], [1.165, -1.02], [1.135, -0.8], [1.1, -0.6], [1.066, -0.42], [1.036, -0.2], [1.012, 0.05],
  [0.996, 0.34], [0.986, 0.68], [0.981, 1.05], [0.98, 1.4], [0.982, 1.75], [0.986, 2.1], [0.992, 2.4], [0.998, 2.62],
];

function strap(b: MeshBuilder): void {
  // Pulled taut it does not follow the cloth into the opening of the coat.
  const on: Surface = (h, a, off = 0) => coatAt(h, a, 0.003 + off);
  const skin = (h: number): Skin => trunkSkin(Math.min(h, 1.12));
  const half = 0.0088;
  band(b, on, WAY, { across: [[-half, 0.003, C.strap], [-half * 0.8, 0.0048, C.strap], [half * 0.8, 0.0048, C.strap], [half, 0.003, C.strap]], skin, thick: 0.004 });
  // A brass buckle below the collar bone.
  const seat = seatOn(on, 1.1, -0.6, 0.0052, skin(1.1), -0.72);
  fine(b, 0.5, () => plate(b, seat, [square(0.0095, 0.0125, 0.003), square(0.0055, 0.0085, 0.001).reverse()], { h0: -0.001, h1: 0.0026, bevel: 0.0007, color: C.brass, skin: seat.skin }));
}

export function puppetCase(b: MeshBuilder): void {
  box(b);
  rods(b);
  strap(b);
}
