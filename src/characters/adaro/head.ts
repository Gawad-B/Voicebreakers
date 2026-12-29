/** Her head: skull, jaw, ears and neck, the shaved side with its two razor lines, and the surface her face is painted on. */
import { Float32BufferAttribute, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { clamp01, lerp } from '../../core/math';
import { B } from '../bones';
import { MeshBuilder, rigid } from '../meshBuilder';
import type { Skin } from '../meshBuilder';
import { torus, v } from '../shapes';
import { C, HEAD } from './build';
import { capEdge, shavedEdge } from './hairLocks';
import { egg, jawEdge, place, sideShade, skull } from './headShape';

const HALF = [0, 0.045, 0.09, 0.14, 0.2, 0.27, 0.35, 0.44, 0.54, 0.65, 0.77, 0.9, 1.04, 1.19, 1.35, 1.52, 1.72, 1.95, 2.25, 2.65];
const ANGLES: readonly number[] = [...HALF, Math.PI, ...HALF.slice(1).reverse().map((a) => -a)];
const ROWS = [0, 0.013, 0.033, 0.055, 0.074, 0.09, 0.104, 0.117, 0.13, 0.146, 0.163, 0.178, 0.192, 0.206, 0.225, 0.25, 0.28, 0.315, 0.35, 0.392,
  0.43, 0.48, 0.535, 0.595, 0.655, 0.72, 0.8, 0.88, 0.94, 0.98, 1];
/** The painted face takes what lies within these. */
const FACE_SIDE = 1.36;
const FACE_TOP = 0.72;

const BONE = rigid(B.head);

/** The skull's vertices, row by row. */
function shell(b: MeshBuilder): number[][] {
  b.line = 1.05;
  b.face = true;
  const n = ANGLES.length;
  const rows = b.shaped(egg, () => {
    const made = ROWS.map((h) => ANGLES.map((a) => {
      const p = skull(h, a);
      // Under the jaw everything lies in shade, cut off cleanly along its edge, and so does what is behind her left ear.
      const paint = h < 0.3 ? clamp01(0.45 + (p.z - jawEdge(h)) * 9) : a > 2.1 ? 0.2 : 1;
      return b.vertex(place(p.x, p.y, p.z), C.skin, BONE, 0, { paint: Math.max(h < 0.3 ? 0.1 : 0.2, paint), seam: sideShade(p) });
    }));
    for (let j = 0; j + 1 < made.length; j++) {
      for (let i = 0; i < n; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % n]!, made[j + 1]![(i + 1) % n]!, made[j + 1]![i]!);
    }
    const under = b.vertex(place(0, 0.004, 0.28), C.skin, BONE, 0, { paint: 0.2 });
    const crown = b.vertex(place(0, 1, -0.03), C.skin, BONE);
    for (let i = 0; i < n; i++) {
      b.tri(under, made[0]![(i + 1) % n]!, made[0]![i]!);
      b.tri(crown, made[made.length - 1]![i]!, made[made.length - 1]![(i + 1) % n]!);
    }
    return made;
  });
  b.face = false;
  b.line = 1;
  return rows;
}

/** Outline of an ear seen from its side, [back, up] from its middle, from the front of its root over the top to the lobe. */
const EAR: readonly (readonly [number, number])[] = [
  [-0.034, 0.018], [-0.03, 0.058], [-0.008, 0.085], [0.024, 0.09], [0.047, 0.068], [0.048, 0.03], [0.034, -0.008], [0.018, -0.045], [-0.006, -0.07], [-0.028, -0.052], [-0.036, -0.018],
];

const EAR_ROOT = skull(0.33, 1.98);
/** A point of an ear: [back, up] from its middle, `size` toward that, `out` from the head. */
const earAt = (side: 1 | -1, [back, up]: readonly [number, number], size: number, out: number): Vector3 =>
  place(side * (EAR_ROOT.x + 0.004 + out + Math.max(0, back + 0.02) * 0.6), 0.345 + up * size, EAR_ROOT.z + 0.008 - back * size);

/** An ear, small: a rim that stands off the head at the back, round a hollow in shade. */
function ear(b: MeshBuilder, side: 1 | -1): void {
  b.line = 0.5;
  const ring = (size: number, out: number, paint: number): number[] => EAR.map((p) => b.vertex(earAt(side, p, size, out), C.skin, BONE, 0, { paint }));
  const rings = [ring(0.93, -0.03, 1), ring(1, 0, 1), ring(0.95, 0.012, 1), ring(0.78, 0.01, 0.72), ring(0.55, -0.004, 0.2)];
  const n = EAR.length;
  const tri = (p: number, q: number, r: number): void => { if (side > 0) b.tri(p, q, r); else b.tri(p, r, q); };
  for (let j = 0; j + 1 < rings.length; j++) {
    for (let i = 0; i < n; i++) {
      const [p, q, r, s] = [rings[j]![i]!, rings[j + 1]![i]!, rings[j + 1]![(i + 1) % n]!, rings[j]![(i + 1) % n]!];
      tri(p, q, r);
      tri(p, r, s);
    }
  }
  const deep = b.vertex(earAt(side, [0.004, 0.01], 1, -0.006), C.skin, BONE, 0, { paint: 0.2 });
  const last = rings[rings.length - 1]!;
  for (let i = 0; i < n; i++) tri(deep, last[(i + 1) % n]!, last[i]!);
  b.line = 1;
}

/** One brass ring through the lobe of the bare ear, turned a little to the front. */
function earring(b: MeshBuilder): void {
  const lobe = earAt(-1, [-0.006, -0.064], 1, 0.004);
  const radius = 0.0092;
  b.line = 0.4;
  torus(b, lobe.add(v(0, -radius * 0.82, 0)), v(-0.45, 0, 0.89), v(0, 1, 0), radius, 0.0015, C.brass, BONE, 12);
  b.line = 1;
}

/** Degrees from her front toward her left: closest together where the hairline runs steep, before and behind the ear. */
const SHAVED = [-36, -42, -48, -54, -60, -66, -72, -78, -83, -87, -91, -94, -97, -100, -103, -106, -109, -113, -117, -120, -123, -127, -132, -138, -145, -153, -162, -172, -180];
/** Two lines shaved to the skin behind the ear: [degrees, height] of start, middle and end. */
const RAZOR = [[[-106, 0.6], [-124, 0.6], [-144, 0.548]], [[-116, 0.54], [-132, 0.532], [-151, 0.472]]] as const;

/** Stubble as one even, darker tone right on the skin, from the clean hairline up to where the long hair starts. */
function shaved(b: MeshBuilder): void {
  const steps = 5;
  b.face = true;
  // Its edge is a change of colour, not a step: no line runs along it.
  b.line = 0;
  b.shaped(egg, () => {
    const spot = (deg: number, h: number, grow: number, color: number, paint: number): number => {
      const p = skull(h, (deg * Math.PI) / 180, grow);
      return b.vertex(place(p.x, p.y, p.z), color, BONE, 0, { paint });
    };
    const rows = SHAVED.map((deg) => {
      const [low, high] = [shavedEdge(deg), capEdge(deg) + 0.03];
      return Array.from({ length: steps + 1 }, (_, i) => {
        const h = lerp(low, high, i / steps);
        // The long hair above lays its shade on it.
        return spot(deg, h, 0.012, C.stubble, clamp01(0.45 + (high - 0.075 - h) * 12));
      });
    });
    for (let j = 0; j + 1 < rows.length; j++) {
      for (let i = 0; i < steps; i++) b.quad(rows[j + 1]![i]!, rows[j]![i]!, rows[j]![i + 1]!, rows[j + 1]![i + 1]!);
    }
    for (const [from, via, to] of RAZOR) {
      const n = 10;
      const line = Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        const at = (k: 0 | 1): number => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * via[k] + t * t * to[k];
        const half = 0.0085 * Math.min(1, t * 6, (1 - t) * 3);
        return [spot(at(0), at(1) - half, 0.0165, C.skin, 1), spot(at(0), at(1) + half, 0.0165, C.skin, 1)] as const;
      });
      for (let i = 0; i < n; i++) b.quad(line[i + 1]![0], line[i]![0], line[i]![1], line[i + 1]![1]);
    }
  });
  b.face = false;
  b.line = 1;
}

/** Height in metres; half width; half depth; how far forward its middle stands. */
const NECK: readonly (readonly [number, number, number, number])[] = [
  [1.228, 0.074, 0.059, -0.024], [1.246, 0.06, 0.054, -0.0235], [1.261, 0.0505, 0.049, -0.021], [1.275, 0.0458, 0.0457, -0.0185], [1.288, 0.0436, 0.044, -0.0165],
  [1.301, 0.0424, 0.0433, -0.0148], [1.314, 0.0417, 0.0432, -0.0138], [1.33, 0.0414, 0.0435, -0.0132], [1.353, 0.043, 0.046, -0.0132], [1.385, 0.046, 0.05, -0.014],
];

/** The neck, leaning a little forward. The jaw lays one clean shade on it, that follows its line. */
function neck(b: MeshBuilder): void {
  const n = 20;
  const skinAt = (y: number): Skin => y < 1.255 ? [B.spine3, B.neck, 0.35] : y < 1.308 ? rigid(B.neck) : y < 1.35 ? [B.neck, B.head, (y - 1.3) / 0.05 * 0.85] : [B.neck, B.head, 0.9];
  b.line = 0.75;
  b.face = true;
  const round = (at: Vector3, out: Vector3): number => {
    out.set(at.x, 0, at.z + 0.014).normalize();
    return 1;
  };
  b.shaped(round, () => {
    const rows = NECK.map(([y, rx, rz, z]) => Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n;
      const p = v(Math.sin(a) * rx, y, z + Math.cos(a) * rz);
      // It falls from under the ears to a finger's breadth below the chin, a little lower on the side away from the light.
      const edge = HEAD.chinY + 0.006 - 0.018 * Math.max(0, Math.cos(a)) - 0.003 * Math.sin(a);
      return b.vertex(p, C.skin, skinAt(y), 0, { paint: clamp01(0.45 - 15 * (y - edge)) });
    }));
    for (let j = 0; j + 1 < rows.length; j++) {
      for (let i = 0; i < n; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % n]!, rows[j + 1]![(i + 1) % n]!, rows[j + 1]![i]!);
    }
  });
  b.face = false;
  b.line = 1;
}

export function head(b: MeshBuilder): void {
  neck(b);
  shell(b);
  ear(b, 1);
  ear(b, -1);
  shaved(b);
  earring(b);
}

/** The painted face's surface: the front of the skull itself, so that both are lit as one. It covers the skin with its own. */
export function facePatch(): BufferGeometry {
  const b = new MeshBuilder();
  const rows = shell(b);
  const g = b.build();
  const n = ANGLES.length;
  const half = HALF.filter((a) => a <= FACE_SIDE).length;
  const index: number[] = [];
  for (let j = 0; j + 1 < rows.length && ROWS[j + 1]! <= FACE_TOP; j++) {
    for (let i = -(half - 1); i < half - 1; i++) {
      const [left, right] = [(i + n) % n, (i + 1 + n) % n];
      index.push(rows[j]![left]!, rows[j]![right]!, rows[j + 1]![right]!, rows[j]![left]!, rows[j + 1]![right]!, rows[j + 1]![left]!);
    }
  }
  const position = g.getAttribute('position');
  const span = 0.8 * HEAD.height;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = 0.5 + position.getX(i) / span;
    uv[i * 2 + 1] = (position.getY(i) - HEAD.chinY) / span + 0.07 / 0.8;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // Which way she looks, for the shade that shows from the side: it turns with the surface.
  g.setAttribute('tangent', new Float32BufferAttribute(Array.from({ length: position.count }, () => [0, 0, 1, 1]).flat(), 4));
  g.setIndex(index);
  return g;
}

