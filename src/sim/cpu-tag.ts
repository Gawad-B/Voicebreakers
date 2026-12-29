/** The computer and its partner: when it changes places, and what it forgets when either side has. */
import type { InputFrame, MatchState, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { isReeling } from './actions';
import type { CpuBrain } from './cpu-brain';
import { chooseString } from './cpu-choose';
import { ESCAPE_RANGE } from './cpu-defend';
import { standing } from './cpu-evade';
import { profileOf } from './cpu-profile';
import { startString } from './cpu-string';
import { ESCAPE_HELD_TICKS, ESCAPE_HITS, FIGHTER_RADIUS, HIT_HEIGHT, LAND_TICKS, METER_MAX } from './constants';
import { FIGHTERS } from './fighters';
import { other, type SimFighter, type SimMatch } from './state';
import { canTag, teamShare } from './tag';

/** Never twice within this, nor so soon after the fight has begun or resumed. */
const APART = 360;
const SETTLED = 60;
/** Standing free it changes only from this far off, on easy from nearer. */
const FAR = 5;
const NEAR = 3;
/** The one who drops in has this long to take the string up. */
const CARRY = 90;
/** A string is worth carrying on with at least this much of it still to go before anyone is thrown clear. */
const HITS_LEFT = 6;
const HELD_LEFT = 120;
/** A foe this near is guarded against on the way down, and for so long on the floor. */
const GUARD_FROM = 4.5;
const GUARD_FOR = 20;
/** In `carry`: the button is pressed, and the partner is not there yet. */
const ASKED = -1;

/** Whatever it had in mind belonged to the one who has left. */
function forgetOwn(brain: CpuBrain): void {
  brain.striking = brain.wasBlocked = brain.grabbing = brain.meets = brain.metDouble = false;
  brain.answer = brain.evade = brain.escape = brain.opener = brain.last = brain.lateMove = null;
  brain.guardTicks = brain.grabWalk = brain.hop = brain.planA = brain.planB = brain.run.step = 0;
  brain.late = brain.handsStep = brain.idle = brain.cornered = brain.blowAge = brain.retreat = brain.grabAt = 0;
  brain.grabFrom = Infinity;
  brain.ultWait = brain.lull = -1;
}

/** What it had seen of the one who has left says nothing about the one who came. A body coming down stays one, whoever it is. */
function forgetFoe(brain: CpuBrain): void {
  brain.pressure = brain.calm = brain.hopping = brain.threatTicks = brain.quiet = brain.waited = 0;
  brain.passive = brain.guardAge = brain.hopWait = brain.slipSeenIn = brain.blowAge = brain.doubleLeft = 0;
  brain.foeSwings = brain.willGuard = brain.punishSeen = brain.foeSlipped = brain.decoy = false;
  brain.opener = null;
}

/** Its own change it knows of at once, the foe's it takes in as late as anything else. */
export function watchTeams(brain: CpuBrain, s: MatchState, self: PlayerIndex): void {
  const me = s.fighters[self];
  const foe = s.fighters[other(self)];
  if (brain.tagRest > 0) brain.tagRest--;
  if (brain.selfId !== me.id) {
    if (brain.selfId !== null) {
      forgetOwn(brain);
      brain.tagRest = APART;
      brain.carry = brain.carry === ASKED ? CARRY : 0;
    }
    brain.selfId = me.id;
  }
  if (brain.foeId === null || brain.foeId === foe.id) {
    brain.foeId = foe.id;
    brain.foeNew = 0;
  } else if (++brain.foeNew > profileOf(brain.difficulty, me.id).react) {
    forgetFoe(brain);
    brain.foeId = foe.id;
    brain.foeNew = 0;
  }
}

/** No blow, reach, dash, leap or shot of the foe's is on its way. */
function quiet(brain: CpuBrain, s: MatchState, self: PlayerIndex): boolean {
  const foe = s.fighters[other(self)];
  if (brain.threatTicks > 0 || foe.y > 0 || foe.action === 'attack' || foe.action === 'grab' || foe.action === 'dash') return false;
  for (let k = 0; k < s.projectiles.length; k++) if (s.projectiles[k]!.owner !== self) return false;
  return true;
}

/** Whether the partner could get more out of the blow that has just hit than the one who struck it. */
function worthCarrying(s: SimMatch, self: PlayerIndex): boolean {
  const me = s.fighters[self];
  const foe = s.fighters[other(self)];
  return me.move !== null && FIGHTERS[me.id].moves[me.move]!.strength === 'launch' && foe.action === 'launched' && !foe.escaping
    && foe.hitsTaken <= ESCAPE_HITS - HITS_LEFT && foe.heldTicks <= ESCAPE_HELD_TICKS - HELD_LEFT;
}

/** True on the tick it presses the button. */
export function changeNow(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const m = s as SimMatch;
  const me = m.fighters[self];
  if (!me.hitLanded) brain.tagWeighed = false;
  if (me.partner === null || brain.tagRest > 0 || brain.heldTag || s.phaseTick < SETTLED || me.meter >= METER_MAX) return false;
  if (brain.leave > 0 || !canTag(m, self)) return false;
  const p = profileOf(brain.difficulty, me.id);
  if (me.action === 'attack') {
    // Weighed once for each blow that hits.
    if (brain.tagWeighed) return false;
    brain.tagWeighed = true;
    const chance = worthCarrying(m, self) && p.tagCarry > 0 ? p.tagCarry : p.tagHit;
    if (chance === 0 || nextRandom(brain) >= chance) return false;
  } else {
    const behind = brain.difficulty === 'easy' || (dist >= FAR && teamShare(m, self) < teamShare(m, other(self)));
    if (!behind || dist < NEAR || !quiet(brain, s, self) || nextRandom(brain) >= p.tag) return false;
  }
  brain.carry = ASKED;
  out.tag = true;
  return true;
}

/**
 * The way down and the landing: a blow at a foe who is still reeling there, and a string of its own behind it; otherwise the
 * guard against one who has come to meet it. True while that is all it does.
 */
export function carryOn(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  if (brain.carry <= 0) return false;
  brain.carry--;
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const threat = !isReeling(foe) && dist < GUARD_FROM;
  if (me.y > 0 && threat && me.action !== 'attack') {
    // Up as the feet meet the floor, where the safety ends.
    out.guard = true;
    return true;
  }
  if (me.y > 0) {
    out.moveX = (foe.x - me.x) / dist;
    out.moveZ = (foe.z - me.z) / dist;
    const air = FIGHTERS[me.id].moves.air1!;
    const near = dist <= air.reach + air.lunge + FIGHTER_RADIUS && me.y - foe.y <= HIT_HEIGHT;
    // Pressed on every second tick, so that each press is a new one.
    const strikes = me.action === 'attack' ? me.hitLanded : !me.airUsed && isReeling(foe) && near;
    out.attack = strikes && s.tick % 2 === 0;
    return true;
  }
  if (me.action === 'attack') return true;
  brain.carry = 0;
  // The guard stays up, or goes up, against one who is there to meet it.
  if (threat) {
    brain.guardTicks = GUARD_FOR;
    out.guard = true;
    return true;
  }
  if (me.action === 'land') {
    brain.carry = 1 + LAND_TICKS;
    return true;
  }
  if (!standing(me) || !isReeling(foe) || dist > ESCAPE_RANGE) return false;
  startString(brain, s, self, chooseString(brain, s, self), out);
  return true;
}
