/** Whom the computer takes for the foe, where a cardboard double of them stands. */
import type { InputFrame } from '../core/types';
import { nextRandom } from '../core/math';
import type { CpuBrain } from './cpu-brain';
import { profileOf } from './cpu-profile';
import type { Target } from './recipe';
import type { SimFighter } from './state';

const DOUBLE: Target = { x: 0, y: 0, z: 0, vy: 0 };

/**
 * Decides once for each double whether it believes in it, and sees through the one it has struck. To be called on every tick,
 * also while the fight stands still, or it would take the one still there for another.
 */
export function watchDouble(brain: CpuBrain, me: SimFighter, foe: SimFighter): void {
  const left = foe.doubleTicks;
  // Its time only ever runs down, so with more of it left this is another one.
  if (left > brain.doubleLeft) brain.decoy = nextRandom(brain) < profileOf(brain.difficulty, me.id).fooled;
  // The sim says so until the next attack begins, and by then another one may stand there: only the blow itself counts.
  if (left === 0 || (me.metDouble && !brain.metDouble)) brain.decoy = false;
  brain.doubleLeft = left;
  brain.metDouble = me.metDouble;
}

/** What it walks to, keeps its distance from and strikes at. The same object every time when that is the double. */
export function targetOf(brain: CpuBrain, foe: SimFighter): Target {
  if (!brain.decoy) return foe;
  DOUBLE.x = foe.doubleX;
  DOUBLE.z = foe.doubleZ;
  return DOUBLE;
}

/** With two of them standing there a swing goes where the stick points, so it points at the one that is meant. */
export function pointAt(brain: CpuBrain, me: SimFighter, foe: SimFighter, out: InputFrame): void {
  if (foe.doubleTicks === 0 || out.dash || out.jump || out.guard) return;
  if (!brain.striking && me.action !== 'attack' && !out.attack && !out.heavy && !out.special && !out.ult) return;
  const at = targetOf(brain, foe);
  const dist = Math.hypot(at.x - me.x, at.z - me.z) || 1;
  out.moveX = (at.x - me.x) / dist;
  out.moveZ = (at.z - me.z) / dist;
}
