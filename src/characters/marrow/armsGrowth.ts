/** What grows on his arms: leaves at both wrists, one white blossom at the left, and moss in a few places. */
import { Vector3 } from 'three';
import type { Side } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { sheet } from '../voss/figureCloth';
import { core, WRIST } from './armsFore';
import { C } from './build';
import { armSkin } from './figureForm';

/**
 * A leaf, or a petal, folded along its rib, with two sides. `face` is the side that looks up, `wide` half its breadth as a
 * share of its length, `droop` how far the tip hangs.
 */
export function leaf(b: MeshBuilder, root: Vector3, way: Vector3, face: Vector3, long: number, color: number, skin: Skin, wide = 0.27, droop = 0.22): void {
  const across = new Vector3().crossVectors(way, face).normalize();
  const up = new Vector3().crossVectors(across, way).normalize();
  const steps = 6;
  const spot = (t: number, c: number, under: number): number => {
    const w = wide * long * Math.sin(Math.PI * t ** 0.8) ** 0.9;
    const p = root.clone().addScaledVector(way, long * t).addScaledVector(across, c * w).addScaledVector(up, 0.3 * w * Math.abs(c) - droop * long * t * t - under * 0.0012);
    return b.vertex(p, color, skin, 0, { paint: under ? 0.2 : c > 0 ? 0.3 : 1 });
  };
  for (const under of [0, 1]) {
    // The rib is given twice, so that one half lies in light and the other in shade.
    for (const half of [1, -1]) {
      const rows = Array.from({ length: steps + 1 }, (_, i) => [spot(i / steps, 0, under), spot(i / steps, half, under)] as const);
      for (let i = 0; i < steps; i++) {
        const [p, q, r, s] = [rows[i]![0], rows[i]![1], rows[i + 1]![1], rows[i + 1]![0]];
        if ((half > 0) === (under === 0)) b.quad(p, q, r, s);
        else b.quad(p, s, r, q);
      }
    }
  }
}

/** The way out of the arm at an angle round it. */
const outward = (angle: number): Vector3 => new Vector3(0, Math.sin(angle), Math.cos(angle));

/** Leaves: metres from the wrist back up the arm, the angle, how they lean along the arm (1 to the hand) and round it, length, colour. */
type Leaf = readonly [back: number, angle: number, along: number, round: number, long: number, color: number];
const LEAVES: Record<Side, readonly Leaf[]> = {
  L: [
    [0.045, 0.75, -0.7, -0.5, 0.085, C.leaf], [0.05, 1.25, -0.9, 0.35, 0.095, C.leafPale], [0.04, 1.75, 0.55, 0.7, 0.078, C.leaf], [0.055, 2.15, -0.75, 0.6, 0.088, C.leaf],
    [0.038, 0.95, 0.65, -0.55, 0.07, C.leafPale], [0.05, 2.7, -0.35, 0.85, 0.074, C.leafPale],
  ],
  R: [[0.048, 1.1, -0.75, -0.45, 0.088, C.leaf], [0.05, 1.6, -0.8, 0.5, 0.08, C.leafPale], [0.04, 1.35, 0.65, 0.3, 0.068, C.leaf]],
};

/** Moss: metres from the wrist, the angle, how large. */
const MOSS: Record<Side, readonly (readonly [back: number, angle: number, size: number])[]> = {
  L: [[0.15, 1.5, 0.03], [0.09, 3.7, 0.026]],
  R: [[0.13, 2.0, 0.032], [0.1, 0.1, 0.024]],
};

/** How far the edge of a patch reaches at each step round it, as a share of its size: long along the arm, in uneven rags. */
const EDGE = [1.55, 0.95, 1.2, 0.68, 0.98, 0.6, 1.05, 0.8, 1.5, 0.9, 1.3, 0.66, 0.9, 0.56, 1.0, 0.82] as const;

/** A flat patch of moss that clings to the bark, with a ragged edge and a few darker tufts. */
function moss(b: MeshBuilder, back: number, angle: number, size: number): void {
  const skin = armSkin('L', WRIST - back);
  const spot = (a: number, far: number, off: number): Vector3 =>
    core(WRIST - back + Math.cos(a) * far * size, angle + (Math.sin(a) * far * size * 0.8) / 0.085, off);
  sheet(b, {
    nu: EDGE.length, nv: 3, closed: true, color: C.moss,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / EDGE.length;
      return { p: spot(a, EDGE[i % EDGE.length]! * [1, 0.86, 0.45, 0][j]!, [0.004, 0.0165, 0.019, 0.0195][j]!), paint: j === 0 || (j === 1 && Math.sin(a) < -0.3) ? 0.25 : 1, skin };
    },
  });
  for (const [a, far] of [[0.5, 0.5], [2.6, 0.62], [4.4, 0.3]] as const) {
    const [p, q, r] = [[-0.2, 0.0205], [0.16, 0.0205], [0.02, 0.022]].map(([turn, off], k) => b.vertex(spot(a + turn! / far, far + (k === 2 ? 0.3 : 0), off!), C.moss, skin, 0, { paint: 0.25 }));
    b.tri(p!, r!, q!);
  }
}

/** The blossom: five petals round a yellow heart, open toward whoever looks at the back of his hand. */
function blossom(b: MeshBuilder): void {
  const angle = 1.42;
  const skin = armSkin('L', WRIST);
  const n = outward(angle);
  const at = core(WRIST - 0.047, angle, 0.026);
  const [u, w] = [new Vector3(1, 0, 0), new Vector3().crossVectors(n, new Vector3(1, 0, 0))];
  const round = (a: number): Vector3 => u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
  for (let i = 0; i < 5; i++) {
    const way = round((i * Math.PI * 2) / 5 + 0.3).addScaledVector(n, 0.32).normalize();
    leaf(b, at, way, n, 0.041, C.petal, skin, 0.42, 0.12);
  }
  sheet(b, {
    nu: 7, nv: 2, closed: true, color: C.pollen,
    at: (i, j) => ({ p: at.clone().addScaledVector(round((i * Math.PI * 2) / 7), [0.0095, 0.007, 0][j]!).addScaledVector(n, [0.002, 0.0085, 0.011][j]!), paint: j === 0 ? 0.2 : 1, skin }),
  });
}

export function growth(b: MeshBuilder, side: Side): void {
  for (const [back, angle, along, round, long, color] of LEAVES[side]) {
    const n = outward(angle);
    const way = new Vector3(along, 0, 0).addScaledVector(outward(angle + Math.PI / 2), round).addScaledVector(n, 0.5).normalize();
    leaf(b, core(WRIST - back, angle, 0.009), way, n, long, color, armSkin('L', WRIST));
  }
  for (const m of MOSS[side]) moss(b, ...m);
  if (side === 'L') blossom(b);
}
