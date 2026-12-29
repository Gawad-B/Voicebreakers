/** Her teal sash, wound twice, with a flat knot on the right hip, and what she carries in it: a spool of line and a folded paper bird. */
import { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { fine, strap } from '../kettle/figureFittings';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import type { Seat } from '../voss/clockwork';
import { facet, lathe, normalOf, spot } from '../voss/clockworkKit';
import { creases, seatOn, thread } from '../voss/figureCloth';
import type { Fold, Surface } from '../voss/figureCloth';
import { C } from './build';
import { trunk, trunkSkin } from './figureForm';
import { clothEnd, endAt, knot } from './figureKit';

const body: Surface = (h, a, off = 0) => trunk(h, a, off);
/** The middle of the turn at the waist, and of the one laid aslant over it. */
const upper = (a: number): number => 1.0 - 0.003 * Math.cos(a);
const lower = (a: number): number => 0.973 - 0.009 * Math.sin(a) - 0.005 * Math.cos(a);
const UPPER = { half: 0.0195, off: 0.0095 };
const LOWER = { half: 0.021, off: 0.0135 };
const KNOT = { a: -2.2, h: 0.978 } as const;

/** Drawn from the knot along each turn, long and thin. */
const FOLDS: readonly Fold[] = [
  [-1.86, 0.986, 0.0, 0.976, 0.008, 0, 0.003], [-1.9, 0.975, -0.5, 0.963, 0.007, 0, -0.002], [-2.54, 0.984, -3.6, 0.98, 0.008, 0, -0.003],
  [1.2, 0.962, 2.3, 0.962, 0.007, 0, 0.002], [-2.52, 0.974, -3.2, 0.967, 0.006, 0, 0.002],
];

/** A bird of folded paper, as `points` on a seat; each face is seen from both sides. */
function bird(b: MeshBuilder): void {
  const seat = seatOn(body, 0.982, -0.42, 0.0175, trunkSkin(0.98), 0.2);
  const n = normalOf(seat);
  const p = (x: number, y: number, h: number): Vector3 => spot(seat, n, x, y, h);
  const [breast, back, neck, beak, head, tail, belly] = [p(0.013, -0.004, 0.003), p(-0.004, 0.006, 0.006), p(0.017, 0.012, 0.004), p(0.029, 0.0135, 0.0045), p(0.0205, 0.0195, 0.004), p(-0.03, 0.019, 0.004), p(-0.004, -0.013, 0.003)];
  const [near, far] = [p(-0.012, 0.031, 0.017), p(0.003, 0.034, 0.001)];
  const faces: readonly (readonly [Vector3, Vector3, Vector3, number])[] = [
    [belly, breast, back, C.inner], [belly, back, tail, C.white], [breast, neck, back, C.white], [neck, beak, head, C.coral], [breast, head, neck, C.inner],
    [breast, near, back, C.inner], [back, near, tail.clone().lerp(back, 0.55), C.white], [breast, back, far, C.white],
  ];
  fine(b, 0.35, () => {
    for (const [q, r, s, color] of faces) {
      facet(b, q, r, s, color, seat.skin);
      facet(b, q, s, r, color, seat.skin);
    }
  });
}

/** A brass spool with cream line on it, half pushed into the sash. */
function spool(b: MeshBuilder): void {
  const seat = seatOn(body, 0.974, 0.62, 0.0135, trunkSkin(0.974));
  fine(b, 0.45, () => {
    lathe(b, seat, [[0.021, -0.004, C.brassDeep], [0.021, 0.0028], [0.0195, 0.004, C.brassPale], [0.0145, 0.004]], 16, C.brass, seat.skin);
    lathe(b, seat, [[0.0145, 0.0035], [0.0165, 0.0065, C.thread], [0.0165, 0.0115, C.thread], [0.0145, 0.0145, C.thread]], 16, C.thread, seat.skin);
    lathe(b, seat, [[0.012, 0.0135, C.brassDeep], [0.021, 0.014, C.brassDeep], [0.021, 0.0168], [0.0195, 0.018, C.brassPale], [0.0095, 0.018], [0.008, 0.0155, C.brassDeep], [0.0045, 0.0155, C.brassDeep], [0.0045, 0.0205, C.brassPale], [0, 0.021, C.brassPale]], 16, C.brass, seat.skin);
  });
}

export function sash(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const skin = (h: number): Skin => trunkSkin(h);
  strap(b, body, { line: upper, half: UPPER.half, off: UPPER.off, thick: 0.005, cols: 34, color: C.teal, skin, paint: () => 0.9 });
  strap(b, body, { line: lower, half: LOWER.half, off: LOWER.off, thick: 0.006, cols: 34, color: C.teal, skin });
  const lay: Surface = (h, a, off = 0) => trunk(h, a, LOWER.off + off);
  creases(b, lay, FOLDS, 0.105, (h) => skin(h), C.teal, 0.0012);
  // A pulled edge along the turn at the waist.
  thread(b, body, Array.from({ length: 22 }, (_, k) => lerp(0.5, 4.6, k / 21)).map((a) => [1.004 + 0.002 * Math.sin(a * 2), a] as const), 0.0018, (p) => skin(p.y), C.tealDeep, UPPER.off + 0.0012);
  spool(b);
  bird(b);

  const seat: Seat = seatOn(body, KNOT.h, KNOT.a, LOWER.off + 0.001, skin(KNOT.h), 0.12);
  const out = normalOf(seat);
  const chains = ([[1, 0.15, 0.014, 0.012], [-1, 0.11, 0.028, 0.026]] as const).map(([s, length, drift, forth]): ChainSpec => {
    const end = {
      from: spot(seat, out, s * 0.009, -0.01, 0.007), out, side: seat.u, length, wide: [0.011, 0.0225] as const, drift: s * drift, away: forth + 0.014,
    };
    const [bone] = addChain(rig, B.hips, [end.from]) as [number];
    clothEnd(b, { ...end, color: C.teal, lining: C.tealDeep, skin: (t) => [B.hips, bone, Math.min(1, 0.25 + t * 4)] });
    return { bones: [bone], end: endAt(end, 1), stiffness: 0.07, damping: 0.86, gravity: 4, maxAngle: 0.8 };
  });
  knot(b, seat, 0.027, 0.019, 0.017, C.teal);
  return chains;
}

