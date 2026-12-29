/** Plays the chosen string as a person would: not always in time, not to the end, and not into a guard. */
import type { ComboRecipe, InputFrame, MatchState, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { between, type CpuBrain, type Escape } from './cpu-brain';
import { targetOf } from './cpu-decoy';
import { profileOf, type CpuProfile } from './cpu-profile';
import { FIGHTERS } from './fighters';
import { startRecipe, stepRecipe } from './recipe';
import { other, type SimFighter } from './state';
import { TRAITS } from './traits';

/** Ticks it stands free in the middle of a string before it lets it go. */
const IDLE_LIMIT = 45;

/** Decides what to do next: guard, dash away or fight on. */
export function chooseAnswer(brain: CpuBrain, guard: number, dash: number): Escape {
  const roll = nextRandom(brain);
  return roll < guard ? 'guard' : roll < guard + dash ? 'dash' : 'strike';
}

export function endString(brain: CpuBrain, p: CpuProfile): void {
  if (!brain.striking) return;
  brain.striking = false;
  brain.rest = between(brain, p.restMin, p.restMax);
}

function release(out: InputFrame): void {
  out.moveX = out.moveZ = 0;
  out.jump = out.attack = out.heavy = out.special = out.dash = false;
}

/** True while the string goes on after this tick. */
function keepOn(brain: CpuBrain, s: MatchState, self: PlayerIndex, p: CpuProfile, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const { run } = brain;
  // A foe who has slipped out of it is not missed until that is seen.
  const fooled = brain.slipSeenIn > 0;
  if (fooled) run.landed = false;
  if (stepRecipe(run, s, self, out, targetOf(brain, foe)) !== 'going') return false;
  if (brain.untouchable && !brain.blind) return false;
  if (brain.late > 0 && s.hitStop === 0) brain.late--;

  const pressing = out.attack || out.heavy || out.jump || out.dash || out.special;
  if (pressing && run.step > 0) {
    if (run.step !== brain.handsStep) {
      brain.handsStep = run.step;
      if (nextRandom(brain) < p.drop) return false;
      brain.late = between(brain, p.lateMin, p.lateMax);
      // After a slam the next button begins a new string, so there is nothing to be too late for.
      brain.lateMove = me.action === 'attack' && me.move !== 'slam' ? me.move : null;
    }
    if (brain.late > 0) {
      out.jump = out.attack = out.heavy = out.special = out.dash = false;
      // The button has not gone down, so it need not come up first, or each tick late would cost two.
      run.down = false;
    }
  }
  // Too late: the move the press had to carry on has run out.
  if (run.step === brain.handsStep && brain.lateMove !== null && (me.action !== 'attack' || me.move !== brain.lateMove)) return false;

  if (foe.action === 'guardHit' && !me.hitLanded) brain.blocked = true;
  const next = run.recipe.steps[run.step];
  if (brain.blocked) {
    // Only more blows into a guard, and not many: nothing that needs a hit to be worth it.
    if (run.step >= brain.blockAfter || (next !== 'light' && next !== 'heavy')) return false;
  } else if (out.special && (foe.action === 'guard' || foe.action === 'guardHit')) {
    return false;
  }
  if (me.action === 'attack' && me.move !== null && !me.hitLanded && !brain.blocked && !fooled) {
    const def = FIGHTERS[me.id].moves[me.move]!;
    // A blow that met nothing ends it. The thrown blade is still on its way.
    const thrown = TRAITS[me.id].flight?.(me.move, me) != null;
    if (!thrown && me.actionTick >= def.startup + def.active) return false;
  }
  const free = me.action === 'idle' || me.action === 'run';
  brain.idle = free && run.step > 0 ? brain.idle + 1 : 0;
  return brain.idle <= IDLE_LIMIT && (next !== undefined || me.action === 'attack');
}

/** Carries the string on by one tick. When it stops short on a guard, it chooses what follows. */
export function playString(brain: CpuBrain, s: MatchState, self: PlayerIndex, out: InputFrame): void {
  const p = profileOf(brain.difficulty, s.fighters[self].id);
  if (keepOn(brain, s, self, p, out)) return;
  release(out);
  endString(brain, p);
  if (brain.blocked) {
    brain.wasBlocked = true;
    brain.answer = chooseAnswer(brain, p.recoverGuard, p.recoverDash);
    brain.answerIn = p.react;
  }
}

export function startString(brain: CpuBrain, s: MatchState, self: PlayerIndex, recipe: ComboRecipe, out: InputFrame): void {
  // Someone it has just thrown is left to get up.
  if (brain.leave > 0) return;
  const p = profileOf(brain.difficulty, s.fighters[self].id);
  startRecipe(brain.run, recipe);
  brain.striking = true;
  brain.handsStep = brain.late = brain.idle = 0;
  brain.lateMove = null;
  brain.blocked = false;
  brain.blockAfter = between(brain, p.blockMin, p.blockMax);
  playString(brain, s, self, out);
}
