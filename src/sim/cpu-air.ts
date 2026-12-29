/** Someone who comes in through the air: the computer guards, looks for the perfect guard and strikes as they land. */
import type { InputFrame, MatchState, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { isAloft, isReeling } from './actions';
import type { CpuBrain } from './cpu-brain';
import { chooseString } from './cpu-choose';
import { profileOf } from './cpu-profile';
import { droppingIn } from './cpu-slip';
import { startString } from './cpu-string';
import { DT, FIGHTER_RADIUS, GRAVITY, PERFECT_WINDOW } from './constants';
import { FIGHTERS } from './fighters';
import { other, type SimFighter } from './state';

/** A foe who leaves the ground closer than this is coming in. */
const JUMP_RANGE = 4.5;
/** Someone who opens from the air more often than this is expected to do it again, and the answer is chosen beforehand. */
const HOPPING = 0.5;
/** Someone who has not attacked for so many ticks is no longer expected to. */
const FORGET = 90;

function landsWithin(f: SimFighter, ticks: number): boolean {
  const t = ticks * DT;
  return f.y + f.vy * t - (GRAVITY / 2) * t * t <= 0;
}

/** Follows the foe's jumps. Each is answered or not, chosen once. */
export function watchJumps(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  // Going up after someone they have launched is no jump at them.
  const up = foe.y > 0 && foe.chaseLeft === 0 && (isAloft(foe) || foe.action === 'attack');
  const swings = foe.action === 'attack' && foe.chaseLeft === 0;
  if (swings && !brain.foeSwings && !isReeling(me)) brain.hopping += ((foe.y > 0 ? 1 : 0) - brain.hopping) * 0.25;
  brain.foeSwings = swings;
  const expected = brain.hopping > HOPPING && brain.calm < FORGET;
  if (!up) {
    brain.airTicks = 0;
    if (!expected) brain.meets = false;
    return;
  }
  if (brain.airTicks > 0 || dist < JUMP_RANGE) brain.airTicks++;
  if (brain.airTicks === (expected ? 1 : p.react)) brain.meets = nextRandom(brain) < p.meet;
}

/** True when it is busy with someone jumping in. */
export function meetJump(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  if (!brain.meets || brain.bored || dist > JUMP_RANGE) return false;
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  // Not at someone on the floor, but the guard is up again by the time they are.
  if (isReeling(foe) || foe.action === 'down' || foe.action === 'slip') return false;
  const first = FIGHTERS[me.id].moves.light1!;
  const landing = foe.action === 'land' || (foe.y > 0 && landsWithin(foe, first.startup));
  const free = me.action !== 'guardHit' && me.action !== 'attack' && me.action !== 'dash';
  // A partner who drops in can be touched as soon as they are down, unless they are still safe after a lost round.
  const touchable = !brain.untouchable || (droppingIn(foe) && foe.riseSafe === 0);
  if (free && landing && !brain.decoy && touchable && dist <= first.reach + first.lunge + FIGHTER_RADIUS) {
    brain.untouchable = false;
    startString(brain, s, self, chooseString(brain, s, self), out);
    return true;
  }
  // The first blow comes faster than anyone sees the jump, so it is guarded ahead of time. For the next the guard goes up afresh.
  const seen = brain.airTicks - profileOf(brain.difficulty, me.id).react;
  out.guard = seen < 0 || seen % (PERFECT_WINDOW + 1) !== 0;
  return true;
}
