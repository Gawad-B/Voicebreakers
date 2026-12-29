import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ellipsoid, loft, smooth, v } from '../shapes';
import type { Ring } from '../shapes';
import { SABLE_COLOURS as C } from './colours';

const skin = rigid(0);
const TAU = Math.PI * 2;
const RIBS = 8;

/** A round bar through `points`, thicker or thinner along it. */
function bar(b: MeshBuilder, points: readonly Vector3[], radius: number, color: number, segments = 8): void {
  loft(b, points.map((p) => ({ p, rx: radius, rz: radius, color, skin })), { segments, side: v(1, 0, 0), capStart: true, capEnd: true, spacing: 0.3 });
}

/** A turned piece round the shaft: [z, radius, colour, glow]. */
function turned(b: MeshBuilder, sections: readonly (readonly [number, number, number, number?])[], segments = 14): void {
  const rings: Ring[] = sections.map(([z, r, color, glow]) => ({ p: v(0, 0, z), rx: r, rz: r, color, skin, glow }));
  loft(b, rings, { segments, side: v(1, 0, 0), capStart: true, capEnd: true, spacing: 1 });
}

/** The shaft, the plain hooked handle behind the hand and the pointed ferrule: the same whether open or closed. */
function stick(b: MeshBuilder): void {
  turned(b, [[-0.085, 0.0105, C.iron], [0.9, 0.0105, C.iron]], 10);
  turned(b, [[-0.072, 0.0125, C.ironDeep], [-0.062, 0.0175, C.belt], [0.075, 0.0175, C.belt], [0.086, 0.013, C.ironDeep]]);
  for (const z of [-0.066, 0.079]) turned(b, [[z - 0.006, 0.0185, C.iron], [z + 0.006, 0.0185, C.iron]]);
  // The crook turns over and comes back beside the hand.
  const radius = 0.043;
  const crook = Array.from({ length: 13 }, (_, i) => {
    const a = (Math.PI * 1.08 * i) / 12;
    return v(0, -radius + Math.cos(a) * radius, -0.092 - Math.sin(a) * radius);
  });
  bar(b, [v(0, 0, -0.07), ...crook, v(0, -radius * 1.98, -0.062)], 0.0135, C.iron, 10);
  ellipsoid(b, v(0, -radius * 1.98, -0.058), 0.016, 0.016, 0.014, C.ironDeep, skin, 10, 8);
  turned(b, [[0.868, 0.017, C.ironDeep], [0.883, 0.019, C.iron], [0.89, 0.0135, C.glass, 0.9], [0.904, 0.0135, C.glass, 0.9], [0.911, 0.0155, C.iron],
    [0.945, 0.0095, C.iron], [0.99, 0.0018, C.collar]]);
}

const PROFILE_Z = [0.15, 0.2, 0.3, 0.45, 0.62, 0.76, 0.872];
const PROFILE_R = [0.032, 0.056, 0.06, 0.05, 0.036, 0.025, 0.017];
function folded(z: number): number {
  let i = 0;
  while (i < PROFILE_Z.length - 2 && PROFILE_Z[i + 1]! < z) i++;
  return smooth(PROFILE_R, PROFILE_Z, i, clamp01((z - PROFILE_Z[i]!) / (PROFILE_Z[i + 1]! - PROFILE_Z[i]!)));
}

/** Where on a fold the angle falls, 0..1: each pleat rises from the one before it and ends in a sharp edge. */
const PER_FOLD = 6;
const FOLD = [0.6, 0.72, 0.86, 0.98, 1.1, 1.14];

/** The canopy wound round the shaft in eight clean pleats, strapped, with the rib ends showing below. */
function closed(b: MeshBuilder): void {
  const rows = 18;
  const count = RIBS * PER_FOLD;
  const point = (j: number, k: number, lift = 0): Vector3 => {
    const z = lerp(PROFILE_Z[0]!, PROFILE_Z[PROFILE_Z.length - 1]!, j / rows);
    const r = folded(z) * FOLD[k % PER_FOLD]! + lift;
    // The pleats are wound a little round the shaft.
    const a = (TAU * k) / count + z * 1.5;
    return v(Math.cos(a) * r, Math.sin(a) * r, z);
  };
  const made = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: count }, (_, k) =>
    b.vertex(point(j, k), k % PER_FOLD < 2 ? C.steelDeep : C.steel, skin)));
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < count; k++) b.quad(made[j]![k]!, made[j]![(k + 1) % count]!, made[j + 1]![(k + 1) % count]!, made[j + 1]![k]!);
  }
  const low = b.vertex(v(0, 0, PROFILE_Z[0]! + 0.012), C.steelDeep, skin);
  for (let k = 0; k < count; k++) b.tri(low, made[0]![(k + 1) % count]!, made[0]![k]!);
  for (let i = 0; i < RIBS; i++) {
    const k = i * PER_FOLD + PER_FOLD - 1;
    // Each pleat's edge is its rib, ending in a small iron bead.
    bar(b, Array.from({ length: 10 }, (_, j) => point(j * 2, k, 0.0012)), 0.0026, C.ironDeep, 5);
    ellipsoid(b, point(0, k, 0.002).add(v(0, 0, -0.006)), 0.0058, 0.0058, 0.009, C.iron, skin, 8, 6);
  }
  const r = folded(0.36) * 1.12;
  turned(b, [[0.344, r * 0.9, C.belt], [0.348, r * 1.07, C.belt], [0.374, r * 1.05, C.belt], [0.378, r * 0.88, C.belt]], 20);
  ellipsoid(b, v(r * 1.1, 0, 0.361), 0.006, 0.01, 0.01, C.iron, skin, 10, 7);
}

export function umbrella(b: MeshBuilder): void {
  b.line = 1.35;
  stick(b);
  closed(b);
  b.line = 1;
}

const SPAN = 0.6;
const APEX = 0.875;
const DEPTH = 0.2;

/** A point of the open canopy: `a` round the shaft, `t` from the top (0) to the scalloped edge (1). */
function dome(a: number, t: number): Vector3 {
  const between = Math.abs(Math.sin((a * RIBS) / 2));
  // Between two ribs the steel hangs back and the edge is cut in a curve.
  const r = lerp(0.014, SPAN, t) * (1 - 0.075 * between * t * t);
  return v(Math.cos(a) * r, Math.sin(a) * r, APEX - DEPTH * t ** 1.8 + 0.028 * between * t * t);
}

/**
 * The same umbrella open: 1.2 m across, shallow, on eight ribs. Shown in place of the closed one for the guard, one move
 * and the ultimate.
 */
export function openUmbrella(b: MeshBuilder): void {
  b.line = 1.35;
  stick(b);
  const cols = RIBS * 6;
  const rows = 7;
  for (const [inset, flip] of [[0, false], [0.005, true]] as const) {
    const made = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols }, (_, i) => {
      const t = j / rows;
      const p = dome((TAU * i) / cols, t);
      p.z -= inset;
      // Alternate panels, and a dark lining underneath.
      const colour = flip ? C.steelDeep : j === rows ? C.iron : Math.floor(i / 6) % 2 ? C.steel : C.steelDeep;
      return b.vertex(p, colour, skin);
    }));
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const [a, c, d, e] = [made[j]![i]!, made[j]![(i + 1) % cols]!, made[j + 1]![(i + 1) % cols]!, made[j + 1]![i]!];
        if (flip) b.quad(a, c, d, e);
        else b.quad(a, e, d, c);
      }
    }
  }
  const runner = 0.56;
  for (let i = 0; i < RIBS; i++) {
    const a = (TAU * i) / RIBS;
    const rib = Array.from({ length: 8 }, (_, k) => dome(a, k / 7).add(v(0, 0, -0.008)));
    bar(b, rib, 0.0055, C.ironDeep, 6);
    bar(b, Array.from({ length: 8 }, (_, k) => dome(a, k / 7).add(v(0, 0, 0.004))), 0.003, C.iron, 5);
    ellipsoid(b, dome(a, 1).add(v(Math.cos(a) * 0.006, Math.sin(a) * 0.006, -0.004)), 0.01, 0.01, 0.012, C.iron, skin, 8, 6);
    bar(b, [v(Math.cos(a) * 0.022, Math.sin(a) * 0.022, runner), dome(a, 0.55).add(v(0, 0, -0.012))], 0.0045, C.iron, 6);
  }
  turned(b, [[runner - 0.03, 0.018, C.iron], [runner - 0.02, 0.028, C.iron], [runner + 0.02, 0.028, C.iron], [runner + 0.03, 0.018, C.iron]]);
  turned(b, [[APEX - 0.025, 0.03, C.ironDeep], [APEX + 0.012, 0.026, C.iron]]);
  b.line = 1;
}
