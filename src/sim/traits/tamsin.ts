/** Tamsin's own: the pendulum she throws, out 9 m and back to her hand, and the rewind of a perfect guard. */
import type { MoveSlot, PlayerIndex, ShotKind } from '../../core/types';
import { moveDef } from '../actions';
import { DT, LOSS_TICKS } from '../constants';
import { circleTouches, HAND_HEIGHT, landShot, sendShot } from '../projectiles';
import { NEVER, other, type SimMatch, type SimProjectile } from '../state';
import type { Flight } from './trait';

export const PENDULUM_RANGE = 9;
export const PENDULUM_SPEED = 18;
export const PENDULUM_RETURN_DAMAGE = 26;
export const PENDULUM_RADIUS = 0.5;
export const REWIND_MAX = 90;

const STEP = PENDULUM_SPEED * DT;
const OUT_TICKS = Math.round(PENDULUM_RANGE / STEP);
const CATCH_DISTANCE = 0.6;
const MAX_TICKS = 240;
const FLIGHT: Flight = { speed: PENDULUM_SPEED, radius: PENDULUM_RADIUS };

export const shot: ShotKind = 'pendulum';

export function flight(slot: MoveSlot): Flight | null {
  return slot === 'special' ? FLIGHT : null;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  sendShot(s, i, shot, PENDULUM_SPEED, PENDULUM_RADIUS);
  return true;
}

export function fly(s: SimMatch, p: SimProjectile): boolean {
  const owner = s.fighters[p.owner];
  if (p.returning) {
    const dx = owner.x - p.x;
    const dz = owner.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d <= CATCH_DISTANCE || p.tick > MAX_TICKS) return false;
    p.dirX = dx / d;
    p.dirZ = dz / d;
    p.y += (owner.y + HAND_HEIGHT - p.y) * 0.2;
  }
  p.x += p.dirX * STEP;
  p.z += p.dirZ * STEP;

  const used = p.returning ? p.hitBack : p.hitOut;
  const def = moveDef(owner, 'special');
  if (!used && circleTouches(s, other(p.owner), p.x, p.y, p.z, PENDULUM_RADIUS, def)) {
    if (p.returning) p.hitBack = true;
    else p.hitOut = true;
    landShot(s, p.owner, 'special', def, p.returning ? PENDULUM_RETURN_DAMAGE : def.damage, p.x - p.dirX, p.z - p.dirZ);
  }
  if (p.tick >= OUT_TICKS) p.returning = true;
  return true;
}

/** Gives back recently lost health and returns how much. The same loss cannot be rewound twice. */
export function parried(s: SimMatch, who: PlayerIndex): number {
  const f = s.fighters[who];
  let sum = 0;
  for (let k = 0; k < LOSS_TICKS; k++) {
    if (s.clock - f.lossClock[k]! < LOSS_TICKS) sum += f.lossAmount[k]!;
  }
  // A record carried over from a partner is a share, not whole points.
  const healed = Math.min(Math.round(sum), REWIND_MAX, f.maxHp - f.hp);
  f.hp += healed;
  f.lossClock.fill(NEVER);
  return healed;
}
