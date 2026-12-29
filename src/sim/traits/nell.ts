/** Nell's own: the cardboard double, changing places with it, and the perfect guard that leaves one and takes her behind. */
import type { ComboRecipe, Difficulty, InputFrame, MatchState, MoveSlot, PlayerIndex } from '../../core/types';
import { nextRandom } from '../../core/math';
import { enter, isReeling } from '../actions';
import { between, type CpuBrain } from '../cpu-brain';
import { chooseString } from '../cpu-choose';
import { standing } from '../cpu-evade';
import { profileOf } from '../cpu-profile';
import { startString } from '../cpu-string';
import { ARENA_RADIUS, FIGHTER_RADIUS, TOUCH_DISTANCE } from '../constants';
import { FIGHTERS } from '../fighters';
import { distance, yawTo } from '../physics';
import { NEVER, other, type SimFighter, type SimMatch } from '../state';

export const DOUBLE_TICKS = 360;
export const BACK_STEP = 2.5;
export const SAFE_TICKS = 8;
export const SWAP_REACH = 10;
export const SWAP_GAP = 30;
export const REBUILD_TICKS = 150;
export const CAUGHT_TICKS = 14;
export const BEHIND = 1.2;

const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;
/** The swap is a slip begun this far in, so that she can follow it up. */
const SWAP_SKIP = 4;
/** In `memC`: a double stood at the last count. */
const STOOD = 1;

/*
 * `memA` counts down to the next double, `memB` to the next swap.
 */

/** Leaves a double where she stands. One more than it lasts, as its time is counted on this very tick. */
function putUp(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  f.doubleX = f.x;
  f.doubleZ = f.z;
  f.doubleFacing = yawTo(f, s.fighters[other(i)]);
  f.doubleTicks = DOUBLE_TICKS + 1;
  f.memC |= STOOD;
}

/** Stands her at `x`, `z` on the floor, looking at the foe, with nothing left of where she was going. */
function moveTo(s: SimMatch, i: PlayerIndex, x: number, z: number): void {
  const f = s.fighters[i];
  f.x = x;
  f.z = z;
  f.vx = f.vy = f.vz = 0;
  f.pushTicks = f.chaseLeft = f.hopLeft = 0;
  f.chaseQueued = false;
  f.facing = yawTo(f, s.fighters[other(i)]);
}

/** Straight back from the foe, as far as the wall lets her. */
function stepBack(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  const d = distance(foe, f);
  const ux = d > 1e-6 ? (f.x - foe.x) / d : -Math.sin(f.facing);
  const uz = d > 1e-6 ? (f.z - foe.z) / d : -Math.cos(f.facing);
  const out = f.x * ux + f.z * uz;
  const room = Math.max(0, Math.sqrt(Math.max(0, out * out + LIMIT * LIMIT - f.x * f.x - f.z * f.z)) - out);
  const length = Math.min(BACK_STEP, room);
  putUp(s, i);
  s.events.push({ type: 'double', who: i, x: f.x, y: f.y, z: f.z });
  moveTo(s, i, f.x + ux * length, f.z + uz * length);
}

const inReach = (f: SimFighter): boolean => Math.hypot(f.doubleX - f.x, f.doubleZ - f.z) <= SWAP_REACH;

function swap(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const x = f.x;
  const z = f.z;
  s.events.push({ type: 'swap', who: i, x, y: f.y, z });
  moveTo(s, i, f.doubleX, f.doubleZ);
  f.doubleX = x;
  f.doubleZ = z;
  f.doubleFacing = yawTo({ x, z }, s.fighters[other(i)]);
  f.memB = SWAP_GAP + 1;
  enter(f, 'slip');
  f.actionTick = SWAP_SKIP;
  f.invulnerable = SAFE_TICKS;
}

/** The special is for the floor, and a press up there is not saved for the landing. */
export function control(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  if (f.y > 0) f.specialAt = NEVER;
  return false;
}

export function ready(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  // An opener would take it away at once.
  if (f.y > 0 || f.rooted > 0 || s.phase === 'ultOpener') return false;
  return f.doubleTicks > 0 ? f.memB === 0 && inReach(f) : f.memA === 0;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  const f = s.fighters[i];
  if (f.doubleTicks > 0) {
    if (inReach(f)) swap(s, i);
  } else if (f.memA === 0 && s.phase !== 'ultOpener') {
    stepBack(s, i);
    f.invulnerable = SAFE_TICKS;
  }
  return true;
}

/** No double falls with her, so none has to be waited for, nor another change of places. */
export function fallen(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  f.memA = f.memB = 0;
  f.memC &= ~STOOD;
}

export function met(s: SimMatch, owner: PlayerIndex, by: PlayerIndex): void {
  const f = s.fighters[owner];
  f.doubleTicks = 0;
  s.fighters[by].caught = CAUGHT_TICKS;
  s.events.push({ type: 'doubleGone', who: owner, struck: true, x: f.doubleX, y: 0, z: f.doubleZ });
}

/** Whoever is held in the cardboard is let go of as it leaves with her. */
export function left(s: SimMatch, i: PlayerIndex): void {
  s.fighters[other(i)].caught = 0;
}

/** Behind the attacker as seen from her, or beside them on the side with room when the wall is there. */
export function parried(s: SimMatch, who: PlayerIndex, against: PlayerIndex): number {
  const f = s.fighters[who];
  const a = s.fighters[against];
  const d = distance(f, a) || 1;
  const ux = (a.x - f.x) / d;
  const uz = (a.z - f.z) / d;
  let x = a.x + ux * BEHIND;
  let z = a.z + uz * BEHIND;
  if (Math.hypot(x, z) > LIMIT) {
    const side = a.x * -uz + a.z * ux > 0 ? -1 : 1;
    x = a.x - uz * side * BEHIND;
    z = a.z + ux * side * BEHIND;
    const r = Math.hypot(x, z);
    if (r > LIMIT) {
      x *= LIMIT / r;
      z *= LIMIT / r;
    }
    if (Math.hypot(x - a.x, z - a.z) < TOUCH_DISTANCE) {
      const out = Math.hypot(a.x, a.z) || 1;
      x = a.x - (a.x / out) * BEHIND;
      z = a.z - (a.z / out) * BEHIND;
    }
  }
  // One already standing is taken away without falling: the new one takes its place.
  putUp(s, who);
  s.events.push({ type: 'swap', who, x: f.x, y: f.y, z: f.z });
  moveTo(s, who, x, z);
  // What held her feet is where she was.
  f.rooted = 0;
  return 0;
}

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.memA > 0) f.memA--;
  if (f.memB > 0) f.memB--;
  if (f.doubleTicks > 0) {
    // An opener takes it away without its falling, as the cinematic does.
    if (s.phase === 'ultOpener') {
      f.doubleTicks = 0;
    } else if (--f.doubleTicks === 0) {
      s.events.push({ type: 'doubleGone', who: i, struck: false, x: f.doubleX, y: 0, z: f.doubleZ });
    }
  }
  if ((f.memC & STOOD) !== 0 && f.doubleTicks === 0) {
    f.memC &= ~STOOD;
    f.memA = REBUILD_TICKS;
  }
  // The wait shown is the one for the next double; a press that lays or swaps sets no other.
  f.specialCooldown = f.memA;
  f.own = Math.min(100, Math.ceil((f.doubleTicks * 100) / DOUBLE_TICKS));
}

/** How readily the computer does each of these: a chance each tick it could lay one, or once for each reason to swap. */
interface Habits {
  lay: number;
  swap: number;
  /** Swaps at most for one double. */
  swaps: number;
  /** Walks to where the double is between them. */
  screen: boolean;
  /** Ticks between two doubles laid, from and to. */
  restMin: number;
  restMax: number;
}

const HABITS: Record<Difficulty, Habits> = {
  easy: { lay: 0.012, swap: 0.08, swaps: 1, screen: false, restMin: 240, restMax: 480 },
  normal: { lay: 0.05, swap: 0.55, swaps: 2, screen: true, restMin: 30, restMax: 100 },
  hard: { lay: 0.08, swap: 0.9, swaps: 3, screen: true, restMin: 10, restMax: 60 },
};

/** Nobody nearer than this can punish the laying of one. */
const LAY_FROM = 3.2;
/** She keeps behind a double while the foe is at least this far off and the double this young. */
const SCREEN_FROM = 3.2;
const SCREEN_AGE = 150;
const SCREEN_BACK = 1.5;
/** A double nearer the middle than this is a way out of a corner. */
const WAY_OUT = ARENA_RADIUS - 3;
/** How much farther from the foe the double has to be for changing places to take her away, and how near a dash is pressing. */
const CLEAR = 1.2;
const PRESSED = 4.5;
/** A swap to someone who has missed beside the double has to leave this much of their recovery. */
const SWAP_TIME = 12;
const BESIDE = 3.2;
/** The dash into someone far off who is held in the cardboard. */
const RUSH_IN: ComboRecipe = { name: '', steps: ['dash', 'heavy', 'light', 'light'] };

const fromDouble = (f: SimFighter, at: SimFighter): number => Math.hypot(at.x - f.doubleX, at.z - f.doubleZ);

/** Whether, as far as it has seen, this is the moment to change places. Each reason comes on one tick only. */
function wantsSwap(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const { react } = profileOf(brain.difficulty, me.id);
  // Out of a corner, whose first tick already counts as one.
  if (brain.cornered === react + 1 && Math.hypot(me.doubleX, me.doubleZ) < WAY_OUT) return true;
  // Changing places has to take her away from them.
  const away = fromDouble(me, foe) > dist + CLEAR;
  // Coming in at a dash.
  if (foe.action === 'dash') return foe.actionTick === react && away && dist < PRESSED;
  if (foe.action !== 'attack' || foe.move === null) return false;
  const def = FIGHTERS[foe.id].moves[foe.move]!;
  // A blow so slow that there is still time: let it find cardboard, or nothing.
  if (foe.actionTick === react && away && dist < def.reach + def.lunge + FIGHTER_RADIUS
    && def.startup > foe.actionTick + FIGHTERS.nell.moves.special!.startup + 1) return true;
  // One that has missed, beside the double and far from her.
  const spent = def.startup + def.active;
  return foe.actionTick === Math.max(react, spent) && spent + def.recovery - foe.actionTick >= SWAP_TIME
    && fromDouble(me, foe) <= BESIDE && dist > BESIDE;
}

/**
 * Lays a double out of reach, keeps it between them, changes places with a reason and strikes whoever is held in it. `planA`
 * counts down to the next double, `planB` the swaps made with this one.
 */
export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const { react } = profileOf(brain.difficulty, me.id);
  if (brain.planA > 0) brain.planA--;
  // A new double, by a press or a perfect guard, has had no changes yet.
  if (me.doubleTicks === 0 || me.doubleTicks >= DOUBLE_TICKS - 1) brain.planB = 0;
  if (s.phase !== 'fight' || isReeling(me) || !standing(me) || brain.leave > 0 || brain.ultWait === 0) return false;

  // Someone held in the cardboard, seen as late as anything else is.
  if (foe.caught > 0 && foe.action === 'attack' && foe.caught === CAUGHT_TICKS - react) {
    const jab = FIGHTERS[me.id].moves.light1!;
    if (dist <= jab.reach + jab.lunge) startString(brain, s, self, chooseString(brain, s, self), out);
    else if (me.dashCooldown === 0 && me.rooted === 0) startString(brain, s, self, RUSH_IN, out);
    else return false;
    brain.willGuard = false;
    brain.guardTicks = 0;
    return true;
  }
  // On the floor, as far as it has seen, they cannot punish the laying of one.
  const lies = brain.untouchable && me.doubleTicks === 0
    && (foe.action === 'getup' || (foe.action === 'down' && foe.actionTick >= react));
  if ((brain.untouchable && !lies) || brain.decoy) return false;

  if (me.doubleTicks > 0) {
    if (brain.planB < habits.swaps && ready(s as SimMatch, self) && wantsSwap(brain, s, self, dist)
      && nextRandom(brain) < habits.swap) {
      out.special = true;
      brain.planB++;
      return true;
    }
    if (!habits.screen || brain.bored || brain.planB > 0 || me.rooted > 0 || me.doubleTicks <= DOUBLE_TICKS - SCREEN_AGE
      || dist < SCREEN_FROM || foe.action !== 'run' || foe.actionTick < react) return false;
    const away = Math.hypot(me.doubleX - foe.x, me.doubleZ - foe.z) || 1;
    let x = me.doubleX + ((me.doubleX - foe.x) / away) * SCREEN_BACK;
    let z = me.doubleZ + ((me.doubleZ - foe.z) / away) * SCREEN_BACK;
    const r = Math.hypot(x, z);
    if (r > LIMIT) {
      x *= LIMIT / r;
      z *= LIMIT / r;
    }
    const to = Math.hypot(x - me.x, z - me.z);
    if (to < 0.3) return false;
    out.moveX = (x - me.x) / to;
    out.moveZ = (z - me.z) / to;
    return true;
  }

  const dashes = foe.action === 'dash' && foe.actionTick >= react;
  if (brain.planA > 0 || (dist < LAY_FROM && !lies) || dashes || !ready(s as SimMatch, self)
    || nextRandom(brain) >= habits.lay) return false;
  out.special = true;
  brain.planA = between(brain, habits.restMin, habits.restMax);
  return true;
}
