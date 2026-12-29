/**
 * Their hands in thin gloves: a long palm with its hollow, slender fingers, and a thumb that is shaped on the closed fist, where it
 * lies across the front of the fingers. The grip of the umbrella runs through that hollow. Everything is drawn as the left hand and
 * mirrored for the right.
 */
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import { smoothstep } from '../../core/math';
import { B, fingerBone, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { folded, seatOn, shade, sheet, thread } from '../voss/figureCloth';
import type { Dot, Fold, Surface } from '../voss/figureCloth';
import { bell, curves } from '../voss/figureForm';
import { C, PROPORTIONS } from './build';
import { button } from './figureKit';

/** Takes a point of the left hand to where it is on this side. */
const mirror = (p: Vector3, side: Side): Vector3 => p.setX(p.x * sideSign(side));
const handOf = (side: Side): number => (side === 'L' ? B.handL : B.handR);

/** The tables below are drawn for a smaller hand: how much longer and broader theirs is, and how much thicker. */
const LARGER = PROPORTIONS.handScale / 0.9;
const THICKER = 1.03;
/** How far the leather lies off the skin. */
const LEATHER = 0.0008;

/** Along the hand from the wrist: where its middle lies toward the thumb, half the width, thickness above and below. */
const PALM = curves([
  [-0.012, 0, 0.0212, 0.0178, 0.0174], [0.006, 0.0004, 0.0226, 0.018, 0.0176], [0.023, 0.001, 0.0272, 0.0174, 0.0174], [0.047, 0.0005, 0.0315, 0.017, 0.017],
  [0.073, -0.0019, 0.0338, 0.0166, 0.0152], [0.093, -0.0042, 0.0352, 0.0155, 0.0134], [0.106, -0.0047, 0.0346, 0.0133, 0.011], [0.1165, -0.0047, 0.0326, 0.009, 0.0077],
  [0.122, -0.0047, 0.0288, 0, 0],
]);
/** Up to here the hand is a ball in the end of the wrist, so that it can turn there without a pinch. */
const BALL = 0.004;
const BALL_LONG = 0.024;
const PALM_ROWS = [-0.02, -0.016, -0.008, 0.005, 0.021, 0.038, 0.055, 0.071, 0.085, 0.0965, 0.106, 0.1135, 0.119, 0.122];
const PALM_ROUND = 18;
/** Toward the thumb, where the knuckles are, and how far along. */
const KNUCKLES = [[0.023, 0.106], [0.0033, 0.108], [-0.0138, 0.105], [-0.0319, 0.0955]] as const;

/** The knuckles stand up in a row, each running out into its sinew toward the wrist. */
function knuckle(along: number, z: number): number {
  let up = 0;
  for (const [at, x] of KNUCKLES) up += 0.003 * bell(z - at, 0.0066) * (along > x ? bell(along - x, 0.0095) : Math.max(bell(along - x, 0.0125), 0.3 * bell(along - x, 0.048)));
  return up;
}

/** The palm by the way along it and the angle from the thumb's side (0) to the back of the hand (90 degrees), from the wrist. */
function palmAt(x: number, a: number, off = 0): Vector3 {
  const round = x < BALL ? Math.sqrt(Math.max(0, 1 - ((BALL - x) / BALL_LONG) ** 2)) : 1;
  const s = Math.sin(a);
  const c = Math.cos(a);
  // Toward the thumb it reaches out to that one's root, so that no gap opens between them.
  const web = c > 0 ? 0.0085 * bell(x - 0.04, 0.021) * smoothstep(0.9 - s) : 0;
  const z = PALM(x, 1) + Math.sign(c) * Math.abs(c) ** 0.86 * round * (PALM(x, 2) + web);
  // It ends in the arc of its knuckles: shorter toward the little finger.
  const along = x - smoothstep((x - 0.045) / 0.059) * (0.0123 * smoothstep((-0.0057 - z) / 0.034) + 0.0019 * smoothstep((z - 0.0133) / 0.0246));
  let y = s > 0 ? s * round * PALM(x, 3) : -(Math.abs(s) ** 0.8) * round * PALM(x, 4);
  if (s > 0) y += s * knuckle(along, z);
  // The ball of the thumb and the heel of the hand, with the hollow between, where a rod lies.
  else y += s * (0.019 * bell(z - 0.0165, 0.0165) * bell(x - 0.036, 0.024) + 0.0043 * bell(z + 0.0237, 0.0133) * bell(x - 0.036, 0.03)) + 0.0118 * bell(z + 0.002, 0.03) * bell(x - 0.068, 0.019);
  const p = new Vector3(along * LARGER, y * THICKER, z * LARGER);
  const more = LEATHER + off;
  p.y += s * more;
  p.z += c * more;
  return p;
}

const SINEWS: readonly Fold[] = [[2.55, 0.032, 1.8, 0.091, 0.0085, 0], [0.55, 0.013, 1.2, 0.052, 0.0085, 0]];

function palm(b: MeshBuilder, wrist: Vector3, side: Side): void {
  sheet(b, {
    nu: PALM_ROUND, nv: PALM_ROWS.length - 1, closed: true, flip: side === 'L', color: C.glove,
    at: (i, j) => {
      const x = PALM_ROWS[j]!;
      const a = (i * Math.PI * 2) / PALM_ROUND;
      const p = palmAt(x, a);
      const { d } = folded(SINEWS, a, x, 0.028);
      // The palm lies in the shade, but for the ball of the thumb.
      const ball = 0.02 * bell(p.z - 0.0227, 0.0142) * bell(x - 0.0426, 0.028);
      const paint = shade(Math.min(d, (Math.sin(a) + 0.4) * 0.05 + (Math.sin(a) < 0 ? ball : 0)));
      return { p: mirror(p.add(wrist), side), paint, skin: rigid(handOf(side)) };
    },
  });
}

/** Radius of each finger, first to last, how long its last joint is, and how far its tip leans to the side. */
const FINGERS = [[0.0092, 0.0242, -0.001], [0.0094, 0.0262, 0], [0.0089, 0.025, 0.001], [0.0077, 0.0206, 0.002]] as const;
/** Rings along a finger: the place in joints, the thickness, and how far it already goes with the bone beyond the nearest joint. */
const CUTS: readonly (readonly [at: number, thick: number, share: number])[] = [
  [-0.32, 0.98, 0], [0.04, 1.14, 0.5], [0.4, 1.06, 1], [0.74, 0.97, 1], [0.92, 1.04, 0.25], [1.07, 1.03, 0.75], [1.24, 0.95, 1], [1.6, 0.9, 1], [1.9, 0.95, 0.25], [2.08, 0.92, 0.75],
  [2.3, 0.87, 1], [2.55, 0.83, 1], [2.8, 0.66, 1], [2.95, 0.38, 1], [3, 0, 1],
];
const THICK = curves(CUTS.map(([at, wide]) => [at, wide]));
const FINGER_ROUND = 9;

/**
 * The common skeleton sets the fingers of a slim hand too far apart. They bend about the line on which they stand in a row, so their
 * skin may lie closer together along it than their bones.
 */
const CLOSER = 0.85;
const ROW_MIDDLE = -0.0045;

/** The left finger's surface at rest by the place along it in joints and the angle from the thumb's side to the back. */
function fingerOn(rig: Rig, f: number): Surface {
  const [r, last, lean] = FINGERS[f - 1]!;
  const row = rig.restPos[B.handL]!.z + ROW_MIDDLE;
  const [j0, j1, j2] = [0, 1, 2].map((k) => {
    const p = rig.restPos[fingerBone('L', f, k)]!.clone();
    return p.setZ(row + (p.z - row) * CLOSER);
  }) as [Vector3, Vector3, Vector3];
  const tip = j2.clone().addScaledVector(j2.clone().sub(j1).normalize(), last);
  tip.z += lean;
  const joints = [j0, j1, j2, tip];
  return (at, a, off = 0) => {
    const k = Math.max(0, Math.min(2, Math.floor(at)));
    const p = joints[k]!.clone().lerp(joints[k + 1]!, at - k);
    const up = Math.sin(a);
    const own = r * Math.max(0, THICK(at, 1)) + (at < 2.98 ? LEATHER : 0) + off;
    // Flat on the nail, fuller on the pad.
    p.y += up * own * (at > 2.2 ? (up > 0 ? 0.8 : 1.05) : 0.97);
    p.z += Math.cos(a) * own;
    return p;
  };
}

function fingerSkin(side: Side, f: number, [at, , share]: (typeof CUTS)[number]): Skin {
  if (at < 0) return rigid(handOf(side));
  const joint = share === 1 ? Math.min(2, Math.floor(at)) : Math.round(at);
  return [joint === 0 ? handOf(side) : fingerBone(side, f, joint - 1), fingerBone(side, f, joint), share];
}

function finger(b: MeshBuilder, rig: Rig, side: Side, f: number): void {
  const on = fingerOn(rig, f);
  const r = FINGERS[f - 1]![0];
  const angle = (i: number): number => (i * Math.PI * 2) / FINGER_ROUND + Math.PI / 2;
  sheet(b, {
    nu: FINGER_ROUND, nv: CUTS.length - 1, closed: true, flip: side === 'L',
    color: C.glove,
    at: (i, j): Dot => {
      const a = angle(i);
      return { p: mirror(on(CUTS[j]![0], a), side), paint: shade((Math.sin(a) * 0.95 + Math.cos(a) * 0.35 + 0.62) * r), skin: fingerSkin(side, f, CUTS[j]!) };
    },
  });
  // Across the back where the leather of the tip is sewn on.
  const seam: Surface = (at, a, off) => mirror(on(at, a, off), side);
  thread(b, seam, across(side, [2.28, 2.24, 2.23, 2.24, 2.28], Math.PI / 2, 2.2), 0.0013, () => rigid(fingerBone(side, f, 2)), C.ink, 0.0007);
}

/** A seam round part of something: its places along it, over `wide` radians about `middle`. Mirrored it runs the other way, to face outward. */
function across(side: Side, places: readonly number[], middle: number, wide: number): [number, number][] {
  const line = places.map((at, i): [number, number] => [at, middle + (i / (places.length - 1) - 0.5) * wide]);
  return side === 'L' ? line : line.reverse();
}

/**
 * The thumb's middle line as it lies across the closed fist: down beside the first finger, round under it, and over the middle
 * parts of index and middle finger. Then its thickness, and how far each place goes with which bone: 0 the hand, 1 to 3 its own.
 * The tip goes less with the last one than its middle does: with all of it, it would rise like a hook in the open hand.
 */
const THUMB: readonly (readonly [x: number, y: number, z: number, thick: number, bone: number])[] = [
  [0.005, -0.0045, 0.0085, 0.0142, 0], [0.0205, -0.0172, 0.0192, 0.0178, 0.25], [0.0345, -0.0275, 0.0245, 0.0158, 0.9], [0.0480, -0.0395, 0.0262, 0.0122, 1.8],
  [0.0590, -0.0500, 0.0240, 0.0107, 2.15], [0.0685, -0.0573, 0.0190, 0.0099, 2.1], [0.0762, -0.0638, 0.0136, 0.0096, 1.9], [0.0832, -0.0643, 0.0062, 0.0092, 1.7],
  [0.0882, -0.064, -0.0014, 0.0083, 1.6], [0.0906, -0.0634, -0.0076, 0.0058, 1.5], [0.0914, -0.063, -0.0112, 0, 1.5],
];
const THUMB_THICK = curves(THUMB.map(([, , , r], k) => [k, r]));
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

/** Of a place on the thumb: the first of the two bones it goes with, and its share of the second. */
const shareOf = (bone: number): [number, number] => [Math.min(2, Math.floor(bone)), bone - Math.min(2, Math.floor(bone))];

/** The left thumb's surface with the hand open, by the row of `THUMB` and the angle from its nail toward the back of the hand. */
function thumbOn(rig: Rig): Surface {
  const wrist = rig.restPos[B.handL]!;
  const turns = closing(rig);
  const line = new CatmullRomCurve3(THUMB.map(([x, y, z, , bone]) => {
    const [first, on] = shareOf(bone);
    const [m, n] = [turns[first]!, turns[first + 1]!];
    const both = new Matrix4().fromArray(m.elements.map((e, i) => e + (n.elements[i]! - e) * on));
    return new Vector3(x, y, z).multiplyScalar(LARGER).applyMatrix4(both.invert()).add(wrist);
  }));
  const last = THUMB.length - 1;
  const away = new Vector3(0.45, -0.88, 0.12).applyQuaternion(bend(2).invert());
  const frames = THUMB.map((_, k) => {
    const way = line.getTangent(k / last);
    // Toward its end it turns, so that on the closed fist the nail looks away from the fingers under it.
    const out = new Vector3(0, -0.25, 1).lerp(away, smoothstep((k - 3) / 4));
    out.addScaledVector(way, -out.dot(way)).normalize();
    return { out, side: new Vector3().crossVectors(out, way) };
  });
  return (row, a, off = 0) => {
    const k = Math.min(last - 1, Math.floor(row));
    const mix = (u: Vector3, w: Vector3): Vector3 => u.clone().lerp(w, row - k).normalize();
    const [f, g] = [frames[k]!, frames[k + 1]!];
    const r = Math.max(0, THUMB_THICK(row, 1)) * THICKER + (row < last ? LEATHER : 0) + off;
    return line.getPoint(row / last).addScaledVector(mix(f.out, g.out), Math.cos(a) * r * (row > 6 && Math.cos(a) > 0 ? 0.86 : 1)).addScaledVector(mix(f.side, g.side), Math.sin(a) * r);
  };
}

function thumb(b: MeshBuilder, rig: Rig, side: Side): void {
  const on = thumbOn(rig);
  const skin = (row: number): Skin => {
    const [first, share] = shareOf(THUMB[row]![4]);
    return [first === 0 ? handOf(side) : fingerBone(side, 0, first - 1), fingerBone(side, 0, first), share];
  };
  const angle = (i: number): number => (i * Math.PI * 2) / THUMB_ROUND;
  sheet(b, {
    nu: THUMB_ROUND, nv: THUMB.length - 1, closed: true, flip: side === 'L',
    color: C.glove,
    at: (i, j) => {
      const a = angle(i);
      return { p: mirror(on(j, a), side), paint: shade((Math.cos(a) * 0.7 + Math.sin(a) * 0.55 + 0.55) * THUMB[j]![3]), skin: skin(j) };
    },
  });
  const seam: Surface = (row, a, off) => mirror(on(row, a, off), side);
  thread(b, seam, across(side, [7, 7, 7, 7, 7], 0, 2.2), 0.0013, () => skin(7), C.ink, 0.0007);
}

/** On the back of the hand: a seam from each gap between the fingers toward the wrist, and a button where the glove is closed. */
function sewn(b: MeshBuilder, wrist: Vector3, side: Side): void {
  const on: Surface = (x, a, off = 0) => mirror(palmAt(x, a, off).add(wrist), side);
  const skin = rigid(handOf(side));
  for (const [a, from] of [[1.14, 0.093], [1.66, 0.095], [2.16, 0.088]] as const) {
    thread(b, on, [0, 0.25, 0.5, 0.75, 1].map((t) => [from - 0.052 * t, a + (1.6 - a) * 0.25 * t] as const), 0.0015, () => skin, C.ink, 0.0008);
  }
  const back: Surface = (h, a, off) => on(-h, side === 'L' ? Math.PI - a : a, off);
  button(b, seatOn(back, -0.012, Math.PI / 2, 0.0012, skin), 0.0052);
}

export function hand(b: MeshBuilder, rig: Rig, side: Side): void {
  const wrist = rig.restPos[B.handL]!;
  palm(b, wrist, side);
  for (let f = 1; f < 5; f++) finger(b, rig, side, f);
  thumb(b, rig, side);
  sewn(b, wrist, side);
}
