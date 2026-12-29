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
const ROWS = [0, 0.02, 0.045, 0.07, 0.092, 0.11, 0.146, 0.164, 0.184, 0.204, 0.218, 0.232, 0.247, 0.265, 0.29, 0.32, 0.352, 0.385, 0.415,
  0.445, 0.472, 0.5, 0.535, 0.58, 0.64, 0.7, 0.76, 0.82, 0.875, 0.925, 0.963, 0.99];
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
      // Under the jaw everything lies in shade, cut off cleanly along its edge; the back runs down into the neck.
      const paint = h < 0.3 && Math.cos(a) > -0.4 ? Math.max(0.1, clamp01(0.45 + (p.z - jawEdge(h)) * 9)) : 1;
      // The wing of the nose is so steep that its far side would show a blot of ink.
      const wing = h > 0.2 && h < 0.27 && Math.abs(Math.abs(p.x) - 0.08) < 0.035;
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

/** One soft light on the bare crown, on the side of the sun: a thin lens on the skin, paler in the middle and its very colour at the edge. */
function shine(b: MeshBuilder): void {
  const n = 18;
  b.line = 0;
  b.face = true;
  b.shaped(egg, () => {
    const at = (r: number, i: number, off: number): Vector3 => {
      const a = (Math.PI * 2 * i) / n;
      // Slanting, along the round of the skull.
      const [along, across] = [Math.cos(a) * r * 0.075, Math.sin(a) * r * 0.034];
      const p = skull(0.862 + along * 0.8 + across * 0.5, -0.5 + (along * 0.55 - across) * 4.2, off);
      return place(p.x, p.y, p.z);
    };
    const ring = (r: number, off: number, color: number): number[] => Array.from({ length: n }, (_, i) => b.vertex(at(r, i, off), color, BONE));
    const [edge, inner] = [ring(1, 0.002, C.skin), ring(0.4, 0.008, C.nail)];
    const [top, under] = [b.vertex(at(0, 0, 0.009), C.nail, BONE), b.vertex(at(0, 0, -0.03), C.skin, BONE)];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      b.quad(edge[i]!, edge[j]!, inner[j]!, inner[i]!);
      b.tri(top, inner[i]!, inner[j]!);
      b.tri(under, edge[j]!, edge[i]!);
    }
  });
  b.face = false;
  b.line = 1;
}

/** Outline of an ear seen from its side, [back, up] from its middle, from the front of its root over the top to the long lobe. */
const EAR: readonly (readonly [number, number])[] = [
  [-0.05, 0.02], [-0.05, 0.07], [-0.032, 0.112], [0.006, 0.134], [0.048, 0.126], [0.076, 0.09], [0.08, 0.042], [0.064, -0.006], [0.042, -0.05], [0.026, -0.094],
  [-0.002, -0.122], [-0.032, -0.108], [-0.046, -0.066], [-0.052, -0.02],
];
/**
 * From the root outward and in again: size, how far it stands off, paint. A thick rim, whose edge lies in shade below and
 * behind; the groove it is rolled over; the inner fold; and the deep hollow.
 */
const EAR_RINGS: readonly (readonly [number, number, number])[] = [
  [0.86, -0.05, 0.2], [1.03, 0.0, 0.2], [0.99, 0.026, 0.2], [0.92, 0.036, 1], [0.8, 0.032, 1], [0.74, 0.006, 0.2], [0.64, 0.006, 0.2], [0.57, 0.024, 1], [0.44, 0.018, 1], [0.38, -0.008, 0.2],
];

/** A large ear at the middle of the head's depth. */
function ear(b: MeshBuilder, side: 1 | -1): void {
  const root = skull(0.42, 1.8);
  const n = EAR.length;
  const at = ([back, up]: readonly [number, number], size: number, out: number): Vector3 => {
    // The lobe has no rim: there the rings lie flat.
    const lobe = clamp01((-up - 0.05) / 0.05);
    return place(side * (root.x + 0.004 + lerp(out, Math.min(out, 0.014), lobe) + Math.max(0, back + 0.03) * (out < -0.02 ? 0 : 0.55)), 0.415 + up * size, root.z - back * size);
  };
  b.line = 0.55;
  const rings = EAR_RINGS.map(([size, out, paint], ring) => EAR.map((p) => {
    // The edge of the rim turns to the light above and in front.
    if (ring < 3) return b.vertex(at(p, size, out), C.skin, BONE, 0, { paint: p[0] * 0.8 - p[1] * 0.6 > -0.01 ? paint : 1 });
    const lobe = clamp01((-p[1] - 0.05) / 0.05);
    return b.vertex(at(p, size, out), C.skin, BONE, 0, { paint: lerp(paint, 1, lobe) });
  }));
  const tri = (p: number, q: number, r: number): void => { if (side > 0) b.tri(p, q, r); else b.tri(p, r, q); };
  for (let j = 0; j + 1 < rings.length; j++) {
    for (let i = 0; i < n; i++) {
      const [p, q, r, s] = [rings[j]![i]!, rings[j + 1]![i]!, rings[j + 1]![(i + 1) % n]!, rings[j]![(i + 1) % n]!];
      tri(p, q, r);
      tri(p, r, s);
    }
  }
  const deep = b.vertex(at([-0.006, 0.006], 1, -0.012), C.skin, BONE, 0, { paint: 0.2 });
  const last = rings[rings.length - 1]!;
  for (let i = 0; i < n; i++) tri(deep, last[(i + 1) % n]!, last[i]!);
  b.line = 1;
}

/** Height in metres; half width; half depth; how far forward its middle stands. */
const NECK: readonly (readonly [number, number, number, number])[] = [
  [1.515, 0.11, 0.09, -0.05], [1.536, 0.099, 0.088, -0.046], [1.558, 0.093, 0.087, -0.041], [1.583, 0.09, 0.085, -0.035], [1.608, 0.089, 0.083, -0.03],
  [1.633, 0.088, 0.081, -0.026], [1.658, 0.087, 0.08, -0.024], [1.686, 0.085, 0.078, -0.022], [1.715, 0.08, 0.074, -0.02], [1.743, 0.072, 0.066, -0.018],
];

/** The bones of the neck at a height, so that what hangs before it can turn with it. */
export function neckSkin(y: number): Skin {
  if (y < 1.565) return [B.spine3, B.neck, 0.35 + 0.3 * smoothstep(clamp01((y - 1.52) / 0.045))];
  if (y < 1.605) return rigid(B.neck);
  return [B.neck, B.head, 0.9 * smoothstep(clamp01((y - 1.6) / 0.075))];
}

/** The shade of jaw and beard on the neck: it falls from under the ears far down before the throat. The angle goes from the front to his left. */
export function jawShade(y: number, a: number): number {
  const edge = HEAD.chinY + 0.03 + 0.035 * smoothstep(clamp01(-Math.cos(a))) - 0.1 * smoothstep(clamp01(Math.cos(a) * 0.9 + 0.35)) - 0.006 * Math.sin(a);
  return clamp01(0.45 - 15 * (y - edge));
}

/** The neck, thick and set forward. The jaw lays one clean shade on it, that follows its line. */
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
      return b.vertex(p, C.skin, neckSkin(y), 0, { paint: jawShade(y, a) });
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
  shine(b);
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
