/** Tavi's own: pace, the short roll, the Through Train and the perfect guard that fills the pace, and how the computer uses them. */
import type { Difficulty, InputFrame, MatchState, MoveDef, MoveSlot, PlayerIndex } from '../../core/types';
import { angleDelta, nextRandom } from '../../core/math';
import { attackTicks, evades, frames, isAirborne, isDowned, isGuarding, isReeling, isTouchable, moveDef } from '../actions';
import { between, type CpuBrain } from '../cpu-brain';
import { standing } from '../cpu-evade';
import { MOVES, profileOf } from '../cpu-profile';
import { startString } from '../cpu-string';
import { ARENA_RADIUS, BUFFER_TICKS, DT, FIGHTER_RADIUS, TOUCH_DISTANCE } from '../constants';
import { FIGHTERS } from '../fighters';
import { distance, yawTo } from '../physics';
import { NEVER, other, wasUp, type SimFighter, type SimMatch } from '../state';
import { TRAITS } from '.';
import type { Flight, Roll, Weight } from './trait';

export const PACE_RUN = 18;
export const PACE_ROLL = 12;
export const PACE_HIT = 5;
export const PACE_GUARDED = 2;
export const PACE_HOP = 4;
/** Ticks without any of these before it drains, and what it then loses a second. */
export const IDLE_GRACE = 60;
export const DRAIN = 60;
export const HURT_COST = 15;
export const THROWN_COST = 30;
/** Quick from above the first until down to the second. */
export const HOT_ABOVE = 70;
export const COOL_AT = 65;
export const HASTE = 1.08;

/** Shorter than everybody's and free, ending in an attack from tick 18. */
export const roll: Roll = { ticks: 22, cost: 0, attackFrom: 18 };
/** Ticks after a roll in which another cannot begin. With fewer, several fighters' computers could not catch one who only rolls. */
export const ROLL_GAP = 10;

export const RUSH_SPEED = 26;
export const RUSH_LENGTH = 6;
export const BEHIND = 1.1;
export const TRAIN_WAIT = 120;
export const MISS_RECOVERY = 16;
/** What is left of the move once the strike has landed: the rest of the hold is for the string. */
export const HIT_LEFT = 6;
/** How far to the side of the line someone is still run into, and how near in front a guard or a double stops the run. */
export const LANE = 1;
export const STOP_SHORT = 1;

const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;
const SPARE = 1e-9;
const RUSH_STEP = RUSH_SPEED * DT;

/*
 * `memA` counts the ticks without anything that keeps the pace, `memB` the metres the train would have come by now with nothing
 * in its way. In `memC`: the flags below, from `WAIT` up the ticks until the next roll, and from `STASH` up, only from `control`
 * to `tick`, the age of a roll press held back.
 */
const HOT = 1;
const RUNNING = 4;
const CAUGHT = 8;
const MISSED = 16;
const PASSED = 32;
const WAIT = 32 * 2;
const STASH = WAIT * 32;
const TRAIN_FLAGS = RUNNING | CAUGHT | MISSED | PASSED;

function keptUp(f: SimFighter, amount: number): void {
  f.own += amount;
  // Counted up again on this very tick.
  f.memA = -1;
}

export function landed(s: SimMatch, by: PlayerIndex, slot: MoveSlot): void {
  const f = s.fighters[by];
  keptUp(f, PACE_HIT);
  if (slot === 'special' && f.action === 'attack' && f.move === 'special') {
    f.actionTick = Math.max(f.actionTick, attackTicks(f, moveDef(f, slot)) - HIT_LEFT);
  }
}

export function blocked(s: SimMatch, by: PlayerIndex): void {
  keptUp(s.fighters[by], PACE_GUARDED);
}

/** Taken off here and brought within bounds by the tick, so that a trade comes to the same from either seat. */
export function struck(s: SimMatch, on: PlayerIndex): void {
  const f = s.fighters[on];
  f.own -= s.fighters[other(on)].action === 'throwing' ? THROWN_COST : HURT_COST;
  f.memC &= ~RUNNING;
}

export function parried(s: SimMatch, who: PlayerIndex): number {
  const f = s.fighters[who];
  keptUp(f, 100);
  return 0;
}

export function haste(f: SimFighter): number {
  // Only swings: the run is 8.2 at any pace. A move is begun as an attack, so it gets this.
  return (f.memC & HOT) !== 0 && f.action === 'attack' ? HASTE : 1;
}

/** Whether the direction pressed would be a roll and not a sidestep, as `startStep` reads it. */
function pressedRoll(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  const yaw = yawTo(f, s.fighters[other(i)]);
  return Math.abs(f.stepX * Math.sin(yaw) + f.stepZ * Math.cos(yaw)) >= Math.SQRT1_2 - SPARE;
}

export function control(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  // The train is for the floor, and a press up there is not saved for the landing.
  if (f.y > 0) f.specialAt = NEVER;
  // Too soon after the last roll: for this tick the press is kept from the sim.
  if (f.memC >= WAIT && f.action !== 'roll' && s.clock - f.stepAt <= BUFFER_TICKS && pressedRoll(s, i)) {
    f.memC += (s.clock - f.stepAt + 1) * STASH;
    f.stepAt = NEVER;
  }
  return false;
}

export function ready(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  return f.y <= 0 && f.rooted === 0 && f.specialCooldown === 0;
}

const FLIGHT: Flight = { speed: RUSH_SPEED, radius: LANE - FIGHTER_RADIUS };

export function flight(slot: MoveSlot): Flight | null {
  return slot === 'special' ? FLIGHT : null;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  const f = s.fighters[i];
  f.memB = 0;
  f.memC = (f.memC & ~TRAIN_FLAGS) | RUNNING;
  return true;
}

/** Metres from `f` to the wall going this way. */
function toWall(f: SimFighter, sin: number, cos: number): number {
  const out = f.x * sin + f.z * cos;
  return Math.max(0, Math.sqrt(Math.max(0, out * out + LIMIT * LIMIT - f.x * f.x - f.z * f.z)) - out);
}

/** Sets this tick's way, which is gone when the bodies are moved: both have chosen theirs by then. */
function ride(f: SimFighter, length: number): void {
  const sin = Math.sin(f.facing);
  const cos = Math.cos(f.facing);
  const go = length > 0 ? Math.min(length, toWall(f, sin, cos)) : length;
  f.vx = (sin * go) / DT;
  f.vz = (cos * go) / DT;
}

/** The run is over and the blow is struck from where it ends, this tick on. */
function strikeNow(f: SimFighter, at: SimFighter | null): void {
  f.memC &= ~RUNNING;
  // Whoever it has ended up in is moved clear before the blow stops the clock.
  f.passing = 0;
  f.swingDone = false;
  f.actionTick = frames(f, moveDef(f, 'special').startup);
  if (at !== null) f.facing = Math.atan2(at.x - f.x - f.vx * DT, at.z - f.z - f.vz * DT);
}

function runOut(f: SimFighter): void {
  f.memC &= ~RUNNING;
  f.actionTick = Math.max(f.actionTick, attackTicks(f, moveDef(f, 'special')) - MISS_RECOVERY);
}

function faces(a: SimFighter, b: SimFighter): boolean {
  return Math.abs(angleDelta(a.facing, yawTo(a, b))) <= Math.PI / 2;
}

/** One tick of the train. */
function rushOn(s: SimMatch, i: PlayerIndex, def: MoveDef): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  if (f.rooted > 0) {
    f.vx = f.vz = 0;
    runOut(f);
    return;
  }
  // Through them: the two do not push each other apart.
  f.passing = 1;
  f.pushTicks = 0;
  // The count of the move stands while the run lasts.
  f.actionTick = frames(f, def.startup);
  const sin = Math.sin(f.facing);
  const cos = Math.cos(f.facing);
  const along = (foe.x - f.x) * sin + (foe.z - f.z) * cos;
  const room = toWall(f, sin, cos);
  const left = RUSH_LENGTH - f.memB;
  const step = Math.min(RUSH_STEP, left);
  // Counted whether it gets on or not, so that nothing can make it last.
  f.memB += RUSH_STEP;
  if ((f.memC & CAUGHT) === 0) {
    const inLane = Math.abs((foe.x - f.x) * cos - (foe.z - f.z) * sin) <= LANE;
    const catchable = (f.memC & MISSED) === 0 && inLane && isTouchable(foe) && !isAirborne(foe);
    if (foe.doubleTicks > 0) {
      const ahead = (foe.doubleX - f.x) * sin + (foe.doubleZ - f.z) * cos;
      const aside = Math.abs((foe.doubleX - f.x) * cos - (foe.doubleZ - f.z) * sin);
      if (ahead > 0 && aside <= LANE && ahead - step <= STOP_SHORT && !(catchable && along > 0 && along < ahead)) {
        ride(f, Math.max(0, ahead - STOP_SHORT));
        strikeNow(f, null);
        return;
      }
    }
    if (catchable && along > 0 && along - step <= STOP_SHORT && isGuarding(foe) && faces(foe, f)) {
      ride(f, Math.max(0, along - STOP_SHORT));
      strikeNow(f, foe);
      return;
    }
    // It does not get to them, or comes to its end where they lie: it stops in front and does not end inside them.
    const short = along > left + SPARE || (isDowned(foe) && along > Math.min(left, room) - TOUCH_DISTANCE);
    if ((f.memC & MISSED) === 0 && inLane && short && along > 0 && along - step <= STOP_SHORT) {
      ride(f, along - STOP_SHORT);
      runOut(f);
      return;
    }
    // Level with them or past on this step.
    if ((f.memC & MISSED) === 0 && inLane && along <= step + SPARE && along > -TOUCH_DISTANCE) {
      f.memC |= !catchable || evades(foe, def) ? MISSED : CAUGHT;
    }
  }
  if ((f.memC & CAUGHT) !== 0) {
    if (room < along + TOUCH_DISTANCE) {
      // Their back is to the wall, or has come to it since, and there is no room behind them: it stops in front.
      ride(f, along - STOP_SHORT);
      strikeNow(f, foe);
      return;
    }
    const through = along + BEHIND;
    ride(f, Math.max(0, Math.min(RUSH_STEP, through)));
    // However they get about, it does not run on after them for ever.
    if (through <= RUSH_STEP + SPARE || f.memB >= RUSH_LENGTH + BEHIND - SPARE) {
      f.memC |= PASSED;
      strikeNow(f, foe);
    }
    return;
  }
  ride(f, step);
  if (room <= step + SPARE || f.memB >= RUSH_LENGTH - SPARE) runOut(f);
}

export function during(s: SimMatch, i: PlayerIndex, slot: MoveSlot): void {
  if (slot !== 'special') return;
  const f = s.fighters[i];
  if ((f.memC & RUNNING) !== 0) rushOn(s, i, moveDef(f, slot));
  else f.vx = f.vz = 0;
}

export function weigh(s: SimMatch, by: PlayerIndex, slot: MoveSlot, _def: MoveDef, out: Weight): void {
  if (slot === 'special' && (s.fighters[by].memC & PASSED) !== 0) out.accent = 'behind';
}

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  let active = false;
  // A press held back is given back as old as it is: it ages like any other, and a newer one takes its place.
  const held = Math.floor(f.memC / STASH);
  if (held > 0) {
    f.stepAt = s.clock - held + 1;
    f.memC %= STASH;
  }
  // Whatever has begun since, by them or to them, counts instead of it.
  const waits = f.action === 'idle' || f.action === 'run' || f.action === 'guard' || f.action === 'land';
  if (f.memC >= WAIT && !waits && f.stepAt <= s.clock - f.actionTick) f.stepAt = NEVER;
  if (f.action === 'roll') {
    // Counted from the tick it ends on.
    f.memC += (ROLL_GAP - Math.floor(f.memC / WAIT)) * WAIT;
    active = f.actionTick === 0;
    if (active) f.own += PACE_ROLL;
  } else if (f.memC >= WAIT) {
    f.memC -= WAIT;
  }
  // Going up after someone is no hop: the chase is already counting.
  if (f.action === 'jump' && f.actionTick === 0 && f.chaseLeft === 0) {
    f.own += PACE_HOP;
    active = true;
  }
  if (f.action === 'run') {
    active = true;
    // Bobbing is a skill, but not while nobody can answer it.
    if (!isDowned(foe) && s.phase === 'fight') f.own += PACE_RUN * DT;
  }
  if (active) f.memA = 0;
  else if (f.memA <= IDLE_GRACE) f.memA++;
  if (f.memA > IDLE_GRACE) f.own -= DRAIN * DT;
  f.own = Math.max(0, Math.min(100, f.own));

  if ((f.memC & HOT) === 0 && f.own > HOT_ABOVE + SPARE) {
    f.memC |= HOT;
    s.events.push({ type: 'ownFull', who: i });
  } else if ((f.memC & HOT) !== 0 && f.own <= COOL_AT + SPARE) {
    f.memC &= ~HOT;
    s.events.push({ type: 'ownSpent', who: i });
  }
  // One more than is left is taken off on the next tick.
  f.specialCooldown = Math.min(f.specialCooldown, TRAIN_WAIT - 1);
  if (f.action !== 'attack' || f.move !== 'special') f.memC &= ~TRAIN_FLAGS;
  // Each tick of the run sets its own way, so none is left to slide on if the fight stops here.
  else f.vx = f.vz = 0;
}

/** How readily the computer does each of these: chances each tick it could, or once for each opening. */
interface Habits {
  /** The train at someone who has missed or sends something out. */
  train: number;
  /** Getting away again after a string. */
  leave: number;
  hop: number;
  roll: number;
  /** Stops and looks about. */
  look: number;
}

const HABITS: Record<Difficulty, Habits> = {
  easy: { train: 0.25, leave: 0.3, hop: 0.015, roll: 0.002, look: 0.012 },
  normal: { train: 0.6, leave: 0.6, hop: 0.1, roll: 0.03, look: 0 },
  hard: { train: 0.9, leave: 0.75, hop: 0.15, roll: 0.04, look: 0 },
};

/** It runs out of a stand after this long, and after the second number even under a blow. */
const STILL = 18;
const STILL_MOST = 27;
/** `planB` from here up counts the ticks it has stood. */
const STOOD = 2;
const LEAVE_FROM = 14;
const LEAVE_TO = 34;
const LOOK_FROM = 40;
const LOOK_TO = 90;
/** The train is for someone this far off. */
const TRAIN_FROM = 1.5;
const TRAIN_TO = 5.5;
/** Rolls in from here. */
const ROLL_FROM = 2.2;
const ROLL_TO = 3.8;
const WALL_NEAR = 3;

/** Away from the foe and round them, and off the wall. */
function getAway(brain: CpuBrain, me: SimFighter, foe: SimFighter, dist: number, out: InputFrame): void {
  const ux = (me.x - foe.x) / dist;
  const uz = (me.z - foe.z) / dist;
  let x = ux - uz * brain.strafe;
  let z = uz + ux * brain.strafe;
  if (Math.hypot(me.x, me.z) > ARENA_RADIUS - WALL_NEAR) {
    x = -uz * brain.strafe - me.x / ARENA_RADIUS;
    z = ux * brain.strafe - me.z / ARENA_RADIUS;
  }
  const length = Math.hypot(x, z) || 1;
  out.moveX = x / length;
  out.moveZ = z / length;
}

/** Ticks the foe still has to sit through what they are doing. */
function openFor(foe: SimFighter, def: MoveDef): number {
  return def.startup + def.active + def.recovery - foe.actionTick;
}

/**
 * Comes in by hop, roll or run, leaves again after a string, and sends the train through someone who has missed or is sending
 * something out. `planA` counts down the getting away, or up to nothing the looking about; `planB` is a roll asked for, 1
 * toward the foe and -1 away, or from `STOOD` up how long it has stood.
 */
export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const { react } = profileOf(brain.difficulty, me.id);
  if (s.phase !== 'fight' || isReeling(me) || me.action === 'stagger' || me.action === 'down' || me.action === 'getup') {
    brain.planA = brain.planB = 0;
    return false;
  }
  const reach = FIGHTERS[me.id].moves.light1!.reach;

  // Out of the end of a roll with a kick.
  if (me.action === 'roll') {
    brain.planB = 0;
    if (me.actionTick < roll.attackFrom - 1 || dist > reach + FIGHTER_RADIUS || brain.untouchable) return false;
    out.attack = true;
    return true;
  }
  // One cut short by the end of a round, or by an ultimate, is nothing to get away from.
  if (s.phaseTick === 0) brain.run.step = 0;
  // A string is over: away again.
  if (brain.run.step > 1) {
    brain.run.step = 0;
    if (nextRandom(brain) < habits.leave) brain.planA = between(brain, LEAVE_FROM, LEAVE_TO);
  }
  if (!standing(me) || brain.leave > 0 || brain.ultWait === 0) return false;

  const def = foe.action === 'attack' && foe.move !== null && foe.move !== 'ultOpener' && foe.actionTick >= react
    ? FIGHTERS[foe.id].moves[foe.move]! : null;
  // Each opening is weighed on the one tick it is seen.
  if (def && !brain.untouchable && !brain.decoy && dist >= TRAIN_FROM && dist <= TRAIN_TO && ready(s as SimMatch, self)) {
    // What has been sent is let go by first: nobody runs into it.
    const sent = TRAITS[foe.id].flight?.(foe.move!, foe);
    const passed = sent ? def.startup + Math.ceil(dist / (sent.speed * DT)) : 0;
    const seen = Math.max(react, def.startup + def.active, passed);
    const needed = FIGHTERS[me.id].moves.special!.startup + Math.ceil((dist + BEHIND) / RUSH_STEP);
    if (foe.actionTick === seen && openFor(foe, def) >= needed && nextRandom(brain) < habits.train) {
      brain.planA = brain.planB = 0;
      brain.willGuard = false;
      brain.guardTicks = 0;
      // Return to Sender: the train and a string behind it.
      startString(brain, s, self, FIGHTERS[me.id].combos[1]!, out);
      return true;
    }
  }
  // Never rooted to the spot.
  const standingStill = habits.look === 0 && (me.action === 'idle' || me.action === 'guard') && brain.planA === 0;
  if (brain.planB >= STOOD && !standingStill) brain.planB = 0;
  if (standingStill && (brain.planB === 0 || brain.planB >= STOOD)) {
    brain.planB = brain.planB === 0 ? STOOD : brain.planB + 1;
    const stood = brain.planB - STOOD;
    const threatened = def !== null && dist < def.reach + def.lunge && foe.actionTick < def.startup + def.active;
    if (stood >= STILL_MOST || (stood >= STILL && !threatened)) {
      brain.planB = 0;
      brain.guardTicks = 0;
      brain.willGuard = false;
      brain.strafe = -brain.strafe;
      brain.planA = between(brain, LEAVE_FROM, LEAVE_TO);
    }
  }
  // A blow coming at them is answered like anyone's.
  if (def && brain.planA === 0 && dist < def.reach + def.lunge + 1) return false;

  if (brain.planA < 0) {
    brain.planA++;
    return true;
  }
  if (brain.planB === 1 || brain.planB === -1) {
    out.guard = true;
    if (brain.heldGuard && me.action === 'guard') {
      out.moveX = ((foe.x - me.x) / distance(me, foe)) * brain.planB;
      out.moveZ = ((foe.z - me.z) / distance(me, foe)) * brain.planB;
      brain.meansStep = true;
      brain.planB = 0;
    }
    return true;
  }
  if (brain.planA > 0) {
    brain.planA--;
    getAway(brain, me, foe, dist, out);
    if (brain.planA === 0 && nextRandom(brain) < habits.roll * 10) brain.planB = -1;
    return true;
  }
  if (brain.untouchable || brain.decoy) return false;
  if (nextRandom(brain) < habits.look) {
    brain.planA = -between(brain, LOOK_FROM, LOOK_TO);
    return true;
  }
  if (dist >= ROLL_FROM && dist <= ROLL_TO && !wasUp(foe, react) && nextRandom(brain) < habits.roll) {
    brain.planB = 1;
    out.guard = true;
    return true;
  }
  if (dist >= MOVES.hopNear && dist <= MOVES.hopFar && brain.hop === 0 && me.action !== 'guard' && nextRandom(brain) < habits.hop) {
    // The short hop into a kick is everybody's: it carries on from here.
    brain.hop = MOVES.hopLimit;
  }
  return false;
}
