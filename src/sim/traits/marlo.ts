/** Marlo's own: the oil, the hover, the rush, the beam and the perfect guard that dazzles. */
import type { Difficulty, InputFrame, MatchState, MoveSlot, PlayerIndex, ShotKind } from '../../core/types';
import { nextRandom } from '../../core/math';
import { enter, frames, isAirborne, isReeling, moveDef } from '../actions';
import { aimOf } from '../aim';
import { between, type CpuBrain } from '../cpu-brain';
import { targetOf } from '../cpu-decoy';
import { standing } from '../cpu-evade';
import { profileOf, STYLES } from '../cpu-profile';
import {
  BUFFER_TICKS, DASH_TICKS, DT, SIDESTEP_CATCH_ARC, STICK_DEAD,
} from '../constants';
import { airDash } from '../control';
import { FIGHTERS } from '../fighters';
import { endShots, landShot, lineTouches, sendShot } from '../projectiles';
import { BEAM_LAST, BEAM_WON } from '../roster/marlo';
import { NEVER, other, wasUp, type SimFighter, type SimMatch, type SimProjectile } from '../state';
import { TRAITS } from '.';
import type { Flight } from './trait';

export const OIL_FULL = 100;
/** Oil a second: back with both feet on the floor, and burnt while he hovers. */
export const OIL_BACK = 12;
export const HOVER_OIL = 30;
export const HOVER_RISE = 3;
export const HOVER_CEILING = 3;
export const HOVER_SPEED = 6;
/** How fast a slam out of the hover comes down, so that it reaches someone standing. */
export const HOVER_DIVE = 8;
export const RUSH_OIL = 25;
export const RUSH_LENGTH = 8;
export const RUSH_SPEED = 22;
export const ARM_LENGTH = 1.2;
export const BEAM_OIL = 40;
export const BEAM_LENGTH = 11;
export const BEAM_RADIUS = 0.35;
export const BEAM_TICKS = 24;
export const BEAM_HITS = 3;
export const BEAM_GAP = 8;
export const CLASH_TICKS = 60;
export const DAZZLE_TICKS = 15;

/** A rush does not go into the floor. */
const RUSH_LOWEST = 0.25;
/** Farther than this nobody gets in a tick on their feet: a dash covers 0.23 m. */
const ON_FOOT = 0.3;
/** Two beams push against each other when they point this nearly at one another. */
const AGAINST = -0.9;
/** The dash is kept from him for so long at a time. */
const HELD_BACK = 2;
/** The beam is there at once; the computer is told so by a speed no dodge can use. */
const FLIGHT: Flight = { speed: 660, radius: BEAM_RADIUS };
/** In `memC`: what this flight has used up, and the rush under way. */
const RUSHED = 1;
const RUSHING = 2;
const AT_DOUBLE = 4;
const HOVERED = 8;
const SPARE = 1e-6;

/*
 * `memA` is the way left of a rush, in a beam the blows of it that have landed, and in two beams against each other the presses.
 * `memB` counts down those two beams, and in a rush it is how far off, on the level, the one he flies at stood.
 * On the beam itself `returning` says it stands against another and `hitBack` that it has won.
 */

export const shot: ShotKind = 'beam';
export const air = { dash: true } as const;

export function reset(f: SimFighter): void {
  f.own = OIL_FULL;
}

function spend(s: SimMatch, i: PlayerIndex, oil: number): void {
  const f = s.fighters[i];
  if (f.own === 0) return;
  f.own -= oil;
  if (f.own > SPARE) return;
  f.own = 0;
  s.events.push({ type: 'ownSpent', who: i });
}

/** Out of a jump, a fall or the hover, or out of an air move that has landed. */
function canLeave(f: SimFighter): boolean {
  if (f.action === 'attack') {
    return f.hitLanded && f.move !== null && f.actionTick >= frames(f, moveDef(f, f.move).cancelFrom);
  }
  // Also on the way up after someone: the rush takes that over.
  return f.action === 'hover' || f.action === 'fall' || f.action === 'jump';
}

/** Whoever changes places with their double leaves him flying at what stands there now. Nothing else turns him from them. */
function keepSpot(f: SimFighter, foe: SimFighter): void {
  if (foe.doubleTicks === 0) return;
  const x = f.x + Math.sin(f.facing) * f.memB;
  const z = f.z + Math.cos(f.facing) * f.memB;
  const foeStays = Math.hypot(foe.x - x, foe.z - z) <= ON_FOOT;
  const doubleStays = Math.hypot(foe.doubleX - x, foe.doubleZ - z) <= ON_FOOT;
  if (foeStays === doubleStays) return;
  if (doubleStays) f.memC |= AT_DOUBLE;
  else f.memC &= ~AT_DOUBLE;
}

/** One tick of the rush: at whoever it was begun at, wherever they are by now. */
function rushOn(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  const double = (f.memC & AT_DOUBLE) !== 0 && foe.doubleTicks > 0;
  const x = (double ? foe.doubleX : foe.x) - f.x;
  const y = Math.max(double ? 0 : foe.y, RUSH_LOWEST) - f.y;
  const z = (double ? foe.doubleZ : foe.z) - f.z;
  const level = Math.hypot(x, z);
  const d = Math.hypot(level, y);
  const left = Math.min(d - ARM_LENGTH, f.memA);
  // On the way to cardboard whoever stands in between is no hindrance.
  if (double) f.passing = 1;
  // Held below the dash's end, so that it lasts as long as it is under way.
  f.actionTick = Math.min(f.actionTick, DASH_TICKS - 2);
  if (left <= SPARE) {
    // Even a rush with nowhere to go is a dash for a tick.
    if (f.actionTick === 0) {
      f.vx = f.vy = f.vz = 0;
      f.facing = Math.atan2(x, z);
      f.memB = level;
      return;
    }
    // There he goes on as they do, as after going up after them, and whatever air move he likes leads from it.
    const along = !double && isAirborne(foe);
    f.vx = along ? foe.vx : 0;
    f.vy = along ? foe.vy : 0;
    f.vz = along ? foe.vz : 0;
    f.memC &= ~RUSHING;
    enter(f, 'fall');
    return;
  }
  const speed = Math.min(RUSH_SPEED, left / DT);
  f.vx = (x / d) * speed;
  f.vy = (y / d) * speed;
  f.vz = (z / d) * speed;
  f.facing = Math.atan2(x, z);
  f.memB = level * (1 - (speed * DT) / d);
  // A step that gets him there is the last one, however they move in it.
  f.memA = d - ARM_LENGTH <= RUSH_SPEED * DT ? 0 : f.memA - speed * DT;
}

export function control(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): boolean {
  const f = s.fighters[i];
  if (f.y <= 0) return false;
  // The beam is for the floor, and a press up here is not saved for the landing.
  f.specialAt = NEVER;
  if ((f.memC & RUSHING) !== 0 && f.action === 'dash') {
    keepSpot(f, s.fighters[other(i)]);
    rushOn(s, i);
    return true;
  }
  if (canLeave(f) && s.clock - f.dashAt <= BUFFER_TICKS) {
    if (f.own < RUSH_OIL - SPARE) {
      f.dashAt = NEVER;
    } else if ((f.memC & RUSHED) === 0 && f.dashCooldown === 0 && f.rooted === 0) {
      const double = aimOf(s, i, x, z) !== s.fighters[other(i)];
      spend(s, i, RUSH_OIL);
      airDash(s, i, x, z);
      f.memC |= RUSHED | RUSHING | (double ? AT_DOUBLE : 0);
      f.memA = RUSH_LENGTH;
      rushOn(s, i);
      return true;
    }
  }
  if (f.action === 'hover' && (!input.jump || f.own === 0)) {
    enter(f, 'fall');
    f.vy = 0;
  } else if (f.action === 'fall' && input.jump && f.own > 0 && f.y <= HOVER_CEILING && f.rooted === 0) {
    enter(f, 'hover');
    f.memC |= HOVERED;
  }
  // Every tick, whatever has pushed at him since the last.
  const room = Math.max(0, (HOVER_CEILING - f.y) / DT);
  if (f.action === 'hover') {
    f.vy = Math.min(HOVER_RISE, room);
    const fast = Math.hypot(f.vx, f.vz);
    if (fast > HOVER_SPEED) {
      f.vx *= HOVER_SPEED / fast;
      f.vz *= HOVER_SPEED / fast;
    }
    if (Math.hypot(x, z) <= STICK_DEAD) f.vx = f.vz = 0;
  } else if ((f.memC & HOVERED) !== 0) {
    // Nor does a blow he lands up there carry him higher.
    f.vy = Math.min(f.vy, room);
  }
  return false;
}

/** The hover steers slower than the run. A swing begins as an attack, so it is as quick as any. */
export function haste(f: SimFighter): number {
  return f.action === 'hover' ? HOVER_SPEED / FIGHTERS.marlo.runSpeed : 1;
}

export function instead(s: SimMatch, i: PlayerIndex, slot: MoveSlot): MoveSlot {
  const f = s.fighters[i];
  if (f.action === 'hover') f.vy = slot === 'slam' ? -HOVER_DIVE : 0;
  return slot;
}

export function ready(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  return f.y <= 0 && f.own >= BEAM_OIL - SPARE;
}

export function flight(slot: MoveSlot): Flight | null {
  return slot === 'special' ? FLIGHT : null;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  const f = s.fighters[i];
  spend(s, i, BEAM_OIL);
  f.memA = f.memB = 0;
  sendShot(s, i, shot, 0, BEAM_RADIUS).reach = BEAM_LENGTH;
  return true;
}

export function during(s: SimMatch, i: PlayerIndex, slot: MoveSlot): void {
  if (slot !== 'special') return;
  const f = s.fighters[i];
  f.vx = f.vz = 0;
  if (f.memB > 0) {
    // Against the other beam: he stands, and every fresh press counts.
    if (f.specialAt !== NEVER) {
      f.memA++;
      f.specialAt = NEVER;
    }
    f.memB--;
    f.actionTick = frames(f, moveDef(f, slot).startup);
  }
  // The third blow opens the way out, by a dash and nothing else.
  if (f.memB > 0 || f.memA < BEAM_HITS) f.dashCooldown = Math.max(f.dashCooldown, HELD_BACK);
}

const casting = (f: SimFighter): boolean => f.action === 'attack' && f.move === 'special';

function otherBeam(s: SimMatch, owner: PlayerIndex): SimProjectile | null {
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (p.owner !== owner && p.kind === shot && !p.gone && casting(s.fighters[p.owner])) return p;
  }
  return null;
}

/** Whether `b` stands in the line of `a`. */
function inLine(a: SimProjectile, b: SimProjectile): boolean {
  const along = (b.x - a.x) * a.dirX + (b.z - a.z) * a.dirZ;
  const aside = Math.abs((b.x - a.x) * a.dirZ - (b.z - a.z) * a.dirX);
  return along > 0 && along <= BEAM_LENGTH && aside <= a.radius + b.radius;
}

function meet(s: SimMatch, a: SimProjectile, b: SimProjectile): void {
  const x = (a.x + b.x) / 2;
  const z = (a.z + b.z) / 2;
  for (const beam of [a, b] as const) {
    const f = s.fighters[beam.owner];
    f.memA = 0;
    f.memB = CLASH_TICKS;
    f.specialAt = NEVER;
    beam.returning = true;
    beam.reach = Math.hypot(a.x - b.x, a.z - b.z) / 2;
    beam.tick = 0;
  }
  s.events.push({ type: 'shotClash', winner: null, x, y: a.y, z });
}

/** More presses win; with as many, both beams part. The loser's goes out. */
function settle(s: SimMatch, a: SimProjectile, b: SimProjectile): void {
  const mine = s.fighters[a.owner].memA;
  const theirs = s.fighters[b.owner].memA;
  const winner = mine === theirs ? null : mine > theirs ? a.owner : b.owner;
  s.events.push({ type: 'shotClash', winner, x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 });
  for (const beam of [a, b] as const) {
    s.fighters[beam.owner].memA = 0;
    beam.returning = false;
    beam.reach = BEAM_LENGTH;
    if (beam.owner === winner) beam.hitBack = true;
    else beam.gone = true;
  }
}

export function fly(s: SimMatch, p: SimProjectile): boolean {
  const owner = s.fighters[p.owner];
  if (!casting(owner)) return false;
  const rival = otherBeam(s, p.owner);
  if (owner.memB > 0) {
    if (rival) {
      p.tick = 0;
      return true;
    }
    // The other has been taken out of it: this one runs on.
    owner.memA = owner.memB = 0;
    p.returning = false;
    p.reach = BEAM_LENGTH;
  }
  if (rival && p.returning) {
    settle(s, p, rival);
    if (p.gone) return false;
    p.tick = 1;
  } else if (rival && !rival.returning && !p.hitBack && !rival.hitBack
    && p.dirX * rival.dirX + p.dirZ * rival.dirZ <= AGAINST && inLine(p, rival) && inLine(rival, p)) {
    meet(s, p, rival);
    return true;
  }
  p.returning = false;
  const on = other(p.owner);
  if (p.hitBack) {
    if (p.hits === 0 && lineTouches(s, on, p, BEAM_WON)) {
      p.hits = BEAM_HITS;
      landShot(s, p.owner, 'special', BEAM_WON, BEAM_WON.damage, p.x - p.dirX, p.z - p.dirZ);
    }
  } else if (p.hits < BEAM_HITS && (p.tick - 1) % BEAM_GAP === 0) {
    const last = p.hits === BEAM_HITS - 1;
    const def = last ? BEAM_LAST : moveDef(owner, 'special');
    if (lineTouches(s, on, p, def)) {
      p.hits++;
      landShot(s, p.owner, 'special', def, def.damage, p.x - p.dirX, p.z - p.dirZ);
    }
  }
  return p.tick <= BEAM_TICKS;
}

export function landed(s: SimMatch, by: PlayerIndex, slot: MoveSlot): void {
  if (slot === 'special') s.fighters[by].memA++;
}

/** Hit or thrown, the lamp goes out. */
export function struck(s: SimMatch, on: PlayerIndex): void {
  endShots(s, on, shot);
  const f = s.fighters[on];
  f.memB = 0;
  f.memC &= ~RUSHING;
}

export function parried(s: SimMatch, _who: PlayerIndex, against: PlayerIndex): number {
  const foe = s.fighters[against];
  if (foe.action === 'stagger') foe.stun += DAZZLE_TICKS;
  return 0;
}

const onHisFeet = (f: SimFighter): boolean =>
  f.y === 0 && f.action !== 'launched' && f.action !== 'down' && f.action !== 'getup' && f.action !== 'held' && !casting(f);

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  // The oil is the limit, not a wait.
  f.specialCooldown = 0;
  if (f.action !== 'dash') f.memC &= ~RUSHING;
  if (!casting(f) && (f.memC & RUSHING) === 0) f.memB = 0;
  if (f.y === 0) f.memC &= ~(RUSHED | HOVERED | AT_DOUBLE);
  if (f.action === 'hover') spend(s, i, HOVER_OIL * DT);
  else if (f.own < OIL_FULL && onHisFeet(f)) {
    f.own += OIL_BACK * DT;
    if (f.own < OIL_FULL - SPARE) return;
    f.own = OIL_FULL;
    s.events.push({ type: 'ownFull', who: i });
  }
}

/** How readily the computer does each of these: chances each tick it could, or once for each opening. */
interface Habits {
  /** Takes off for no other reason than to come down on them. */
  swoop: number;
  /** Goes up over a sweep or a root. */
  over: number;
  /** Rushes at someone far off who has just missed. */
  rush: number;
  beam: number;
  /** Against another beam, the share of its chances to press that it takes. */
  mash: number;
  /** The oil at which it lets go and comes down. */
  keep: number;
  /** Ticks between two flights or beams, from and to. */
  restMin: number;
  restMax: number;
}

const HABITS: Record<Difficulty, Habits> = {
  easy: { swoop: 0.004, over: 0.1, rush: 0.12, beam: 0.01, mash: 0.25, keep: 5, restMin: 220, restMax: 420 },
  normal: { swoop: 0.05, over: 0.3, rush: 0.25, beam: 0.03, mash: 0.6, keep: 25, restMin: 60, restMax: 150 },
  hard: { swoop: 0.1, over: 0.65, rush: 0.85, beam: 0.05, mash: 0.95, keep: 25, restMin: 40, restMax: 110 },
};

/** How near on the floor it takes off from. */
const SWOOP_FROM = 1.5;
const SWOOP_TO = 6;
/** How near it wants a foe before it rushes at them. */
const RUSH_FROM = 3.5;
const RUSH_TO = 8.5;
/** A miss has to leave at least this much of its recovery. */
const RUSH_TIME = 8;
/** It does not take off with less than this to spare over what it keeps. */
const SPARE_OIL = 25;
/** It comes down from this near, after at least so long in the air. */
const DIVE_NEAR = 2;
const DIVE_AFTER = 24;
/** In the air it swings from this near, and no higher above the foe than this. */
const STRIKE_NEAR = 2.3;
const STRIKE_HEIGHT = 1.3;
/** Given up, whatever it was doing. */
const LONGEST_PLAN = 240;

function toward(out: InputFrame, x: number, z: number): void {
  const d = Math.hypot(x, z) || 1;
  out.moveX = x / d;
  out.moveZ = z / d;
}

/** The hover is jump held down, and a held button has to be said to the computer's hands each tick. */
function holdJump(brain: CpuBrain, out: InputFrame): void {
  brain.heldJump = false;
  out.jump = true;
}

/** One tick in the air. `planB` above 0 is a flight to hover and dive, below 0 one to rush. */
function fliesOn(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const { react } = profileOf(brain.difficulty, me.id);
  const at = targetOf(brain, foe);
  // Someone who has left the floor stands there until that is seen.
  const height = wasUp(foe, react) ? at.y : 0;
  const fresh = s.tick % 2 === 0;
  if (dist > 0.9) toward(out, at.x - me.x, at.z - me.z);
  if (me.action === 'attack') {
    if (!me.hitLanded || !fresh) return;
    if (me.move === 'air2') out.heavy = true;
    else out.attack = true;
    return;
  }
  const near = dist <= STRIKE_NEAR && Math.abs(me.y - height) <= STRIKE_HEIGHT;
  if (me.action === 'dash') {
    out.attack = near && fresh;
    return;
  }
  if (brain.planB < 0) {
    if ((me.memC & RUSHED) === 0 && me.y > 0 && me.own >= RUSH_OIL) out.dash = true;
    else if (near && !me.airUsed) out.attack = fresh;
    return;
  }
  const busy = foe.action === 'attack' && foe.move !== null && foe.actionTick >= react
    && foe.actionTick < FIGHTERS[foe.id].moves[foe.move]!.startup;
  if (!me.airUsed && dist <= DIVE_NEAR && brain.planB > DIVE_AFTER && !busy) {
    // From the hover it dives; on the way down it waits until the slam can reach.
    if (me.action === 'hover' || me.y - height <= HOVER_CEILING * 0.7) {
      out.heavy = fresh;
      return;
    }
  }
  if (me.own > habits.keep) holdJump(brain, out);
}

export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const p = profileOf(brain.difficulty, me.id);
  if (brain.planA > 0) brain.planA--;
  if (isReeling(me) || me.action === 'stagger' || me.action === 'down' || me.action === 'getup') brain.planB = 0;
  if (s.phase !== 'fight') return false;
  if (casting(me) && me.memB > 0) {
    out.special = s.tick % 2 === 0 && nextRandom(brain) < habits.mash;
    return true;
  }

  if (brain.planB !== 0) {
    brain.planB += Math.sign(brain.planB);
    const ticks = Math.abs(brain.planB);
    if ((me.y === 0 && me.action !== 'jump' && ticks > 3) || ticks > LONGEST_PLAN) {
      brain.planB = 0;
      return false;
    }
    fliesOn(brain, s, self, dist, out);
    return true;
  }

  if (!standing(me) || brain.leave > 0 || brain.untouchable || brain.decoy || brain.ultWait === 0) return false;
  // What has only just begun has not been seen yet.
  const def = foe.action === 'attack' && foe.move !== null && foe.actionTick >= p.react ? FIGHTERS[foe.id].moves[foe.move]! : null;

  // Over a sweep or a root, weighed on the one tick it is seen.
  if (def && foe.actionTick === p.react && me.rooted === 0 && me.own >= habits.keep + SPARE_OIL) {
    const low = TRAITS[foe.id].flight?.(foe.move!, foe)?.low === true;
    const sweep = def.halfArc >= SIDESTEP_CATCH_ARC && dist < def.reach + def.lunge + 1;
    if ((low || sweep) && nextRandom(brain) < habits.over) {
      out.jump = true;
      brain.planB = 1;
      brain.planA = between(brain, habits.restMin, habits.restMax);
      return true;
    }
  }
  if (brain.planA > 0) return false;

  if (def && foe.actionTick >= def.startup + def.active && def.startup + def.active + def.recovery - foe.actionTick >= RUSH_TIME
    && dist >= RUSH_FROM && dist <= RUSH_TO && me.own >= RUSH_OIL && me.dashCooldown === 0 && me.rooted === 0) {
    if (nextRandom(brain) >= habits.rush) {
      brain.planA = habits.restMin;
      return false;
    }
    out.jump = true;
    toward(out, foe.x - me.x, foe.z - me.z);
    brain.planB = -1;
    brain.planA = between(brain, habits.restMin, habits.restMax);
    return true;
  }
  // A blow coming at him is answered like anyone's.
  if (def && dist < 3) return false;

  const guarded = brain.guardAge > p.react;
  const style = STYLES[me.id];
  if (!guarded && dist > style.specialFrom && dist <= style.specialTo && ready(s as SimMatch, self) && !wasUp(foe, p.react)
    && nextRandom(brain) < habits.beam) {
    out.special = true;
    brain.planA = between(brain, habits.restMin, habits.restMax);
    return true;
  }
  if (dist >= SWOOP_FROM && dist <= SWOOP_TO && me.rooted === 0 && me.own >= habits.keep + 2 * SPARE_OIL && !wasUp(foe, p.react)
    && nextRandom(brain) < habits.swoop) {
    out.jump = true;
    toward(out, foe.x - me.x, foe.z - me.z);
    brain.planA = between(brain, habits.restMin, habits.restMax);
    brain.planB = 1;
    return true;
  }
  return false;
}
