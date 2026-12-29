/** Whom a swing goes for, where the foe has a double standing beside them. */
import type { PlayerIndex } from '../core/types';
import { STICK_DEAD } from './constants';
import { distance } from './physics';
import { other, type SimFighter, type SimMatch } from './state';

interface Spot { x: number; z: number }

const DOUBLE: Spot = { x: 0, z: 0 };

/** How nearly the stick points from `f` to there. */
function along(f: SimFighter, to: Spot, x: number, z: number): number {
  return ((to.x - f.x) * x + (to.z - f.z) * z) / (distance(f, to) || 1);
}

/** The foe or their double: the one the stick points at more nearly, or the nearer one with the stick at rest. */
export function aimOf(s: SimMatch, i: PlayerIndex, x: number, z: number): Readonly<Spot> {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  if (foe.doubleTicks === 0) return foe;
  DOUBLE.x = foe.doubleX;
  DOUBLE.z = foe.doubleZ;
  const double = Math.hypot(x, z) > STICK_DEAD
    ? along(f, DOUBLE, x, z) > along(f, foe, x, z)
    : distance(f, DOUBLE) < distance(f, foe);
  return double ? DOUBLE : foe;
}
