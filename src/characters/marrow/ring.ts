/** The loose wreath of twigs he wears: three of them plaited round his head, with broken ends and a few leaves. */
import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { C } from './build';
import { place, skull } from './headShape';

const BONE = rigid(B.head);
const TAU = Math.PI * 2;
/** How often the three change places on the way round. */
const TURNS = 5;

/** The middle of the wreath: high over the forehead, down over the ears, low at the back. `up` and `off` leave it. */
export function wreathAt(angle: number, up = 0, off = 0): Vector3 {
  const back = (1 - Math.cos(angle)) / 2;
  const h = 0.745 - 0.225 * back ** 0.8 + 0.012 * Math.sin(angle + 0.5) + up;
  const at = skull(h - up * 0.5, angle, 0.034 + off);
  at.y = h;
  return at;
}

interface Twig { phase: number; radius: number; drift: number; color: number }
const TWIGS: readonly Twig[] = [
  { phase: 0.2, radius: 0.021, drift: 0.7, color: C.twig },
  { phase: 0.2 + TAU / 3, radius: 0.018, drift: 2.6, color: C.twigDeep },
  { phase: 0.2 + (2 * TAU) / 3, radius: 0.019, drift: 4.9, color: C.twig },
];

/** The line of one twig: over and under the two others, never quite evenly. */
function lineOf({ phase, drift }: Twig, angle: number): Vector3 {
  const at = angle * TURNS + phase + 0.35 * Math.sin(angle * 2 + drift);
  return wreathAt(angle, 0.036 * Math.sin(at) + 0.007 * Math.sin(angle * 3 + drift), 0.018 * Math.cos(at * 2) + 0.004 * Math.sin(angle * 7 + drift));
}

/** A round stick along `line`, thick as `radius` says, five-sided and a little knotty. */
function stick(b: MeshBuilder, line: readonly Vector3[], radius: (t: number) => number, color: number, closed: boolean): void {
  const sides = 5;
  const n = line.length;
  const rows = line.map((at, i) => {
    const before = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!;
    const after = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const along = after.clone().sub(before).normalize();
    const out = at.clone().setY(0).normalize();
    out.addScaledVector(along, -out.dot(along)).normalize();
    const side = new Vector3().crossVectors(along, out);
    const r = radius(i / (n - 1));
    return Array.from({ length: sides }, (_, k) => {
      const a = (TAU * k) / sides;
      const p = at.clone().addScaledVector(out, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
      // Its underside lies in shade.
      const down = (p.y - at.y) / r;
      return b.vertex(place(p.x, p.y, p.z), color, BONE, 0, { paint: clamp01(0.75 + down * 0.7) });
    });
  });
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const [here, next] = [rows[i]!, rows[(i + 1) % n]!];
    for (let k = 0; k < sides; k++) b.quad(here[k]!, here[(k + 1) % sides]!, next[(k + 1) % sides]!, next[k]!);
  }
  if (closed) return;
  for (let k = 1; k + 1 < sides; k++) {
    b.tri(rows[0]![0]!, rows[0]![k + 1]!, rows[0]![k]!);
    b.tri(rows[n - 1]![0]!, rows[n - 1]![k]!, rows[n - 1]![k + 1]!);
  }
}

/** Broken ends: where round the head in degrees, which way on, how far up and out they stand, how long. */
const ENDS: readonly (readonly [number, 1 | -1, number, number, number])[] = [
  [24, 1, 0.09, 0.06, 0.2], [-38, -1, 0.07, 0.07, 0.17], [-12, 1, -0.03, 0.05, 0.12], [78, 1, 0.1, 0.09, 0.2], [-96, -1, 0.06, 0.1, 0.22], [142, 1, 0.07, 0.08, 0.18], [-158, 1, 0.09, 0.07, 0.17],
];

/** Leaves: degrees round, the way the tip points, length, colour. */
const LEAVES: readonly (readonly [number, readonly [number, number, number], number, number])[] = [
  [52, [0.62, 0.75, -0.1], 0.23, C.leaf], [64, [0.95, 0.22, -0.25], 0.19, C.leafPale], [-64, [-0.75, 0.62, -0.3], 0.18, C.leaf],
];

/** A leaf, folded along its rib, with two sides. */
function leaf(b: MeshBuilder, root: Vector3, way: Vector3, long: number, color: number): void {
  const face = root.clone().setY(0.25).normalize();
  const across = new Vector3().crossVectors(way, face).normalize();
  const up = new Vector3().crossVectors(across, way).normalize();
  const steps = 5;
  const spot = (t: number, c: number, under: number): number => {
    const w = 0.27 * long * Math.sin(Math.PI * t ** 0.8) ** 0.9;
    const p = root.clone().addScaledVector(way, long * t).addScaledVector(across, c * w)
      .addScaledVector(up, 0.3 * w * Math.abs(c) - 0.22 * long * t * t - under * 0.013);
    return b.vertex(place(p.x, p.y, p.z), color, BONE, 0, { paint: under ? 0.2 : c > 0 ? 0.3 : 1 });
  };
  for (const under of [0, 1]) {
    // The rib is given twice, so that one half lies in light and the other in shade.
    for (const half of [1, -1]) {
      const rows = Array.from({ length: steps + 1 }, (_, i) => [spot(i / steps, 0, under), spot(i / steps, half, under)] as const);
      for (let i = 0; i < steps; i++) {
        const [a, c, d, e] = [rows[i]![0], rows[i]![1], rows[i + 1]![1], rows[i + 1]![0]];
        if ((half > 0) === (under === 0)) b.quad(a, c, d, e);
        else b.quad(a, e, d, c);
      }
    }
  }
}

export function ring(b: MeshBuilder): void {
  b.line = 0.6;
  const around = 60;
  for (const twig of TWIGS) {
    const line = Array.from({ length: around }, (_, i) => lineOf(twig, (TAU * i) / around));
    stick(b, line, (t) => twig.radius * (1 + 0.16 * Math.sin(t * 71 + twig.drift)), twig.color, true);
  }
  for (const [i, [deg, way, up, out, long]] of ENDS.entries()) {
    const from = (deg * Math.PI) / 180;
    const line = [0, 0.3, 0.65, 1].map((t) => wreathAt(from + way * long * 2.6 * t, up * t ** 1.3, out * t ** 1.4 - 0.004));
    stick(b, line, (t) => lerp(0.017, 0.009, t), i % 2 ? C.twigDeep : C.twig, false);
  }
  for (const [deg, way, long, color] of LEAVES) leaf(b, wreathAt((deg * Math.PI) / 180, 0.02, 0.012), new Vector3(...way).normalize(), long, color);
  b.line = 1;
}
