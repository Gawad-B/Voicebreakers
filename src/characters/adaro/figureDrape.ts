/**
 * Keeps the tail of her jacket over her legs: where the wide trousers would come through it, it is lifted onto them. The way it
 * is lifted is that of Tamsin's coat, whose own numbers are cut to her legs.
 */
import { Quaternion, Vector3 } from 'three';
import type { Bone } from 'three';
import { clamp01, lerp } from '../../core/math';
import { B, SIDES, sideSign } from '../bones';
import type { Cover, Link } from '../springs';

/** A leg in its trousers as balls strung from the hip to the ankle, at rest: height, metres aside, forward, radius with the air round it. */
const LEG: readonly (readonly [bone: 'thigh' | 'shin' | 'foot', y: number, x: number, z: number, radius: number])[] = [
  ['thigh', 0.87, 0.07, -0.02, 0.092], ['thigh', 0.8, 0.084, -0.012, 0.1], ['thigh', 0.73, 0.094, -0.008, 0.104], ['thigh', 0.66, 0.106, -0.008, 0.108], ['thigh', 0.59, 0.118, -0.01, 0.112],
  ['thigh', 0.53, 0.116, -0.01, 0.106], ['shin', 0.47, 0.104, -0.008, 0.086], ['shin', 0.4, 0.089, -0.012, 0.06], ['shin', 0.33, 0.09, -0.018, 0.058], ['shin', 0.26, 0.092, -0.013, 0.052],
  ['shin', 0.18, 0.093, -0.006, 0.044], ['foot', 0.09, 0.095, -0.012, 0.046],
];
/** Metres past an edge of the cloth over which a leg stops to count, so that nothing jumps. */
const FADE = 0.07;
/** How far the cloth reaches past its chains, metres. */
const REACH = 0.03;
/** Air between the cloth and what it lies on. */
const AIR = 0.01;
/** A second look finds what the first turn has brought under the cloth. */
const LOOKS = 2;
/** Metres of doubt within which a ball is still looked at. */
const SPARE = 0.1;
/** Never more than this in all of them, radians. */
const MOST = 1.75;
/** A ball nearer to the head of a link than this share of its radius would ask for a turn that is all but square. */
const CLOSE = 0.85;
/**
 * The share of what is missing by which a lift grows and falls off in a step, and the most it changes, radians. It may be late
 * by a step where a leg shoots up, but it never twitches: which ball is the nearest can change from one step to the next.
 */
const RISE = 0.6;
const FALL = 0.07;
const FASTEST = 0.2;
/** Radians a leg may turn in a step before the lift hurries with it: thrown into a new pose, she takes the cloth along at once. */
const STEADY = 0.4;

/** Metres the cloth stands out before the flat between its chains, at least. */
const bow = (share: number): number => (share < 0 ? share * 0.3 : share > 1 ? (1 - share) * 0.3 : 0.012 * Math.sin(Math.PI * share)) - 0.008;

/** `seen`: where the hips saw it on the step before. */
interface Ball { bone: Bone; local: Vector3; radius: number; now: Vector3; seen: Vector3; first: boolean }

const down = new Vector3();
const wide = new Vector3();
const from = new Vector3();
const out = new Vector3();
const middle = new Vector3();
const aside = new Vector3();
/** How far the two links have to turn, and out of the cloth where they do. */
const turn = { one: 0, other: 0, outOne: new Vector3(), outOther: new Vector3() };

/**
 * Notes how far the links turn so that the cloth lies over a ball: `along` them, `off` them on the outer side, at a `share` of
 * the way from the one to the other, `width` metres apart.
 */
function rest(along: number, off: number, share: number, radius: number, width: number): void {
  const past = Math.max(-share, share - 1) * width - REACH;
  // What lies above a link is for the link before it.
  if (past >= FADE || along <= -FADE) return;
  const free = radius + AIR - bow(share);
  const away = Math.hypot(along, off);
  if (off <= -free) return;
  const angle = Math.atan2(off, along) + Math.asin(Math.max(-1, Math.min(CLOSE, free / away)));
  if (angle <= 0) return;
  // Right at their heads there is no turning clear of it.
  const hold = clamp01((away / Math.max(free, 0.02)) * 1.5 - 0.5) * Math.min(1, 1 - past / FADE) * Math.min(1, 1 + along / FADE);
  // Both lift the cloth between them, the nearer one more, so that together they lift it just enough.
  const near = clamp01(share);
  const lift = (angle * hold) / ((1 - near) ** 2 + near ** 2);
  if (lift * (1 - near) > turn.one) {
    turn.one = lift * (1 - near);
    turn.outOne.copy(out);
  }
  if (lift * near > turn.other) {
    turn.other = lift * near;
    turn.outOther.copy(out);
  }
}

/** Turns a link that way. */
function turned({ way }: Link, toward: Vector3, by: number): void {
  if (by <= 0) return;
  toward.addScaledVector(way, -toward.dot(way)).normalize();
  way.multiplyScalar(Math.cos(by)).addScaledVector(toward, Math.sin(by)).normalize();
}

/** The lift of a link: the way it swings without one, and the turn it has now, about an axis as long as its angle, as the hips see it. */
interface Lift { free: Vector3; turn: Vector3 }
const need = new Vector3();
/** Brings a link from its free way as far toward the one just found, clear of the legs, as the lift has come, `haste` radians more than at rest. */
function eased({ way }: Link, { free, turn: now }: Lift, hips: Quaternion, back: Quaternion, haste: number): void {
  need.crossVectors(free, way);
  const sine = need.length();
  need.multiplyScalar(sine > 1e-6 ? Math.atan2(sine, free.dot(way)) / sine : 0).applyQuaternion(back);
  const share = need.lengthSq() > now.lengthSq() ? Math.min(1, RISE + haste) : FALL;
  now.add(need.sub(now).multiplyScalar(share).clampLength(0, FASTEST + haste));
  const angle = now.length();
  way.copy(free);
  if (angle > 1e-6) way.applyAxisAngle(need.copy(now).multiplyScalar(1 / angle).applyQuaternion(hips), angle);
}

const swing = new Quaternion();
const mine = new Vector3();
/** The roll that brings the way across the cloth, as the link carries it (`level`, at rest), to where the other link is (`wide`). */
function rollOf({ hung, rest: own, still, way }: Link, level: Vector3): number {
  mine.copy(level).applyQuaternion(swing.copy(hung).multiply(own)).applyQuaternion(swing.setFromUnitVectors(still, way));
  mine.addScaledVector(way, -mine.dot(way));
  from.copy(wide).addScaledVector(way, -wide.dot(way));
  // Nothing to go by where the cloth lies along the link.
  const sure = clamp01(mine.length() * 4 - 0.5) * clamp01((from.length() / wide.length()) * 4 - 0.5);
  return sure * Math.atan2(down.crossVectors(mine, from).dot(way), mine.dot(from));
}

/**
 * `beside`: the first bone of the chain near the middle of her back. `across`: the way there from the chain at the side, at
 * rest, for each pair of links from the hem down.
 */
export function drape(beside: number, across: readonly Vector3[]): Cover {
  const balls: Ball[] = [];
  const [headTo, tipTo] = [new Vector3(), new Vector3()];
  const levels = across.map((v) => v.clone().normalize());
  const lifts = across.map((): { one: Lift; other: Lift } => ({ one: { free: new Vector3(), turn: new Vector3() }, other: { free: new Vector3(), turn: new Vector3() } }));
  const [hips, back] = [new Quaternion(), new Quaternion()];
  let pelvis: Bone;
  let next = 0;
  let haste = 0;
  const look = (one: Link, other: Link): void => {
    turn.one = 0;
    turn.other = 0;
    headTo.copy(other.head).sub(one.head);
    tipTo.copy(headTo).addScaledVector(other.way, other.length).addScaledVector(one.way, -one.length);
    let along0 = 0;
    let off0 = 0;
    let share0 = 0;
    let radius0 = 0;
    let inside0 = false;
    // Balls out of reach are passed over, with more room than there is from one to the next.
    const far = (Math.max(one.length, other.length) + SPARE) ** 2;
    const broad = Math.max(headTo.length(), tipTo.length()) / 2 + REACH + FADE + SPARE;
    middle.copy(one.head).addScaledVector(headTo, 0.5);
    aside.copy(headTo).add(tipTo).normalize();
    let alone = true;
    for (const { now, radius, first } of balls) {
      from.copy(now).sub(middle);
      const c = from.dot(aside);
      if (Math.abs(c) > broad || from.lengthSq() - c * c > far) {
        alone = true;
        continue;
      }
      // Its place on the cloth, which is wound between the two links: the share of the way across and of the way down.
      let share = 0.5;
      let part = 0.5;
      for (let i = 0; i < 2; i++) {
        from.copy(one.head).addScaledVector(headTo, share);
        down.copy(one.way).multiplyScalar(one.length).addScaledVector(tipTo, share).addScaledVector(headTo, -share);
        part = clamp01(down.dot(from.sub(now).negate()) / down.lengthSq());
        wide.copy(headTo).multiplyScalar(1 - part).addScaledVector(tipTo, part);
        from.copy(now).sub(one.head).addScaledVector(one.way, -one.length * part);
        share = Math.max(-3, Math.min(4, from.dot(wide) / wide.lengthSq()));
      }
      out.crossVectors(down, wide).normalize();
      const length = down.length();
      from.copy(now).sub(one.head).addScaledVector(headTo, -share);
      const along = from.dot(down) / length;
      const off = from.dot(out);
      const inside = Math.hypot(along, off) <= length;
      if (inside) rest(along, off, share, radius, wide.length());
      // Where a leg runs out past the end of the links, the cloth rests on it just there.
      if (!first && !alone && inside !== inside0) {
        const da = along - along0;
        const dn = off - off0;
        const a = da * da + dn * dn;
        const b = along0 * da + off0 * dn;
        const c = along0 * along0 + off0 * off0 - length * length;
        const t = clamp01((-b + Math.sqrt(Math.max(0, b * b - a * c)) * (inside0 ? 1 : -1)) / a);
        rest(along0 + da * t, off0 + dn * t, lerp(share0, share, t), lerp(radius0, radius, t), wide.length());
      }
      along0 = along;
      off0 = off;
      share0 = share;
      radius0 = radius;
      inside0 = inside;
      alone = false;
    }
  };
  return {
    beside,
    attach(bones) {
      pelvis = bones[B.hips]!;
      for (const side of SIDES) {
        LEG.forEach(([part, y, x, z, radius], k) => {
          const bone = bones[B[`${part}${side}`]]!;
          const at = new Vector3(sideSign(side) * x, y, z);
          balls.push({ bone, local: bone.worldToLocal(at), radius, now: new Vector3(), seen: new Vector3(), first: k === 0 });
        });
      }
    },
    follow() {
      next = 0;
      back.copy(pelvis.getWorldQuaternion(hips)).invert();
      middle.setFromMatrixPosition(pelvis.matrixWorld);
      let most = 0;
      let last: Bone | null = null;
      for (const { bone, local, now, seen } of balls) {
        // From the thigh down each hangs from the one before it, and the thigh from the hips.
        if (bone !== last) bone.updateWorldMatrix(false, false);
        last = bone;
        now.copy(local).applyMatrix4(bone.matrixWorld);
        from.copy(now).sub(middle).applyQuaternion(back);
        most = Math.max(most, from.distanceTo(seen) / Math.max(0.3, from.length()));
        seen.copy(from);
      }
      haste = Math.max(0, most - STEADY);
    },
    lift(one, other) {
      const held = lifts[next]!;
      held.one.free.copy(one.way);
      held.other.free.copy(other.way);
      let oneLeft = MOST;
      let otherLeft = MOST;
      for (let i = 0; i < LOOKS; i++) {
        look(one, other);
        const byOne = Math.min(turn.one, oneLeft);
        const byOther = Math.min(turn.other, otherLeft);
        if (byOne <= 0 && byOther <= 0) break;
        turned(one, turn.outOne, byOne);
        turned(other, turn.outOther, byOther);
        oneLeft -= byOne;
        otherLeft -= byOther;
      }
      eased(one, held.one, hips, back, haste);
      eased(other, held.other, hips, back, haste);
      const level = levels[next++]!;
      wide.copy(other.head).sub(one.head).multiplyScalar(2).addScaledVector(other.way, other.length).addScaledVector(one.way, -one.length);
      one.roll = rollOf(one, level);
      other.roll = rollOf(other, level);
    },
  };
}
