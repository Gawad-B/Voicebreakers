/** The practice room's opponents that are no computer: each does one thing. They press buttons and keep nothing of their own. */
import type { Difficulty, Dummy, InputFrame, MatchState, PlayerIndex } from '../core/types';
import { isDowned, isReeling } from './actions';
import type { SimFighter, SimMatch } from './state';

/** Ticks without a blow after which `guardAfter` lets the guard down. */
const GUARD_FOR = 60;
/** Ticks `jump` stands between two jumps. */
const JUMP_REST = 30;

/** Held by a blow or not yet up from one, or one not long ago: down, or up again for a moment only. */
function beset(s: MatchState, f: SimFighter): boolean {
  return isReeling(f) || isDowned(f) || f.action === 'held' || f.knockdowns > 0 || (s as SimMatch).clock - f.contactAt < GUARD_FOR;
}

/** Writes player `i`'s buttons for this tick into `out`. The computer of a difficulty is `cpuInput`'s. */
export function dummyInput(kind: Exclude<Dummy, Difficulty>, s: MatchState, i: PlayerIndex, out: InputFrame): void {
  const me = s.fighters[i] as SimFighter;
  out.moveX = out.moveZ = 0;
  out.jump = out.attack = out.heavy = out.special = out.dash = out.guard = out.slip = out.ult = out.tag = false;
  // Standing, it faces the foe by itself, and the guard turns it too.
  if (kind === 'guard') out.guard = true;
  else if (kind === 'guardAfter') out.guard = beset(s, me);
  // Held on the way up, or it would be a short hop; let go in between, or it would be no new press.
  else if (kind === 'jump') out.jump = me.action === 'jump' || (me.action === 'idle' && me.actionTick >= JUMP_REST && !me.heldJump);
}
