/** The small movements of standing, for a fighter's `Idle.alive`. Feet never slide or leave the floor, and nothing is allocated. */
import { clamp, smoothstep } from '../core/math';
import { LAYOUT } from './poseParams';

const TURN = Math.PI * 2;
/** How far behind the chest the hands come, in breaths. */
const HANDS_LATE = 0.1;
/** Radians the trunk leans back over the hips for each metre they drift. */
const COUNTER = 1.2;
/** The share of its drift by which the hips sit lower, so that neither leg runs out of length. */
const GIVE = 0.3;

const [HIP, SPINE, HAND_L, HAND_R, FOOT_L, FOOT_R] = [LAYOUT.hip[0], LAYOUT.spine[0], LAYOUT.handL[0], LAYOUT.handR[0], LAYOUT.footL[0], LAYOUT.footR[0]];

/** Ticks in which a part that swings by itself goes over from what the last action did with it. */
const OVER = 8;

/** 0 with the breath out, 1 with it in. */
const filled = (breaths: number): number => 0.5 - 0.5 * Math.cos(breaths * TURN);

/**
 * `rate` breaths a second, the shoulders rising by `depth` metres between out and in: the chest opens and the hands go
 * with it, a little later. The pose is the full breath, so the legs never have to stretch beyond it.
 */
export function breathe(p: Float32Array, seconds: number, rate: number, depth: number): void {
  const chest = filled(seconds * rate);
  const hands = filled(seconds * rate - HANDS_LATE);
  p[HIP + 1]! -= (1 - chest) * depth;
  p[SPINE]! -= chest * depth;
  p[HAND_L + 1]! -= (1 - hands) * depth;
  p[HAND_R + 1]! -= (1 - hands) * depth;
}

/**
 * The hips drift from one foot toward the other and back, `rate` times a second and `metres` to each side, over feet
 * that stay where they are. The trunk leans against it.
 */
export function shiftWeight(p: Float32Array, seconds: number, rate: number, metres: number): void {
  // Sideways is the line from the right foot to the left, whichever way the stance is turned.
  let x = p[FOOT_L]! - p[FOOT_R]!;
  let z = p[FOOT_L + 2]! - p[FOOT_R + 2]!;
  const length = Math.hypot(x, z) || 1;
  x /= length;
  z /= length;
  const drift = Math.sin(seconds * rate * TURN) * metres;
  p[HIP]! += x * drift;
  p[HIP + 1]! -= metres * GIVE;
  p[HIP + 2]! += z * drift;
  // The lean is written in the hips' own frame.
  const yaw = p[LAYOUT.hipRot[0] + 1]!;
  p[SPINE]! -= (x * Math.sin(yaw) + z * Math.cos(yaw)) * drift * COUNTER;
  p[SPINE + 2]! += (x * Math.cos(yaw) - z * Math.sin(yaw)) * drift * COUNTER;
}

/**
 * A slow wave within -1..1 out of two sines that never quite repeats: `rate` waves a second of the first, and `phase`
 * radians to set one user of it apart from another.
 */
export function sway(seconds: number, rate: number, phase: number): number {
  const turn = seconds * rate * TURN;
  // The golden ratio, which no number of whole waves comes back to.
  return (Math.sin(turn + phase) + Math.sin(turn * 1.618034 + phase * 2.3)) / 2;
}

/** A value that a part of the body follows by itself, for a `Gear`. Where the action begins anew it goes over, and does not jump. */
export class Eased {
  private shown = Number.NaN;
  private gap = 0;
  private left = 0;
  private action = '';
  private tick = 0;
  private seconds = 0;

  /** `goal` is where it belongs at this tick of this action, and `seconds` a clock that never goes back. */
  toward(goal: number, action: string, tick: number, seconds: number): number {
    if (action !== this.action || tick < this.tick) {
      // The first time there is nothing it could come from.
      this.gap = Number.isNaN(this.shown) ? 0 : this.shown - goal;
      this.left = 1;
    } else {
      this.left -= clamp((seconds - this.seconds) * 60, 0, this.left * OVER) / OVER;
    }
    this.action = action;
    this.tick = tick;
    this.seconds = seconds;
    this.shown = goal + this.gap * smoothstep(this.left);
    return this.shown;
  }
}
