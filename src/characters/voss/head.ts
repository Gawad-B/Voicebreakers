/** Her head: skull, jaw, ears and neck, and the surface her face is painted on. */
import { Float32BufferAttribute, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { clamp01 } from '../../core/math';
import { B } from '../bones';
import { MeshBuilder, rigid } from '../meshBuilder';
import type { Skin } from '../meshBuilder';
import { v } from '../shapes';
import { C, HEAD } from './build';
import { egg, jawEdge, place, sideShade, skull } from './headShape';

const HALF = [0, 0.045, 0.09, 0.14, 0.2, 0.27, 0.35, 0.44, 0.54, 0.65, 0.77, 0.9, 1.04, 1.19, 1.35, 1.52, 1.72, 1.95, 2.2, 2.5, 2.8];
const ANGLES: readonly number[] = [...HALF, Math.PI, ...HALF.slice(1).reverse().map((a) => -a)];
const ROWS = [0, 0.013, 0.033, 0.055, 0.072, 0.086, 0.098, 0.11, 0.124, 0.142, 0.161, 0.173, 0.183, 0.191, 0.202, 0.218, 0.24, 0.267, 0.3, 0.332,
  0.365, 0.392, 0.43, 0.48, 0.535, 0.59, 0.65, 0.72, 0.79, 0.85, 0.9, 0.94, 0.97, 0.99, 1];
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
      // Under the jaw everything lies in shade, cut off cleanly along its edge, and so does what is behind the side locks.
      const paint = h < 0.3 ? clamp01(0.45 + (p.z - jawEdge(h)) * 9) : Math.abs(a) > 2.1 ? 0.2 : 1;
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

/** Her left ear, small: a rim that stands off the head at the back, round a hollow in shade. */
function ear(b: MeshBuilder): void {
  const root = skull(0.33, 1.98);
  const at = ([back, up]: readonly [number, number], size: number, out: number): Vector3 =>
    place(root.x + 0.006 + out + Math.max(0, back + 0.02) * 0.62, 0.335 + up * size, root.z + 0.012 - back * size);
  b.line = 0.5;
  const ring = (size: number, out: number, paint: number): number[] => EAR.map((p) => b.vertex(at(p, size, out), C.skin, BONE, 0, { paint }));
  const rings = [ring(0.93, -0.03, 1), ring(1, 0, 1), ring(0.95, 0.012, 1), ring(0.78, 0.01, 0.72), ring(0.55, -0.004, 0.2)];
  const n = EAR.length;
  for (let j = 0; j + 1 < rings.length; j++) {
    for (let i = 0; i < n; i++) b.quad(rings[j]![i]!, rings[j + 1]![i]!, rings[j + 1]![(i + 1) % n]!, rings[j]![(i + 1) % n]!);
  }
  const deep = b.vertex(at([0.004, 0.01], 1, -0.006), C.skin, BONE, 0, { paint: 0.2 });
  const last = rings[rings.length - 1]!;
  for (let i = 0; i < n; i++) b.tri(deep, last[(i + 1) % n]!, last[i]!);
  b.line = 1;
}

/** Height in metres; half width; half depth; how far forward its middle stands. */
const NECK: readonly (readonly [number, number, number, number])[] = [
  [1.385, 0.062, 0.055, -0.023], [1.413, 0.047, 0.049, -0.022], [1.438, 0.0385, 0.044, -0.019], [1.458, 0.035, 0.0415, -0.0165], [1.475, 0.0333, 0.0398, -0.0145],
  [1.49, 0.0323, 0.039, -0.0125], [1.505, 0.032, 0.0388, -0.0115], [1.523, 0.0328, 0.0395, -0.011], [1.546, 0.036, 0.043, -0.011], [1.578, 0.04, 0.047, -0.012],
];

/** The neck, leaning a little forward. The jaw lays one clean shade on it, that follows its line. */
function neck(b: MeshBuilder): void {
  const n = 24;
  const skinAt = (y: number): Skin => y < 1.42 ? [B.spine3, B.neck, 0.35] : y < 1.489 ? rigid(B.neck) : y < 1.538 ? [B.neck, B.head, (y - 1.483) / 0.055 * 0.85] : [B.neck, B.head, 0.9];
  b.line = 0.75;
  b.face = true;
  const round = (at: Vector3, out: Vector3): number => {
    out.set(at.x, 0, at.z + 0.012).normalize();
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
  // Her right one lies under her hair from every side.
  ear(b);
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

