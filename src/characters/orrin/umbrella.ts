/**
 * Their umbrella of wrought iron and steel, built along +Z from the grip: closed in eight wound pleats, and open. Every length and
 * place is that of the old one, for the moves, the props and the stage reckon with them.
 */
import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { ellipsoid, loft, smooth, v } from '../shapes';
import { lathe } from '../voss/clockworkKit';
import type { Frame, Step } from '../voss/clockworkKit';
import { C } from './build';

const SKIN = rigid(0);
const TAU = Math.PI * 2;
const RIBS = 8;
/** What is turned about the shaft: heights are places along +Z. */
const SHAFT: Frame = { at: new Vector3(), u: v(1, 0, 0), w: v(0, 1, 0) };
/** Painted a little less than open, steel has no glint; and this is full shade. */
const PLAIN = 0.9;
const DARK = 0.2;

const turned = (b: MeshBuilder, profile: readonly Step[], color: number, segments = 14): void => lathe(b, SHAFT, profile, segments, color, SKIN);

/** A round bar through `points`. */
function bar(b: MeshBuilder, points: readonly Vector3[], radius: number, color: number, segments = 6): void {
  loft(b, points.map((p) => ({ p, rx: radius, rz: radius, color, skin: SKIN })), { segments, side: v(1, 0, 0), capStart: true, capEnd: true, spacing: 1 });
}

/** The shaft, the hooked handle with its leather, and the pointed ferrule with the glass: the same whether open or closed. */
function stick(b: MeshBuilder): void {
  turned(b, [[0.0105, 0.08], [0.0105, 0.87]], C.iron, 10);
  // The leather swells toward both ends, so that the fingers close round it where it is thin.
  turned(b, [[0, -0.072], [0.0175, -0.07, C.ironDeep], [0.0195, -0.067, C.ironPale], [0.0195, -0.061], [0.0175, -0.059, C.ironPale], [0.0175, -0.045, C.belt], [0.0164, -0.028, C.belt],
    [0.0162, 0.0, C.belt], [0.0164, 0.022, C.belt], [0.0173, 0.045, C.belt], [0.0178, 0.071, C.belt], [0.0195, 0.073, C.ironPale], [0.0195, 0.081], [0.0175, 0.084, C.ironPale], [0.0105, 0.088, C.ironDeep]], C.iron);
  // The crook turns over and comes back beside the hand.
  const radius = 0.043;
  const crook = Array.from({ length: 13 }, (_, i) => {
    const a = (Math.PI * 1.08 * i) / 12;
    return v(0, -radius + Math.cos(a) * radius, -0.092 - Math.sin(a) * radius);
  });
  bar(b, [v(0, 0, -0.07), ...crook, v(0, -radius * 1.98, -0.062)], 0.0135, C.iron, 10);
  ellipsoid(b, v(0, -radius * 1.98, -0.058), 0.0165, 0.0165, 0.014, C.ironDeep, SKIN, 10, 7);
  turned(b, [[0.0105, 0.866], [0.017, 0.868, C.ironDeep], [0.0195, 0.873, C.ironPale], [0.0195, 0.882], [0.0165, 0.887, C.ironPale], [0.0135, 0.888, C.ironDeep]], C.iron);
  turned(b, [[0.0135, 0.888], [0.0145, 0.897], [0.0135, 0.906]], C.glass);
  turned(b, [[0.0135, 0.906], [0.0165, 0.908, C.ironDeep], [0.0165, 0.914, C.ironPale], [0.0105, 0.928], [0.0085, 0.95], [0.0018, 0.99, C.ironPale], [0, 0.99]], C.iron, 10);
}

const PROFILE_Z = [0.15, 0.2, 0.3, 0.45, 0.62, 0.76, 0.872];
const PROFILE_R = [0.032, 0.056, 0.06, 0.05, 0.036, 0.025, 0.017];
function folded(z: number): number {
  let i = 0;
  while (i < PROFILE_Z.length - 2 && PROFILE_Z[i + 1]! < z) i++;
  return smooth(PROFILE_R, PROFILE_Z, i, clamp01((z - PROFILE_Z[i]!) / (PROFILE_Z[i + 1]! - PROFILE_Z[i]!)));
}
const ROWS = [0.15, 0.172, 0.2, 0.245, 0.3, 0.37, 0.45, 0.535, 0.62, 0.695, 0.76, 0.82, 0.872];

/**
 * Round one pleat: the share of its turn, and of the radius. It comes out from under the edge of the one before it, in whose shade
 * it lies, runs broad and flat to its own edge and falls back from there. With each point the colour and paint of what follows.
 */
const PLEAT: readonly (readonly [turn: number, out: number, color: number, paint: number])[] = [
  [0, 0.62, C.steelDeep, DARK], [0.3, 0.83, C.steel, PLAIN], [0.88, 1.08, C.ironPale, PLAIN], [1.06, 1.14, C.steelDeep, DARK],
];

/** A place on the wound pleats. */
function onPleat(k: number, turn: number, out: number, z: number, lift = 0): Vector3 {
  // They are wound a little round the shaft.
  const a = (TAU * (k + turn)) / RIBS + z * 1.5;
  const r = folded(z) * out + lift;
  return v(Math.cos(a) * r, Math.sin(a) * r, z);
}

/** The canopy wound round the shaft, strapped, with the rib ends showing below. */
function closed(b: MeshBuilder): void {
  for (let k = 0; k < RIBS; k++) {
    PLEAT.forEach(([turn, out, color, paint], i) => {
      const next = PLEAT[i + 1];
      // Every face has its own corners: so each is one tone, and the edge between two is sharp.
      const rows = ROWS.map((z) => [onPleat(k, turn, out, z), next ? onPleat(k, next[0], next[1], z) : onPleat(k + 1, 0, PLEAT[0]![1], z)]
        .map((p) => b.vertex(p, color, SKIN, 0, { paint })));
      for (let j = 0; j + 1 < rows.length; j++) b.quad(rows[j]![0]!, rows[j]![1]!, rows[j + 1]![1]!, rows[j + 1]![0]!);
      const low = b.vertex(v(0, 0, ROWS[0]! + 0.014), C.steelDeep, SKIN, 0, { paint: 0.1 });
      const rim = [onPleat(k, turn, out, ROWS[0]!), next ? onPleat(k, next[0], next[1], ROWS[0]!) : onPleat(k + 1, 0, PLEAT[0]![1], ROWS[0]!)]
        .map((p) => b.vertex(p, C.steelDeep, SKIN, 0, { paint: 0.1 }));
      b.tri(low, rim[1]!, rim[0]!);
    });
    // Each ends in the bead of its rib.
    ellipsoid(b, onPleat(k, 1.02, 1.1, ROWS[0]!, 0.001).add(v(0, 0, -0.007)), 0.0056, 0.0056, 0.011, C.iron, SKIN, 7, 5);
  }
  const r = folded(0.36) * 1.12;
  turned(b, [[r * 0.8, 0.343], [r * 1.04, 0.344], [r * 1.07, 0.348], [r * 1.05, 0.372], [r * 1.02, 0.376], [r * 0.78, 0.377]], C.belt, 20);
  ellipsoid(b, v(r * 1.08, 0, 0.361), 0.006, 0.01, 0.01, C.ironPale, SKIN, 9, 6);
}

export function umbrella(b: MeshBuilder): void {
  const held = b.line;
  b.line = held * 0.9;
  stick(b);
  closed(b);
  b.line = held;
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

/** Across a panel: up to `FOLD` of these steps it lies in the shade of its rib, beyond it in the light. */
const ACROSS = [0, 0.5, 1, 1.4, 1.8, 2.2, 2.6, 3];
const FOLD = 2;
/** From the top to the edge: the last strip is the pale hem. */
const PANEL_ROWS = [0, 0.16, 0.32, 0.48, 0.62, 0.75, 0.87, 0.965, 1];
/** How far the inner face lies under the outer. */
const THICK = 0.005;

/**
 * One of the eight panels, outside and in. Both its tones are painted, each a colour in full shade: so they are flat and meet in one clean
 * border wherever the light stands. In the light, metal this large would be covered with streaks. The hem takes the plain light of hair.
 */
function panel(b: MeshBuilder, k: number): void {
  const middle = (TAU * (k + 0.5)) / RIBS;
  const out = v(Math.cos(middle) * 0.5, Math.sin(middle) * 0.5, 1).normalize();
  const hem = PANEL_ROWS.length - 2;
  const place = (i: number, t: number): Vector3 => {
    // The shade narrows toward the edge.
    const fold = lerp(0.46, 0.2, t);
    const share = ACROSS[i]! <= 1 ? ACROSS[i]! * fold : lerp(fold, 1, (ACROSS[i]! - 1) / 2);
    return dome((TAU * (k + share)) / RIBS, t);
  };
  for (const inside of [false, true]) {
    b.shaped((_, n) => {
      n.copy(out).multiplyScalar(inside ? -1 : 1);
      return 1;
    }, () => {
      const piece = (i0: number, i1: number, j0: number, j1: number, color: number, paint: number): void => {
        const rows = PANEL_ROWS.slice(j0, j1 + 1).map((t) => ACROSS.slice(i0, i1 + 1).map((_, i) => {
          const p = place(i0 + i, t);
          if (inside) p.z -= THICK;
          return b.vertex(p, color, SKIN, 0, { paint });
        }));
        for (let j = 0; j + 1 < rows.length; j++) {
          for (let i = 0; i + 1 < rows[j]!.length; i++) {
            const [p, q, r, s] = [rows[j]![i]!, rows[j]![i + 1]!, rows[j + 1]![i + 1]!, rows[j + 1]![i]!];
            if (inside) b.quad(p, q, r, s);
            else b.quad(p, s, r, q);
          }
        }
      };
      const last = ACROSS.length - 1;
      if (inside) {
        piece(0, last, 0, hem, C.steelDeep, DARK);
        piece(0, last, hem, hem + 1, C.steel, DARK);
        return;
      }
      piece(0, FOLD, 0, hem, C.steel, DARK);
      piece(FOLD, last, 0, hem, C.band, DARK);
      piece(0, last, hem, hem + 1, C.hair, 1);
    });
  }
}

/** The same umbrella open: 1.2 m across, shallow, on eight ribs. Shown in place of the closed one for the guard, one move and the ultimate. */
export function openUmbrella(b: MeshBuilder): void {
  const held = b.line;
  b.line = held * 0.9;
  stick(b);
  for (let k = 0; k < RIBS; k++) panel(b, k);
  const runner = 0.56;
  for (let k = 0; k < RIBS; k++) {
    const a = (TAU * k) / RIBS;
    const along = (off: number): Vector3[] => Array.from({ length: 7 }, (_, i) => dome(a, i / 6).add(v(0, 0, off)));
    bar(b, along(-0.008), 0.005, C.iron, 5);
    bar(b, along(0.003), 0.0034, C.ironDeep, 5);
    ellipsoid(b, dome(a, 1).add(v(Math.cos(a) * 0.006, Math.sin(a) * 0.006, -0.004)), 0.01, 0.01, 0.012, C.ironPale, SKIN, 7, 4);
    bar(b, [v(Math.cos(a) * 0.022, Math.sin(a) * 0.022, runner), dome(a, 0.55).add(v(0, 0, -0.012))], 0.0042, C.iron, 5);
  }
  turned(b, [[0.0105, runner - 0.032], [0.018, runner - 0.03, C.ironDeep], [0.027, runner - 0.02, C.ironPale], [0.027, runner + 0.02], [0.018, runner + 0.03, C.ironPale], [0.0105, runner + 0.032, C.ironDeep]], C.iron);
  turned(b, [[0.0105, APEX - 0.03], [0.03, APEX - 0.026, C.ironDeep], [0.031, APEX + 0.008, C.iron], [0.026, APEX + 0.013, C.ironPale], [0.0105, APEX + 0.014]], C.iron);
  b.line = held;
}
