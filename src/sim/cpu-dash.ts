/** Where the computer dashes when it wants to get away: never into the wall. */
import type { FighterState, InputFrame } from '../core/types';
import { angleDelta } from '../core/math';
import type { CpuBrain } from './cpu-brain';
import { ARENA_RADIUS, DASH_SPEED, DASH_TICKS, DT, FIGHTER_RADIUS } from './constants';

const LENGTH = DASH_SPEED * DASH_TICKS * DT;
/** A dash straight along the wall ends this far outside it, and slides along. */
const FARTHEST = ARENA_RADIUS - FIGHTER_RADIUS + 0.35;
const TURN = Math.PI / 12;

/** Whether a dash this way has room. */
export function hasRoom(me: FighterState, yaw: number): boolean {
  return Math.hypot(me.x + Math.sin(yaw) * LENGTH, me.z + Math.cos(yaw) * LENGTH) <= FARTHEST;
}

/** Dashes this way, or as near to it as the wall allows. */
export function dashClear(brain: CpuBrain, me: FighterState, x: number, z: number, out: InputFrame): void {
  let yaw = Math.atan2(x, z);
  const inward = angleDelta(yaw, Math.atan2(-me.x, -me.z));
  // With the wall straight ahead both sides are as good.
  const side = Math.abs(Math.abs(inward) - Math.PI) < 1e-6 ? brain.strafe : Math.sign(inward);
  for (let k = 0; k < 12 && !hasRoom(me, yaw); k++) yaw += TURN * side;
  out.dash = true;
  out.moveX = Math.sin(yaw);
  out.moveZ = Math.cos(yaw);
}
