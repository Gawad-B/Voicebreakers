/** Sable's own: the tip of the umbrella, the Gutter Wave, the perfect guard that hurries it, and short recovery on a hit. */
import type { ComboRecipe, Difficulty, InputFrame, MatchState, MoveDef, MoveSlot, PlayerIndex, ShotKind } from '../../core/types';
import { nextRandom } from '../../core/math';
import { attackTicks, isDowned, isReeling, moveDef } from '../actions';
import { between, type CpuBrain } from '../cpu-brain';
import { standing } from '../cpu-evade';
import { profileOf } from '../cpu-profile';
import { startString } from '../cpu-string';
import { ARENA_RADIUS, DT } from '../constants';
import { distance } from '../physics';
import { circleTouches, HAND_HEIGHT, landShot, sendShot } from '../projectiles';
import { NEVER, other, wasUp, type SimFighter, type SimMatch, type SimProjectile } from '../state';
import type { Flight, Weight } from './trait';

/** The last fifth of a blow's own reach is its tip. */
export const TIP_FROM = 0.8;
export const TIP_FACTOR = 1.25;
export const TIP_HOLD = 4;
export const CLOSE_UNDER = 1.1;
export const CLOSE_FACTOR = 0.85;
/** How much sooner than on a miss a blow that has hit is over, on the floor. */
export const HIT_SAVES = 8;
export const WAVE_SPEED = 8;
export const WAVE_FAST = 16;
export const WAVE_RANGE = 9;
export const WAVE_HEIGHT = 0.5;
export const WAVE_RADIUS = 0.6;
export const WAVE_WAIT = 90;

/** Where the wave is drawn, in the middle of its height. */
const WAVE_LEVEL = 0.25;
const SLOW: Flight = { speed: WAVE_SPEED, radius: WAVE_RADIUS, low: true };
const FAST: Flight = { speed: WAVE_FAST, radius: WAVE_RADIUS, low: true };
const SPARE = 1e-9;
/** In `memC`: the next wave is the fast one, one has been used and not come back, and the one out leaves no wait. */
const HURRIED = 1;
const SPENT = 2;
const NO_WAIT = 4;

/*
 * `memA` counts down to the next wave once the last one is gone.
 */

export const shot: ShotKind = 'wave';

export function reset(f: SimFighter): void {
  f.own = 100;
}

function waveOut(s: SimMatch, i: PlayerIndex): boolean {
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (p.owner === i && p.kind === shot && !p.gone) return true;
  }
  return false;
}

/** Middle to middle, as reach is measured, on the tick the blow lands. Both seats are weighed before either blow lands. */
export function weigh(s: SimMatch, by: PlayerIndex, slot: MoveSlot, def: MoveDef, out: Weight): void {
  if (slot === 'special') return;
  const d = distance(s.fighters[by], s.fighters[other(by)]);
  if (d >= TIP_FROM * def.reach - SPARE) {
    out.factor = TIP_FACTOR;
    out.hold = TIP_HOLD;
    out.accent = 'tip';
  } else if (d < CLOSE_UNDER) {
    out.factor = CLOSE_FACTOR;
  }
}

/** A blow on the floor that has hit is over sooner; what it can be cancelled into and from when is as it was. */
export function during(s: SimMatch, i: PlayerIndex, slot: MoveSlot): void {
  const f = s.fighters[i];
  if (slot === 'special' || f.y > 0 || !f.hitLanded) return;
  const end = attackTicks(f, moveDef(f, slot));
  // The count goes up once more before it is looked at.
  if (f.actionTick >= end - HIT_SAVES - 1) f.actionTick = Math.max(f.actionTick, end - 1);
}

/** The wave is for the floor, and a press up there is not saved for the landing. */
export function control(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  if (f.y > 0) f.specialAt = NEVER;
  return false;
}

export function ready(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  // An opener would take it away at once.
  return f.y <= 0 && f.memA === 0 && s.phase !== 'ultOpener' && !waveOut(s, i);
}

export function flight(slot: MoveSlot, f: SimFighter): Flight | null {
  if (slot !== 'special') return null;
  return (f.memC & HURRIED) !== 0 ? FAST : SLOW;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  // Begun just before an opener: it stays in the hand and costs nothing.
  if (s.phase === 'ultOpener') return true;
  const f = s.fighters[i];
  sendShot(s, i, shot, (f.memC & HURRIED) !== 0 ? WAVE_FAST : WAVE_SPEED, WAVE_RADIUS).y = WAVE_LEVEL;
  f.memC = SPENT;
  f.memA = WAVE_WAIT;
  return true;
}

/** It goes on whatever happens to its sender, and strikes once: a hit or a guard is the end of it. */
export function fly(s: SimMatch, p: SimProjectile): boolean {
  // An ultimate takes it away. After a window that came to nothing the fight's count of ticks has begun again.
  if (s.ult !== null || (s.phase === 'fight' && s.phaseTick <= 1 && p.tick > 1)) return false;
  const step = p.speed * DT;
  p.x += p.dirX * step;
  p.z += p.dirZ * step;
  p.reach += step;
  const on = other(p.owner);
  const d = s.fighters[on];
  const def = moveDef(s.fighters[p.owner], 'special');
  // It is met by the feet, so the height of the body does not count.
  if (d.y <= WAVE_HEIGHT && circleTouches(s, on, p.x, d.y + HAND_HEIGHT, p.z, p.radius, def)) {
    landShot(s, p.owner, 'special', def, def.damage, p.x - p.dirX, p.z - p.dirZ);
    return false;
  }
  return p.reach < WAVE_RANGE - SPARE && Math.hypot(p.x, p.z) < ARENA_RADIUS;
}

/** The wave again at once, or as soon as the one out is gone, and the next one twice as fast. A second changes nothing. */
export function parried(s: SimMatch, who: PlayerIndex): number {
  const f = s.fighters[who];
  if ((f.memC & HURRIED) !== 0) return 0;
  f.memC |= HURRIED;
  if (waveOut(s, who)) {
    f.memC |= NO_WAIT;
  } else {
    f.memA = f.specialCooldown = 0;
    f.memC &= ~SPENT;
    f.own = 100;
    s.events.push({ type: 'ownFull', who });
  }
  return 0;
}

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const out = waveOut(s, i);
  if (out) f.memA = (f.memC & NO_WAIT) !== 0 ? 0 : WAVE_WAIT;
  else if (f.memA > 0) f.memA--;
  // A press sets everybody's cooldown; only a wave that was sent sets this one.
  f.specialCooldown = out ? Math.max(1, f.memA) : f.memA;
  f.own = out ? 0 : Math.floor(((WAVE_WAIT - f.memA) * 100) / WAVE_WAIT);
  if (!out && f.memA === 0 && (f.memC & SPENT) !== 0) {
    f.memC &= ~(SPENT | NO_WAIT);
    s.events.push({ type: 'ownFull', who: i });
  }
}

/** How readily the computer does each of these: once for each time someone comes close or leaves the floor. */
interface Habits {
  /** Gives ground to someone who has walked inside. */
  back: number;
  /** Of those it does not give ground to: a throw, or else the guard. */
  grab: number;
  guard: number;
  /** Meets a jump with the upward blow. */
  upper: number;
  /** Chance each tick, with someone far enough off, to send the wave. */
  wave: number;
}

const HABITS: Record<Difficulty, Habits> = {
  easy: { back: 0, grab: 0, guard: 0, upper: 0.1, wave: 0.004 },
  normal: { back: 0.6, grab: 0.25, guard: 0.3, upper: 0.85, wave: 0.012 },
  hard: { back: 0.85, grab: 0.4, guard: 0.4, upper: 0.9, wave: 0.05 },
};

/** Nearer than this is inside the umbrella, and this near a throw reaches. */
const INSIDE = 2.1;
const GRAB_FROM = 1.2;
/** It gives ground for so long at most, and then stands its ground for so long. */
const BACK_TICKS = 30;
const HOLD_TICKS = 100;
/** A jump from this near is met. */
const UPPER_FROM = 3.2;
/** With less room than this behind, it goes round instead. */
const WALL_NEAR = 2.5;
/** The wave is sent from this far, and no farther than it is sure to matter. */
const WAVE_FROM = 4;
const WAVE_TO = 8;
const UPPER: ComboRecipe = { name: '', steps: ['heavy'] };

/** Away from them, and along the wall once it is at its back, so that it goes round and never stands pressed into it. */
function giveGround(brain: CpuBrain, me: SimFighter, foe: SimFighter, dist: number, out: InputFrame): void {
  let x = (me.x - foe.x) / dist;
  let z = (me.z - foe.z) / dist;
  const r = Math.hypot(me.x, me.z);
  if (r > ARENA_RADIUS - WALL_NEAR && x * me.x + z * me.z > 0) {
    x = (-me.z / r) * brain.strafe - me.x / r / 2;
    z = (me.x / r) * brain.strafe - me.z / r / 2;
  }
  const length = Math.hypot(x, z) || 1;
  out.moveX = x / length;
  out.moveZ = z / length;
}

/**
 * Keeps them at the end of the umbrella. `planA` counts up while it gives ground and up from below zero while it stands;
 * `planB` says the jump under way has been weighed. Walking in behind the wave is everybody's habit of closing in.
 */
export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const { react } = profileOf(brain.difficulty, me.id);
  if (brain.planA < 0) brain.planA++;
  const up = wasUp(foe, react);
  if (!up) brain.planB = 0;
  if (s.phase !== 'fight' || !standing(me) || brain.leave > 0 || brain.untouchable || brain.decoy || brain.ultWait === 0) return false;

  // Up there by their own doing: nobody who is down or slipping now has jumped. That they have landed is seen no sooner.
  const thrownUp = isReeling(foe) || isDowned(foe) || foe.action === 'slip';
  if (up && brain.planB === 0 && foe.chaseLeft === 0 && !thrownUp && dist < UPPER_FROM) {
    brain.planB = 1;
    if (nextRandom(brain) >= habits.upper) return false;
    brain.willGuard = false;
    brain.guardTicks = 0;
    startString(brain, s, self, UPPER, out);
    return true;
  }

  // What has only just begun has not been seen: as far as it knows they stand there. What its own blow does to them it knows, and
  // a string is seen by the count that everybody keeps of it, as each blow of one begins anew.
  const doing = foe.actionTick >= react ? foe.action : 'idle';
  const busy = up || (s as SimMatch).clock - me.contactAt < react || brain.threatTicks >= react - 1;
  const onFoot = !busy && (doing === 'idle' || doing === 'run');
  if (dist >= WAVE_FROM && dist <= WAVE_TO && onFoot && ready(s as SimMatch, self)
    && nextRandom(brain) < habits.wave) {
    out.special = true;
    return true;
  }

  const walking = onFoot || (!busy && doing === 'guard');
  if (dist >= INSIDE || !walking || brain.bored) {
    if (brain.planA > 0) brain.planA = 0;
    return false;
  }
  if (brain.planA === 0) {
    if (nextRandom(brain) < habits.back) {
      brain.planA = 1;
    } else {
      brain.planA = -HOLD_TICKS;
      const roll = nextRandom(brain);
      if (roll < habits.grab && dist <= GRAB_FROM) {
        out.guard = out.attack = true;
        brain.meansGrab = true;
        return true;
      }
      if (roll < habits.grab + habits.guard) brain.guardTicks = between(brain, 15, 30);
    }
  }
  if (brain.planA <= 0) return false;
  if (++brain.planA > BACK_TICKS) brain.planA = -HOLD_TICKS;
  // Nobody else counts on this tick, and the string would be seen that much later.
  if (foe.action === 'attack') brain.threatTicks++;
  giveGround(brain, me, foe, dist, out);
  return true;
}
