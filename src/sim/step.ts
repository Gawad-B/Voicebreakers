/** Sidestep and roll: how they start and where they carry the fighter. */
import type { PlayerIndex } from '../core/types';
import { enter, rollOf } from './actions';
import { ROLL_LENGTH, SIDESTEP_LENGTH, SIDESTEP_MOST, SIDESTEP_TICKS } from './constants';
import { yawTo } from './physics';
import { other, type SimFighter, type SimMatch } from './state';

/** The sum of the sidestep's ticks counted down, so that its shrinking steps add up to the whole length. */
const SHARES = (SIDESTEP_TICKS * (SIDESTEP_TICKS + 1)) / 2;

/** Turns the direction pressed while guarding into a sidestep or a roll. False when a roll cannot be paid for. */
export function startStep(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  const yaw = yawTo(f, s.fighters[other(i)]);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const ahead = f.stepX * sin + f.stepZ * cos;
  // Within 45 degrees of the line to the opponent.
  const rolls = Math.abs(ahead) >= Math.SQRT1_2 - 1e-9;
  const { cost } = rollOf(f);
  if (rolls && cost > 0 && (f.guardBroken || f.guardStamina < cost)) return false;
  enter(f, rolls ? 'roll' : 'sidestep');
  f.stepSide = (rolls ? ahead : f.stepX * cos - f.stepZ * sin) > 0 ? 1 : -1;
  f.facing = yaw;
  f.vx = f.vz = 0;
  f.pushTicks = 0;
  f.swept = 0;
  if (rolls) {
    f.rollX = sin * f.stepSide;
    f.rollZ = cos * f.stepSide;
    f.guardStamina -= cost;
    if (cost > 0) f.blockAt = s.clock;
    s.events.push({ type: 'roll', who: i, side: f.stepSide });
  } else {
    s.events.push({ type: 'sidestep', who: i, side: f.stepSide });
  }
  return true;
}

/** One tick of a sidestep along the circle round a foe who stands at `x`, `z`. */
function circle(f: SimFighter, x: number, z: number): void {
  const r = Math.hypot(f.x - x, f.z - z);
  if (r < 1e-6) return;
  const length = (SIDESTEP_LENGTH * (SIDESTEP_TICKS - f.actionTick)) / SHARES;
  const turn = Math.min(length / r, SIDESTEP_MOST - f.swept);
  f.swept += turn;
  const angle = Math.atan2(f.x - x, f.z - z) - f.stepSide * turn;
  f.x = x + Math.sin(angle) * r;
  f.z = z + Math.cos(angle) * r;
  f.facing = Math.atan2(x - f.x, z - f.z);
}

function carry(f: SimFighter, x: number, z: number): void {
  if (f.action === 'sidestep' && f.actionTick < SIDESTEP_TICKS) {
    circle(f, x, z);
  } else if (f.action === 'roll') {
    const { ticks } = rollOf(f);
    if (f.actionTick >= ticks) return;
    f.x += (f.rollX * ROLL_LENGTH) / ticks;
    f.z += (f.rollZ * ROLL_LENGTH) / ticks;
  }
}

/** Moves both from where both stood before either moved, so the seat makes no difference. */
export function stepMoves(s: SimMatch): void {
  const [a, b] = s.fighters;
  const x = a.x;
  const z = a.z;
  carry(a, b.x, b.z);
  carry(b, x, z);
}
