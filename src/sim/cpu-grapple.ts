/** The throw: making one, breaking out of one and getting away before one. */
import type { FighterState, InputFrame, MatchState, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { between, type CpuBrain } from './cpu-brain';
import { dashClear } from './cpu-dash';
import { standing } from './cpu-evade';
import { MOVES, profileOf } from './cpu-profile';
import { GRAB_REACH, WAKE_SAFE_TICKS } from './constants';
import { FIGHTERS } from './fighters';
import { other, type SimFighter } from './state';

/** Someone doing nothing but guard or stand. */
const passive = (f: FighterState): boolean =>
  f.y === 0 && (f.action === 'idle' || f.action === 'land' || f.action === 'guard' || f.action === 'guardHit' || f.action === 'perfectGuard');

const guards = (f: FighterState): boolean => f.action === 'guard' || f.action === 'guardHit' || f.action === 'perfectGuard';

/** How near it gets before it reaches, by as much more as its own arms are longer. */
const reachesFrom = (f: FighterState): number => MOVES.grabFrom + ((FIGHTERS[f.id].grab?.reach ?? GRAB_REACH) - GRAB_REACH);

/** Takes in how its own throws went and what the foe has been doing. */
export function watchGrapple(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number): void {
  const me = s.fighters[self];
  const foe = s.fighters[other(self)];

  if (me.action === 'grab') {
    brain.grabbing = true;
  } else if (brain.grabbing) {
    brain.grabbing = false;
    // Never twice from the same distance.
    const nearer = brain.grabAt - MOVES.grabCloser;
    brain.grabFrom = me.action === 'throwing' || nearer < MOVES.grabNearest ? Infinity : nearer;
  }

  if (me.action === 'throwing' && foe.action === 'launched') brain.leave = WAKE_SAFE_TICKS + 1;
  else if (brain.leave > 0 && foe.action !== 'launched' && foe.action !== 'down' && foe.action !== 'getup') brain.leave--;
  if (brain.leave > 0) brain.striking = false;

  if (brain.grabWait > 0) brain.grabWait--;
  brain.passive = passive(foe) && dist < MOVES.grabNear && !brain.decoy ? brain.passive + 1 : 0;
  const braced = (guards(me) || brain.heldGuard) && dist < MOVES.fleeNear && standing(foe);
  brain.guarding = braced ? brain.guarding + 1 : 0;
}

/** True while a throw has hold of either: breaking out is all there is to do. */
export function grapple(brain: CpuBrain, s: MatchState, self: PlayerIndex, out: InputFrame): boolean {
  const me = s.fighters[self];
  if (me.action !== 'held') {
    brain.held = false;
    return me.action === 'throwing';
  }
  if (!brain.held) {
    brain.held = true;
    brain.striking = false;
    brain.answer = brain.evade = null;
    brain.guardTicks = brain.grabWalk = brain.hop = 0;
    // A read, made at the catch: a break that fails is no press at all.
    const p = profileOf(brain.difficulty, me.id);
    brain.breakAt = nextRandom(brain) < p.breakOut ? between(brain, MOVES.breakFrom, MOVES.breakTo) : -1;
  }
  // The press counts on the tick after the one seen.
  if (me.actionTick + 1 === brain.breakAt) {
    out.guard = out.attack = true;
    brain.meansGrab = true;
    brain.breakAt = -1;
  }
  return true;
}

function walkIn(brain: CpuBrain, me: FighterState, foe: FighterState, dist: number, out: InputFrame): boolean {
  brain.grabWalk--;
  // Given up once they swing, leave the ground or cannot be taken.
  const takeable = passive(foe) || (foe.y === 0 && (foe.action === 'run' || foe.action === 'sidestep' || foe.action === 'roll'));
  if (!takeable || dist > MOVES.grabNear + 1 || brain.leave > 0 || brain.untouchable || brain.decoy) {
    brain.grabWalk = 0;
    return false;
  }
  if (dist > Math.min(brain.grabFrom, reachesFrom(me))) {
    out.moveX = (foe.x - me.x) / dist;
    out.moveZ = (foe.z - me.z) / dist;
  } else if (standing(me) && !brain.heldAttack) {
    out.guard = out.attack = true;
    brain.meansGrab = true;
    brain.grabAt = dist;
    brain.grabWalk = 0;
  }
  return true;
}

function startWalk(brain: CpuBrain): void {
  brain.grabWalk = MOVES.grabWalk;
  brain.grabWait = MOVES.grabAgain;
  brain.guardTicks = 0;
}

/** Its string was blocked and it is free again: whether it throws someone still guarding. */
export function grabAfterBlock(brain: CpuBrain, s: MatchState, self: PlayerIndex): boolean {
  if (!brain.wasBlocked) return false;
  brain.wasBlocked = false;
  const p = profileOf(brain.difficulty, s.fighters[self].id);
  if (brain.grabWait > 0 || brain.decoy || !guards(s.fighters[other(self)]) || p.grabBlocked === 0 || nextRandom(brain) >= p.grabBlocked) return false;
  startWalk(brain);
  return true;
}

/** True when it is throwing, or getting away from a throw it expects. */
export function grapplePlan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)];
  const p = profileOf(brain.difficulty, me.id);
  if (brain.grabWalk > 0) return walkIn(brain, me, foe, dist, out);
  if (!standing(me)) return false;

  if (brain.guarding === MOVES.fleeAfter && p.flee > 0 && nextRandom(brain) < p.flee) {
    brain.guardTicks = 0;
    brain.willGuard = false;
    if (brain.threatTicks > 0) brain.threatTicks = p.react + 1;
    if (me.dashCooldown === 0 && nextRandom(brain) < 0.5) {
      dashClear(brain, me, me.x - foe.x, me.z - foe.z, out);
    } else {
      out.jump = true;
      out.moveX = (me.x - foe.x) / dist;
      out.moveZ = (me.z - foe.z) / dist;
    }
    return true;
  }

  if (brain.grabWait === 0 && brain.passive >= MOVES.grabAfter && brain.leave === 0 && !brain.untouchable) {
    if (nextRandom(brain) < p.grab) {
      startWalk(brain);
      return walkIn(brain, me, foe, dist, out);
    }
    brain.grabWait = MOVES.grabPassed;
  }
  return false;
}
