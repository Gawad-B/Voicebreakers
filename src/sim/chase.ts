/** Going up after a launched opponent. */
import type { PlayerIndex } from '../core/types';
import { enter, isAirborne, isTouchable } from './actions';
import { CHASE_GAP, CHASE_TICKS, DT, GRAVITY } from './constants';
import { yawTo } from './physics';
import { other, type SimFighter, type SimMatch } from './state';

const TIME = CHASE_TICKS * DT;
/** What gravity takes over the chase, stepped tick by tick as `integrate` does. */
const DROP = (GRAVITY * DT * DT * CHASE_TICKS * (CHASE_TICKS + 1)) / 2;
const LOWEST = 0.3;

export function canChase(a: SimFighter, d: SimFighter): boolean {
  return a.hitLanded && isAirborne(d) && isTouchable(d);
}

export function startChase(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  const stuck = foe.action === 'splat';
  const height = stuck ? foe.y : Math.max(LOWEST, foe.y + foe.vy * TIME - DROP);
  const fx = foe.x + foe.vx * TIME;
  const fz = foe.z + foe.vz * TIME;
  const away = Math.hypot(f.x - fx, f.z - fz) || 1;
  f.facing = yawTo(f, foe);
  enter(f, 'jump');
  f.airUsed = false;
  f.chaseQueued = false;
  f.hopLeft = 0;
  f.chaseLeft = CHASE_TICKS;
  f.vx = (fx + ((f.x - fx) / away) * CHASE_GAP - f.x) / TIME;
  f.vz = (fz + ((f.z - fz) / away) * CHASE_GAP - f.z) / TIME;
  f.vy = (height - f.y + DROP) / TIME;
  s.events.push({ type: 'chase', who: i });
}

/** Run after the bodies have moved: once level with the opponent, the chaser moves as they move. */
export function settleChase(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.chaseLeft === 0 || --f.chaseLeft > 0) return;
  const foe = s.fighters[other(i)];
  if (!isAirborne(foe)) return;
  f.vx = foe.vx;
  f.vy = foe.vy;
  f.vz = foe.vz;
}
