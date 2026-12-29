/** The clockwork she wears and carries: gears, a dial, chains, piping, studs and buckles, all of them metal parts to place. */
import { Quaternion, Vector2, Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { C } from './build';
import { facet, lathe, normalOf, plate, spot, sweep } from './clockworkKit';
import type { Frame } from './clockworkKit';

/** Where a flat part sits: its middle, two unit axes in its plane with `u` x `w` toward the viewer, and its bones. */
export interface Seat { at: Vector3; u: Vector3; w: Vector3; skin: Skin }
/** A point of a line laid over the body; `across` is where a flat band's width lies there. */
export interface Knot { p: Vector3; skin: Skin; across?: Vector3 }
/** A band instead of a cord: half its thickness, and the direction its width (the radius) lies in. */
export interface Flat { thickness: number; toward: Vector3 }

export interface GearOptions {
  radius: number; teeth: number; depth: number; spokes?: number;
  /** An eight-pointed star over the hub in place of spokes, as on her belt buckle. */
  star?: boolean;
}
export interface DialOptions {
  radius: number; depth: number; hour: number; minute: number;
  /** No crown and no lug at the top. */
  bare?: boolean;
  /** Share of the radius the face takes. */
  face?: number;
}

/** Small parts carry a thinner line than the body, or the line would swallow them. */
function fine<T>(b: MeshBuilder, share: number, build: () => T): T {
  const held = b.line;
  b.line = held * share;
  const result = build();
  b.line = held;
  return result;
}

const polar = (angle: number, r: number): Vector2 => new Vector2(Math.cos(angle) * r, Math.sin(angle) * r);

/** A wheel with teeth, a raised rim, spokes and a hub. */
export function gear(b: MeshBuilder, s: Seat, o: GearOptions): void {
  fine(b, 0.6, () => {
    const r = o.radius;
    const t = o.depth;
    const small = r < 0.038;
    // A star carries the wheel by itself.
    const spokes = o.spokes ?? (o.star ? 0 : 6);
    const around = small ? 11 : 20;
    const bevel = Math.min(t * 0.2, r * 0.035);
    const low = t / 2 - t * 0.24;
    const rimOut = r * 0.76;
    const rimIn = r * 0.55;
    const teeth: Vector2[] = [];
    for (let i = 0; i < o.teeth; i++) {
      // Slightly slanted flanks and flat tops.
      for (const [k, reach] of [[0.06, 0.82], [0.19, 1], [0.55, 1], [0.68, 0.82]] as const) {
        teeth.push(polar((Math.PI * 2 * (i + k)) / o.teeth, r * reach));
      }
    }
    const ring = (radius: number): Vector2[] => Array.from({ length: around }, (_, i) => polar((-Math.PI * 2 * i) / around, radius));
    const n = normalOf(s);
    toothed(b, s, teeth, ring(rimOut), ring(rimIn), t, low, bevel);
    // The raised rim and the inner wall down to the back.
    const profile = [[rimOut, low], [rimOut - bevel, t / 2, C.goldPale], [rimIn + bevel, t / 2, C.gold],
      [rimIn, t / 2 - bevel, C.goldPale], [rimIn, -t / 2, C.goldDeep]] as const;
    lathe(b, s, small ? [profile[0], profile[1], [rimIn, t / 2, C.gold], profile[4]] : profile, around, C.gold, s.skin);

    const hub = r * 0.21;
    for (let i = 0; i < spokes; i++) {
      const a = (Math.PI * 2 * (i + 0.25)) / spokes;
      const along = polar(a, 1);
      const side = new Vector2(-along.y, along.x);
      // Wide at hub and rim, waisted between, with a ridge to the light.
      const rings = ([[hub * 0.6, 0.125], [(hub + rimIn) / 2, 0.068], [rimIn + bevel, 0.125]] as const).map(([at, half]) => {
        const p = (x: number, h: number): Vector3 => spot(s, n, along.x * at + side.x * x, along.y * at + side.y * x, h);
        const w = r * half;
        return small ? [p(w, -t * 0.3), p(0, t * 0.22), p(-w, -t * 0.3)]
          : [p(w, -t * 0.3), p(w * 0.55, t * 0.2), p(-w * 0.55, t * 0.2), p(-w, -t * 0.3)];
      });
      sweep(b, rings, { color: (k) => (!small && k === 1 ? C.goldPale : C.gold), skin: () => s.skin });
    }
    lathe(b, s, small
      ? [[0, -t / 2], [hub, -t / 2], [hub, t * 0.3], [0, t / 2, C.goldPale]]
      : [[0, -t / 2], [hub, -t / 2], [hub, t * 0.26], [hub * 0.72, t * 0.42, C.goldPale], [0, t / 2]],
    small ? 8 : 12, C.gold, s.skin);
    if (o.star) star(b, s, n, rimIn, t * 0.24, t * 0.58);
  });
}

/** Four long points and four short ones, rising to a middle that stands a little proud of the rim. */
function star(b: MeshBuilder, s: Seat, n: Vector3, reach: number, h: number, top: number): void {
  const corner = (i: number): Vector3 => {
    const p = polar((Math.PI * i) / 8 + Math.PI / 2, reach * (i % 4 === 0 ? 1 : i % 2 === 0 ? 0.66 : 0.24));
    return spot(s, n, p.x, p.y, h);
  };
  const front = spot(s, n, 0, 0, top);
  const back = spot(s, n, 0, 0, 0);
  for (let i = 0; i < 16; i++) {
    facet(b, corner(i), corner(i + 1), front, i % 2 === 0 ? C.goldPale : C.gold, s.skin);
    facet(b, corner(i + 1), corner(i), back, C.goldDeep, s.skin);
  }
}

/** The toothed disc under the rim: its flanks, the bevel round its front and the two ring faces. */
function toothed(b: MeshBuilder, s: Seat, teeth: Vector2[], front: Vector2[], back: Vector2[], t: number, low: number, bevel: number): void {
  const n = normalOf(s);
  const at = (p: Vector2, h: number): Vector3 => spot(s, n, p.x, p.y, h);
  const pull = teeth.map((p) => p.clone().multiplyScalar(1 - bevel / p.length()));
  teeth.forEach((p, i) => {
    const j = (i + 1) % teeth.length;
    const q = teeth[j]!;
    facet(b, at(p, -t / 2), at(q, -t / 2), at(q, low - bevel), C.gold, s.skin);
    facet(b, at(p, -t / 2), at(q, low - bevel), at(p, low - bevel), C.gold, s.skin);
    facet(b, at(p, low - bevel), at(q, low - bevel), at(pull[j]!, low), C.goldPale, s.skin);
    facet(b, at(p, low - bevel), at(pull[j]!, low), at(pull[i]!, low), C.goldPale, s.skin);
  });
  band(b, pull, front, (p) => at(p, low), true, s.skin);
  band(b, teeth, back, (p) => at(p, -t / 2), false, s.skin);
}

/** A flat ring between two contours round the same middle, the inner one given clockwise. */
function band(b: MeshBuilder, outer: readonly Vector2[], hole: readonly Vector2[], at: (p: Vector2) => Vector3, front: boolean, skin: Skin): void {
  const inner = [...hole].reverse();
  const turn = (p: Vector2, from: number): number => (Math.atan2(p.y, p.x) - from + Math.PI * 4) % (Math.PI * 2);
  const start = Math.atan2(outer[0]!.y, outer[0]!.x);
  // The inner corner nearest the first outer one leads.
  let lead = 0;
  for (let i = 1; i < inner.length; i++) {
    if (Math.cos(Math.atan2(inner[i]!.y, inner[i]!.x) - start) > Math.cos(Math.atan2(inner[lead]!.y, inner[lead]!.x) - start)) lead = i;
  }
  const ordered = inner.map((_, i) => inner[(lead + i) % inner.length]!);
  const put = (p: Vector2, q: Vector2, r: Vector2): void => {
    if (front) facet(b, at(p), at(q), at(r), C.gold, skin);
    else facet(b, at(p), at(r), at(q), C.gold, skin);
  };
  let i = 0;
  let j = 0;
  while (i < outer.length || j < ordered.length) {
    const o = outer[i % outer.length]!;
    const q = ordered[j % ordered.length]!;
    const nextOuter = i < outer.length ? (i + 1 === outer.length ? Math.PI * 2 : turn(outer[i + 1]!, start)) : Infinity;
    const nextInner = j < ordered.length ? (j + 1 === ordered.length ? Math.PI * 2 + 0.001 : turn(ordered[j + 1]!, start)) : Infinity;
    if (nextOuter <= nextInner) {
      put(o, outer[(i + 1) % outer.length]!, q);
      i++;
    } else {
      put(o, ordered[(j + 1) % ordered.length]!, q);
      j++;
    }
  }
}

/** A clock: gold case, cream face with its marks and two hands, given in hours and minutes. */
export function dial(b: MeshBuilder, s: Seat, o: DialOptions): void {
  fine(b, 0.6, () => {
    const r = o.radius;
    const t = o.depth;
    const n = normalOf(s);
    const k = Math.min(t * 0.14, r * 0.05);
    const share = o.face ?? 0.72;
    const sunk = t / 2 - 3.2 * k;
    const mid = (1 + share) / 2;
    // Outer edge, a step, the high bezel, then down to the face.
    lathe(b, s, [[0, -t / 2], [r - k, -t / 2], [r, -t / 2 + k, C.goldDeep], [r, t / 2 - 2 * k], [r - k, t / 2 - k, C.goldPale],
      [r * (mid + 0.07), t / 2 - k], [r * (mid + 0.035), t / 2, C.goldPale], [r * (share + 0.05), t / 2],
      [r * share, sunk, C.goldDeep], [0, sunk, C.dial]], 24, C.gold, s.skin);
    const f = r * share;
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const big = i % 3 === 0;
      blade(b, s, n, a, f * (big ? 0.66 : 0.76), f * 0.95, f * (big ? 0.075 : 0.035), sunk - k * 0.2, k * 0.8);
    }
    const minute = (Math.PI * 2 * o.minute) / 60;
    const hour = (Math.PI * 2 * (o.hour + o.minute / 60)) / 12;
    blade(b, s, n, hour, -f * 0.16, f * 0.56, f * 0.085, sunk + k * 0.3, k * 0.7);
    blade(b, s, n, minute, -f * 0.2, f * 0.86, f * 0.06, sunk + k * 0.9, k * 0.7);
    lathe(b, { ...s, at: spot(s, n, 0, 0, sunk) }, [[0, 0], [f * 0.1, 0, C.ink], [f * 0.08, 2.2 * k], [0, 2.8 * k, C.goldPale]], 8, C.gold, s.skin);
    if (!o.bare) crown(b, s, r, t);
  });
}

/** A pointed sliver on the face, from `from` to `to` out from the middle at clock angle `a`, with a ridge. */
function blade(b: MeshBuilder, s: Seat, n: Vector3, a: number, from: number, to: number, half: number, h: number, rise: number): void {
  const x = Math.sin(a);
  const y = Math.cos(a);
  const p = (along: number, side: number, up: number): Vector3 => spot(s, n, x * along + y * side, y * along - x * side, h + up);
  const near = from + (to - from) * 0.22;
  const tail = p(from, 0, 0);
  const tip = p(to, 0, 0);
  const right = p(near, half, 0);
  const left = p(near, -half, 0);
  const ridge = p(near, 0, rise);
  for (const [u, v] of [[tail, right], [right, tip], [tip, left], [left, tail]] as const) facet(b, u, v, ridge, C.ink, s.skin);
  facet(b, tail, tip, right, C.ink, s.skin);
  facet(b, tail, left, tip, C.ink, s.skin);
}

/** The stem, the knurled crown and the ring it hangs from. */
function crown(b: MeshBuilder, s: Seat, r: number, t: number): void {
  const n = normalOf(s);
  const up: Frame = { at: spot(s, n, 0, r * 0.94, 0), u: s.u, w: n.clone().negate() };
  const thick = Math.min(t * 0.42, r * 0.12);
  lathe(b, up, [[0, 0], [r * 0.09, 0], [r * 0.09, r * 0.13, C.goldDeep], [thick * 1.25, r * 0.15], [thick * 1.25, r * 0.27, C.goldPale],
    [thick * 0.8, r * 0.31], [0, r * 0.31]], 10, C.gold, s.skin);
  const centre = r * 1.34;
  const rings = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 10;
    return [[1, 0], [0, -1], [-1, 0], [0, 1]].map(([out, h]) => {
      const d = r * 0.14 + out! * r * 0.04;
      return spot(s, n, Math.cos(a) * d, centre + Math.sin(a) * d, h! * r * 0.04);
    });
  });
  sweep(b, rings, { color: (i) => (i < 2 ? C.goldPale : C.gold), skin: () => s.skin, loop: true });
}

const dedupe = (line: readonly Knot[]): Knot[] => line.filter((k, i) => i === 0 || k.p.distanceToSquared(line[i - 1]!.p) > 1e-10);

/** Links along a smooth curve through the knots, each turned a quarter against the last. */
export function chain(b: MeshBuilder, line: readonly Knot[], width: number): void {
  const knots = dedupe(line);
  if (knots.length < 2) return;
  const points: Vector3[] = [];
  const at = [0];
  const pick = (i: number): Vector3 => knots[Math.max(0, Math.min(knots.length - 1, i))]!.p;
  for (let i = 0; i + 1 < knots.length; i++) {
    for (let k = i === 0 ? 0 : 1; k <= 12; k++) points.push(spline(pick(i - 1), pick(i), pick(i + 1), pick(i + 2), k / 12));
  }
  for (let i = 1; i < points.length; i++) at.push(at[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
  const total = at[at.length - 1]!;
  const long = width * 1.55;
  const wire = width * 0.19;
  const count = Math.max(1, Math.round(total / (long - wire * 3.1)));
  fine(b, 0.45, () => {
    let seg = 0;
    for (let i = 0; i < count; i++) {
      const d = ((i + 0.5) * total) / count;
      while (seg + 2 < at.length && at[seg + 1]! < d) seg++;
      const along = points[seg + 1]!.clone().sub(points[seg]!);
      const centre = points[seg]!.clone().addScaledVector(along, (d - at[seg]!) / Math.max(1e-9, at[seg + 1]! - at[seg]!));
      along.normalize();
      let near = knots[0]!;
      for (const k of knots) if (k.p.distanceToSquared(centre) < near.p.distanceToSquared(centre)) near = k;
      // A flat link faces away from the middle of the body.
      const out = new Vector3(centre.x, 0, centre.z).normalize();
      out.addScaledVector(along, -out.dot(along));
      // Where the line runs straight away from the middle, it faces the front.
      if (out.lengthSq() < 0.3) out.set(0, 0, 1).addScaledVector(along, -along.z);
      if (out.lengthSq() < 0.05) out.set(0, 1, 0).addScaledVector(along, -along.y);
      out.normalize();
      const side = new Vector3().crossVectors(out, along).normalize();
      link(b, centre, along, i % 2 === 0 ? side : out, long / 2, width / 2, wire, near.skin);
    }
  });
}

/** One oval ring of three-edged wire in the plane of `along` and `side`. */
function link(b: MeshBuilder, c: Vector3, along: Vector3, side: Vector3, half: number, wide: number, wire: number, skin: Skin): void {
  const flat = new Vector3().crossVectors(along, side).normalize();
  const rx = half - wire;
  const ry = wide - wire;
  const oval = [[1, 0], [0.55, 1], [-0.55, 1], [-1, 0], [-0.55, -1], [0.55, -1]] as const;
  const rings = oval.map(([x, y]) => {
    const p = c.clone().addScaledVector(along, x * rx).addScaledVector(side, y * ry);
    const out = along.clone().multiplyScalar(x / rx).addScaledVector(side, y / ry).normalize();
    return [p.clone().addScaledVector(out, wire), p.clone().addScaledVector(flat, -wire * 1.1), p.clone().addScaledVector(flat, wire * 1.1)];
  });
  sweep(b, rings, { color: (i) => (i === 0 ? C.goldPale : i === 1 ? C.goldDeep : C.gold), skin: () => skin, loop: true });
}

function spline(a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number): Vector3 {
  const f = (p: number, q: number, r: number, s: number): number =>
    0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
  return new Vector3(f(a.x, b.x, c.x, d.x), f(a.y, b.y, c.y, d.y), f(a.z, b.z, c.z, d.z));
}

/** Where the line turns harder than this it is cut across first, so that the cord neither pinches nor spikes. */
const SHARP = Math.cos((95 * Math.PI) / 180);

function eased(line: readonly Knot[], radius: number): Knot[] {
  const out: Knot[] = [line[0]!];
  for (let i = 1; i + 1 < line.length; i++) {
    const k = line[i]!;
    const back = line[i - 1]!.p.clone().sub(k.p);
    const on = line[i + 1]!.p.clone().sub(k.p);
    const cut = Math.min(radius * 1.4, back.length() * 0.45, on.length() * 0.45);
    back.normalize();
    on.normalize();
    if (-back.dot(on) < SHARP) out.push({ ...k, p: k.p.clone().addScaledVector(back, cut) }, { ...k, p: k.p.clone().addScaledVector(on, cut) });
    else out.push(k);
  }
  out.push(line[line.length - 1]!);
  return out;
}

/** A raised cord along the line, for the gold edges of her clothes; with `flat`, a broad band. */
export function piping(b: MeshBuilder, line: readonly Knot[], radius: number, color: number = C.gold, flat?: Flat): void {
  const clean = dedupe(line);
  if (clean.length < 2) return;
  const knots = eased(clean, radius);
  const ways = knots.slice(1).map((k, i) => k.p.clone().sub(knots[i]!.p).normalize());
  const thin = flat?.thickness ?? radius;
  // The cross-section as shares of the two radii.
  const shape = flat ? [[1, 0], [0.72, 1], [-0.72, 1], [-1, 0], [-0.72, -1], [0.72, -1]] as const
    : [[1, 0], [0.5, 0.866], [-0.5, 0.866], [-1, 0], [-0.5, -0.866], [0.5, -0.866]] as const;
  const first = ways[0]!;
  const side = (flat?.toward ?? (Math.abs(first.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0))).clone();
  side.addScaledVector(first, -side.dot(first)).normalize();
  const turn = new Quaternion();
  const rings = knots.map((k, i) => {
    const way = ways[Math.max(0, i - 1)]!;
    const next = ways[Math.min(ways.length - 1, i)]!;
    const u = side.clone();
    if (flat && k.across) {
      u.copy(k.across);
      u.addScaledVector(way, -u.dot(way)).normalize();
    }
    const w = new Vector3().crossVectors(way, u);
    // The joint lies in the plane that halves the corner.
    const half = way.clone().add(next).normalize();
    const ring = shape.map(([x, y]) => {
      const p = u.clone().multiplyScalar(x * radius).addScaledVector(w, y * thin);
      p.addScaledVector(way, -p.dot(half) / Math.max(0.35, way.dot(half)));
      return p.add(k.p);
    });
    side.applyQuaternion(turn.setFromUnitVectors(way, next));
    return ring;
  });
  fine(b, 0.45, () => sweep(b, rings, { color: () => color, skin: (i) => knots[i]!.skin, round: !flat }));
}

/** A domed button. */
export function stud(b: MeshBuilder, s: Seat, radius: number): void {
  const r = radius;
  fine(b, 0.5, () => lathe(b, s, [[0, -r * 0.4], [r, -r * 0.4], [r, -r * 0.08, C.goldDeep], [r * 0.82, r * 0.16],
    [r * 0.48, r * 0.33, C.goldPale], [0, r * 0.4]], 10, C.gold, s.skin));
}

function rounded(width: number, height: number, corner: number): Vector2[] {
  const out: Vector2[] = [];
  for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) {
    for (let i = 0; i <= 2; i++) {
      const a = ((from + i / 2) * Math.PI) / 2;
      out.push(new Vector2(sx * (width / 2 - corner) + Math.cos(a) * corner, sy * (height / 2 - corner) + Math.sin(a) * corner));
    }
  }
  return out;
}

/** A square buckle with its pin, `width` along `u`; the strap shows through the frame. */
export function buckle(b: MeshBuilder, s: Seat, width: number, height: number): void {
  fine(b, 0.55, () => {
    const bar = Math.min(width, height) * 0.17;
    const depth = 0.006;
    const corner = Math.min(width, height) * 0.24;
    const hole = rounded(width - bar * 2, height - bar * 2, corner * 0.6).reverse();
    plate(b, s, [rounded(width, height, corner), hole], { h0: -depth / 2, h1: depth / 2, bevel: Math.min(bar * 0.3, 0.0016), color: C.gold, edge: C.goldPale, skin: s.skin });
    // The pin turns on one side bar and rests on the other.
    const n = normalOf(s);
    const rings = ([[-width / 2 + bar / 2, bar * 0.45], [width / 2 - bar * 0.1, bar * 0.14]] as const).map(([x, half]) =>
      [spot(s, n, x, -half, depth * 0.3), spot(s, n, x, half, depth * 0.3), spot(s, n, x, 0, depth * 0.85)]);
    sweep(b, rings, { color: (i) => (i === 1 ? C.goldPale : C.gold), skin: () => s.skin });
  });
}

/** A hanging diamond with four faces to the light, and the small ring above it. */
export function drop(b: MeshBuilder, s: Seat, height: number): void {
  fine(b, 0.5, () => {
    const n = normalOf(s);
    const h = height;
    const corners = [spot(s, n, h * 0.31, 0, 0), spot(s, n, 0, h / 2, 0), spot(s, n, -h * 0.31, 0, 0), spot(s, n, 0, -h / 2, 0)];
    const front = spot(s, n, 0, 0, h * 0.16);
    const back = spot(s, n, 0, 0, -h * 0.1);
    const tones = [C.goldPale, C.goldPale, C.gold, C.goldDeep];
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4]!;
      facet(b, p, q, front, tones[i]!, s.skin);
      facet(b, q, p, back, C.gold, s.skin);
    });
    const rings = Array.from({ length: 8 }, (_, i) => {
      const a = (Math.PI * 2 * i) / 8;
      return [[1, 0], [-0.5, -1], [-0.5, 1]].map(([out, up]) => {
        const d = h * 0.11 + out! * h * 0.035;
        return spot(s, n, Math.cos(a) * d, h / 2 + h * 0.09 + Math.sin(a) * d, up! * h * 0.035);
      });
    });
    sweep(b, rings, { color: () => C.gold, skin: () => s.skin, loop: true });
  });
}
