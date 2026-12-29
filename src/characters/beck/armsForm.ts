/**
 * The form of his left hand in its work glove, from the wrist, stretched out to the side with its back up: palm, fingers and
 * a long thumb. The right one is its mirror image.
 */
import { CatmullRomCurve3, Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { B, fingerBone } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import type { Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';

const TURN = Math.PI * 2;

/** The bones his left arm hangs on and what answers each on the right. */
const RIGHT: ReadonlyMap<number, number> = new Map([
  [B.upperArmL, B.upperArmR], [B.foreArmL, B.foreArmR], [B.handL, B.handR],
  ...Array.from({ length: 15 }, (_, k) => [fingerBone('L', Math.floor(k / 3), k % 3), fingerBone('R', Math.floor(k / 3), k % 3)] as const),
]);

/** What `build` adds for his left arm comes out on the right, its faces turned about. */
export function mirrored(b: MeshBuilder, build: () => void): void {
  const { vertex, tri, quad } = b;
  const at = new Vector3();
  b.vertex = (p, color, [first, second, share], glow, extra) => {
    at.copy(p).setX(-p.x);
    const plain = extra?.plain?.clone();
    if (plain) plain.x *= -1;
    return vertex.call(b, at, color, [RIGHT.get(first)!, RIGHT.get(second)!, share], glow, plain ? { ...extra, plain } : extra);
  };
  b.tri = (x, y, z) => tri.call(b, x, z, y);
  b.quad = (x, y, z, w) => quad.call(b, x, w, z, y);
  build();
  Object.assign(b, { vertex, tri, quad });
}

/** Along the hand from the wrist: where its middle lies toward the thumb, half the width, thickness above and below. */
const PALM = curves([
  [-0.02, 0, 0.037, 0.031, 0.03], [0.008, 0.0005, 0.0375, 0.03, 0.0295], [0.03, 0.0012, 0.041, 0.0275, 0.0275], [0.062, 0.0006, 0.0475, 0.0265, 0.0265],
  [0.096, -0.0025, 0.052, 0.0258, 0.0242], [0.122, -0.0055, 0.0545, 0.0238, 0.021], [0.14, -0.0062, 0.0535, 0.0198, 0.0168], [0.153, -0.0062, 0.05, 0.0125, 0.0108],
  [0.161, -0.0062, 0.0435, 0.0035, 0.003],
]);
/** Up to here the hand is a ball in the end of the cuff, so that it can turn there without a pinch. */
const BALL = 0.004;
const BALL_LONG = 0.032;
export const PALM_ROWS = [-0.027, -0.02, -0.009, 0.006, 0.027, 0.05, 0.072, 0.093, 0.112, 0.127, 0.139, 0.149, 0.157, 0.161] as const;

/** Toward the thumb, where the knuckles are, and how far along. */
export const KNUCKLES = [[0.0365, 0.139], [0.0061, 0.1415], [-0.0202, 0.138], [-0.0481, 0.1255]] as const;

/** The knuckles stand up in a row, each running out toward the wrist. */
function knuckle(along: number, z: number): number {
  let up = 0;
  for (const [at, x] of KNUCKLES) up += 0.0058 * bell(z - at, 0.0092) * (along > x ? bell(along - x, 0.0135) : Math.max(bell(along - x, 0.017), 0.26 * bell(along - x, 0.055)));
  return up;
}

/** The palm by the way along it and the angle from the thumb's side (0) to the back of the hand (90 degrees), from the wrist. */
export function palmAt(x: number, a: number, off = 0): Vector3 {
  const round = x < BALL ? Math.sqrt(Math.max(0, 1 - ((BALL - x) / BALL_LONG) ** 2)) : 1;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const z = PALM(x, 1) + Math.sign(c) * Math.abs(c) ** 0.8 * (round * PALM(x, 2) + off);
  // It ends in the arc of its knuckles: shorter toward the little finger.
  const along = x - smoothstep((x - 0.06) / 0.077) * (0.016 * smoothstep((-0.0075 - z) / 0.045) + 0.0025 * smoothstep((z - 0.0174) / 0.032));
  let y = s > 0 ? s ** 0.88 * (round * PALM(x, 3) + off) : -(Math.abs(s) ** 0.8) * (round * PALM(x, 4) + off);
  if (s > 0) y += s * knuckle(along, z);
  // The ball of the thumb and the heel of the hand, with the hollow between.
  else y += s * (0.0112 * bell(z - 0.026, 0.0186) * bell(x - 0.053, 0.037) + 0.0057 * bell(z + 0.031, 0.0174) * bell(x - 0.05, 0.042)) + 0.0055 * bell(z + 0.0025, 0.016) * bell(x - 0.087, 0.032);
  return new Vector3(along, y, z);
}

/** Radius of each finger, first to last, how long its last joint is, and how far its tip leans to the side. */
const FINGERS = [[0.0157, 0.0285, -0.001], [0.0159, 0.0305, 0], [0.0149, 0.0292, 0.001], [0.0136, 0.0245, 0.002]] as const;
/** Rings along a finger: the place in joints, the thickness, and how far it already goes with the bone beyond the nearest joint. */
export const CUTS: readonly (readonly [at: number, thick: number, share: number])[] = [
  [-0.3, 0.92, 0], [0.04, 1.08, 0.5], [0.4, 1.0, 1], [0.76, 0.96, 1], [0.92, 1.07, 0.25], [1.07, 1.06, 0.75], [1.26, 0.96, 1], [1.62, 0.94, 1], [1.9, 1.03, 0.25], [2.08, 1.0, 0.75],
  [2.3, 0.94, 1], [2.6, 0.93, 1], [2.83, 0.78, 1], [2.96, 0.46, 1], [3, 0, 1],
];
const thickness = curves(CUTS.map(([at, wide]) => [at, wide]));

/** A finger's surface at rest by the place along it in joints and the angle from the thumb's side to the back. */
export function fingerOn(rig: Rig, f: number): Surface {
  const [r, last, lean] = FINGERS[f - 1]!;
  const wrist = rig.restPos[B.handL]!;
  const [j0, j1, j2] = [0, 1, 2].map((k) => rig.restPos[fingerBone('L', f, k)]!.clone().sub(wrist)) as [Vector3, Vector3, Vector3];
  const tip = j2.clone().addScaledVector(j2.clone().sub(j1).normalize(), last);
  tip.z += lean;
  const joints = [j0, j1, j2, tip];
  return (at, a, off = 0) => {
    const k = Math.max(0, Math.min(2, Math.floor(at)));
    const p = joints[k]!.clone().lerp(joints[k + 1]!, at - k);
    const s = Math.sin(a);
    const c = Math.cos(a);
    const own = r * Math.max(0, thickness(at, 1)) + off;
    // Stiff leather: a little squarer than a finger.
    p.y += Math.sign(s) * Math.abs(s) ** 0.9 * own;
    p.z += Math.sign(c) * Math.abs(c) ** 0.9 * own * 0.97;
    return p.add(wrist);
  };
}
export const fingerRadius = (f: number): number => FINGERS[f - 1]![0];

/** The bones of a place along a finger. */
export function fingerSkin(f: number, at: number): Skin {
  const near = CUTS.reduce((x, y) => (Math.abs(y[0] - at) < Math.abs(x[0] - at) ? y : x));
  if (near[0] < 0) return rigid(B.handL);
  const joint = near[2] === 1 ? Math.min(2, Math.floor(near[0])) : Math.round(near[0]);
  return [joint === 0 ? B.handL : fingerBone('L', f, joint - 1), fingerBone('L', f, joint), near[2]];
}

/**
 * The thumb's middle line with the hand open: out of the ball of the thumb and forward beside the palm in one easy bow. Then its
 * thickness, and how far each place goes with which bone: 0 the hand, 1 to 3 its own. A thumb curl of -1 lays it over the
 * front of index and middle finger (OVER in the solver); at 0 with the fingers closed it stands up for the sign.
 */
export const THUMB: readonly (readonly [x: number, y: number, z: number, thick: number, bone: number])[] = [
  [0.0098, -0.013, 0.0212, 0.0212, 0], [0.0277, -0.0244, 0.0358, 0.0262, 0.1], [0.0457, -0.0362, 0.0506, 0.0243, 0.5], [0.064, -0.0479, 0.0631, 0.0212, 0.9], [0.0819, -0.0574, 0.074, 0.0194, 1.4],
  [0.0972, -0.062, 0.0832, 0.0172, 1.9], [0.112, -0.0653, 0.0907, 0.0165, 2.4], [0.1245, -0.0665, 0.0983, 0.0171, 2.8], [0.1367, -0.0664, 0.105, 0.0174, 3], [0.153, -0.0667, 0.1091, 0.0185, 3],
  [0.168, -0.0681, 0.1108, 0.018, 3], [0.1772, -0.0697, 0.1118, 0.013, 3], [0.181, -0.0707, 0.1123, 0, 3],
];

/** The thumb's surface with the hand open, by the row of `THUMB` and the angle from its nail toward the back of the hand. */
export function thumbOn(rig: Rig): { on: Surface; skin: (row: number) => Skin } {
  const wrist = rig.restPos[B.handL]!;
  const line = new CatmullRomCurve3(THUMB.map(([x, y, z]) => new Vector3(x, y, z).add(wrist)));
  const last = THUMB.length - 1;
  const thick = curves(THUMB.map(([, , , r], k) => [k, r]));
  const frames = THUMB.map((_, k) => {
    const way = line.getTangent(k / last);
    // Its nail looks down, away from the back of the hand: over the fist that is the side to the front.
    const out = new Vector3(0, -1, 0);
    out.addScaledVector(way, -out.dot(way)).normalize();
    return { out, side: new Vector3().crossVectors(out, way) };
  });
  const mix = (u: Vector3, w: Vector3, t: number): Vector3 => u.clone().lerp(w, t).normalize();
  return {
    on: (row, a, off = 0) => {
      const k = Math.max(0, Math.min(last - 1, Math.floor(row)));
      const [f, g] = [frames[k]!, frames[k + 1]!];
      const r = Math.max(0, thick(row, 1)) + off;
      return line.getPoint(row / last).addScaledVector(mix(f.out, g.out, row - k), Math.cos(a) * r).addScaledVector(mix(f.side, g.side, row - k), Math.sin(a) * r);
    },
    skin: (row) => {
      const bone = THUMB[Math.round(row)]![4];
      const first = Math.min(2, Math.floor(bone));
      return [first === 0 ? B.handL : fingerBone('L', 0, first - 1), fingerBone('L', 0, first), bone - first];
    },
  };
}

/** The angle of column `i` of `n` round a limb. */
export const column = (i: number, n: number): number => (i * TURN) / n;
