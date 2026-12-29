/** The thumb of root: one easy bow beside the open palm, which its three bones lay over the front of the closed fist. */
import { CatmullRomCurve3, Vector3 } from 'three';
import { B, fingerBone } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { shade, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { C } from './build';
import { sewn } from './figureFittings';

/**
 * Its middle line from the wrist with the hand open: out of the ball of the thumb and forward beside the palm in one easy bow.
 * Then its thickness, and how far each place goes with which bone: 0 the hand, 1 to 3 its own. A thumb curl of -1 lays
 * it over the front of index and middle finger (OVER in the solver).
 */
const LINE: readonly (readonly [x: number, y: number, z: number, thick: number, bone: number])[] = [
  [0.012, -0.016, 0.026, 0.026, 0], [0.034, -0.03, 0.044, 0.0325, 0.1], [0.0561, -0.0445, 0.0622, 0.0305, 0.5], [0.0786, -0.0588, 0.0775, 0.0262, 0.9], [0.1005, -0.0718, 0.0915, 0.0235, 1.4],
  [0.1187, -0.0802, 0.1042, 0.02, 1.9], [0.1355, -0.0843, 0.1148, 0.0188, 2.4], [0.1503, -0.0856, 0.1244, 0.0194, 2.8], [0.1646, -0.0854, 0.1325, 0.0186, 3], [0.1853, -0.0858, 0.1373, 0.0211, 3],
  [0.2049, -0.0881, 0.1395, 0.0212, 3], [0.2154, -0.0908, 0.1407, 0.015, 3], [0.2196, -0.0922, 0.1415, 0, 3],
];
const SIDES = 10;

export function thumb(b: MeshBuilder, rig: Rig): void {
  const wrist = rig.restPos[B.handL]!;
  const bones = [B.handL, ...[0, 1, 2].map((seg) => fingerBone('L', 0, seg))];
  const curve = new CatmullRomCurve3(LINE.map(([x, y, z]) => new Vector3(x, y, z).add(wrist)));
  // The side of it that looks down, away from the back of the hand.
  const out = new Vector3(0, -1, 0);
  const side = new Vector3();
  const rings = LINE.map(([, , , thick, bone], j) => {
    const way = curve.getTangent(j / (LINE.length - 1));
    out.addScaledVector(way, -out.dot(way)).normalize();
    side.crossVectors(out, way);
    const first = Math.min(2, Math.floor(bone));
    const share = bone - first;
    const skin: Skin = [bones[first]!, bones[first + 1]!, share];
    const middle = curve.points[j]!;
    return Array.from({ length: SIDES }, (_, i) => {
      const a = (i * Math.PI * 2) / SIDES;
      const p = middle.clone().addScaledVector(out, Math.cos(a) * thick).addScaledVector(side, Math.sin(a) * thick);
      return { p, skin, paint: shade((Math.sin(a) * 0.8 + 0.45) * thick) };
    });
  });
  sheet(b, { nu: SIDES, nv: LINE.length - 1, closed: true, flip: true, color: C.barkPale, at: (i, j) => rings[j]![i]! });
  // Lines as on the fingers: along its back, and over both joints.
  const on: Surface = (j, k, off = 0) => {
    const [row, col] = [Math.min(LINE.length - 2, Math.floor(j)), Math.floor(k)];
    const at = (r: number): Vector3 => rings[r]![col % SIDES]!.p.clone().lerp(rings[r]![(col + 1) % SIDES]!.p, k - col);
    const p = at(row).lerp(at(row + 1), j - row);
    const centre = curve.points[row]!.clone().lerp(curve.points[row + 1]!, j - row);
    return p.addScaledVector(centre.sub(p).normalize(), -off);
  };
  const skinAt = (j: number): Skin => rings[Math.round(j)]![0]!.skin;
  const lines = [[[1.3, 3.0], [2, 3.2], [2.7, 3.3], [3.4, 3.2]], [[2.6, 4.4], [3.4, 4.2], [4.2, 4.0], [4.9, 4.0]], [[6.75, 2.2], [6.8, 3], [6.8, 3.8], [6.75, 4.8]], [[7.3, 2.0], [7.35, 2.8], [7.35, 3.8], [7.3, 4.9]], [[8.3, 3.2], [9, 3.1], [9.8, 3.1]]] as const;
  for (const line of lines) sewn(b, on, line, 0.0024, (_, j) => skinAt(j), 0.0018, C.barkDeep);
}
