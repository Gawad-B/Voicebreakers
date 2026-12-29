import { Vector2 } from 'three';
import type { Vector3 } from 'three';
import { B, SIDES, sideSign } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { circleOutline, ellipsoid, extrude, loft, rod, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import { ODALYS_COLOURS as C } from './colours';
import { bar, box, X, Y } from './parts';
import { pipeAt, pipes } from './pipes';

/**
 * The bellows ride on a bone at their inner end, against the case, with no turn of its own at rest: scaling its X
 * between about 0.55 and 1.15 pumps them.
 */
export const BELLOWS_BONE = 'odalysBellows';

const skin = rigid(B.spine3);
const DEPTH = -0.228;

/** The dark varnished case with its lighter top board, brass bands and corners, and a rose let into the back. */
function chest(b: MeshBuilder): void {
  const ring = (y: number, rx: number, rz: number, color: number): Ring => ({ p: v(0, y, DEPTH), rx, rz, color, skin, power: 7 });
  loft(b, [ring(0.985, 0.172, 0.044, C.wood), ring(1.0, 0.188, 0.052, C.wood), ring(1.19, 0.19, 0.054, C.wood)], { segments: 16, capStart: true, spacing: 0.1 });
  loft(b, [ring(1.186, 0.192, 0.056, C.woodLight), ring(1.194, 0.2, 0.062, C.woodLight), ring(1.214, 0.2, 0.062, C.woodLight), ring(1.224, 0.19, 0.052, C.woodLight)],
    { segments: 16, capStart: true, capEnd: true, spacing: 1 });
  for (const y of [1.012, 1.172]) loft(b, [ring(y - 0.008, 0.191, 0.0555, C.brass), ring(y + 0.008, 0.192, 0.0565, C.brass)], { segments: 16, capStart: true, capEnd: true, spacing: 1 });
  const back = DEPTH - 0.056;
  for (const x of [-0.168, 0.168]) {
    for (const y of [1.028, 1.155]) box(b, v(x, y, back), X, Y, 0.017, 0.017, 0.004, C.brass, skin);
  }
  // The rose: a ring, a dark sounding hole and six brass spokes.
  const rose = v(-0.012, 1.092, back);
  extrude(b, circleOutline(0.056, 18), rose, X, Y, 0.004, C.slot, skin);
  torus(b, rose, X, Y, 0.058, 0.0065, C.brass, skin, 20);
  torus(b, rose, X, Y, 0.022, 0.0042, C.brass, skin, 12);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3;
    const way = v(Math.cos(a), Math.sin(a), 0);
    rod(b, rose.clone().addScaledVector(way, 0.022).setZ(back - 0.004), rose.clone().addScaledVector(way, 0.056).setZ(back - 0.004), 0.0036, 0.0036, C.brass, skin, 6);
  }
  // The wind-up crank beside it.
  const hub = v(0.11, 1.092, back - 0.006);
  ellipsoid(b, hub, 0.016, 0.016, 0.009, C.brassDeep, skin, 12, 7);
  bar(b, [hub, v(0.11, 1.092, back - 0.02), v(0.135, 1.05, back - 0.02)], 0.006, C.brass, skin);
  rod(b, v(0.135, 1.05, back - 0.016), v(0.135, 1.05, back - 0.05), 0.011, 0.012, C.woodLight, skin, 10);
}

/** The toe board the pipes stand on: it reaches back from the top of the case under the arc of their feet. */
function toeBoard(b: MeshBuilder): void {
  const feet = [-3, -2, -1, 0, 1, 2, 3].map((k) => pipeAt(k, 1.222));
  const rim = feet.map((p) => [p.x * 1.08, p.z - 0.026] as const);
  const corners: (readonly [number, number])[] = [[0.19, -0.19], [-0.19, -0.19], [-0.19, rim[0]![1] + 0.03], ...rim, [0.19, rim[6]![1] + 0.03]];
  extrude(b, corners.map(([x, z]) => new Vector2(x, -z)), v(0, 1.214, 0), X, v(0, 0, -1), 0.018, C.wood, skin);
}

/** The bar that holds the fan, behind the pipes, with a brass collar round each. */
function rail(b: MeshBuilder): void {
  const points = [-3, -2, -1, 0, 1, 2, 3].map((k) => pipeAt(k, 1.405).add(v(0, -Math.abs(k) * 0.006, 0.034)));
  points.unshift(points[0]!.clone().add(v(-0.022, -0.005, 0)));
  points.push(points[points.length - 1]!.clone().add(v(0.022, -0.005, 0)));
  loft(b, points.map((p) => ({ p, rx: 0.012, rz: 0.008, color: C.wood, skin, power: 4 })), { segments: 10, side: v(0, 1, 0), capStart: true, capEnd: true, spacing: 0.08 });
  for (const p of [points[0]!, points[points.length - 1]!]) ellipsoid(b, p, 0.015, 0.015, 0.012, C.brass, skin, 10, 7);
  for (const x of [-1, 1]) rod(b, v(0.13 * x, 1.218, -0.27), pipeAt(2 * x, 1.4).add(v(0, -0.004, 0.036)), 0.0065, 0.0065, C.brassDeep, skin, 8);
}

/** Leather folds out of the left side of the case, closed by a wooden board with a brass grip. */
function bellows(b: MeshBuilder, rig: Rig): void {
  const root = v(0.188, 1.092, DEPTH);
  const [index] = addChain(rig, B.spine3, [root]);
  rig.skinBones[index!]!.name = BELLOWS_BONE;
  const own: Skin = rigid(index!);
  const rings: Ring[] = [];
  const folds = 5;
  const step = 0.022;
  for (let i = 0; i <= folds * 2; i++) {
    const open = i % 2 === 1;
    const x = root.x + (i * step) / 2;
    // rx runs along the depth, rz up.
    rings.push({ p: v(x, root.y - 0.002 * i, DEPTH), rx: open ? 0.064 : 0.044, rz: open ? 0.098 : 0.076, color: open ? C.bellows : C.bellowsDeep, skin: own, power: 5 });
  }
  b.line = 0.7;
  // One loft per face of a fold, so that the creases stay sharp.
  for (let i = 0; i + 1 < rings.length; i++) loft(b, [rings[i]!, { ...rings[i + 1]!, color: rings[i]!.color }], { segments: 16, side: v(0, 0, 1), spacing: 1 });
  b.line = 1;
  const end = v(root.x + folds * step + 0.012, root.y - 0.02, DEPTH);
  box(b, end, v(0, 0, -1), Y, 0.058, 0.094, 0.012, C.woodLight, own);
  for (const z of [-0.042, 0.042]) {
    for (const y of [-0.078, 0.078]) box(b, end.clone().add(v(0.013, y, z)), v(0, 0, -1), Y, 0.014, 0.014, 0.003, C.brass, own);
  }
  const grip = [v(0.012, 0.042, 0), v(0.036, 0.03, 0), v(0.036, -0.03, 0), v(0.012, -0.042, 0)].map((p) => p.add(end));
  bar(b, grip, 0.0075, C.brass, own);
}

/** Two octaves of keys at the right hip, on a jointed brass arm that folds it round from the case. */
function keyboard(b: MeshBuilder): void {
  const low = rigid(B.spine1);
  // Tipped so the keys face out and up.
  const up = v(-0.5, 0.866, 0).normalize();
  const out = v(-0.866, -0.5, 0).normalize();
  const along = v(0, 0, 1);
  const middle = v(-0.272, 0.958, -0.012);
  const at = (u: number, h: number, z: number): Vector3 => middle.clone().addScaledVector(out, u).addScaledVector(up, h).addScaledVector(along, z);
  const whites = 14;
  const wide = 0.0198;
  const half = (whites * wide) / 2;
  box(b, at(-0.004, -0.02, 0), along, out, half + 0.012, 0.047, 0.015, C.wood, low);
  box(b, at(-0.047, 0.004, 0), along, out, half + 0.012, 0.0065, 0.016, C.woodLight, low);
  for (const s of [-1, 1]) {
    box(b, at(-0.004, -0.012, s * (half + 0.015)), out, up, 0.05, 0.027, 0.0045, C.brass, low);
  }
  b.line = 0.3;
  for (let i = 0; i < whites; i++) {
    const z = -half + wide * (i + 0.5);
    box(b, at(0.004, 0, z), along, out, wide * 0.45, 0.038, 0.0042, C.ivory, low);
  }
  // Black keys follow every white one but the third and seventh of each octave.
  for (let i = 0; i < whites - 1; i++) {
    if (i % 7 === 2 || i % 7 === 6) continue;
    box(b, at(-0.016, 0.0075, -half + wide * (i + 1)), along, out, wide * 0.29, 0.022, 0.0055, C.ebony, low);
  }
  b.line = 1;
  const blend: Skin = [B.spine3, B.spine1, 0.5];
  const root = v(-0.182, 1.04, DEPTH);
  const elbow = v(-0.262, 0.99, -0.2);
  const hold = at(-0.012, -0.03, -half + 0.02);
  rod(b, root, elbow, 0.011, 0.01, C.brassDeep, blend, 10);
  rod(b, elbow, hold, 0.01, 0.01, C.brass, blend, 10);
  for (const [p, r] of [[root, 0.019], [elbow, 0.017], [hold, 0.014]] as const) ellipsoid(b, p, r, r, r, C.brass, blend, 10, 7);
}

/** A roll of sheet music under the case, held by two leather loops. */
function music(b: MeshBuilder): void {
  const y = 0.953;
  const z = -0.232;
  rod(b, v(-0.135, y, z), v(0.135, y, z), 0.026, 0.026, C.paper, skin, 12);
  for (const s of [-1, 1]) {
    for (const [r, color] of [[0.019, C.creamDeep], [0.009, C.paper]] as const) torus(b, v(0.135 * s, y, z), Y, v(0, 0, 1), r, 0.003, color, skin, 12);
  }
  for (const side of SIDES) {
    const x = 0.085 * sideSign(side);
    torus(b, v(x, y, z), Y, v(0, 0, 1), 0.029, 0.0055, C.strap, skin, 12);
    rod(b, v(x, y + 0.026, z), v(x, 0.992, z), 0.0065, 0.0065, C.strap, skin, 8);
  }
}

/** The folding organ on their back. */
export function organ(b: MeshBuilder, rig: Rig): void {
  pipes(b, rig);
  bellows(b, rig);
  b.line = 1.3;
  chest(b);
  toeBoard(b);
  rail(b);
  b.line = 1;
  keyboard(b);
  music(b);
}
