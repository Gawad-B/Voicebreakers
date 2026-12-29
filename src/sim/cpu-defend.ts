/** How the computer defends: the opener, getting out of stun, enemy strings and guarding ahead of time. */
import type { FighterState, InputFrame, MatchState, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { meetJump, watchJumps } from './cpu-air';
import { between, type CpuBrain } from './cpu-brain';
import { dashClear, hasRoom } from './cpu-dash';
import { pressStep } from './cpu-evade';
import { MOVES, profileOf } from './cpu-profile';
import { GETUP_TICKS } from './constants';
import { FIGHTERS } from './fighters';
import { other, type SimFighter } from './state';
import { isReeling } from './actions';

export const ESCAPE_RANGE = 3.6;
/** Above this share of the time spent attacking, the foe counts as never stopping. */
const RELENTLESS = 0.75;

export function isStunned(f: FighterState): boolean {
  return f.action === 'hit' || f.action === 'stagger' || f.action === 'launched' || f.action === 'splat' || f.action === 'down' || f.action === 'getup';
}

function answerOpener(brain: CpuBrain, me: FighterState, foe: FighterState, out: InputFrame): void {
  const p = profileOf(brain.difficulty, me.id);
  if (brain.opener === null && p.roll > 0 && nextRandom(brain) < p.roll) brain.opener = 'roll';
  if (brain.opener === null) {
    const roll = nextRandom(brain);
    brain.opener = roll < p.openerDodge ? 'dodge' : roll < p.openerDodge + p.openerGuard ? 'guard' : 'take';
  }
  if (foe.actionTick < p.react) return;
  if (brain.opener === 'roll') {
    // Through the wind-up and out behind them.
    out.guard = true;
    if (brain.heldGuard && me.action === 'guard' && foe.actionTick >= MOVES.openerRollAt && foe.actionTick <= MOVES.openerRollTo) {
      pressStep(brain, me, foe, 'roll', out);
    }
  } else if (brain.opener === 'guard') {
    out.guard = true;
  } else if (brain.opener === 'dodge' && me.dashCooldown === 0 && foe.actionTick >= FIGHTERS[foe.id].moves.ultOpener!.startup - 3) {
    // To the other side if the wall is on this one.
    const yaw = foe.facing + (Math.PI / 2) * brain.strafe;
    const turned = hasRoom(me, yaw) || !hasRoom(me, yaw + Math.PI) ? yaw : yaw + Math.PI;
    dashClear(brain, me, Math.sin(turned), Math.cos(turned), out);
  }
}

/** Follows the enemy's strings, so the reaction delay and the guard roll are paid once for each. */
function watchString(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  const def = foe.action === 'attack' && foe.move !== null ? FIGHTERS[foe.id].moves[foe.move] : undefined;

  let incoming = false;
  for (let k = 0; k < s.projectiles.length; k++) {
    const shot = s.projectiles[k]!;
    if (shot.owner !== self && Math.hypot(shot.x - me.x, shot.z - me.z) < 4) incoming = true;
  }
  const attacking = incoming || (def !== undefined && (brain.threatTicks > 0 || dist < def.reach + def.lunge + 1));
  // A string is over once it could have gone on for as long as it takes to see that it has not. A dash may carry it on, so its
  // ticks do not count, nor does a jump after someone thrown up. Any other jump leads nowhere unless a blow follows.
  const carries = foe.action === 'dash' || ((foe.action === 'jump' || foe.action === 'fall') && isReeling(me));
  if (incoming || (def && foe.actionTick <= def.cancelFrom)) brain.quiet = 0;
  else if (brain.threatTicks > 0 && !carries) brain.quiet++;
  // A finisher that has not launched anyone ends the string at once, and its recovery can be punished.
  const spent = def !== undefined && def.strength === 'launch' && !(def.chase && foe.hitLanded) && foe.actionTick >= def.startup + def.active;
  if (spent || brain.quiet >= p.react) {
    brain.threatTicks = brain.quiet = 0;
    brain.willGuard = false;
    return;
  }
  if (!attacking && brain.threatTicks === 0) return;
  brain.threatTicks++;
  if (brain.threatTicks === p.react) brain.willGuard = nextRandom(brain) < p.guard;
}

/** True when the CPU is busy defending and should do nothing else this tick. */
export function defend(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)];
  const p = profileOf(brain.difficulty, me.id);

  if (s.phase === 'ultOpener' && s.ult?.owner !== self) {
    answerOpener(brain, me, foe, out);
    return true;
  }
  brain.opener = null;
  if (dist < ESCAPE_RANGE && !isStunned(foe)) brain.pressure += ((foe.action === 'attack' ? 1 : 0) - brain.pressure) * 0.01;
  brain.calm = foe.action === 'attack' ? 0 : brain.calm + 1;
  watchString(brain, s, self, dist);
  watchJumps(brain, s, self, dist);

  if (isStunned(me)) {
    const swungAt = me.action === 'getup' && foe.action === 'attack' && dist < ESCAPE_RANGE;
    if (brain.escape === null) {
      const roll = nextRandom(brain);
      const guard = brain.pressure > RELENTLESS ? p.turtle : p.wakeGuard;
      brain.escape = brain.meets || roll < guard ? 'guard' : roll < guard + p.wakeDash ? 'dash' : 'strike';
      brain.guardTicks = 0;
      brain.riseRolled = false;
    } else if (swungAt && brain.escape === 'strike' && !brain.riseRolled) {
      // Getting up with a swing into one already under way loses the trade.
      brain.riseRolled = true;
      if (nextRandom(brain) < p.rise) brain.escape = 'guard';
    }
    // Out of a hit the guard goes up as the hit ends: held all through it, as an easy one does, it could not be a perfect one.
    const ending = me.action === 'hit' && s.hitStop === 0 && me.actionTick + 1 >= me.stun;
    if (brain.escape === 'guard') out.guard = brain.difficulty === 'easy' || !isReeling(me) || ending;
    else if (dist < ESCAPE_RANGE && brain.escape === 'dash') {
      dashClear(brain, me, me.x - foe.x, me.z - foe.z, out);
    }
    return true;
  }
  if (brain.escape !== null) {
    if (brain.escape === 'guard' && dist < ESCAPE_RANGE) brain.guardTicks = between(brain, 15, 40);
    if (brain.escape === 'strike' && dist < ESCAPE_RANGE) {
      brain.answer = 'strike';
      brain.answerIn = 0;
    }
    brain.escape = null;
  }

  if (me.y > 0) return false;
  // Someone getting up near by may come up swinging: that is guarded or not, chosen as soon as it sees them move.
  if (foe.action === 'getup' && foe.actionTick === p.react && dist < ESCAPE_RANGE && nextRandom(brain) < p.guard) {
    brain.guardTicks = GETUP_TICKS - p.react + between(brain, 15, 35);
  }
  if (meetJump(brain, s, self, dist, out)) return true;
  if (brain.guardTicks > 0) {
    brain.guardTicks--;
    // A string that runs into a raised guard is held out like one that was read.
    if (brain.threatTicks > 0) brain.willGuard = true;
    out.guard = true;
    return true;
  }
  if (brain.willGuard && dist < 5) {
    out.guard = true;
    return true;
  }
  const neutral = brain.threatTicks === 0 && me.action !== 'attack' && dist < ESCAPE_RANGE && !brain.bored;
  if (neutral && nextRandom(brain) < p.caution) brain.guardTicks = between(brain, 15, 35);
  return false;
}
