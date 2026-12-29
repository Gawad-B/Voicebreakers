/** Her hands: a palm with its hollow, long fingers, and a thumb that is shaped on the closed fist. Bare or in soft leather. */
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import { clamp01, smoothstep } from '../../core/math';
import { B, fingerBone } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { folded, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C } from './build';

/** Along the hand from the wrist: where its middle lies toward the thumb, half the width, thickness above and below. */
const PALM = curves([
  [-0.012, 0, 0.0255, 0.0192, 0.019], [0.006, 0.0004, 0.0268, 0.0196, 0.0192], [0.024, 0.001, 0.0305, 0.0188, 0.0188], [0.05, 0.0005, 0.036, 0.0184, 0.0182],
  [0.077, -0.002, 0.0396, 0.018, 0.0164], [0.098, -0.0044, 0.042, 0.0168, 0.0144], [0.112, -0.005, 0.0416, 0.0144, 0.0118], [0.123, -0.005, 0.0392, 0.0096, 0.0082],
  [0.129, -0.005, 0.0346, 0.0032, 0.0024],
]);
/** Up to here the hand is a ball in the end of the wrist, so that it can turn there without a pinch. */
const BALL = 0.004;
const BALL_LONG = 0.026;
const PALM_ROWS = [-0.022, -0.017, -0.008, 0.005, 0.022, 0.04, 0.058, 0.075, 0.09, 0.102, 0.112, 0.12, 0.126, 0.129];
const PALM_ROUND = 18;
/** Toward the thumb, where the knuckles are, and how far along. */
const KNUCKLES = [[0.0294, 0.112], [0.0049, 0.114], [-0.0162, 0.111], [-0.0388, 0.101]] as const;

/** The knuckles stand up in a row, each running out into its sinew toward the wrist. */
function knuckle(along: number, z: number): number {
  let up = 0;
  for (const [at, x] of KNUCKLES) up += 0.0034 * bell(z - at, 0.007) * (along > x ? bell(along - x, 0.01) : Math.max(bell(along - x, 0.013), 0.3 * bell(along - x, 0.05)));
  return up;
}

/** The palm by the way along it and the angle from the thumb's side (0) to the back of the hand (90 degrees), from the wrist. */
export function palmAt(x: number, a: number, off = 0): Vector3 {
  const round = x < BALL ? Math.sqrt(Math.max(0, 1 - ((BALL - x) / BALL_LONG) ** 2)) : 1;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const z = PALM(x, 1) + Math.sign(c) * Math.abs(c) ** 0.86 * (round * PALM(x, 2) + off);
  // It ends in the arc of its knuckles: shorter toward the little finger.
  const along = x - smoothstep((x - 0.048) / 0.062) * (0.013 * smoothstep((-0.006 - z) / 0.036) + 0.002 * smoothstep((z - 0.014) / 0.026));
  let y = s > 0 ? s * (round * PALM(x, 3) + off) : -(Math.abs(s) ** 0.8) * (round * PALM(x, 4) + off);
  if (s > 0) y += s * knuckle(along, z);
  // The ball of the thumb and the heel of the hand, with the hollow between.
  else y += s * (0.009 * bell(z - 0.021, 0.015) * bell(x - 0.043, 0.03) + 0.0046 * bell(z + 0.025, 0.014) * bell(x - 0.04, 0.034)) + 0.0044 * bell(z + 0.002, 0.013) * bell(x - 0.07, 0.026);
  return new Vector3(along, y, z);
}

/** How a hand is covered: bare skin, or leather that lies this far off it. */
interface Cover { color: number; off: number }
const BARE: Cover = { color: C.skin, off: 0 };
const GLOVE: Cover = { color: C.glove, off: 0.0011 };

const SINEWS: readonly Fold[] = [[2.55, 0.034, 1.8, 0.096, 0.009, 0], [0.55, 0.014, 1.2, 0.055, 0.009, 0]];

function palm(b: MeshBuilder, wrist: Vector3, { color, off }: Cover): void {
  sheet(b, {
    nu: PALM_ROUND, nv: PALM_ROWS.length - 1, closed: true, flip: true, color,
    at: (i, j) => {
      const x = PALM_ROWS[j]!;
      const a = (i * Math.PI * 2) / PALM_ROUND;
      const p = palmAt(x, a, off);
      const { d } = folded(SINEWS, a, x, 0.03);
      // The palm lies in the shade, but for the ball of the thumb.
      const ball = 0.02 * bell(p.z - 0.024, 0.015) * bell(x - 0.045, 0.03);
      return { p: p.add(wrist), paint: shade(Math.min(d, (Math.sin(a) + 0.4) * 0.05 + (Math.sin(a) < 0 ? ball : 0))), skin: rigid(B.handL) };
    },
  });
}

/** Radius of each finger, first to last, how long its last joint is, and how far its tip leans to the side. */
const FINGERS = [[0.0085, 0.0225, -0.001], [0.0088, 0.0242, 0], [0.0083, 0.0232, 0.001], [0.0071, 0.019, 0.002]] as const;
/** Rings along a finger: the place in joints, the thickness, and how far it already goes with the bone beyond the nearest joint. */
const CUTS: readonly (readonly [at: number, thick: number, share: number])[] = [
  [-0.32, 0.98, 0], [0.04, 1.14, 0.5], [0.4, 1.06, 1], [0.74, 0.97, 1], [0.92, 1.04, 0.25], [1.07, 1.03, 0.75], [1.24, 0.95, 1], [1.6, 0.9, 1], [1.9, 0.95, 0.25], [2.08, 0.92, 0.75],
  [2.3, 0.87, 1], [2.6, 0.82, 1], [2.82, 0.65, 1], [2.95, 0.38, 1], [3, 0, 1],
];
const FINGER_ROUND = 9;

/** A finger's surface at rest by the place along it in joints and the angle from the thumb's side to the back. */
export function fingerOn(rig: Rig, f: number, cover = 0): Surface {
  const [r, last, lean] = FINGERS[f - 1]!;
  const [j0, j1, j2] = [0, 1, 2].map((k) => rig.restPos[fingerBone('L', f, k)]!) as [Vector3, Vector3, Vector3];
  const tip = j2.clone().addScaledVector(j2.clone().sub(j1).normalize(), last);
  tip.z += lean;
  const joints = [j0, j1, j2, tip];
  const thick = curves(CUTS.map(([at, wide]) => [at, wide]));
  return (at, a, off = 0) => {
    const k = Math.max(0, Math.min(2, Math.floor(at)));
    const p = joints[k]!.clone().lerp(joints[k + 1]!, at - k);
    const s = Math.sin(a);
    const own = r * Math.max(0, thick(at, 1)) + (at < 2.98 ? cover : 0) + off;
    // Flat on the nail, fuller on the pad.
    p.y += s * own * (at > 2.2 ? (s > 0 ? 0.8 : 1.05) : 0.97);
    p.z += Math.cos(a) * own;
    return p;
  };
}

/** The bones of a place along a finger. */
export function fingerSkin(f: number, at: number): Skin {
  const near = CUTS.reduce((x, y) => (Math.abs(y[0] - at) < Math.abs(x[0] - at) ? y : x));
  if (near[0] < 0) return rigid(B.handL);
  const joint = near[2] === 1 ? Math.min(2, Math.floor(near[0])) : Math.round(near[0]);
  return [joint === 0 ? B.handL : fingerBone('L', f, joint - 1), fingerBone('L', f, joint), near[2]];
}

function finger(b: MeshBuilder, rig: Rig, f: number, { color, off }: Cover): void {
  const on = fingerOn(rig, f, off);
  const r = FINGERS[f - 1]![0];
  sheet(b, {
    nu: FINGER_ROUND, nv: CUTS.length - 1, closed: true, flip: true, color,
    at: (i, j): Dot => {
      const [at] = CUTS[j]!;
      const a = (i * Math.PI * 2) / FINGER_ROUND + Math.PI / 2;
      return { p: on(at, a), paint: shade((Math.sin(a) * 0.95 + Math.cos(a) * 0.35 + 0.62) * r), skin: fingerSkin(f, at) };
    },
  });
  if (off > 0) return;
  nail(b, (t, x) => on([2.4, 2.66, 2.86][t]!, Math.PI / 2 - x * [0.62, 0.72, 0.8][t]!, x === 0 ? 0.0007 : 0.0005), rigid(fingerBone('L', f, 2)));
}

/** A nail: a small paler shape, three rows of three points. */
function nail(b: MeshBuilder, at: (row: number, across: number) => Vector3, skin: Skin): void {
  const held = b.line;
  b.line = 0;
  sheet(b, { nu: 2, nv: 2, flip: true, color: C.nail, at: (i, j) => ({ p: at(j, 1 - i), paint: 0.9, skin }) });
  b.line = held;
}

/**
 * The thumb's middle line as it lies across the closed fist: down beside the first finger, round under it, and over the middle
 * parts of index and middle finger. Then its thickness, and how far each place goes with which bone: 0 the hand, 1 to 3 its own.
 * The tip goes only half with the last one: all the way, it would stand off like a hook in the open hand.
 */
const THUMB: readonly (readonly [x: number, y: number, z: number, thick: number, bone: number])[] = [
  [0.004, -0.01, 0.018, 0.0125, 0], [0.024, -0.0205, 0.0325, 0.0148, 0.25], [0.042, -0.0345, 0.0415, 0.0138, 0.75], [0.0575, -0.0475, 0.043, 0.0118, 1.4],
  [0.068, -0.0565, 0.0385, 0.0106, 1.95], [0.078, -0.064, 0.0305, 0.0101, 2.1], [0.0862, -0.0688, 0.021, 0.0104, 2.25], [0.0922, -0.0706, 0.0118, 0.0099, 2.4],
  [0.097, -0.0716, 0.0034, 0.0089, 2.45], [0.0995, -0.072, -0.0032, 0.0062, 2.45], [0.1005, -0.072, -0.0068, 0, 2.45],
];
const THUMB_ROUND = 10;
/** How the solver turns a bone of the thumb with the hand closed. */
const bend = (seg: number): Quaternion => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.35 + seg * 0.35)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, -1), 0.25 + seg * 0.2));

/** Where each of its bones takes a point of the open hand when it closes, from the wrist. */
function closing(rig: Rig): Matrix4[] {
  const wrist = rig.restPos[B.handL]!;
  const rest = [0, 1, 2].map((k) => rig.restPos[fingerBone('L', 0, k)]!.clone().sub(wrist));
  const closed = [rest[0]!.clone()];
  for (let k = 1; k < 3; k++) closed.push(rest[k]!.clone().sub(rest[k - 1]!).applyQuaternion(bend(k - 1)).add(closed[k - 1]!));
  return [new Matrix4(), ...rest.map((r, k) => new Matrix4().makeTranslation(closed[k]!).multiply(new Matrix4().makeRotationFromQuaternion(bend(k)))
    .multiply(new Matrix4().makeTranslation(r.clone().negate())))];
}

interface Thumb { on: Surface; skin: (row: number) => Skin }

/** The thumb's surface with the hand open, by the row of `THUMB` and the angle from its nail toward the back of the hand. */
export function thumbOn(rig: Rig, cover = 0): Thumb {
  const wrist = rig.restPos[B.handL]!;
  const turns = closing(rig);
  const share = (bone: number): [number, number] => [Math.min(2, Math.floor(bone)), bone - Math.min(2, Math.floor(bone))];
  const line = new CatmullRomCurve3(THUMB.map(([x, y, z, , bone]) => {
    const [first, on] = share(bone);
    const [m, n] = [turns[first]!, turns[first + 1]!];
    const both = new Matrix4().fromArray(m.elements.map((e, i) => e + (n.elements[i]! - e) * on));
    return new Vector3(x, y, z).applyMatrix4(both.invert()).add(wrist);
  }));
  const last = THUMB.length - 1;
  const thick = curves(THUMB.map(([, , , r], k) => [k, r]));
  const frames = THUMB.map((_, k) => {
    const way = line.getTangent(k / last);
    // The nail looks forward, away from the hand.
    const out = new Vector3(0, -0.25, 1);
    out.addScaledVector(way, -out.dot(way)).normalize();
    return { out, side: new Vector3().crossVectors(out, way) };
  });
  return {
    on: (row, a, off = 0) => {
      const k = Math.min(last - 1, Math.floor(row));
      const mix = (u: Vector3, w: Vector3): Vector3 => u.clone().lerp(w, row - k).normalize();
      const [f, g] = [frames[k]!, frames[k + 1]!];
      const r = Math.max(0, thick(row, 1)) + (row < last ? cover : 0) + off;
      return line.getPoint(row / last).addScaledVector(mix(f.out, g.out), Math.cos(a) * r * (row > 6 && Math.cos(a) > 0 ? 0.86 : 1)).addScaledVector(mix(f.side, g.side), Math.sin(a) * r);
    },
    skin: (row) => {
      const [first, on] = share(THUMB[Math.round(row)]![4]);
      return [first === 0 ? B.handL : fingerBone('L', 0, first - 1), fingerBone('L', 0, first), on];
    },
  };
}

function thumb(b: MeshBuilder, rig: Rig, { color, off }: Cover): void {
  const { on, skin } = thumbOn(rig, off);
  sheet(b, {
    nu: THUMB_ROUND, nv: THUMB.length - 1, closed: true, flip: true, color,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / THUMB_ROUND;
      return { p: on(j, a), paint: shade((Math.cos(a) * 0.7 + Math.sin(a) * 0.55 + 0.55) * THUMB[j]![3]), skin: skin(j) };
    },
  });
  if (off === 0) nail(b, (t, x) => on([7.45, 8.25, 9.05][t]!, -x * [0.62, 0.7, 0.8][t]!, x === 0 ? 0.0007 : 0.0005), skin(9));
}

function hand(b: MeshBuilder, rig: Rig, cover: Cover): void {
  palm(b, rig.restPos[B.handL]!, cover);
  for (let f = 1; f < 5; f++) finger(b, rig, f, cover);
  thumb(b, rig, cover);
}

export const bareHand = (b: MeshBuilder, rig: Rig): void => hand(b, rig, BARE);

export function gloveHand(b: MeshBuilder, rig: Rig): void {
  hand(b, rig, GLOVE);
  // Seams: from each gap between the fingers toward the wrist, down the back of the fingers, and round the thumb.
  const wrist = rig.restPos[B.handL]!;
  const on: Surface = (x, a, off = 0) => palmAt(x, a, GLOVE.off + off).add(wrist);
  for (const [a, from] of [[1.12, 0.1], [1.66, 0.102], [2.16, 0.096]] as const) {
    thread(b, on, [0, 0.25, 0.5, 0.75, 1].map((t) => [from - 0.05 * t, a + (1.62 - a) * 0.2 * t] as const), 0.0016, () => rigid(B.handL), C.ink, 0.0008);
  }
  for (let f = 1; f < 5; f++) {
    const back = fingerOn(rig, f, GLOVE.off);
    // Across the finger where the leather is pieced together.
    thread(b, back, [0.2, 0.7, 1.2, 1.7, 2.2, 2.7].map((a) => [2.3, a] as const), 0.0015, () => fingerSkin(f, 2.3), C.ink, 0.0007);
  }
  const { on: round, skin } = thumbOn(rig, GLOVE.off);
  thread(b, round, [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((a) => [3, a] as const), 0.0016, () => skin(3), C.ink, 0.0008);
}

/** How high the glove's back lies over a place along the hand and toward the thumb. */
export function backAt(x: number, z: number): number {
  const c = clamp01(Math.abs(z - PALM(x, 1)) / PALM(x, 2)) ** (1 / 0.86);
  return Math.sqrt(1 - c * c) * PALM(x, 3) + knuckle(x, z) + GLOVE.off;
}
