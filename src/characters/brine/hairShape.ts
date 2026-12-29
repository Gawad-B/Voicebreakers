/**
 * The cloud of their hair, in shares of the head like `headShape.ts`: its round, the line it springs from, and the plan of
 * its curls. A curl is a broad lock that falls from the crown's side, turns round and runs out in its own middle.
 */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { px, py } from '../faceTexture';
import { smooth } from '../shapes';
import { skull } from './headShape';

const RAD = Math.PI / 180;

/** The middle of the cloud, and how far it reaches from there: to the sides, up, down, forward and back. */
export const MIDDLE = new Vector3(0, 0.71, -0.09);
const REACH = { side: 0.56, up: 0.5, down: 0.8, front: 0.46, back: 0.51 } as const;

/** How far the cloud reaches along a direction from its middle. */
export function reach(way: Vector3): number {
  return 1 / Math.hypot(way.x / REACH.side, way.y / (way.y > 0 ? REACH.up : REACH.down), way.z / (way.z > 0 ? REACH.front : REACH.back));
}

/** A place on the cloud, `deg` from their front toward their left at height `h`. */
export function onCloud(deg: number, h: number): Vector3 {
  const up = h - MIDDLE.y;
  const k = Math.sqrt(Math.max(0, 1 - (up / (up > 0 ? REACH.up : REACH.down)) ** 2));
  const [sin, cos] = [Math.sin(deg * RAD), Math.cos(deg * RAD)];
  return new Vector3(MIDDLE.x + REACH.side * k * sin, h, MIDDLE.z + (cos > 0 ? REACH.front : REACH.back) * k * cos);
}

/** Degrees from the front, the same on both sides, and how low the hair begins there: forehead, temple, over the ear, behind it, nape. */
const HAIRLINE: readonly (readonly [number, number])[] = [
  [0, 0.7], [25, 0.695], [45, 0.66], [62, 0.61], [78, 0.56], [94, 0.53], [113, 0.5], [122, 0.43], [138, 0.37], [158, 0.34], [180, 0.34],
];
const LINE_AT = HAIRLINE.map((row) => row[0]);
const LINE_H = HAIRLINE.map((row) => row[1]);

export function hairline(deg: number): number {
  const a = Math.min(180, Math.abs(deg));
  let i = 0;
  while (i < LINE_AT.length - 2 && LINE_AT[i + 1]! < a) i++;
  return smooth(LINE_H, LINE_AT, i, (a - LINE_AT[i]!) / (LINE_AT[i + 1]! - LINE_AT[i]!));
}

export interface Curl {
  deg: number; h: number;
  /** Half its breadth, as a round. */
  size: number;
  /** Which way it winds, seen from outside. */
  turn: 1 | -1;
  /** How far round it goes, in whole turns, and how long the lock is before it turns, in sizes. */
  round?: number; tail?: number;
  /** Degrees by which it leans over against the clock, seen from outside. */
  lean?: number;
  /** How far above the cloud it lies: the layer. */
  lift?: number;
  /** An open lock that runs down in an S and does not close to a round. */
  wave?: boolean;
  /** Hangs before the forehead and throws its shade on it. */
  front?: boolean;
}

/** Three layers, from the lowest: what fills between, the great ones, and those that lie on top. No two beside each other are alike in size and turn. */
export const CURLS: readonly Curl[] = [
  // Below and between, at the back and behind the ears.
  { deg: 126, h: 0.24, size: 0.21, turn: 1, lift: -0.05, tail: 1.1, round: 0.85 },
  { deg: -127, h: 0.26, size: 0.2, turn: 1, lift: -0.05, tail: 1.1, round: 0.8 },
  { deg: 156, h: 0.17, size: 0.19, turn: -1, lift: -0.06, tail: 1.1 },
  { deg: -153, h: 0.15, size: 0.21, turn: 1, lift: -0.06, tail: 1.1, round: 0.85 },
  // The great ones: over the ears, round the sides and the back.
  { deg: 86, h: 0.69, size: 0.2, turn: -1, round: 0.8, tail: 1.3, lift: -0.02, lean: 24 },
  { deg: -84, h: 0.71, size: 0.22, turn: -1, round: 1.05, tail: 1.3, lift: -0.02, lean: -12 },
  { deg: 119, h: 0.52, size: 0.27, turn: -1, round: 1.1, tail: 1.2, lean: -14 },
  { deg: -119, h: 0.52, size: 0.23, turn: 1, round: 0.8, tail: 1.3, lean: 26 },
  { deg: 154, h: 0.44, size: 0.23, turn: 1, round: 0.8, tail: 1.3, lean: 18 },
  { deg: -152, h: 0.42, size: 0.27, turn: 1, round: 1.1, tail: 1.2, lean: 10 },
  { deg: -178, h: 0.62, size: 0.25, turn: -1, round: 0.9, tail: 1.2, lift: 0.02, lean: -30 },
  { deg: 120, h: 0.87, size: 0.25, turn: 1, round: 0.8, tail: 1.2, lift: 0.03, lean: 30 },
  { deg: -124, h: 0.86, size: 0.29, turn: 1, round: 1.1, tail: 1.1, lift: 0.03 },
  { deg: 158, h: 0.89, size: 0.28, turn: -1, round: 1.05, tail: 1.1, lift: 0.04, lean: 12 },
  { deg: -160, h: 0.9, size: 0.22, turn: -1, round: 0.75, tail: 1.4, lift: 0.04, lean: -24 },
  // The front row, from temple to temple.
  { deg: -63, h: 0.83, size: 0.19, turn: 1, round: 0.8, tail: 1.5, lift: 0.0, lean: 24, front: true },
  { deg: 66, h: 0.8, size: 0.22, turn: 1, round: 1.0, tail: 1.5, lift: 0.0, lean: -8, front: true },
  { deg: -34, h: 0.89, size: 0.225, turn: 1, round: 1.05, tail: 1.3, lift: 0.015, lean: 4, front: true },
  { deg: 37, h: 0.88, size: 0.185, turn: -1, round: 0.8, tail: 1.5, lift: 0.015, lean: -24, front: true },
  { deg: 2, h: 0.92, size: 0.21, turn: 1, round: 0.85, tail: 1.3, lift: 0.03, lean: 22, front: true },
  // Over the top.
  { deg: -86, h: 0.98, size: 0.26, turn: -1, round: 1.0, tail: 1.0, lift: 0.02 },
  { deg: 88, h: 0.98, size: 0.235, turn: 1, round: 0.8, tail: 1.1, lift: 0.02, lean: -20 },
  { deg: -44, h: 1.09, size: 0.23, turn: -1, round: 0.85, tail: 1.0, lift: 0.03, lean: -26 },
  { deg: 40, h: 1.08, size: 0.255, turn: 1, round: 1.05, tail: 0.9, lift: 0.03 },
  { deg: -2, h: 1.14, size: 0.21, turn: -1, round: 0.85, tail: 0.8, lift: 0.04, lean: 34 },
  { deg: 150, h: 1.13, size: 0.25, turn: 1, round: 0.95, tail: 0.6, lift: 0.03 },
  { deg: -135, h: 1.12, size: 0.24, turn: -1, round: 0.8, tail: 0.7, lift: 0.03, lean: -20 },
  // Open ones between them.
  { deg: 103, h: 0.74, size: 0.21, turn: 1, wave: true, lift: 0.05, lean: 14 },
  { deg: -103, h: 0.78, size: 0.22, turn: -1, wave: true, lift: 0.05, lean: -8 },
  { deg: -20, h: 1.03, size: 0.2, turn: 1, wave: true, lift: 0.06, lean: 38 },
];

/** Short ones that curl at the hairline: on the brow and at the temples. */
export const BROW_CURLS: readonly Curl[] = [
  { deg: -29, h: 0.7, size: 0.085, turn: 1, round: 0.85, tail: 1.8, lift: 0.0, lean: -20, front: true },
  { deg: 6, h: 0.71, size: 0.1, turn: 1, round: 0.95, tail: 1.8, lift: 0.01, lean: 12, front: true },
  { deg: 34, h: 0.69, size: 0.075, turn: -1, round: 0.8, tail: 1.8, lift: 0.0, lean: -8, front: true },
  { deg: -56, h: 0.645, size: 0.08, turn: -1, round: 0.9, tail: 1.8, lift: -0.05, lean: 14, front: true },
  { deg: 58, h: 0.63, size: 0.09, turn: 1, round: 0.85, tail: 1.8, lift: -0.05, lean: -18, front: true },
];

const SWELL = 0.3;
/** The dark cloud under the curls: from the hairline at `deg` it swells out, `t` of the way to the crown. */
export function under(deg: number, t: number): Vector3 {
  const root = skull(hairline(deg), deg * RAD, 0.008).sub(MIDDLE);
  const flat = Math.hypot(root.x, root.z);
  const rise = lerp(Math.atan2(root.y, flat), Math.PI / 2, t);
  const way = new Vector3((root.x / flat) * Math.cos(rise), Math.sin(rise), (root.z / flat) * Math.cos(rise));
  const p = way.multiplyScalar(lerp(root.length(), reach(way) - 0.012, Math.sin((Math.PI / 2) * clamp01(t / SWELL)))).add(MIDDLE);
  // Where it starts below the middle it goes straight out, and not down over ear and brow.
  p.y = Math.max(p.y, root.y + MIDDLE.y + 0.25 * t);
  return p;
}

/** A short lock that grows from the hairline up into the curls. */
export interface Root { deg: number; long: number; sway: number; half: number }

export const ROOTS: readonly Root[] = [-113, -101, -88, -76, -64, -52, -40, -28, -15, -3, 10, 23, 36, 48, 60, 72, 84, 97, 111].map((deg, i) => ({
  deg, long: 0.3 + 0.05 * (i % 3), sway: (i % 2 ? 1 : -1) * (5 + 2 * (i % 3)), half: 0.05 + 0.006 * ((i * 2) % 3),
}));

export function rootRings({ deg, long, sway, half }: Root): Ring[] {
  const lift = (t: number): number => 0.004 + 0.03 * Math.sin(Math.PI * Math.min(1, t * 1.2));
  const at = (t: number): Vector3 => under(deg + sway * Math.sin(Math.PI * 1.3 * t), long * t);
  const looks = (t: number): Vector3 => {
    const wide = under(deg + 2, long * t).sub(under(deg - 2, long * t));
    const up = under(deg, long * Math.min(1, t + 0.05)).sub(under(deg, long * Math.max(0, t - 0.05)));
    return wide.cross(up).normalize();
  };
  return ringsOf(evenly(6), (t) => at(t).addScaledVector(looks(t), lift(t)), looks, (t) => half * lerp(0.35, 1, smoothstep(t * 2.2)));
}

/** Where a lock is `t` of the way along: which way it runs there, looks and spreads, and half how broad it is. */
export interface Ring { t: number; at: Vector3; along: Vector3; out: Vector3; across: Vector3; half: number }

export const evenly = (steps: number): number[] => Array.from({ length: steps + 1 }, (_, i) => i / steps);

/** Rings at the places `ts` along a line given by `at`; `out` says which way the flat of the lock looks. */
export function ringsOf(ts: readonly number[], at: (t: number) => Vector3, out: (t: number, p: Vector3) => Vector3, half: (t: number) => number): Ring[] {
  return ts.map((t) => {
    const p = at(t);
    const along = at(Math.min(1, t + 0.01)).sub(at(Math.max(0, t - 0.01))).normalize();
    const o = out(t, p);
    o.addScaledVector(along, -o.dot(along)).normalize();
    return { t, at: p, along, out: o, across: new Vector3().crossVectors(o, along), half: half(t) };
  });
}

/** A curl laid on the cloud: first the straight lock, then the winding, that rises a little toward its middle. */
export function curlRings(c: Curl, steps: number): Ring[] {
  const middle = onCloud(c.deg, c.h);
  const n = middle.clone().sub(MIDDLE);
  n.set(n.x / REACH.side ** 2, n.y / (n.y > 0 ? REACH.up : REACH.down) ** 2, n.z / (n.z > 0 ? REACH.front : REACH.back) ** 2).normalize();
  const right = new Vector3(0, 1, 0).cross(n).normalize();
  const up = new Vector3().crossVectors(n, right);
  const lean = (c.lean ?? 0) * RAD;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const tail = c.tail ?? 0.75;
  const wound = (c.round ?? 1) * Math.PI * 2;
  const r0 = 0.6 * c.size;
  /** The share of the way that is the straight lock. */
  const straight = tail / (tail + wound * 0.36);
  const at = (t: number): Vector3 => {
    let [x, y, rise] = [-r0, 0, 0];
    if (c.wave) {
      x = 0.42 * c.size * Math.sin(Math.PI * 2 * t ** 1.1);
      y = c.size * (1.35 - 2.6 * t + 0.35 * t ** 4);
      rise = -0.3 * c.size * (2 * t - 1) ** 4;
    } else if (t < straight) {
      const back = 1 - t / straight;
      x += 0.4 * tail * c.size * back * back;
      y = tail * c.size * back;
      rise = -0.3 * c.size * back;
    } else {
      const u = (t - straight) / (1 - straight);
      const a = Math.PI + wound * u;
      const r = r0 * (1 - 0.74 * u ** 0.85);
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
      rise = 0.38 * c.size * smoothstep(u);
    }
    x *= c.turn;
    const way = middle.clone().addScaledVector(right, x * cos - y * sin).addScaledVector(up, x * sin + y * cos).sub(MIDDLE).normalize();
    return way.multiplyScalar(reach(way) + (c.lift ?? 0) + rise).add(MIDDLE);
  };
  const half = (t: number): number => {
    if (c.wave) return c.size * 0.37 * lerp(0.35, 1, smoothstep(t * 2.6)) * (1 - 0.96 * clamp01((t - 0.4) / 0.6) ** 1.8);
    const u = clamp01((t - straight) / (1 - straight));
    return c.size * 0.47 * lerp(0.55, 1, smoothstep(t / Math.max(0.05, straight))) * (1 - 0.96 * u ** 1.35);
  };
  const centre = middle.clone().addScaledVector(n, -0.62 * c.size);
  // Each looks away from under its own middle, so that together its windings make one round.
  // The winding takes most of the rings, or its round would have corners.
  const early = 4;
  const ts = c.wave ? evenly(steps) : evenly(steps).map((_, i) => (i <= early ? (straight * i) / early : straight + ((1 - straight) * (i - early)) / (steps - early)));
  return ringsOf(ts, at, (_, p) => p.clone().sub(centre).normalize().lerp(n, 0.25), half);
}

/** The shade of the front curls on the forehead, a little lower than they hang. */
export function browShade(g: CanvasRenderingContext2D, colour: string): void {
  g.save();
  g.fillStyle = colour;
  for (const c of [...CURLS, ...BROW_CURLS]) {
    if (!c.front) continue;
    const rings = curlRings(c, 16);
    for (let i = 0; i < 16; i++) {
      const corners = [[rings[i]!, 1], [rings[i + 1]!, 1], [rings[i + 1]!, -1], [rings[i]!, -1]] as const;
      g.beginPath();
      corners.forEach(([{ at, across, half }, side], k) => {
        const [x, y] = [px(at.x * 0.94 + across.x * half * side + 0.006), py(at.y + across.y * half * side - 0.022)];
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.closePath();
      g.fill();
    }
  }
  // Above the hairline nothing but hair is seen, and right below it lies its own shade.
  g.beginPath();
  g.moveTo(px(-0.45), py(0.95));
  for (let deg = -80; deg <= 80; deg += 5) {
    const p = skull(hairline(deg) - 0.018, deg * RAD);
    g.lineTo(px(p.x), py(p.y));
  }
  g.lineTo(px(0.45), py(0.95));
  g.closePath();
  g.fill();
  g.restore();
}
