/** Slim, strong hands in black gloves without fingertips: palm with the ball of the thumb, knuckles, tapered fingers. */
import { Vector3 } from 'three';
import { clamp01, smoothstep } from '../../core/math';
import { B, fingerBone, SIDES, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { C } from './build';
import { buckle } from './clockwork';
import { folded, shade, sheet, thread } from './figureCloth';
import type { Dot, Fold } from './figureCloth';
import { arm, armSkin, bell, curves, WRIST } from './figureForm';

/** Along the hand from the wrist: where its middle lies toward the thumb, half the width, thickness above and below. */
const PALM = curves([
  [-0.012, 0, 0.0262, 0.0196, 0.0196], [0.006, 0.0004, 0.0282, 0.0202, 0.02], [0.022, 0.0012, 0.031, 0.0194, 0.0192], [0.045, 0.001, 0.0365, 0.0192, 0.0186],
  [0.07, -0.0012, 0.0402, 0.0186, 0.0168], [0.09, -0.0042, 0.0422, 0.0174, 0.0148], [0.104, -0.0046, 0.0418, 0.0148, 0.0122], [0.115, -0.0046, 0.0394, 0.0098, 0.0084],
  [0.121, -0.0046, 0.035, 0.0032, 0.0024],
]);
/** Up to here from the wrist the hand is a ball in the opening of the cuff, metres: skin bent between two bones would be pinched to a waist. */
const BALL = 0.004;
const BALL_LONG = 0.026;
const PALM_ROWS = [-0.022, -0.018, -0.01, 0.004, 0.02, 0.036, 0.052, 0.068, 0.082, 0.094, 0.104, 0.112, 0.118, 0.121];
const PALM_ROUND = 20;
/** Toward the thumb, where the knuckles are, and how far along. */
const KNUCKLES = [[0.0263, 0.1], [0.0044, 0.1022], [-0.0145, 0.099], [-0.0347, 0.09]] as const;

const handOf = (side: Side): number => (side === 'L' ? B.handL : B.handR);

/** The hand ends in the arc of its knuckles: it is shorter toward the little finger and a little toward the first. */
const shorter = (x: number, z: number): number => smoothstep((x - 0.045) / 0.06) * (0.0135 * smoothstep((-0.004 - z) / 0.034) + 0.0035 * smoothstep((z - 0.012) / 0.024));

/**
 * The left palm by the way along it and the angle from the thumb's side (0) to the back of the hand (90 degrees). `deep`: how
 * much of the hollow between the ball of the thumb and the heel of the hand there is.
 */
function palmAt(x: number, a: number, deep = 1): Vector3 {
  const round = x < BALL ? Math.sqrt(Math.max(0, 1 - ((BALL - x) / BALL_LONG) ** 2)) : 1;
  const s = Math.sin(a) * round;
  const c = Math.cos(a) * round;
  const z = PALM(x, 1) + Math.sign(c) * Math.abs(Math.cos(a)) ** 0.86 * round * PALM(x, 2);
  const along = x - shorter(x, z);
  // The back is a round arch, the palm flatter.
  let y = s > 0 ? s * PALM(x, 3) : -(Math.abs(Math.sin(a)) ** 0.8) * round * PALM(x, 4);
  if (s > 0) y += s * knuckle(along, z);
  // The ball of the thumb and the heel of the hand, with the hollow between.
  else y += deep * s * (0.0085 * bell(z - 0.02, 0.0145) * bell(x - 0.04, 0.028) + 0.0046 * bell(z + 0.024, 0.013) * bell(x - 0.036, 0.032)) + deep * 0.0042 * bell(z + 0.002, 0.012) * bell(x - 0.064, 0.024);
  return new Vector3(along, y, z + (c > 0 ? 0.0055 * c * bell(x - 0.036, 0.024) : 0));
}

/** The knuckles stand up in a row, each running out into its sinew toward the wrist. */
function knuckle(along: number, z: number): number {
  let up = 0;
  for (const [at, x] of KNUCKLES) up += 0.0036 * bell(z - at, 0.0066) * (along > x ? bell(along - x, 0.01) : Math.max(bell(along - x, 0.013), 0.3 * bell(along - x, 0.05)));
  return up;
}

/** The back of the left hand over a place on it. */
function backAt(along: number, z: number, up: number): Vector3 {
  const x = along + shorter(along, z);
  const c = clamp01(Math.abs(z - PALM(x, 1)) / PALM(x, 2)) ** (1 / 0.86);
  const s = Math.sqrt(1 - c * c);
  return new Vector3(along, s * (PALM(x, 3) + knuckle(along, z)) + up, z);
}

/** Only on the back: across the palm they would be narrower than its cells, and their edges ragged. */
const PALM_FOLDS: readonly Fold[] = [[2.6, 0.03, 1.8, 0.088, 0.009, 0], [0.5, 0.012, 1.2, 0.05, 0.008, 0]];

function palm(b: MeshBuilder, wrist: Vector3, side: Side): void {
  const s = sideSign(side);
  const bone = handOf(side);
  sheet(b, {
    nu: PALM_ROUND, nv: PALM_ROWS.length - 1, closed: true, flip: s > 0, color: C.glove,
    at: (i, j) => {
      const x = PALM_ROWS[j]!;
      const a = (i * Math.PI * 2) / PALM_ROUND;
      const at = (deep: number): Vector3 => {
        const p = palmAt(x, a, deep);
        return p.set(wrist.x + s * p.x, wrist.y + p.y, wrist.z + p.z);
      };
      const { d } = folded(PALM_FOLDS, a, x, 0.03);
      // The palm is all in the shade: what the thumb throws on it would be ragged, and is lost in there.
      const hollow = (Math.sin(a) + 0.45) * 0.06;
      return { p: at(1), calm: at(0.3), paint: shade(Math.min(d, hollow)), skin: rigid(bone) };
    },
  });
  // The holes over the knuckles.
  b.line = 0.4;
  KNUCKLES.forEach(([z, x], f) => {
    const skin: Skin = [bone, fingerBone(side, f + 1, 0), 0.35];
    const at = (r: number, angle: number, up: number): Vector3 => {
      const p = backAt(x + Math.cos(angle) * r * 1.15, z + Math.sin(angle) * r * 0.86, up);
      return p.set(wrist.x + s * p.x, wrist.y + p.y, wrist.z + p.z);
    };
    const up = new Vector3(0, 1, 0);
    const centre = b.vertex(at(0, 0, 0.0012), C.skin, skin, 0, { plain: up });
    const ring = Array.from({ length: 8 }, (_, i) => b.vertex(at(0.0066, (i * Math.PI) / 4, 0.0008), C.skin, skin, 0, { plain: up }));
    ring.forEach((id, i) => {
      if (s > 0) b.tri(centre, ring[(i + 1) % 8]!, id);
      else b.tri(centre, id, ring[(i + 1) % 8]!);
    });
  });
}

const FINGER_ROUND = 10;
/** A ring round a finger: how far along its way of three bones, in bones, the radius, and whether the glove covers it. */
interface Cut { at: number; r: number; glove?: boolean; skin: Skin }

/** A finger along its joints: broad at the root and at each joint, slimmer between, a soft pad and a round, narrow tip. */
function finger(b: MeshBuilder, rig: Rig, side: Side, f: number): void {
  const bone = handOf(side);
  const bones = [0, 1, 2].map((k) => fingerBone(side, f, k));
  const [j0, j1, j2] = bones.map((k) => rig.restPos[k]!) as [Vector3, Vector3, Vector3];
  const last = [0.0285, 0.0242, 0.0264, 0.0252, 0.0214][f]!;
  const tip = j2.clone().addScaledVector(j2.clone().sub(j1).normalize(), last);
  const r = [0.0104, 0.0083, 0.0086, 0.0081, 0.0069][f]!;
  const thumb = f === 0;
  const place = (t: number): Vector3 => (t < 1 ? j0.clone().lerp(j1, t) : t < 2 ? j1.clone().lerp(j2, t - 1) : j2.clone().lerp(tip, t - 2));
  const [a, c, e] = bones as [number, number, number];
  // The thumb begins as the thick ball of its muscle, deep in the hand.
  const root: Cut[] = thumb
    ? [{ at: -0.5, r: 1.5, glove: true, skin: rigid(bone) }, { at: 0.02, r: 1.55, glove: true, skin: [bone, a, 0.4] }, { at: 0.5, r: 1.3, glove: true, skin: [bone, a, 0.85] }]
    : [{ at: -0.32, r: 1.0, glove: true, skin: rigid(bone) }, { at: 0.04, r: 1.13, glove: true, skin: [bone, a, 0.5] }, { at: 0.42, r: 1.1, glove: true, skin: rigid(a) }];
  const cuts: Cut[] = [
    ...root, { at: 0.75, r: 1.16, glove: true, skin: rigid(a) }, { at: 0.765, r: 0.97, skin: rigid(a) },
    // Two rings at each joint, so that a bent finger is round there and not broken.
    { at: 0.92, r: 1.03, skin: [a, c, 0.25] }, { at: 1.07, r: 1.02, skin: [a, c, 0.75] }, { at: 1.5, r: 0.89, skin: rigid(c) },
    { at: 1.91, r: 0.93, skin: [c, e, 0.25] }, { at: 2.07, r: 0.9, skin: [c, e, 0.75] },
    { at: 2.5, r: 0.84, skin: rigid(e) }, { at: 2.8, r: 0.67, skin: rigid(e) }, { at: 2.95, r: 0.38, skin: rigid(e) }, { at: 3.0, r: 0.001, skin: rigid(e) },
  ];
  const way = new Vector3();
  const up = new Vector3();
  const front = new Vector3();
  const s = sideSign(side);
  sheet(b, {
    nu: FINGER_ROUND, nv: cuts.length - 1, closed: true, flip: s > 0, color: (_, j) => (cuts[j + 1]!.glove ? C.glove : C.skin),
    at: (i, j): Dot => {
      const cut = cuts[j]!;
      const p = place(cut.at);
      way.copy(cut.at < 1 ? j1 : cut.at < 2 ? j2 : tip).sub(cut.at < 1 ? j0 : cut.at < 2 ? j1 : j2).normalize();
      // The nail's side of the thumb looks up and forward, that of a finger straight up.
      front.set(0, thumb ? -0.55 : 0, 1).addScaledVector(way, -(thumb ? -0.55 * way.y + way.z : way.z)).normalize();
      up.crossVectors(front, way).multiplyScalar(s);
      const angle = (i * Math.PI * 2) / FINGER_ROUND + Math.PI / 2;
      const [across, high] = [Math.cos(angle), Math.sin(angle)];
      // Fuller on the side of the pad toward the tip, flat on the nail.
      const thick = high > 0 ? (cut.at > 2.2 ? 0.78 : 0.94) : cut.at > 2.2 ? 1.05 : 0.97;
      p.addScaledVector(front, across * r * cut.r).addScaledVector(up, high * r * cut.r * thick);
      const crease = cut.glove ? 1 : 0.02 - (high < -0.7 && cut.at > 1.9 && cut.at < 2 ? 0.024 : 0);
      return { p, paint: shade(crease), skin: cut.skin };
    },
  });
  // The nail: a small paler shape on the back of the last joint; `front` and `up` still stand as at the tip.
  sheet(b, {
    nu: 2, nv: 2, flip: s > 0, color: C.dial,
    at: (i, j): Dot => {
      const [t, wide, high] = ([[2.46, 0.36, 0.67], [2.68, 0.42, 0.6], [2.87, 0.28, 0.45]] as const)[j]!;
      const p = place(t).addScaledVector(front, (1 - i) * wide * r).addScaledVector(up, r * high * (i === 1 ? 1 : 0.84) + 0.0005);
      return { p, paint: 0.3, skin: rigid(e) };
    },
  });
}

const CUFF = 0.056;

/** The glove's wrapped wrist, which stays with the arm while the hand turns in it: cloth wound round it, a strap over that with a small gold buckle on the back of the hand. */
function cuff(b: MeshBuilder, side: Side): void {
  const s = sideSign(side);
  const skin = armSkin(side, WRIST - CUFF);
  const at = (t: number, a: number, off = 0): Vector3 => {
    const p = arm(t, a, off);
    p.x *= s;
    return p;
  };
  const wraps: readonly Fold[] = [[-0.6, WRIST - 0.036, 1.8, WRIST - 0.03, 0.008], [3.4, WRIST - 0.034, 1.9, WRIST - 0.026, 0.008], [-2.2, WRIST - 0.012, -0.2, WRIST - 0.006, 0.009]];
  const profile = [[-CUFF - 0.001, 0.0012], [-CUFF, 0.0048], [-0.044, 0.0056], [-0.03, 0.0062], [-0.014, 0.0084], [0.002, 0.0086], [0.0055, 0.0072], [0.003, 0.0044]] as const;
  sheet(b, {
    nu: PALM_ROUND, nv: profile.length - 1, closed: true, flip: s > 0, color: C.glove,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / PALM_ROUND;
      const [along, off] = profile[j]!;
      const t = WRIST + along + 0.002 * Math.sin(a * 2);
      return { p: at(t, a, off), paint: shade(folded(wraps, a, t, 0.027).d), skin };
    },
  });
  // The strap runs aslant round the wrist.
  const strap = (a: number): number => WRIST - 0.022 + 0.004 * Math.cos(a + 0.6);
  sheet(b, {
    nu: PALM_ROUND, nv: 3, closed: true, flip: s > 0, color: C.belt,
    at: (i, j) => {
      const a = (i * Math.PI * 2) / PALM_ROUND;
      const t = strap(a) + [-0.0068, -0.006, 0.006, 0.0068][j]!;
      return { p: at(t, a, j === 0 || j === 3 ? 0.0072 : 0.0106), skin };
    },
  });
  const seat = { at: at(strap(1.35), 1.35, 0.0124), u: new Vector3(1, 0, 0), w: new Vector3(0, 0, -1), skin };
  buckle(b, seat, 0.017, 0.019);
  // Its upper edge is bound in gold.
  thread(b, at, Array.from({ length: 13 }, (_, k) => {
    const a = (k * Math.PI * 2) / 12;
    return [WRIST - CUFF + 0.0025 + 0.002 * Math.sin(a * 2), a] as const;
  }), 0.0032, () => skin, C.gold, 0.0062);
}

export function hands(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) {
    b.line = 0.7;
    cuff(b, side);
    b.line = 0.6;
    palm(b, rig.restPos[handOf(side)]!, side);
    b.line = 0.5;
    for (let f = 0; f < 5; f++) finger(b, rig, side, f);
    b.line = 1;
  }
}
