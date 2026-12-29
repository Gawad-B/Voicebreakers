/** Getting out of the foe's combos, and what follows a slip by either side. */
import type { Difficulty, InputFrame, MatchState, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { between, type CpuBrain } from './cpu-brain';
import { profileOf, type CpuProfile } from './cpu-profile';
import { chooseAnswer, endString } from './cpu-string';
import { isDowned, isReeling, isTouchable } from './actions';
import { TAG_TICKS } from './constants';
import { other, slipsOf, type SimFighter } from './state';
import { DROP_TICKS } from './tag';

/** With `slipWorth`, the hit from which a combo on the floor is worth a slip. */
const WORTH_HIT = 4;

function watchCombo(brain: CpuBrain, s: MatchState, self: PlayerIndex, p: CpuProfile): void {
  const me = s.fighters[self];
  const hits = s.fighters[other(self)].comboHits;
  if (hits === 0) {
    brain.hitsSeen = 0;
    brain.slipHit = brain.slipAt = -1;
    return;
  }
  if (hits <= brain.hitsSeen) return;
  brain.hitsSeen = hits;
  // Decided once, as the combo begins.
  if (brain.slipHit < 0) brain.slipHit = nextRandom(brain) < p.slip ? between(brain, 1, p.slipBy) : 0;
  // With no more than one missing there is always another by the time it is needed: what is left after that is kept.
  const plenty = me.slips >= slipsOf(me) - 1;
  const worth = !p.slipWorth || plenty || me.action === 'launched' || me.action === 'splat' || hits >= WORTH_HIT;
  // The blow is a tick old when it is first seen.
  if (brain.slipHit > 0 && brain.slipAt < 0 && hits >= brain.slipHit && worth) {
    brain.slipAt = s.tick + between(brain, p.slipMin, p.slipMax) - 1;
  }
}

/**
 * Out of reach of any blow for all to see: slipping, on the floor or thrown clear. The safe ticks after that show nowhere, but
 * those after a lost round are long and always the same, and only an easy one does not know of them.
 */
const looksUntouchable = (foe: SimFighter, level: Difficulty): boolean =>
  foe.action === 'slip' || isDowned(foe) || (foe.action === 'launched' && foe.escaping)
  || ((foe.riseSafe > 0 || droppingIn(foe)) && level !== 'easy');

/** A partner coming in, for all to see: it takes knowing the game to know they cannot be touched. */
export const droppingIn = (foe: SimFighter): boolean => foe.action === 'fall' && foe.tagWait > TAG_TICKS - DROP_TICKS;

/** Takes in what has just happened to either side. */
export function notice(brain: CpuBrain, s: MatchState, self: PlayerIndex): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  watchCombo(brain, s, self, p);

  if (me.action === 'slip' && !brain.slipped) {
    const roll = nextRandom(brain);
    brain.answer = roll < p.riposte ? 'strike' : roll < p.riposte + p.riposteDash ? 'dash' : 'guard';
    brain.answerIn = 0;
    brain.escape = null;
  }
  brain.slipped = me.action === 'slip';

  if (brain.slipSeenIn > 0 && --brain.slipSeenIn === 0) {
    endString(brain, p);
    brain.answer = chooseAnswer(brain, p.lostGuard, p.lostDash);
    brain.answerIn = 0;
  }
  if (foe.action === 'slip' && !brain.foeSlipped) brain.slipSeenIn = p.react;
  brain.foeSlipped = foe.action === 'slip';

  if (looksUntouchable(foe, brain.difficulty) === brain.untouchable) brain.unseen = 0;
  else if (++brain.unseen > p.react) {
    brain.unseen = 0;
    brain.untouchable = !brain.untouchable;
    if (brain.untouchable) brain.blind = nextRandom(brain) < p.blind;
    // Nobody hits the same moment every time.
    else brain.rest = Math.max(brain.rest, between(brain, 0, p.scatter));
  }
}

/** Presses slip when the moment it chose has come and a press would still get it out. */
export function slipNow(brain: CpuBrain, s: MatchState, self: PlayerIndex, out: InputFrame): boolean {
  if (brain.slipAt < 0 || s.tick < brain.slipAt) return false;
  brain.slipAt = -1;
  const me = s.fighters[self] as SimFighter;
  // On the tick a stun ends there is nothing left to get out of.
  const ending = me.action === 'hit' && me.actionTick + 1 >= me.stun;
  if (brain.heldSlip || ending || !isReeling(me) || !isTouchable(me) || me.slips < 1) return false;
  out.slip = true;
  return true;
}
