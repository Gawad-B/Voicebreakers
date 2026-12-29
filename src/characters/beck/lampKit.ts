/** What his lamp and tank are turned and bent from, and the lamp's own axes. */
import { CatmullRomCurve3, Vector3 } from 'three';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { normalOf, spot } from '../voss/clockworkKit';
import { LAMP } from '../marlo/lamp';
import { C } from './build';

/** The lamp looks forward and a little down. */
export const AHEAD = new Vector3(0, -0.19, 1).normalize();
export const RIGHT = new Vector3(1, 0, 0);
export const UP = new Vector3().crossVectors(AHEAD, RIGHT).normalize();

/** A point by the lamp: `s` along where it looks, `x` to his left and `y` up from its middle. */
export const at = (s: number, x = 0, y = 0): Vector3 => LAMP.clone().addScaledVector(AHEAD, s).addScaledVector(RIGHT, x).addScaledVector(UP, y);
/** A point round the lamp's axis, from his left (0) over the top (90 degrees). */
export const round = (a: number, r: number, s: number): Vector3 => at(s, Math.cos(a) * r, Math.sin(a) * r);

/** One band of a turned shape in one colour: radius, height and shade of its rings. Inside a band it is round, between bands there is an edge. */
export interface Band { color: number; rings: readonly (readonly [r: number, h: number, paint?: number])[]; glow?: number }

const TURN = Math.PI * 2;

/** Turns a shape about the seat's normal, its bands listed from the back over the rim to the front. */
export function spun(b: MeshBuilder, s: Seat, segments: number, bands: readonly Band[]): void {
  const n = normalOf(s);
  for (const { color, rings, glow = 0 } of bands) {
    let last: number[] | null = null;
    for (const [r, h, paint = 1] of rings) {
      const ring = r === 0 ? [b.vertex(spot(s, n, 0, 0, h), color, s.skin, glow, { paint })]
        : Array.from({ length: segments }, (_, i) => b.vertex(spot(s, n, Math.cos((TURN * i) / segments) * r, Math.sin((TURN * i) / segments) * r, h), color, s.skin, glow, { paint }));
      if (last) {
        for (let i = 0; i < segments; i++) {
          const next = (i + 1) % segments;
          if (last.length === 1) b.tri(last[0]!, ring[next]!, ring[i]!);
          else if (ring.length === 1) b.tri(last[i]!, last[next]!, ring[0]!);
          else b.quad(last[i]!, last[next]!, ring[next]!, ring[i]!);
        }
      }
      last = ring;
    }
  }
}

/** A seat at a place whose normal is `out`. */
export function facing(p: Vector3, out: Vector3, skin: Skin): Seat {
  const n = out.clone().normalize();
  const u = new Vector3(0, 1, 0);
  if (Math.abs(n.y) > 0.8) u.set(1, 0, 0);
  u.addScaledVector(n, -u.dot(n)).normalize();
  return { at: p, u, w: n.clone().cross(u), skin };
}

/** A rivet with a round head. */
export const rivet = (b: MeshBuilder, s: Seat, r: number, color: number): void =>
  spun(b, s, 6, [{ color, rings: [[r, -r * 0.3], [r * 0.8, r * 0.42], [0, r * 0.7]] }]);

interface Tube { radius: (t: number) => number; sides: number; rings: number; color: number; skin: (t: number) => Skin; paint?: (ring: number) => number }

/** A round pipe along an easy curve through the points, open at its ends: those are hidden in fittings. */
export function tube(b: MeshBuilder, points: readonly Vector3[], o: Tube): void {
  const curve = new CatmullRomCurve3([...points], false, 'centripetal');
  const side = new Vector3(0, 1, 0);
  const way = new Vector3();
  const out = new Vector3();
  let last: number[] | null = null;
  for (let j = 0; j <= o.rings; j++) {
    const t = j / o.rings;
    curve.getTangentAt(t, way);
    if (j === 0 && Math.abs(way.y) > 0.8) side.set(1, 0, 0);
    side.addScaledVector(way, -side.dot(way)).normalize();
    out.crossVectors(way, side);
    const middle = curve.getPointAt(t);
    const r = o.radius(t);
    const paint = o.paint?.(j) ?? 1;
    const ring = Array.from({ length: o.sides }, (_, i) => {
      const a = (TURN * i) / o.sides;
      return b.vertex(middle.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(out, Math.sin(a) * r), o.color, o.skin(t), 0, { paint });
    });
    if (last) for (let i = 0; i < o.sides; i++) b.quad(last[i]!, last[(i + 1) % o.sides]!, ring[(i + 1) % o.sides]!, ring[i]!);
    last = ring;
  }
}

/** Iron with a little light of its own: on so dark a metal the drawn shine would not show without it. */
export function sheen(b: MeshBuilder, build: () => void): void {
  const { vertex } = b;
  b.vertex = (p, color, skin, glow, extra) => vertex.call(b, p, color, skin, glow || (color === C.iron ? -0.35 : 0), extra);
  build();
  b.vertex = vertex;
}
