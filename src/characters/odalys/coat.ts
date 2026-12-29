import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin, torsoSkin } from '../body';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ribbon, sheet } from '../sheet';
import { circleOutline, ellipsoid, extrude, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { BACK, FRONT, trunkOut, trunkPoint } from './build';
import { ODALYS_COLOURS as C } from './colours';
import { bar } from './parts';

const WAIST = 0.985;
const NECKLINE = 1.374;
const HEM = 0.45;

/** How far each front edge stands from the middle of the front, radians: cut away below, open over the waistcoat. */
const OPENING: readonly (readonly [number, number])[] = [[0.95, 1.05], [1.02, 0.66], [1.12, 0.42], [1.22, 0.5], [1.31, 0.56], [NECKLINE, 0.86]];

function front(y: number): number {
  const i = Math.max(1, OPENING.findIndex(([at]) => at >= y));
  const [from, a] = OPENING[i - 1]!;
  const [to, b] = OPENING[i]!;
  return lerp(a, b, clamp01((y - from) / (to - from)));
}

/** A brass button flat on the body. */
function button(b: MeshBuilder, rig: Rig, y: number, angle: number, grow: number, radius: number): void {
  const out = trunkOut(y, angle);
  const side = v(out.z, 0, -out.x).normalize();
  const up = out.clone().cross(side).normalize();
  if (up.y < 0) up.negate();
  const at = trunkPoint(y, angle, grow);
  const right = up.clone().cross(out).normalize();
  b.line = 0.45;
  extrude(b, circleOutline(radius, 8), at, right, up, 0.008, C.brass, torsoSkin(rig, y));
  extrude(b, circleOutline(radius * 0.5, 6), at.clone().addScaledVector(out, 0.0052), right, up, 0.003, C.brassDeep, torsoSkin(rig, y));
  b.line = 1;
}

/** The coat above the waist, its collar and its lapels. */
function bodice(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  sheet(b, {
    cols: 26, rows: 10, color: C.velvet, lining: C.plumDeep, thickness: 0.007, skin,
    at: (s, t) => {
      const y = lerp(WAIST - 0.03, NECKLINE, t);
      return trunkPoint(y, lerp(FRONT + front(y), FRONT + Math.PI * 2 - front(y), s), 0.016);
    },
  });
  for (const side of [1, -1]) {
    const y = (t: number): number => lerp(1.11, NECKLINE - 0.008, t);
    const wide = (t: number): number => lerp(0.008, 0.03, Math.sin(Math.PI * Math.min(1, t * 0.72)));
    const angle = (t: number): number => FRONT + side * (front(y(t)) + lerp(0.05, 0.18, t));
    ribbon(b, (t) => trunkPoint(y(t), angle(t), 0.022), (t) => trunkOut(y(t), angle(t)), wide, 9,
      { cols: 3, skin, color: C.velvetDeep, lining: C.velvetDeep, thickness: 0.005, stitched: true });
    for (const h of [1.035, 1.092]) button(b, rig, h, FRONT + side * (front(h) + 0.14), 0.021, 0.0135);
  }
  // The collar, round behind the neck.
  const round = (t: number): number => lerp(FRONT + 0.95, FRONT + Math.PI * 2 - 0.95, t);
  ribbon(b, (t) => trunkPoint(1.362, round(t), 0.026), (t) => trunkOut(1.362, round(t)).add(v(0, 0.5, 0)).normalize(), () => 0.022, 16,
    { cols: 2, skin, color: C.velvetDeep, lining: C.velvetDeep, thickness: 0.006, stitched: true });
  // Two buttons in the small of the back, above the tails.
  for (const s of [-1, 1]) button(b, rig, 0.985, BACK + s * 0.42, 0.028, 0.0155);
}

/** A buttoned waistcoat striped cream and plum, ending in two points, with a watch chain across it. */
function waistcoat(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  const stripes = 14;
  const reach = 1.12;
  const bottom = (u: number): number => 0.95 - 0.045 * Math.max(0, 1 - Math.abs(Math.abs(u) - 0.24) / 0.3);
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 ? C.plum : C.cream;
    sheet(b, {
      cols: 1, rows: 12, color, lining: color, thickness: 0.005, skin,
      at: (s, t) => {
        const u = ((i + s) / stripes) * 2 - 1;
        return trunkPoint(lerp(bottom(u), 1.342 - 0.03 * Math.max(0, 1 - Math.abs(u) / 0.5), t), FRONT + u * reach, 0.01);
      },
    });
  }
  for (const y of [0.965, 1.02, 1.075, 1.13, 1.19, 1.25]) button(b, rig, y, FRONT, 0.012, 0.0095);
  const hold = torsoSkin(rig, 1.06);
  const chain = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    return trunkPoint(1.085 - 0.04 * Math.sin(Math.PI * t) - 0.02 * t, FRONT + lerp(0, 0.5, t), 0.018);
  });
  b.line = 0.35;
  bar(b, chain, 0.0032, C.brass, hold);
  b.line = 1;
}

/** A stiff shirt collar closed with a plum neckcloth tied in a bow. */
function neckcloth(b: MeshBuilder, rig: Rig): void {
  const skin: Skin = [B.spine3, B.neck, 0.35];
  const round = (t: number): number => FRONT + t * Math.PI * 2;
  ribbon(b, (t) => v(Math.cos(round(t)) * 0.071, 1.395 - 0.012 * Math.max(0, Math.cos(t * Math.PI * 2)), -0.018 - Math.sin(round(t)) * 0.069),
    (t) => v(Math.cos(round(t)), 0, -Math.sin(round(t))), () => 0.019, 18,
    { cols: 2, skin: () => skin, color: C.plum, lining: C.plumDeep, thickness: 0.007 });
  // A bow tied on the shirt: two round loops, two short ends and the knot over both.
  const knot = 1.338;
  const lie = (p: Vector3): Skin => torsoSkin(rig, p.y);
  /** A point on the shirt `x` metres to the side of the middle, standing `grow` off it. */
  const on = (x: number, y: number, grow: number): Vector3 => trunkPoint(y, FRONT + x / 0.11, grow);
  const flat = (): Vector3 => v(0, 0.15, 1).normalize();
  for (const s of [-1, 1]) {
    const loop = (t: number): Vector3 => {
      const a = t * Math.PI * 2;
      const out = (1 - Math.cos(a)) / 2;
      return on(s * (0.006 + 0.046 * out), knot + 0.019 * Math.sin(a) * (0.4 + 0.6 * out) + 0.006 * out, 0.03 + 0.012 * Math.sin(Math.PI * out));
    };
    ribbon(b, loop, flat, () => 0.0115, 16, { cols: 2, skin: lie, color: C.plum, lining: C.plumDeep, thickness: 0.006 });
    const end = (t: number): Vector3 => on(s * lerp(0.008, 0.032 + 0.005 * s, t), lerp(knot - 0.008, 1.272 - 0.008 * s, t), 0.027);
    ribbon(b, end, flat, (t) => lerp(0.008, 0.017, t), 6, { cols: 2, skin: lie, color: C.plum, lining: C.plumDeep, thickness: 0.006 });
  }
  const at = on(0, knot, 0.038);
  ellipsoid(b, at, 0.015, 0.018, 0.013, C.plumDeep, torsoSkin(rig, knot), 12, 8);
}

/**
 * The two tails, to the back of the knee: broad at the waist and drawn to a point, parting more and more, so that the legs
 * show between and beside them and they are never taken for trousers. Each hangs from its own chain.
 */
function tails(b: MeshBuilder, rig: Rig): ChainSpec[] {
  return ([1, -1] as const).map((side): ChainSpec => {
    const x = (t: number): number => side * t;
    const points = [v(x(0.09), 0.85, -0.19), v(x(0.11), 0.66, -0.208)];
    const end = v(x(0.13), 0.46, -0.218);
    const bones = addChain(rig, B.hips, points);
    const skin = (p: Vector3): Skin => {
      if (p.y > 0.93) return torsoSkin(rig, p.y);
      if (p.y > 0.8) return [B.hips, bones[0]!, smoothstep(clamp01((0.93 - p.y) / 0.13))];
      return chainSkin(0.85 - p.y, bones[0]!, [[bones[1]!, 0.19]], 0.08);
    };
    /** `u` runs from the middle of the back (0) out to the side (1), `d` from the waist (0) down to the point (1). */
    const at = (u: number, d: number): Vector3 => {
      const low = HEM + 0.085 * Math.abs(u - 0.62) / 0.62;
      const y = lerp(WAIST, low, d);
      const inner = lerp(-0.012, 0.075, d ** 1.4);
      const outer = lerp(0.222, 0.18, d ** 0.8);
      const wide = lerp(inner, outer, u);
      const depth = lerp(0.168, 0.222, smoothstep(clamp01(d * 1.3)));
      const ripple = 0.012 * Math.sin(u * Math.PI * 3) * d;
      const z = -depth * (1 - 0.5 * u ** 3) - ripple - (side > 0 && u < 0.12 ? 0.006 : 0);
      const hang = v(side * wide, y, z);
      // At the waist it lies on the hips.
      const angle = BACK - side * lerp(-0.06, 1.45, u);
      return trunkPoint(y, angle, 0.022).lerp(hang, smoothstep(clamp01(d * 3.2)));
    };
    const s = (u: number): number => (side > 0 ? 1 - u : u);
    sheet(b, {
      cols: 8, rows: 13, color: C.velvet, lining: C.plum, thickness: 0.008, stitched: true, thin: 0.2, skin,
      at: (i, t) => at(s(i), 1 - t),
    });
    // A darker welt down the inner edge and along the point.
    const welt = (path: (t: number) => Vector3): void => ribbon(b, path, () => v(0, 0, -1), () => 0.009, 10,
      { cols: 1, skin, color: C.velvetDeep, lining: C.velvetDeep, thickness: 0.004 });
    welt((t) => at(0.05, t).add(v(0, 0, -0.005)));
    welt((t) => at(t, 0.975).add(v(0, 0, -0.005)));
    return { bones, end, stiffness: side > 0 ? 0.07 : 0.09, damping: 0.9, gravity: 3, maxAngle: 0.9, keep: { side: -1, slack: 0.02 } };
  });
}

export function coat(b: MeshBuilder, rig: Rig): ChainSpec[] {
  waistcoat(b, rig);
  neckcloth(b, rig);
  bodice(b, rig);
  return tails(b, rig);
}
