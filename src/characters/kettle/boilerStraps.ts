/**
 * The two leather straps that carry the boiler: from a clamp on the barrel's dome over a shoulder, down the front of the
 * jacket, under the arm and back to a clamp on the barrel's side. They lie on the jacket point by point, both edges and
 * the middle, and move with it.
 */
import { Vector2, Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { plate, sweep } from '../voss/clockworkKit';
import { shade } from '../voss/figureCloth';
import { SKIN, onDrum } from './boilerBarrel';
import { C } from './build';
import { rivet } from './figureFittings';
import { onJacket } from './figureJacket';
import { fine } from './gauntletsForm';

/** The way of her left strap over the jacket: the angle from the front toward her left, and the height. */
const WAY: readonly (readonly [angle: number, height: number])[] = [
  [2.5, 1.32], [2.2, 1.338], [1.85, 1.346], [1.5, 1.345], [1.15, 1.337], [0.88, 1.312], [0.72, 1.275], [0.67, 1.232], [0.68, 1.19], [0.76, 1.152],
  [1.05, 1.118], [1.5, 1.1], [1.9, 1.084], [2.15, 1.072],
];
const STEPS = 2;
/** Just under the bend over the breast, where the buckle is seen. */
const BUCKLE = 7 * STEPS + 1;
const HALF = 0.0155;
const OFF = 0.0045;
const THICK = 0.0055;
/** The clamps on the barrel, by height and angle from the middle of its back: on the dome, and on the side under the slits. */
const DOME = [1.3, 2.5] as const;
const FLANK = [1.046, 2.12] as const;
/** Rows in the air between the jacket and a clamp. */
const FREE = 3;

/** A line across the strap: its two edges and its middle, each with the way out of what it lies on. */
interface Row { p: Vector3[]; out: Vector3[]; skin: Skin[]; paint: number }

const spline = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** The places along the strap's middle. */
function course(): (readonly [angle: number, height: number])[] {
  const pick = (i: number): readonly [number, number] => WAY[Math.max(0, Math.min(WAY.length - 1, i))]!;
  const places: (readonly [number, number])[] = [];
  for (let i = 0; i + 1 < WAY.length; i++) {
    for (let k = i === 0 ? 0 : 1; k <= STEPS; k++) {
      const [p, q, r, s] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
      places.push([spline(p[0], q[0], r[0], s[0], k / STEPS), spline(p[1], q[1], r[1], s[1], k / STEPS)]);
    }
  }
  return places;
}

/** The rows that lie on the jacket. An edge is looked for on the cloth beside the middle, not laid off flat from it. */
function lying(mirror: number): Row[] {
  const places = course();
  const middle = places.map(([a, h]) => onJacket(h, a * mirror, OFF).p);
  return places.map(([a, h], i) => {
    const p = middle[i]!;
    const out = onJacket(h, a * mirror, OFF + 0.01).p.sub(p).normalize();
    const way = middle[Math.min(places.length - 1, i + 1)]!.clone().sub(middle[Math.max(0, i - 1)]!).normalize();
    const side = way.cross(out).normalize();
    const round = onJacket(h, (a + 0.02) * mirror, OFF).p.sub(p).divideScalar(0.02);
    const up = onJacket(h + 0.003, a * mirror, OFF).p.sub(p).divideScalar(0.003);
    const [rr, ru, uu, rs, us] = [round.dot(round), round.dot(up), up.dot(up), round.dot(side), up.dot(side)];
    const under = rr * uu - ru * ru;
    const [da, dh] = [(rs * uu - us * ru) / under, (us * rr - rs * ru) / under];
    const row = [-HALF, 0, HALF].map((d) => {
      const [x, y] = [(a + da * d) * mirror, h + dh * d];
      const at = onJacket(y, x, OFF);
      return { p: at.p, out: onJacket(y, x, OFF + 0.01).p.sub(at.p).normalize(), skin: at.skin };
    });
    return {
      p: row.map((d) => d.p), out: row.map((d) => d.out), skin: row.map((d) => d.skin),
      // In the shade under the arm.
      paint: shade(Math.min(Math.abs(a - 1.55) * 0.05 + (h - 1.122), 0.03)),
    };
  });
}

/** How much of the upper chest is in the bones of what lies on the jacket's back. */
const chest = (skin: Skin): number => (skin[0] === B.spine3 ? 1 : skin[2]);

interface Clamp { seat: ReturnType<typeof onDrum>; rows: Row[] }

/** The way through the air from the jacket's row `from`, that came from `before`, to a clamp and in under it. */
function clamped([y, a]: readonly [number, number], mirror: number, before: Row, from: Row): Clamp {
  const seat = onDrum(y, -a * mirror, 0);
  const out = seat.u.clone().cross(seat.w);
  const across = from.p[2]!.clone().sub(from.p[0]!).normalize();
  // It runs in along the side of the clamp it is square to.
  const flat = Math.abs(across.dot(seat.u)) > Math.abs(across.dot(seat.w)) ? seat.u.clone() : seat.w.clone();
  if (flat.dot(across) < 0) flat.negate();
  const inward = out.clone().cross(flat);
  if (inward.dot(seat.at.clone().sub(from.p[1]!)) < 0) inward.negate();
  const end = (along: number, off: number): Row => ({
    p: [-HALF, 0, HALF].map((d) => seat.at.clone().addScaledVector(flat, d).addScaledVector(inward, along).addScaledVector(out, off)),
    out: [out, out, out], skin: [SKIN, SKIN, SKIN], paint: 1,
  });
  const last = end(-0.011, 0.0035);
  const free = Array.from({ length: FREE - 1 }, (_, k): Row => {
    const t = (k + 1) / FREE;
    const [t2, t3] = [t * t, t * t * t];
    return {
      p: from.p.map((p, i) => {
        const long = p.distanceTo(last.p[i]!);
        const leave = p.clone().sub(before.p[i]!).normalize().multiplyScalar(long * 0.8);
        return p.clone().multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(leave, t3 - 2 * t2 + t)
          .addScaledVector(last.p[i]!, 3 * t2 - 2 * t3).addScaledVector(inward, long * 0.8 * (t3 - t2));
      }),
      out: from.out.map((o) => o.clone().lerp(out, smoothstep(t)).normalize()),
      skin: from.skin.map((s): Skin => [B.spine2, B.spine3, lerp(chest(s), SKIN[2], t)]),
      paint: 1,
    };
  });
  return { seat, rows: [...free, last, end(0.004, 0.002)] };
}

/** A point of a row: `s` from one edge (-1) to the other, `off` metres out. */
function at(row: Row, s: number, off: number): Vector3 {
  const i = s < 0 ? 0 : 1;
  const t = s < 0 ? s + 1 : s;
  return row.p[i]!.clone().lerp(row.p[i + 1]!, t).addScaledVector(row.out[i]!, off * (1 - t)).addScaledVector(row.out[i + 1]!, off * t);
}

/** One flat band along the strap between two lines across it: `s` from edge to edge, the metres out, and whose bones. */
function band(b: MeshBuilder, rows: readonly Row[], lines: readonly (readonly [s: number, off: number])[], color: number, paint = 1): void {
  const ids = rows.map((row) => lines.map(([s, off]) => b.vertex(at(row, s, off), color, row.skin[Math.round(s + 1)]!, 0, { paint: Math.min(row.paint, paint) })));
  for (let j = 0; j + 1 < ids.length; j++) {
    for (let i = 0; i + 1 < lines.length; i++) b.quad(ids[j]![i]!, ids[j]![i + 1]!, ids[j + 1]![i + 1]!, ids[j + 1]![i]!);
  }
}

function buckle(b: MeshBuilder, rows: readonly Row[]): void {
  const d = rows[BUCKLE]!;
  const [out, skin] = [d.out[1]!, d.skin[1]!];
  const u = rows[BUCKLE - 1]!.p[1]!.clone().sub(rows[BUCKLE + 1]!.p[1]!).cross(out).normalize();
  const w = out.clone().cross(u).normalize();
  const seat = { at: at(d, 0, THICK + 0.002), u, w, skin };
  const box = (x: number, y: number): Vector2[] => [[-x, -y * 0.7], [-x * 0.7, -y], [x * 0.7, -y], [x, -y * 0.7], [x, y * 0.7], [x * 0.7, y], [-x * 0.7, y], [-x, y * 0.7]]
    .map(([p, q]) => new Vector2(p, q));
  fine(b, 0.45, () => {
    plate(b, seat, [box(0.0215, 0.019), box(0.013, 0.0105).reverse()], { h0: -0.0025, h1: 0.0045, bevel: 0.002, color: C.brass, edge: C.brassPale, skin });
    plate(b, seat, [[[-0.002, -0.017], [0.002, -0.017], [0.0014, 0.012], [-0.0014, 0.012]].map(([x, y]) => new Vector2(x, y))],
      { h0: 0.003, h1: 0.0062, bevel: 0.001, color: C.brassPale, skin });
    // The keeper that holds the loose end.
    const [near, far] = [rows[BUCKLE + 1]!, rows[BUCKLE + 2]!];
    const ring = (t: number): Vector3[] => ([[-1.2, 0.004], [1.2, 0.004], [1.2, -THICK], [-1.2, -THICK]] as const)
      .map(([s, off]) => at(near, s, THICK + off).lerp(at(far, s, THICK + off), t));
    sweep(b, [ring(0.2), ring(0.75)], { color: () => C.boot, skin: () => near.skin[1]! });
    const hole = rows[BUCKLE - 1]!;
    rivet(b, { at: at(hole, 0, THICK), u, w: hole.out[1]!.clone().cross(u).normalize(), skin: hole.skin[1]! }, 0.0055, C.brassPale);
  });
}

/** A brass plate over the strap's end, held by two rivets. */
function clamp(b: MeshBuilder, { seat, rows }: Clamp): void {
  const last = rows[rows.length - 1]!;
  const u = last.p[2]!.clone().sub(last.p[0]!).normalize();
  const place = { at: seat.at, u, w: last.out[1]!.clone().cross(u), skin: SKIN };
  fine(b, 0.6, () => {
    plate(b, place, [[[-0.026, -0.008], [-0.022, -0.012], [0.022, -0.012], [0.026, -0.008], [0.026, 0.008], [0.022, 0.012], [-0.022, 0.012], [-0.026, 0.008]].map(([x, y]) => new Vector2(x, y))],
      { h0: -0.008, h1: 0.0115, bevel: 0.003, color: C.brass, edge: C.brassPale, skin: SKIN });
    for (const x of [-0.0165, 0.0165]) rivet(b, { ...place, at: seat.at.clone().addScaledVector(u, x).addScaledVector(last.out[1]!, 0.0112) }, 0.0055, C.iron);
  });
}

function strap(b: MeshBuilder, mirror: number): void {
  const on = lying(mirror);
  const over = clamped(DOME, mirror, on[1]!, on[0]!);
  const under = clamped(FLANK, mirror, on[on.length - 2]!, on[on.length - 1]!);
  const rows = [...[...over.rows].reverse(), ...on, ...under.rows];
  band(b, rows, [[-1, THICK], [0, THICK], [1, THICK]], C.belt);
  band(b, rows, [[1, THICK], [1, -0.001]], C.belt, 0.25);
  band(b, rows, [[-1, -0.001], [-1, THICK]], C.belt, 0.25);
  const held = b.line;
  b.line = 0;
  // A line of stitching along each edge, where it is seen.
  for (const s of [-0.73, 0.73]) band(b, on.slice(2 * STEPS, 10 * STEPS), [[s - 0.06, THICK + 0.0008], [s + 0.06, THICK + 0.0008]], C.ink);
  b.line = held;
  buckle(b, on);
  for (const one of [over, under]) clamp(b, one);
}

export function straps(b: MeshBuilder): void {
  for (const mirror of [1, -1]) strap(b, mirror);
}
