import { Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { clamp, clamp01, smoothstep } from '../core/math';
import type { FighterId } from '../core/types';
import { B, PARENT } from './bones';
import type { Rig } from './rig';
import { createPose } from './solver';
import type { PoseBuffer, Solver } from './solver';
import type { FighterStyle, Solid } from './style';

/** How far each of these joints keeps from the floor: roughly the body's thickness there. */
const CLEARANCE: readonly (readonly [number, number])[] = [
  [B.hips, 0.13], [B.spine3, 0.14], [B.head, 0.11], [B.handL, 0.05], [B.handR, 0.05], [B.shinL, 0.07], [B.shinR, 0.07],
];

/** How far the end of what a hand holds keeps from the floor: half the width of a blade. */
const TIP_CLEARANCE = 0.1;

/** Farther round than this, what a hand holds may come either way, and takes the one outside or above the body. */
const WIDE = 2.4;

/** What `shoeTip` finds on the body of each, for a skeleton that has no body on it. */
export const SHOE_TIP: Readonly<Record<FighterId, number>> = {
  tamsin: 0.077, juno: 0.096, ibo: 0.088, quill: 0.068, marlo: 0.092, nell: 0.071, sable: 0.099, odalys: 0.067, tavi: 0.045,
};

/** Metres a foot is lifted on its way when it goes farther than `STEP_FROM`, at leisure and in haste. */
export const STEP_LIFT = 0.03;
export const STEP_FROM = 0.01;
const QUICK_LIFT = 0.04;
/** Metres a foot comes back in a tick at an even pace, and the ticks that takes at least and at most. */
const STEP_PACE = 0.015;
const [STEP_TICKS, STEP_LONGEST] = [3, 8];

export const FEET = [['L', B.footL, B.toeL], ['R', B.footR, B.toeR]] as const;

const UP = new Vector3(0, 1, 0);
const STRAIGHT = new Quaternion();
const turn = new Quaternion();
const wanted = new Quaternion();
const point = new Vector3();
const goals = [new Vector3(), new Vector3()] as const;
const axis = new Vector3();

/** The heel is up by this much, radians, when a shoe is measured. */
const TIPTOE = 0.6;

/** How far ahead of the joint of the left toes, `toe` in the body as it was built, its shoe touches the floor on tiptoe. */
export function shoeTip(body: BufferGeometry, toe: Vector3): number {
  const at = body.getAttribute('position');
  const bones = body.getAttribute('skinIndex');
  const share = body.getAttribute('skinWeight');
  let low = Infinity;
  let ahead = 0;
  for (let i = 0; i < at.count; i++) {
    if ((share.getY(i) > 0.5 ? bones.getY(i) : bones.getX(i)) !== B.toeL) continue;
    const height = (at.getY(i) - toe.y) * Math.cos(TIPTOE) - (at.getZ(i) - toe.z) * Math.sin(TIPTOE);
    if (height < low) {
      low = height;
      ahead = at.getZ(i) - toe.z;
    }
  }
  return ahead;
}

/** How high the tip of the shoe on this joint of the toes is, which is `ahead` of it. `fk` must be current. */
function tipHeight(solver: Solver, rig: Rig, toe: number, ahead: number): number {
  turn.copy(rig.restQuat[toe]).invert().premultiply(solver.world[toe]);
  return solver.pos[toe].y + point.set(0, -rig.restPos[toe].y, ahead).applyQuaternion(turn).y;
}

/**
 * Keeps a posed body on the floor, `height` below y = 0 of its own space. Nothing may sink through it; `rest` is the
 * share of a gap between the body's lowest point and its own y = 0 that is closed. With `feet` a foot hovering after a
 * blend is put down until its heel or the tip of its shoe is there; `Footing.step` lifts out one whose tip is in the floor.
 */
export function keepOnFloor(
  solver: Solver, rig: Rig, pose: PoseBuffer, height: number, rest: number, feet: boolean, solids: readonly Solid[], id: FighterId,
  ahead = SHOE_TIP[id],
): void {
  const ankle = rig.restPos[B.footL].y;
  const toe = rig.restPos[B.toeL].y;
  solver.fk(pose);
  let low = Math.min(
    solver.pos[B.footL].y - ankle, solver.pos[B.footR].y - ankle,
    solver.pos[B.toeL].y - toe, solver.pos[B.toeR].y - toe,
  );
  for (let i = 0; i < CLEARANCE.length; i++) low = Math.min(low, solver.pos[CLEARANCE[i][0]].y - CLEARANCE[i][1]);
  for (let i = 0; i < solids.length; i++) {
    const [bone, x, y, z, radius] = solids[i];
    turn.copy(rig.restQuat[bone]).invert().premultiply(solver.world[bone]);
    point.set(x, y, z).sub(rig.restPos[bone]).applyQuaternion(turn).add(solver.pos[bone]);
    low = Math.min(low, point.y - radius);
  }
  if (low < -height) pose.hips.y -= low + height;
  else if (low > 0.003) pose.hips.y -= low * rest;
  if (!feet) return;
  solver.fk(pose);
  for (let i = 0; i < 2; i++) {
    const { y } = solver.pos[FEET[i]![1]];
    const heel = y - ankle;
    const down = Math.min(heel, tipHeight(solver, rig, FEET[i]![2], ahead));
    if (down > 0.003 && heel < 0.07) solver.plantFoot(pose, FEET[i]![0], y - down);
  }
}

/**
 * Feet on their way out of a standing pose. All that follows starts out from the stance, so a foot that stood elsewhere
 * goes back there by a quick step of its own, lifted, and is not dragged as fast as the pose is blended.
 */
export class Footing {
  private readonly stands: boolean;
  /** The ankles and the turns of the feet in the stance. */
  private readonly home = [new Vector3(), new Vector3()] as const;
  private readonly level = [new Quaternion(), new Quaternion()] as const;
  /** Where each foot would have been, had it stood in the stance; and how far from there it was, how turned and how high. */
  private readonly start = [new Vector3(), new Vector3()] as const;
  private readonly off = [new Vector3(), new Vector3()] as const;
  private readonly turned = [new Quaternion(), new Quaternion()] as const;
  private readonly height = [0, 0];
  /** Ticks each step takes, the share of it that is left, and how high the foot is by now. */
  private readonly span = [1, 1];
  private readonly left = [0, 0];
  private readonly up = [0, 0];
  private age = 0;

  constructor(private readonly solver: Solver, style: FighterStyle, private readonly rig: Rig, id: FighterId, private readonly ahead = SHOE_TIP[id]) {
    this.stands = style.idle !== undefined;
    if (!this.stands) return;
    const pose = createPose();
    solver.solve(style.stance, pose);
    solver.fk(pose);
    for (let i = 0; i < 2; i++) {
      this.home[i]!.copy(solver.pos[FEET[i]![1]]);
      this.level[i]!.copy(solver.world[FEET[i]![1]]).invert();
    }
  }

  /**
   * Another pose begins, blended in over `ticks` from `from`, the last one drawn; `stood` says whether that was a standing
   * one, and `within` how many ticks there are: a blow finds both feet in place. What a foot is up by is taken out of
   * `from`, and given back in `step`.
   */
  leave(from: PoseBuffer, stood: boolean, ticks: number, within: number): void {
    if (!(stood && this.stands) && !this.going) return;
    const { solver } = this;
    solver.fk(from);
    for (let i = 0; i < 2; i++) {
      const foot = FEET[i]![1];
      const off = this.off[i]!;
      if (stood) {
        off.copy(solver.pos[foot]).sub(this.home[i]!);
        this.turned[i]!.copy(solver.world[foot]).multiply(this.level[i]!);
        this.up[i] = off.y;
        off.y = 0;
      } else {
        off.multiplyScalar(this.left[i]!);
        this.turned[i]!.slerp(STRAIGHT, 1 - this.left[i]!);
      }
      this.start[i]!.copy(solver.pos[foot]).sub(off);
      this.height[i] = this.up[i]!;
      point.copy(solver.pos[foot]).y -= this.height[i]!;
      solver.stepFoot(from, FEET[i]![0], point, turn.copy(solver.world[foot]));
      this.span[i] = Math.max(ticks, Math.min(within, clamp(Math.ceil(off.length() / STEP_PACE), STEP_TICKS, STEP_LONGEST)));
      this.left[i] = 1;
    }
    this.age = 0;
  }

  private get going(): boolean {
    return this.left[0]! > 0 || this.left[1]! > 0;
  }

  /** Nothing of it is wanted any more: the feet are off the floor, or are put somewhere else. */
  drop(): void {
    for (let i = 0; i < 2; i++) this.left[i] = this.up[i] = 0;
  }

  /**
   * Sets each foot on its way, `ticks` on, in `pose`, which is by the share `blended` the new one, `target`. `lifts` is
   * what that has a foot up by itself. After the floor step, which would put down whatever is up. A shoe whose tip is in
   * the floor then is lifted out by the leg alone, so that hips and head do not hop.
   */
  step(pose: PoseBuffer, target: PoseBuffer, blended: number, ticks: number, lifts: readonly number[]): void {
    this.move(pose, target, blended, ticks, lifts);
    const { solver, rig, ahead } = this;
    solver.fk(pose);
    for (let i = 0; i < 2; i++) {
      const [side, foot, toe] = FEET[i]!;
      const tip = tipHeight(solver, rig, toe, ahead);
      if (tip < 0) solver.plantFoot(pose, side, solver.pos[foot].y - tip);
    }
  }

  private move(pose: PoseBuffer, target: PoseBuffer, blended: number, ticks: number, lifts: readonly number[]): void {
    const { solver } = this;
    if (!this.going) {
      if (lifts[0] === 0 && lifts[1] === 0) return;
      solver.fk(pose);
      for (let i = 0; i < 2; i++) {
        const foot = FEET[i]![1];
        point.copy(solver.pos[foot]).y += lifts[i]!;
        if (lifts[i] !== 0) solver.stepFoot(pose, FEET[i]![0], point, turn.copy(solver.world[foot]));
      }
      return;
    }
    this.age += ticks;
    solver.fk(target);
    for (let i = 0; i < 2; i++) goals[i]!.copy(solver.pos[FEET[i]![1]]);
    solver.fk(pose);
    for (let i = 0; i < 2; i++) {
      const foot = FEET[i]![1];
      const off = this.off[i]!;
      const share = clamp01(this.age / this.span[i]!);
      const left = this.left[i] = 1 - smoothstep(share);
      const { y } = solver.pos[foot];
      const step = off.lengthSq() > STEP_FROM * STEP_FROM ? QUICK_LIFT * Math.sin(Math.PI * share) : 0;
      this.up[i] = this.height[i]! * left + step;
      point.copy(this.start[i]!).lerp(goals[i]!, blended).addScaledVector(off, left).y = y + this.up[i]! + lifts[i]!;
      // The blend has turned it that far already.
      turn.copy(STRAIGHT).slerp(this.turned[i]!, blended - 1 + left).multiply(solver.world[foot]);
      solver.stepFoot(pose, FEET[i]![0], point, turn);
    }
  }
}

/** Turns the right hand to `world`. `fk` must be current. */
function setHand(solver: Solver, pose: PoseBuffer, world: Quaternion): void {
  solver.world[B.handR].copy(world);
  turn.copy(solver.world[PARENT[B.handR]]).invert().multiply(world).toArray(pose.q, B.handR * 4);
}

/**
 * Lays what the right hand holds onto the floor, `height` below y = 0, where it would go through: the hand turns up
 * just that far. `tip` is the far end of it in the hand's own space.
 */
export function layTip(solver: Solver, pose: PoseBuffer, tip: Vector3, height: number): void {
  solver.fk(pose);
  const hand = solver.world[B.handR];
  point.copy(tip).applyQuaternion(hand);
  const reach = point.length();
  const least = TIP_CLEARANCE - height - solver.pos[B.handR].y;
  if (point.y >= least || reach < 0.01) return;
  axis.set(-point.z, 0, point.x);
  // Straight down it can turn up any way.
  if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
  turn.setFromAxisAngle(axis.normalize(), Math.asin(Math.min(1, least / reach)) - Math.asin(Math.max(-1, point.y / reach)));
  setHand(solver, pose, wanted.copy(hand).premultiply(turn));
}

/** Remembers how the right hand held its weapon in the last frame, and lets it come from there only so fast. */
export class Carry {
  // The end of the weapon from the fighter's place, and the turn of the hand, in the directions of the world.
  private readonly lastTip = new Vector3();
  private readonly lastHand = new Quaternion();
  private readonly yaw = new Quaternion();

  /** `tip` is the far end of the weapon in the hand's own space. */
  constructor(private readonly solver: Solver, private readonly tip: Vector3) {}

  /** Turns the hand only part of the way where the tip would come farther than `most` in a frame. `facing` is that of the body. */
  hold(pose: PoseBuffer, facing: number, most: number): void {
    const { solver, tip } = this;
    this.yaw.setFromAxisAngle(UP, -facing);
    const lastTip = this.lastTip.applyQuaternion(this.yaw);
    const lastHand = this.lastHand.premultiply(this.yaw);
    solver.fk(pose);
    const place = solver.pos[B.handR];
    wanted.copy(solver.world[B.handR]);
    if (point.copy(tip).applyQuaternion(wanted).add(place).distanceTo(lastTip) <= most) return;
    turn.copy(lastHand).invert().premultiply(wanted);
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    let angle = 2 * Math.acos(Math.min(1, turn.w));
    if (angle < 1e-3) return;
    axis.set(turn.x, turn.y, turn.z).normalize();
    if (angle > WIDE) {
      point.copy(tip).applyQuaternion(lastHand).applyAxisAngle(axis, angle / 2);
      if (point.x > point.y) {
        axis.negate();
        angle = 2 * Math.PI - angle;
      }
    }
    // What the hand itself has moved is spent already.
    const left = Math.max(0, most - point.copy(tip).applyQuaternion(lastHand).add(place).distanceTo(lastTip));
    const free = 2 * Math.asin(Math.min(1, left / (2 * tip.length())));
    setHand(solver, pose, wanted.setFromAxisAngle(axis, Math.min(angle, free)).multiply(lastHand));
  }

  /** Takes note of the pose that is drawn. */
  note(pose: PoseBuffer, facing: number): void {
    const { solver, tip } = this;
    solver.fk(pose);
    this.yaw.setFromAxisAngle(UP, facing);
    this.lastHand.copy(solver.world[B.handR]);
    this.lastTip.copy(tip).applyQuaternion(this.lastHand).add(solver.pos[B.handR]).applyQuaternion(this.yaw);
    this.lastHand.premultiply(this.yaw);
  }
}
