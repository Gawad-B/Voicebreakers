/** Her spectacles: big round rims of thick gold wire that sit low on the nose, one centimetre before the eyes. */
import { Vector3 } from 'three';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { loft, torus } from '../shapes';
import type { Ring } from '../shapes';
import { C, HEAD } from './build';
import { EYES, place } from './headShape';

const BONE = rigid(B.head);
const S = HEAD.height;

/** In shares of the head: the middle of a rim, its radius to the middle of the wire, and half the wire's thickness. */
export const RIM = { x: 0.16, h: EYES - 0.016, z: 0.345, radius: 0.132, wire: 0.009 } as const;
/** How far each rim turns outward with the face, radians. */
const WRAP = 0.16;

/** A place on the plane of a rim: `side` is 1 on her left, `a` runs from her left up, `r` is a share of the radius. */
function onRim(side: 1 | -1, a: number, r: number, out = 0): Vector3 {
  const x = Math.cos(a) * r * RIM.radius;
  return place(side * RIM.x + x * Math.cos(WRAP) + side * out * Math.sin(WRAP), RIM.h + Math.sin(a) * r * RIM.radius, RIM.z - side * x * Math.sin(WRAP) + out * Math.cos(WRAP));
}

/** A round wire through points given in shares of the head. */
function wire(b: MeshBuilder, points: readonly Vector3[], thick: number): void {
  const rings: Ring[] = points.map((p) => ({ p, rx: thick * S, rz: thick * S, color: C.gold, skin: BONE }));
  loft(b, rings, { segments: 6, capStart: true, capEnd: true, spacing: 0.008, side: new Vector3(0, 1, 0) });
}

/** One gleam on the glass, a slim crescent along the upper edge on the side the light comes from. */
function glint(b: MeshBuilder, side: 1 | -1): void {
  const steps = 7;
  const [from, to] = [1.82, 2.5];
  const row = (i: number): number[] => {
    const t = i / steps;
    const a = from + (to - from) * t;
    const half = 0.05 * Math.sin(Math.PI * t) ** 0.7;
    return [[0.83 + half, 0], [0.83, 0.006], [0.83 - half, 0], [0.83, -0.006]].map(([r, out]) => b.vertex(onRim(side, a, r!, out!), C.glint, BONE));
  };
  b.line = 0;
  const rows = Array.from({ length: steps + 1 }, (_, i) => row(i));
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < 4; k++) b.quad(rows[i]![k]!, rows[i + 1]![k]!, rows[i + 1]![(k + 1) % 4]!, rows[i]![(k + 1) % 4]!);
  }
}

export function spectacles(b: MeshBuilder): void {
  for (const side of [1, -1] as const) {
    b.line = 0.35;
    torus(b, place(side * RIM.x, RIM.h, RIM.z), new Vector3(Math.cos(WRAP), 0, -side * Math.sin(WRAP)), new Vector3(0, 1, 0), RIM.radius * S, RIM.wire * S, C.gold, BONE, 30);
    // The temple: from the outer edge of the rim back along the head, over the ear and down behind it.
    const hinge = onRim(side, side > 0 ? 0.32 : Math.PI - 0.32, 1.04);
    wire(b, [hinge, place(side * 0.324, 0.376, 0.2), place(side * 0.33, 0.382, 0.06), place(side * 0.332, 0.388, -0.05), place(side * 0.318, 0.345, -0.115)], 0.0075);
    glint(b, side);
  }
  // The bridge, a low bow over the nose.
  b.line = 0.35;
  const [right, left] = [onRim(-1, 0.42, 1), onRim(1, Math.PI - 0.42, 1)];
  wire(b, [right, place(-0.02, RIM.h + 0.064, 0.368), place(0, RIM.h + 0.068, 0.374), place(0.02, RIM.h + 0.064, 0.368), left], 0.0085);
  b.line = 1;
}
