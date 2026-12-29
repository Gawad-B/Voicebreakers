/** Getting out of a combo: the fighter vanishes and stands behind the attacker. */
import type { PlayerIndex } from '../core/types';
import { enter, isReeling, isTouchable } from './actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, SLIP_BEHIND, SLIP_SAFE_TICKS, TOUCH_DISTANCE } from './constants';
import { yawTo } from './physics';
import { other, type SimFighter, type SimMatch } from './state';

const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;

/** Behind the attacker as seen from the victim, or beside them on the side with room when the wall is there. */
function reappear(f: SimFighter, a: SimFighter): void {
  const d = Math.hypot(a.x - f.x, a.z - f.z) || 1;
  const ux = (a.x - f.x) / d;
  const uz = (a.z - f.z) / d;
  let x = a.x + ux * SLIP_BEHIND;
  let z = a.z + uz * SLIP_BEHIND;
  if (Math.hypot(x, z) > LIMIT) {
    const side = a.x * -uz + a.z * ux > 0 ? -1 : 1;
    x = a.x - uz * side * SLIP_BEHIND;
    z = a.z + ux * side * SLIP_BEHIND;
    const r = Math.hypot(x, z);
    if (r > LIMIT) {
      x *= LIMIT / r;
      z *= LIMIT / r;
    }
    if (Math.hypot(x - a.x, z - a.z) < TOUCH_DISTANCE) {
      const out = Math.hypot(a.x, a.z) || 1;
      x = a.x - (a.x / out) * SLIP_BEHIND;
      z = a.z - (a.z / out) * SLIP_BEHIND;
    }
  }
  f.x = x;
  f.z = z;
}

/** Spends a slip on a press of its button made since the blow that is holding the fighter. */
export function trySlip(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (!f.slipAsked) return;
  f.slipAsked = false;
  // On the tick a stun ends there is nothing left to get out of.
  const ending = f.action === 'hit' && f.actionTick + 1 >= f.stun;
  if (s.phase !== 'fight' || ending || !isReeling(f) || !isTouchable(f) || f.slips < 1) return;
  s.events.push({ type: 'slip', who: i, x: f.x, y: f.y, z: f.z });
  const a = s.fighters[other(i)];
  reappear(f, a);
  enter(f, 'slip');
  f.y = 0;
  f.vx = f.vy = f.vz = 0;
  f.pushTicks = 0;
  f.facing = yawTo(f, a);
  f.slips--;
  f.hitsTaken = 0;
  f.bouncing = false;
  // One more, for the tick this is.
  f.invulnerable = f.wakeSafe = SLIP_SAFE_TICKS + 1;
}
