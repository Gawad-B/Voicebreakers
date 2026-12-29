/**
 * The solids her metal is cut from. Every facet has its own corners, so a drawn colour reads as one flat tone on it;
 * only what is meant to look round shares them.
 */
import { ShapeUtils, Vector2, Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';

/** A flat place: its middle and two unit axes, with `u` x `w` out of it. */
export interface Frame { at: Vector3; u: Vector3; w: Vector3 }

export const normalOf = (f: Frame): Vector3 => new Vector3().crossVectors(f.u, f.w).normalize();
/** The place `x` along `u`, `y` along `w` and `h` out of the plane. */
export const spot = (f: Frame, n: Vector3, x: number, y: number, h: number): Vector3 =>
  f.at.clone().addScaledVector(f.u, x).addScaledVector(f.w, y).addScaledVector(n, h);

const ab = new Vector3();
const ac = new Vector3();
const flat = (a: Vector3, b: Vector3, c: Vector3): boolean => ab.subVectors(b, a).cross(ac.subVectors(c, a)).lengthSq() < 1e-17;

/** A flat triangle, counter-clockwise seen from outside; one without area is left out. */
export function facet(b: MeshBuilder, p: Vector3, q: Vector3, r: Vector3, color: number, skin: Skin, glow = 0): void {
  if (flat(p, q, r)) return;
  b.tri(b.vertex(p, color, skin, glow), b.vertex(q, color, skin, glow), b.vertex(r, color, skin, glow));
}

/** A flat four-sided face; where two corners fall together it is a triangle. */
export function face(b: MeshBuilder, p: Vector3, q: Vector3, r: Vector3, s: Vector3, color: number, skin: Skin, glow = 0): void {
  if (flat(p, q, r)) return facet(b, p, r, s, color, skin, glow);
  if (flat(p, r, s)) return facet(b, p, q, r, color, skin, glow);
  const i = b.vertex(p, color, skin, glow);
  const k = b.vertex(r, color, skin, glow);
  b.tri(i, b.vertex(q, color, skin, glow), k);
  b.tri(i, k, b.vertex(s, color, skin, glow));
}

/** A step of a turned profile: radius, height, and the colour of the band that leads to it. */
export type Step = readonly [r: number, h: number, color?: number];

/** Turns a profile, listed from the back over the rim to the front, about the frame's normal. Round, with hard steps. */
export function lathe(b: MeshBuilder, f: Frame, profile: readonly Step[], segments: number, color: number, skin: Skin): void {
  const n = normalOf(f);
  for (let j = 0; j + 1 < profile.length; j++) {
    const [r0, h0] = profile[j]!;
    const [r1, h1, own = color] = profile[j + 1]!;
    const ring = (r: number, h: number): number[] => {
      if (r === 0) return [b.vertex(spot(f, n, 0, 0, h), own, skin)];
      return Array.from({ length: segments }, (_, i) => {
        const a = (Math.PI * 2 * i) / segments;
        return b.vertex(spot(f, n, Math.cos(a) * r, Math.sin(a) * r, h), own, skin);
      });
    };
    const lo = ring(r0, h0);
    const hi = ring(r1, h1);
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      if (lo.length === 1) b.tri(lo[0]!, hi[next]!, hi[i]!);
      else if (hi.length === 1) b.tri(lo[i]!, lo[next]!, hi[0]!);
      else b.quad(lo[i]!, lo[next]!, hi[next]!, hi[i]!);
    }
  }
}

export interface PlateOptions {
  /** Heights of the back and the front. */
  h0: number;
  h1: number;
  /** How far the front edge is cut off, and the back edge. */
  bevel: number;
  backBevel?: number;
  color: number;
  /** Colour of the cut edges. */
  edge?: number;
  skin: Skin;
}

/** The contour moved `by` into the material, which lies on its left. */
function inset(points: readonly Vector2[], by: number): Vector2[] {
  const n = points.length;
  const out = (i: number): Vector2 => {
    const p = points[i]!;
    const q = points[(i + 1) % n]!;
    return new Vector2(q.y - p.y, p.x - q.x).normalize();
  };
  return points.map((p, i) => {
    const a = out((i + n - 1) % n);
    const c = out(i);
    const miter = a.clone().add(c).divideScalar(Math.max(0.3, 1 + a.dot(c)));
    return p.clone().addScaledVector(miter, -by);
  });
}

/** A cut plate: the first contour counter-clockwise, holes clockwise. */
export function plate(b: MeshBuilder, f: Frame, contours: readonly (readonly Vector2[])[], o: PlateOptions): void {
  const n = normalOf(f);
  const at = (p: Vector2, h: number): Vector3 => spot(f, n, p.x, p.y, h);
  const { skin, color } = o;
  const edge = o.edge ?? color;
  const back = o.backBevel ?? 0;
  const tops: Vector2[][] = [];
  const bottoms: Vector2[][] = [];
  for (const contour of contours) {
    const top = inset(contour, o.bevel);
    const bottom = inset(contour, back);
    tops.push(top);
    bottoms.push(bottom);
    contour.forEach((p, i) => {
      const j = (i + 1) % contour.length;
      const q = contour[j]!;
      face(b, at(p, o.h0 + back), at(q, o.h0 + back), at(q, o.h1 - o.bevel), at(p, o.h1 - o.bevel), color, skin);
      face(b, at(p, o.h1 - o.bevel), at(q, o.h1 - o.bevel), at(top[j]!, o.h1), at(top[i]!, o.h1), edge, skin);
      face(b, at(bottom[i]!, o.h0), at(bottom[j]!, o.h0), at(q, o.h0 + back), at(p, o.h0 + back), edge, skin);
    });
  }
  const cap = (rings: readonly Vector2[][], h: number, front: boolean): void => {
    const [outer, ...holes] = rings.map((r) => [...r]);
    // The triangulation keeps no promise about which way round a triangle comes out.
    const all = [outer!, ...holes].flat();
    for (const [i, j, k] of ShapeUtils.triangulateShape(outer!, holes)) {
      const [p, q, r] = [all[i!]!, all[j!]!, all[k!]!];
      const left = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0;
      if (left === front) facet(b, at(p, h), at(q, h), at(r, h), color, skin);
      else facet(b, at(p, h), at(r, h), at(q, h), color, skin);
    }
  };
  cap(tops, o.h1, true);
  cap(bottoms, o.h0, false);
}

export interface SweepOptions {
  color: (side: number) => number;
  skin: (ring: number) => Skin;
  /** Round: corners are shared and shade as one. */
  round?: boolean;
  /** The last ring joins the first. */
  loop?: boolean;
}

/** Faces between cross-sections of equal count, each listed counter-clockwise about the way the sweep goes; ends closed. */
export function sweep(b: MeshBuilder, rings: readonly (readonly Vector3[])[], o: SweepOptions): void {
  const sides = rings[0]!.length;
  const steps = o.loop ? rings.length : rings.length - 1;
  const shared = o.round ? rings.map((ring, j) => ring.map((p, i) => b.vertex(p, o.color(i), o.skin(j)))) : null;
  for (let j = 0; j < steps; j++) {
    const k = (j + 1) % rings.length;
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      if (shared) b.quad(shared[j]![i]!, shared[j]![next]!, shared[k]![next]!, shared[k]![i]!);
      else {
        // Each corner goes with the bones of its own ring, or the faces come apart where the line bends.
        const [p, q, r, s] = [rings[j]![i]!, rings[j]![next]!, rings[k]![next]!, rings[k]![i]!];
        const corner = (at: Vector3, ring: number): number => b.vertex(at, o.color(i), o.skin(ring));
        if (!flat(p, q, r)) b.tri(corner(p, j), corner(q, j), corner(r, k));
        if (!flat(p, r, s)) b.tri(corner(p, j), corner(r, k), corner(s, k));
      }
    }
  }
  if (o.loop) return;
  const last = rings.length - 1;
  for (let i = 1; i + 1 < sides; i++) {
    facet(b, rings[0]![0]!, rings[0]![i + 1]!, rings[0]![i]!, o.color(0), o.skin(0));
    facet(b, rings[last]![0]!, rings[last]![i]!, rings[last]![i + 1]!, o.color(0), o.skin(last));
  }
}
