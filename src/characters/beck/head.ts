/** His head: skull, jaw, ears and neck, and the surface his face is painted on. */
import { Float32BufferAttribute, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { MeshBuilder, rigid } from '../meshBuilder';
import type { Skin } from '../meshBuilder';
import { v } from '../shapes';
import { C, HEAD } from './build';
import { egg, jawEdge, place, sideShade, skull } from './headShape';

const HALF = [0, 0.045, 0.09, 0.135, 0.19, 0.25, 0.32, 0.4, 0.5, 0.62, 0.76, 0.9, 1.04, 1.17, 1.3, 1.42, 1.55, 1.77, 2.1, 2.55];
const ANGLES: readonly number[] = [...HALF, Math.PI, ...HALF.slice(1).reverse().map((a) => -a)];
const ROWS = [0, 0.018, 0.042, 0.06, 0.072, 0.084, 0.098, 0.114, 0.132, 0.148, 0.159, 0.171, 0.187, 0.206, 0.23, 0.258, 0.286, 0.312, 0.34, 0.365,
  0.392, 0.418, 0.44, 0.475, 0.53, 0.6, 0.68, 0.76, 0.83, 0.89, 0.94, 0.975, 0.993];
/** The painted face takes what lies within these. */
const FACE_SIDE = 1.31;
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
      // Under the jaw everything lies in shade, cut off cleanly along its edge, and that runs out toward the nape.
      const paint = h < 0.3 ? lerp(Math.max(0.1, clamp01(0.45 + (p.z - jawEdge(h)) * 9)), 1, smoothstep(clamp01((-0.1 - Math.cos(a)) / 0.6))) : 1;
      // The wing of the nose is so steep that its far side would show a blot of ink.
      const wing = h > 0.155 && h < 0.215 && Math.abs(Math.abs(p.x) - 0.064) < 0.03;
      b.line = wing ? 0.35 : 1.05;
      return b.vertex(place(p.x, p.y, p.z), C.skin, BONE, 0, { paint, seam: sideShade(p) });
    }));
    for (let j = 0; j + 1 < made.length; j++) {
      for (let i = 0; i < n; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % n]!, made[j + 1]![(i + 1) % n]!, made[j + 1]![i]!);
    }
    b.line = 1.05;
    const under = b.vertex(place(0, 0.004, 0.26), C.skin, BONE, 0, { paint: 0.2 });
    const crown = b.vertex(place(0, 1, -0.04), C.skin, BONE);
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
  [-0.044, 0.02], [-0.044, 0.064], [-0.028, 0.1], [0.006, 0.118], [0.044, 0.108], [0.067, 0.076], [0.069, 0.034], [0.054, -0.01], [0.036, -0.05], [0.02, -0.086],
  [-0.004, -0.106], [-0.03, -0.09], [-0.042, -0.054], [-0.046, -0.016],
];
/**
 * From the root outward and in again: size, how far it stands off, paint. A thick rim, whose edge lies in shade below and
 * behind; the groove it is rolled over; the inner fold; and the deep hollow.
 */
const EAR_RINGS: readonly (readonly [number, number, number])[] = [
  [0.86, -0.05, 0.2], [1.03, 0.0, 0.2], [0.99, 0.026, 0.2], [0.92, 0.036, 1], [0.8, 0.032, 1], [0.74, 0.006, 0.2], [0.64, 0.006, 0.2], [0.57, 0.024, 1], [0.44, 0.018, 1], [0.38, -0.008, 0.2],
];

/** An ear, red from the wind, behind the sideburn and half under the cap. */
function ear(b: MeshBuilder, side: 1 | -1): void {
  const root = skull(0.36, 1.86);
  const n = EAR.length;
  const at = ([back, up]: readonly [number, number], size: number, out: number): Vector3 => {
    // The lobe has no rim: there the rings lie flat.
    const lobe = clamp01((-up - 0.05) / 0.05);
    return place(side * (root.x + 0.004 + lerp(out, Math.min(out, 0.014), lobe) + Math.max(0, back + 0.03) * (out < -0.02 ? 0 : 0.72)), 0.372 + up * size, root.z - back * size);
  };
  b.line = 0.55;
  const rings = EAR_RINGS.map(([size, out, paint], ring) => EAR.map((p) => {
    // The edge of the rim turns to the light above and in front.
    if (ring < 3) return b.vertex(at(p, size, out), C.ruddy, BONE, 0, { paint: p[0] * 0.8 - p[1] * 0.6 > -0.01 ? paint : 1 });
    const lobe = clamp01((-p[1] - 0.05) / 0.05);
    return b.vertex(at(p, size, out), C.ruddy, BONE, 0, { paint: lerp(paint, 1, lobe) });
  }));
  const tri = (p: number, q: number, r: number): void => { if (side > 0) b.tri(p, q, r); else b.tri(p, r, q); };
  for (let j = 0; j + 1 < rings.length; j++) {
    for (let i = 0; i < n; i++) {
      const [p, q, r, s] = [rings[j]![i]!, rings[j + 1]![i]!, rings[j + 1]![(i + 1) % n]!, rings[j]![(i + 1) % n]!];
      tri(p, q, r);
      tri(p, r, s);
    }
  }
  const deep = b.vertex(at([-0.006, 0.006], 1, -0.012), C.ruddy, BONE, 0, { paint: 0.2 });
  const last = rings[rings.length - 1]!;
  for (let i = 0; i < n; i++) tri(deep, last[(i + 1) % n]!, last[i]!);
  b.line = 1;
}

/** Height in metres; half width; half depth; how far forward its middle stands. */
const NECK: readonly (readonly [number, number, number, number])[] = [
  [1.415, 0.096, 0.084, -0.034], [1.445, 0.083, 0.078, -0.033], [1.468, 0.0725, 0.0725, -0.031], [1.486, 0.0688, 0.0695, -0.028], [1.505, 0.0676, 0.068, -0.025],
  [1.526, 0.0672, 0.0675, -0.022], [1.55, 0.0668, 0.0668, -0.02], [1.578, 0.0655, 0.065, -0.018], [1.613, 0.062, 0.061, -0.017],
];

/** The bones of the neck at a height. */
function neckSkin(y: number): Skin {
  if (y < 1.46) return [B.spine3, B.neck, 0.35 + 0.3 * smoothstep(clamp01((y - 1.41) / 0.05))];
  if (y < 1.505) return rigid(B.neck);
  return [B.neck, B.head, 0.9 * smoothstep(clamp01((y - 1.495) / 0.09))];
}

/** The neck, sinewy and straight. The jaw lays one clean shade on it, that follows its line. */
function neck(b: MeshBuilder): void {
  const n = 22;
  b.line = 0.75;
  b.face = true;
  const round = (at: Vector3, out: Vector3): number => {
    out.set(at.x, 0, at.z + 0.03).normalize();
    return 1;
  };
  b.shaped(round, () => {
    const rows = NECK.map(([y, rx, rz, z]) => Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n;
      const p = v(Math.sin(a) * rx, y, z + Math.cos(a) * rz);
      // It falls from under the ears far down before the throat, in the hollow of the throat.
      const edge = HEAD.chinY + 0.012 + 0.03 * smoothstep(clamp01(-Math.cos(a))) - 0.05 * smoothstep(clamp01(Math.cos(a) * 0.9 + 0.35)) - 0.006 * Math.sin(a);
      return b.vertex(p, C.skin, neckSkin(y), 0, { paint: clamp01(0.45 - 15 * (y - edge)) });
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
  // Which way he looks, for the shade that shows from the side: it turns with the surface.
  g.setAttribute('tangent', new Float32BufferAttribute(Array.from({ length: position.count }, () => [0, 0, 1, 1]).flat(), 4));
  g.setIndex(index);
  return g;
}
