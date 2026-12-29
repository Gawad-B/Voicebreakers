import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { headPoint, scalp } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ellipsoid, rod, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { HEAD as D } from './build';
import { ODALYS_COLOURS as C } from './colours';

const head = rigid(B.head);
const CENTRE = v(0, D.chinY + 0.55 * D.height, -0.01);

/** How high up the skull the close base of the hair ends: under the forehead curls, low at the nape. */
function hairline(a: number): number {
  const t = Math.abs(a);
  if (t < 0.9) return 0.86;
  if (t < 1.6) return lerp(0.86, 0.45, smoothstep((t - 0.9) / 0.7));
  return lerp(0.45, 0.16, clamp01((t - 1.6) / 1.2));
}

/** [across, up, forward] from the middle of the skull, then the three radii. */
const MASSES: readonly (readonly [number, number, number, number, number, number])[] = [
  [0.0, 0.158, -0.012, 0.128, 0.086, 0.11],
  [0.118, 0.11, -0.018, 0.1, 0.09, 0.098],
  [-0.116, 0.114, -0.024, 0.1, 0.09, 0.098],
  [0.158, 0.006, -0.038, 0.078, 0.092, 0.092],
  [-0.158, 0.012, -0.042, 0.078, 0.092, 0.092],
  [0.0, 0.05, -0.07, 0.14, 0.125, 0.08],
  [0.09, -0.062, -0.072, 0.082, 0.074, 0.075],
  [-0.09, -0.062, -0.072, 0.082, 0.074, 0.075],
];

/** The lower edge of the cloud as an elevation seen from its middle: high over the forehead, low at the nape. */
function edge(a: number): number {
  const t = Math.abs(a);
  if (t < 0.6) return 0.82;
  if (t < 1.5) return lerp(0.82, -0.52, smoothstep((t - 0.6) / 0.9));
  return lerp(-0.52, -0.7, smoothstep(clamp01((t - 1.5) / 1.1)));
}

const way = (a: number, e: number): Vector3 => v(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));

/** How far along `d` the far side of a mass lies, or nothing if the ray misses it. */
function reach(d: Vector3, [x, y, z, rx, ry, rz]: (typeof MASSES)[number]): number | null {
  const qa = (d.x / rx) ** 2 + (d.y / ry) ** 2 + (d.z / rz) ** 2;
  const qb = -2 * ((d.x * x) / rx ** 2 + (d.y * y) / ry ** 2 + (d.z * z) / rz ** 2);
  const qc = (x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2 - 1;
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return null;
  const far = (-qb + Math.sqrt(disc)) / (2 * qa);
  return far > 0 ? far : null;
}

/** The distance to the skull along `d`. */
const skull = (d: Vector3): number => 1 / Math.hypot(d.x / 0.112, d.y / 0.158, d.z / 0.116);

/** Where the curls of the surface sit, spread evenly over a ball. */
const KNOTS = Array.from({ length: 76 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 76;
  const a = i * 2.39996;
  return v(Math.sqrt(1 - y * y) * Math.cos(a), y, Math.sqrt(1 - y * y) * Math.sin(a));
});

/** 1 on the crown of a curl, 0 in the hollow between curls. */
function knot(d: Vector3): number {
  let best = 0;
  for (const k of KNOTS) best = Math.max(best, 1 - k.distanceToSquared(d) / 0.05);
  return best ** 0.55;
}

const AROUND = 72;
const UP = 25;

interface Cloud {
  /** The point of the surface `t` of the way from the edge (0) to the crown (1) at azimuth `a`, without its curls. */
  at(a: number, t: number): Vector3;
}

/**
 * The hair as one soft surface over all the masses, so that no mass cuts into another: it swells out from the skull at
 * its edge, is smoothed, and is then dimpled all over into small round curls.
 */
function cloud(b: MeshBuilder, sway: number): Cloud {
  const angle = (i: number): number => (Math.PI * 2 * i) / AROUND - Math.PI;
  const elevation = (a: number, t: number): number => lerp(edge(a), Math.PI / 2, t) - 0.09 * Math.abs(Math.sin(a * 7.5)) * clamp01(1 - t * 6);
  let radii = Array.from({ length: UP + 1 }, (_, j) => Array.from({ length: AROUND }, (_, i) => {
    const d = way(angle(i), elevation(angle(i), j / UP));
    let sum = Math.exp(70 * 0.14);
    for (const mass of MASSES) {
      const r = reach(d, mass);
      if (r !== null) sum += Math.exp(70 * r * 1.05);
    }
    return Math.log(sum) / 70;
  }));
  for (let pass = 0; pass < 2; pass++) {
    radii = radii.map((row, j) => row.map((r, i) => {
      const below = radii[Math.max(0, j - 1)]![i]!;
      const above = radii[Math.min(UP, j + 1)]![i]!;
      return (2 * r + below + above + row[(i + 1) % AROUND]! + row[(i + AROUND - 1) % AROUND]!) / 6;
    }));
  }
  const point = (d: Vector3, t: number, r: number): Vector3 => {
    const rim = Math.sin((Math.PI / 2) * clamp01(t / 0.15));
    return CENTRE.clone().addScaledVector(d, lerp(skull(d) + 0.006, r, rim));
  };
  const vertex = (i: number, j: number): number => {
    const a = angle(i);
    const t = j / UP;
    const d = way(a, elevation(a, t));
    const k = knot(d);
    const p = point(d, t, radii[j]![i]!).addScaledVector(d, 0.036 * (k - 0.6) * clamp01(0.35 + t * 5));
    const behind = Math.abs(a) > 1.5;
    const color = behind && t < 0.12 ? C.hairRoot : k < 0.3 ? C.hairDeep : k > 0.82 ? C.hairLight : C.hair;
    const loose = Math.abs(a) > 1.8 ? 0.75 * clamp01(-elevation(a, t) / 0.45) : 0;
    return b.vertex(p, color, [B.head, sway, loose], 0, { thin: 0.1 * t });
  };
  const rows = Array.from({ length: UP }, (_, j) => Array.from({ length: AROUND }, (_, i) => vertex(i, j)));
  const crown = vertex(0, UP);
  for (let i = 0; i < AROUND; i++) {
    const next = (i + 1) % AROUND;
    for (let j = 0; j + 1 < UP; j++) b.quad(rows[j]![i]!, rows[j]![next]!, rows[j + 1]![next]!, rows[j + 1]![i]!);
    b.tri(rows[UP - 1]![i]!, rows[UP - 1]![next]!, crown);
  }
  return {
    at(a, t) {
      const d = way(a, elevation(a, t));
      const i = Math.round(((a + Math.PI) / (Math.PI * 2)) * AROUND) % AROUND;
      return point(d, t, radii[Math.round(t * UP)]![i]!);
    },
  };
}

/**
 * A short round curl lying flat on what is under it: a low dome with a ridge wound inward on itself, light on the ridge
 * and dark in the groove, its outline a little out of round.
 */
function curl(b: MeshBuilder, at: Vector3, radius: number, turn: 1 | -1, start: number, skin: Skin, fine = false): void {
  const out = at.clone().sub(CENTRE).normalize();
  const right = v(0, 1, 0).cross(out).normalize();
  const up = out.clone().cross(right);
  const around = fine ? 18 : 16;
  const rings = fine ? 6 : 5;
  const vertex = (i: number, j: number): number => {
    const a = (Math.PI * 2 * i) / around;
    const q = j / rings;
    const phase = turn * a + Math.PI * 3 * q + start;
    const wind = Math.cos(phase);
    const wide = radius * q * (1 + 0.1 * wind * q);
    const lift = radius * 0.6 * Math.sqrt(1 - q * q) + radius * 0.14 * wind * q * (1 - q) * 4 - 0.004 * q;
    const p = at.clone().addScaledVector(right, Math.cos(a) * wide).addScaledVector(up, Math.sin(a) * wide).addScaledVector(out, lift);
    return b.vertex(p, wind > 0.45 ? C.hairLight : wind < -0.55 ? C.hairDeep : C.hair, skin, 0, { thin: 0.08 });
  };
  const centre = vertex(0, 0);
  const grid = Array.from({ length: rings }, (_, j) => Array.from({ length: around }, (_, i) => vertex(i, j + 1)));
  for (let i = 0; i < around; i++) {
    const next = (i + 1) % around;
    b.tri(centre, grid[0]![i]!, grid[0]![next]!);
    for (let j = 0; j + 1 < rings; j++) b.quad(grid[j]![i]!, grid[j + 1]![i]!, grid[j + 1]![next]!, grid[j]![next]!);
  }
}

/** A tuning fork pushed into the hair like a pin: the ball of its handle outward, the two tines deep in. */
function fork(b: MeshBuilder, from: Vector3, to: Vector3): void {
  const axis = to.clone().sub(from).normalize();
  const side = axis.clone().cross(v(0, 0, 1)).normalize().multiplyScalar(0.019);
  const neck = from.clone().addScaledVector(axis, 0.085);
  const yoke = from.clone().addScaledVector(axis, 0.11);
  ellipsoid(b, from, 0.011, 0.011, 0.011, C.brass, head, 10, 7);
  rod(b, from, neck, 0.0055, 0.0065, C.brass, head, 8);
  rod(b, neck.clone().sub(side).addScaledVector(axis, 0.02), neck, 0.0062, 0.0062, C.brass, head, 8);
  rod(b, neck.clone().add(side).addScaledVector(axis, 0.02), neck, 0.0062, 0.0062, C.brass, head, 8);
  for (const s of [1, -1]) rod(b, yoke.clone().addScaledVector(side, s).addScaledVector(axis, -0.006), to.clone().addScaledVector(side, s), 0.0065, 0.0058, C.brass, head, 8);
}

export function hair(b: MeshBuilder, rig: Rig): ChainSpec[] {
  b.line = 0.3;
  scalp(b, D, C.hair, 0.008, hairline);

  // The lower hair at the back sways; the rest rides on the head.
  const tail = v(0, CENTRE.y - 0.02, -0.075);
  const [sway] = addChain(rig, B.head, [b.place(tail)]);
  const loose: Skin = [B.head, sway!, 0.6];
  const out = new Vector3();
  const soft = b.shaped((at, normal) => {
    normal.copy(at).sub(out.copy(CENTRE)).normalize();
    return 0.1;
  }, () => cloud(b, sway!));

  // Curls all along the edge, so that the cloud ends in scallops.
  [0.92, 1.2, 1.5, 1.84, 2.2, 2.6].forEach((a, i) => {
    for (const s of [1, -1] as const) {
      curl(b, soft.at(a * s, 0.11), i % 2 ? 0.042 : 0.035, s, i * 2.1, a > 2 ? loose : head);
    }
  });
  curl(b, soft.at(Math.PI - 0.02, 0.11), 0.042, 1, 1, loose);
  // A few more at the sides and back, half sunk in the cloud: [around, up from the edge].
  [[1.5, 0.52], [-1.5, 0.55], [1.9, 0.42], [-2.45, 0.45], [3.0, 0.62]].forEach(([a, t], i) => {
    curl(b, soft.at(a!, t!).lerp(CENTRE, 0.08), i % 2 ? 0.036 : 0.043, i % 2 ? 1 : -1, i * 1.7, head);
  });
  // Six on the forehead, of different sizes, each lapping over its neighbour: [around, height, radius, stand, turn, start].
  for (const [a, h, radius, stand, turn, start] of [[-0.8, 0.8, 0.029, 0.012, -1, 0.5], [-0.48, 0.865, 0.034, 0.02, -1, 2.4],
    [-0.16, 0.85, 0.027, 0.013, 1, 4.1], [0.15, 0.875, 0.036, 0.022, 1, 1.2], [0.49, 0.845, 0.028, 0.014, -1, 5.2],
    [0.8, 0.805, 0.031, 0.016, 1, 3.3]] as const) {
    curl(b, headPoint(D, h, a, stand), radius, turn, start, head, true);
  }

  b.line = 0.5;
  const pin = v(0.13, CENTRE.y + 0.17, 0.02);
  fork(b, v(pin.x + 0.1, pin.y + 0.095, pin.z + 0.035), v(pin.x - 0.055, pin.y - 0.05, pin.z - 0.01));
  fork(b, v(pin.x - 0.01, pin.y + 0.135, pin.z + 0.05), v(pin.x + 0.045, pin.y - 0.06, pin.z - 0.005));
  b.line = 1;
  return [{ bones: [sway!], end: b.place(v(0, CENTRE.y - 0.12, -0.12)), stiffness: 0.13, damping: 0.88, gravity: 2, maxAngle: 0.3, keep: { side: -1, slack: 0.02 } }];
}
