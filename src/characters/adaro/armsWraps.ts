/** What she wears on her wrists: white tape on the left, wound on round the root of the thumb; the glove's cuff and strap on the right. */
import { Vector2 } from 'three';
import { lerp } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import type { Seat } from '../voss/clockwork';
import { normalOf, plate, spot, sweep } from '../voss/clockworkKit';
import { folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { arm, armSkin, WRIST } from './armsForm';
import { palmAt, thumbOn } from './armsHand';
import { C } from './build';

const ROUND = 18;
const FORE: Skin = armSkin(WRIST - 0.03);
const angleOf = (i: number, n = ROUND): number => (i * Math.PI * 2) / n;

/** The wrist's own round, which stays with the forearm while the hand turns in it. */
const wrist: Surface = (t, a, off = 0) => arm(Math.min(t, WRIST), a, off).setX(arm(0, 0).x + t);

/** A flat place on the wrist that looks outward: `u` runs round it toward the front, `w` toward the hand. */
function seatAt(t: number, a: number, off: number): Seat {
  const seat = seatOn(wrist, t, a, off, FORE);
  seat.u.negate();
  return seat;
}

/** Each turn of the tape begins under the one before: metres from the wrist, and how far it lies off the skin. */
const TURNS = [[-0.066, 0.0004], [-0.0655, 0.0022], [-0.051, 0.0017], [-0.0505, 0.0032], [-0.036, 0.0023], [-0.0355, 0.0039], [-0.021, 0.0028], [-0.0205, 0.0044], [-0.006, 0.0032],
  [-0.0055, 0.0046], [0.0065, 0.0036], [0.005, 0.0012]] as const;
/** The turns run aslant. */
const slant = (a: number): number => 0.0035 * Math.sin(a + 0.5);

export function tape(b: MeshBuilder, rig: Rig): void {
  const under = (a: number): number => (Math.sin(a) + 0.5) * 0.03;
  sheet(b, {
    nu: ROUND, nv: TURNS.length - 1, closed: true, flip: true, color: C.tape,
    at: (i, j) => {
      const [t, off] = TURNS[j]!;
      const a = angleOf(i);
      return { p: wrist(WRIST + t + slant(a), a, off), paint: shade(under(a)), skin: FORE };
    },
  });
  for (const k of [3, 5, 7, 9]) {
    const [t, off] = TURNS[k]!;
    thread(b, wrist, Array.from({ length: ROUND + 1 }, (_, i) => [WRIST + t + slant(angleOf(i)), angleOf(i)] as const), 0.0013, () => FORE, C.ink, off + 0.0003);
  }
  // Over the hand between thumb and first finger, and back to the wrist.
  const at = rig.restPos[B.handL]!;
  const over: Surface = (x, a, off = 0) => palmAt(x, a, off).add(at);
  const hand = rigid(B.handL);
  const across = [[-0.0085, 0.0003], [-0.0075, 0.002], [0.0075, 0.002], [0.0085, 0.0003]] as const;
  sheet(b, {
    nu: ROUND, nv: 3, closed: true, flip: true, color: C.tape,
    at: (i, j) => {
      const a = angleOf(i);
      const [aside, off] = across[j]!;
      return { p: over(0.04 + 0.032 * Math.cos(a) + aside, a, off), paint: shade(under(a)), skin: hand };
    },
  });
  // Twice round the root of the thumb.
  const { on, skin } = thumbOn(rig);
  for (const [from, to, off] of [[1.75, 2.45, 0.0016], [2.3, 2.95, 0.0024]] as const) {
    sheet(b, {
      nu: 12, nv: 3, closed: true, flip: true, color: C.tape,
      at: (i, j) => {
        const row = lerp(from, to, [0, 0.06, 0.94, 1][j]!);
        const a = angleOf(i, 12);
        return { p: on(row, a, j === 0 || j === 3 ? 0 : off), paint: shade((Math.cos(a) * 0.7 + Math.sin(a) * 0.5 + 0.6) * 0.012), skin: skin(2) };
      },
    });
  }
  // The end has come loose: it stands off the wrist and turns over once.
  const seat = seatAt(WRIST - 0.046, -1.5, 0.004);
  const n = normalOf(seat);
  const way = [[0, 0.0005], [-0.012, 0.0045], [-0.024, 0.012], [-0.034, 0.022], [-0.041, 0.034], [-0.052, 0.043]] as const;
  sheet(b, {
    nu: 2, nv: way.length - 1, loose: true, color: C.tape,
    at: (i, j) => {
      const [down, off] = way[j]!;
      const x = (i - 1) * 0.0072;
      const cut = j === way.length - 1 ? x * 0.7 : 0;
      return { p: spot(seat, n, x + down * 0.35, down + cut, off + x * 0.12 * j), paint: j < 2 ? 0.3 : 1, skin: FORE };
    },
    back: { thickness: 0.0009, color: C.tape, paint: () => 0.2 },
  });
}

const PULLED: readonly Fold[] = [[-0.6, WRIST - 0.03, 1.4, WRIST - 0.022, 0.009], [3.6, WRIST - 0.032, 2.1, WRIST - 0.022, 0.009], [-2.3, WRIST - 0.001, -0.5, WRIST - 0.007, 0.009]];

/** The glove's wrist, its cuff turned over in deep teal, and the coral strap with a brass buckle on the back. */
export function cuff(b: MeshBuilder): void {
  const under = (a: number): number => (Math.sin(a) + 0.55) * 0.04;
  const profile = [[-0.062, 0.0045], [-0.045, 0.0046], [-0.03, 0.0044], [-0.018, 0.0046], [-0.004, 0.0058], [0.006, 0.0056], [0.009, 0.0042], [0.006, 0.0022]] as const;
  sheet(b, {
    nu: ROUND, nv: profile.length - 1, closed: true, flip: true, color: C.glove,
    at: (i, j) => {
      const [t, off] = profile[j]!;
      const a = angleOf(i);
      return { p: wrist(WRIST + t, a, off), paint: j > 5 ? 0.2 : shade(Math.min(under(a), folded(PULLED, a, WRIST + t, 0.028).d)), skin: FORE };
    },
  });
  // It widens toward the elbow, and its lower edge is cut to a shallow point on the back of the arm.
  const turned = [[-0.084, 0.0018], [-0.0855, 0.0098], [-0.087, 0.0128], [-0.0845, 0.0148], [-0.066, 0.0118], [-0.047, 0.0082], [-0.0455, 0.0068], [-0.047, 0.0044]] as const;
  const tip = (a: number): number => 0.009 * Math.max(0, Math.sin(a)) ** 3;
  sheet(b, {
    nu: ROUND, nv: turned.length - 1, closed: true, flip: true, color: C.gloveDeep,
    at: (i, j) => {
      const [t, off] = turned[j]!;
      const a = angleOf(i);
      return { p: wrist(WRIST + t + (j > 3 ? tip(a) : 0), a, off), paint: j < 2 || j === 7 ? 0.2 : shade(under(a)), skin: FORE };
    },
  });
  // Stitched along both edges, and closed on the side of the little finger.
  const leather: Surface = (t, a, off = 0) => wrist(t, a, lerp(0.0148, 0.0082, (t - WRIST + 0.0845) / 0.0375) + off);
  const round = (t: number, dip: number): (readonly [number, number])[] => Array.from({ length: 19 }, (_, i) => [WRIST + t + dip * tip(angleOf(i)), angleOf(i)] as const);
  thread(b, leather, round(-0.0795, 0.1), 0.0013, () => FORE, C.thread, 0.0009);
  thread(b, leather, round(-0.0525, 0.9), 0.0013, () => FORE, C.thread, 0.0012);
  strap(b);
}

function strap(b: MeshBuilder): void {
  const place = (a: number): number => WRIST - 0.022 + 0.003 * Math.cos(a + 0.8);
  sheet(b, {
    nu: ROUND, nv: 5, closed: true, flip: true, color: (_, j) => (j === 0 || j === 4 ? C.coralDeep : C.coral),
    at: (i, j) => {
      const a = angleOf(i);
      const [t, off] = ([[-0.0078, 0.0038], [-0.0074, 0.0072], [-0.005, 0.0078], [0.005, 0.0078], [0.0074, 0.0072], [0.0078, 0.0038]] as const)[j]!;
      return { p: wrist(place(a) + t, a, off), paint: shade((Math.sin(a) + 0.6) * 0.03), skin: FORE };
    },
  });
  // The buckle: a frame with its bar and pin, and the strap's end run through it.
  const a = 1.25;
  const seat = seatAt(place(a), a, 0.0098);
  const n = normalOf(seat);
  const frame = (x: number, y: number, cut: number): Vector2[] => [[x, y - cut], [x, cut - y], [x - cut, -y], [cut - x, -y], [-x, cut - y], [-x, y - cut], [cut - x, y], [x - cut, y]].map(([u, w]) => new Vector2(u, w)).reverse();
  plate(b, seat, [frame(0.0108, 0.0122, 0.0035), frame(0.0074, 0.0086, 0.002).reverse()], { h0: -0.0024, h1: 0.0026, bevel: 0.0011, color: C.brass, edge: C.brassPale, skin: FORE });
  sweep(b, ([[-0.0092, 0.0013], [0.0088, 0.0007]] as const).map(([x, half]) => [spot(seat, n, x, -half, 0.0016), spot(seat, n, x, half, 0.0016), spot(seat, n, x, 0, 0.0038)]),
    { color: () => C.brassPale, skin: () => FORE });
}
