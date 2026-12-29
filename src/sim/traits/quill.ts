/** Quill's own: the second jump, the air dash and the glide, the two kites and the perfect guard that calls them back. */
import type { Difficulty, InputFrame, MatchState, MoveDef, MoveSlot, PlayerIndex, ShotKind } from '../../core/types';
import { nextRandom } from '../../core/math';
import { enter, frames, isReeling, moveDef, startAttack } from '../actions';
import { aimOf } from '../aim';
import { between, type CpuBrain } from '../cpu-brain';
import { chooseString } from '../cpu-choose';
import { pressStep, standing } from '../cpu-evade';
import { profileOf } from '../cpu-profile';
import { startString } from '../cpu-string';
import { BUFFER_TICKS, DASH_TICKS, DT, ROLL_COST, STICK_DEAD } from '../constants';
import { airDash, airJump } from '../control';
import { FIGHTERS } from '../fighters';
import { yawTo } from '../physics';
import { circleTouches, endShots, HAND_HEIGHT, landShot, sendShot } from '../projectiles';
import { NEVER, other, type SimFighter, type SimMatch, type SimProjectile } from '../state';
import type { Flight, Weight } from './trait';

export const AIR_JUMP_SPEED = 7.6;
export const AIR_DASH_LENGTH = 3;
export const GLIDE_FALL = 2.2;
export const GLIDE_SPEED = 5;
export const KITE_SPEED = 10;
export const KITE_RANGE = 9;
export const KITE_RADIUS = 0.45;
/** Radians a second. */
export const KITE_TURN = Math.PI / 2;
export const KITE_BACK_TICKS = 240;
export const KITE_GAP = 20;
export const BEHIND_HOLD = 8;

const AIR_DASH_SPEED = AIR_DASH_LENGTH / (DASH_TICKS * DT);
const SHOULDER = 1.4;
/** The kite skims the floor and does not go into it. */
const LOWEST = 0.3;
/** It comes from behind when it flies within 60 degrees of the way the foe looks. */
const BEHIND_COS = 0.5;
/** What a swing out of the air dash keeps of its speed, as the end of a dash does. */
const DASH_KEPT = 0.4;
const FLIGHT: Flight = { speed: KITE_SPEED, radius: KITE_RADIUS };
/** In `memC`: what this flight has used up, and that the kite now landing comes from behind. */
const JUMPED = 1;
const DASHED = 2;
const BEHIND = 4;

export const shot: ShotKind = 'kite';
export const air = { jump: true, dash: true } as const;

export function reset(f: SimFighter): void {
  f.own = 2;
}

/** Out of a jump, a fall or a glide, or out of an air move that has landed. */
function canLeave(f: SimFighter): boolean {
  if (f.action === 'attack') {
    return f.hitLanded && f.move !== null && f.actionTick >= frames(f, moveDef(f, f.move).cancelFrom);
  }
  // On the way up after someone nothing interrupts.
  return f.action === 'glide' || f.action === 'fall' || (f.action === 'jump' && f.chaseLeft === 0);
}

function sendFromAir(s: SimMatch, i: PlayerIndex, x: number, z: number): void {
  const f = s.fighters[i];
  startAttack(f, 'special');
  f.facing = yawTo(f, aimOf(s, i, x, z));
  f.specialAt = NEVER;
}

export function control(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): boolean {
  const f = s.fighters[i];
  if (f.y <= 0) return false;
  if (f.action === 'glide' && !input.jump) enter(f, 'fall');
  if (!canLeave(f)) return false;
  const stick = Math.hypot(x, z) > STICK_DEAD;
  if ((f.memC & DASHED) === 0 && f.rooted === 0 && f.dashCooldown === 0 && s.clock - f.dashAt <= BUFFER_TICKS) {
    f.memC |= DASHED;
    airDash(s, i, x, z);
    f.vx = Math.sin(f.facing) * AIR_DASH_SPEED;
    f.vz = Math.cos(f.facing) * AIR_DASH_SPEED;
    return true;
  }
  if ((f.memC & JUMPED) === 0 && f.rooted === 0 && s.clock - f.jumpAt <= BUFFER_TICKS) {
    f.memC |= JUMPED;
    airJump(s, i);
    f.vy = AIR_JUMP_SPEED;
    // With the stick at rest the way they were going is kept.
    if (stick) {
      f.vx = x * FIGHTERS.quill.runSpeed;
      f.vz = z * FIGHTERS.quill.runSpeed;
      f.facing = Math.atan2(x, z);
    }
    return true;
  }
  if (s.clock - f.specialAt <= BUFFER_TICKS && f.move !== 'special' && ready(s, i)) {
    sendFromAir(s, i, x, z);
    return true;
  }
  if (f.action === 'fall' && input.jump) {
    enter(f, 'glide');
    const fast = Math.hypot(f.vx, f.vz);
    if (fast > GLIDE_SPEED) {
      f.vx *= GLIDE_SPEED / fast;
      f.vz *= GLIDE_SPEED / fast;
    }
  }
  // On every tick of it, whatever has pushed at them since the last.
  if (f.action === 'glide') f.vy = -GLIDE_FALL;
  return false;
}

/** The glide steers slower than the run. A swing begins as an attack, so it is as quick as any. */
export function haste(f: SimFighter): number {
  return f.action === 'glide' ? GLIDE_SPEED / FIGHTERS.quill.runSpeed : 1;
}

/** A swing out of the air dash does not carry its whole speed on. */
export function instead(s: SimMatch, i: PlayerIndex, slot: MoveSlot): MoveSlot {
  const f = s.fighters[i];
  if (f.action === 'dash' && f.y > 0) {
    f.vx *= DASH_KEPT;
    f.vz *= DASH_KEPT;
  }
  return slot;
}

/** The time since a kite was sent shows on its clock, so the gap needs no memory of its own. */
export function ready(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  const latest = KITE_BACK_TICKS + 1 - KITE_GAP;
  return f.own > 0 && f.memA <= latest && f.memB <= latest;
}

export function flight(slot: MoveSlot): Flight | null {
  return slot === 'special' ? FLIGHT : null;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  const f = s.fighters[i];
  if (f.own === 0) return true;
  f.own--;
  // One more than the wait, as the clocks run on this very tick.
  if (f.memA === 0) f.memA = KITE_BACK_TICKS + 1;
  else f.memB = KITE_BACK_TICKS + 1;
  const foe = s.fighters[other(i)];
  const k = sendShot(s, i, shot, KITE_SPEED, KITE_RADIUS);
  k.y = f.y + SHOULDER;
  // Up or down to them as well.
  const rise = foe.y + HAND_HEIGHT - k.y;
  const level = Math.hypot(foe.x - f.x, foe.z - f.z);
  const long = Math.hypot(level, rise) || 1;
  k.dirX *= level / long;
  k.dirZ *= level / long;
  k.dirY = rise / long;
  return true;
}

/** Turns the kite toward the foe, by no more than it can in a tick. */
function steer(k: SimProjectile, foe: SimFighter): void {
  const x = foe.x - k.x;
  const y = foe.y + HAND_HEIGHT - k.y;
  const z = foe.z - k.z;
  const d = Math.hypot(x, y, z);
  if (d < 1e-6) return;
  const off = Math.acos(Math.max(-1, Math.min(1, (k.dirX * x + k.dirY * y + k.dirZ * z) / d)));
  const turn = KITE_TURN * DT;
  if (off <= turn) {
    k.dirX = x / d;
    k.dirY = y / d;
    k.dirZ = z / d;
    return;
  }
  const sin = Math.sin(off);
  // Straight behind, every way round is as short: it goes round on the level.
  if (sin < 1e-6) {
    const level = Math.hypot(k.dirX, k.dirZ) || 1;
    const sideX = k.dirZ / level;
    const sideZ = -k.dirX / level;
    k.dirX = k.dirX * Math.cos(turn) + sideX * Math.sin(turn);
    k.dirZ = k.dirZ * Math.cos(turn) + sideZ * Math.sin(turn);
    k.dirY *= Math.cos(turn);
    return;
  }
  const keep = Math.sin(off - turn) / sin;
  const add = Math.sin(turn) / sin / d;
  k.dirX = k.dirX * keep + x * add;
  k.dirY = k.dirY * keep + y * add;
  k.dirZ = k.dirZ * keep + z * add;
}

export function fly(s: SimMatch, k: SimProjectile): boolean {
  const owner = s.fighters[k.owner];
  const on = other(k.owner);
  const foe = s.fighters[on];
  steer(k, foe);
  const step = KITE_SPEED * DT;
  k.x += k.dirX * step;
  k.y = Math.max(LOWEST, k.y + k.dirY * step);
  k.z += k.dirZ * step;
  k.reach += step;
  const def = moveDef(owner, 'special');
  if (circleTouches(s, on, k.x, k.y, k.z, KITE_RADIUS, def)) {
    const level = Math.hypot(k.dirX, k.dirZ) || 1;
    const along = (k.dirX * Math.sin(foe.facing) + k.dirZ * Math.cos(foe.facing)) / level;
    // For `weigh`, which `landShot` asks at once.
    if (along >= BEHIND_COS) owner.memC |= BEHIND;
    landShot(s, k.owner, 'special', def, def.damage, k.x - k.dirX, k.z - k.dirZ);
    owner.memC &= ~BEHIND;
    return false;
  }
  return k.reach + step <= KITE_RANGE + 1e-9;
}

export function weigh(s: SimMatch, by: PlayerIndex, slot: MoveSlot, _def: MoveDef, out: Weight): void {
  if (slot !== 'special' || (s.fighters[by].memC & BEHIND) === 0) return;
  out.hold = BEHIND_HOLD;
  out.accent = 'behind';
}

function bothBack(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.own === 2) return;
  f.own = 2;
  s.events.push({ type: 'ownFull', who: i });
}

export function parried(s: SimMatch, who: PlayerIndex): number {
  const f = s.fighters[who];
  endShots(s, who, shot);
  f.memA = f.memB = 0;
  bothBack(s, who);
  return 0;
}

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  // The kites set the pace, not a cooldown.
  f.specialCooldown = 0;
  if (f.y === 0) f.memC &= ~(JUMPED | DASHED);
  let back = 0;
  if (f.memA > 0 && --f.memA === 0) back++;
  if (f.memB > 0 && --f.memB === 0) back++;
  if (back === 0) return;
  if (f.own + back >= 2) bothBack(s, i);
  else f.own += back;
}


/** How readily the computer does each of these: chances each tick it could begin, or once each flight. */
interface Habits {
  swoop: number;
  send: number;
  /** A second jump or an air dash on the way down. */
  again: number;
  glide: number;
  /** Walks round a kite it has sent. */
  round: number;
  /** Ticks between two flights, from and to. */
  restMin: number;
  restMax: number;
}

const HABITS: Record<Difficulty, Habits> = {
  easy: { swoop: 0.014, send: 0.008, again: 0.8, glide: 0.2, round: 0, restMin: 200, restMax: 360 },
  normal: { swoop: 0.06, send: 0.06, again: 0.75, glide: 0.6, round: 0.6, restMin: 30, restMax: 100 },
  hard: { swoop: 0.08, send: 0.08, again: 0.9, glide: 0.9, round: 0.9, restMin: 20, restMax: 70 },
};

/** How near on the floor it flies in from, and sends a kite from. */
const SWOOP_FROM = 1.4;
const SWOOP_TO = 5.5;
const SEND_FROM = 2.8;
const SEND_TO = 8.5;
/** How near beside the foe it passes, and how far beyond them it goes. */
const PASS = 2;
/** It rolls through them from this near, while the kite is at least so far off them. */
const ROLL_NEAR = 2.6;
const ROLL_IN_TIME = 2.2;
/** In the air it swings from this near, and no higher above the foe than this. */
const STRIKE_NEAR = 2.3;
const STRIKE_HEIGHT = 1.3;
/** Given up, whatever it was doing. */
const LONGEST_PLAN = 200;

function toward(out: InputFrame, x: number, z: number): void {
  const d = Math.hypot(x, z) || 1;
  out.moveX = x / d;
  out.moveZ = z / d;
}

/** Its own kite that is still flying, if there is one. */
function flying(s: MatchState, self: PlayerIndex): SimProjectile | undefined {
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = (s as SimMatch).projectiles[k]!;
    if (p.owner === self && p.kind === shot) return p;
  }
  return undefined;
}

/**
 * One tick in the air: in on the foe from above, again when the first way down falls short, and away on the wind from someone who
 * waits below.
 */
function swoop(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const fresh = s.tick % 2 === 0;
  if (dist > 0.6) toward(out, foe.x - me.x, foe.z - me.z);
  if (me.action === 'attack') {
    if (!me.hitLanded || !fresh) return;
    // Higher once more in the middle of the string.
    if (me.move === 'air2' && (me.memC & JUMPED) === 0 && me.actionTick % 4 < 2 && brain.difficulty !== 'easy') out.jump = true;
    else out.attack = true;
    return;
  }
  const waiting = brain.guardAge >= profileOf(brain.difficulty, me.id).react;
  // A way down that met nothing leaves them over someone standing ready, like a guard does.
  const missed = me.airUsed && !me.hitLanded && foe.y === 0;
  if ((waiting || missed) && (me.action === 'glide' || (me.action === 'fall' && nextRandom(brain) < habits.glide * 0.2))) {
    out.jump = true;
    toward(out, me.x - foe.x, me.z - foe.z);
    return;
  }
  const rising = me.action === 'jump' && me.vy > 0;
  if (!me.airUsed && dist <= STRIKE_NEAR && me.y - foe.y <= STRIKE_HEIGHT && !waiting) {
    out.attack = fresh;
    return;
  }
  // Weighed once, as the fall begins.
  if (rising || me.action === 'dash' || me.vy < -1 || me.vy > 0 || nextRandom(brain) >= habits.again) return;
  if (dist > STRIKE_NEAR && (me.memC & DASHED) === 0) out.dash = true;
  else if ((me.memC & JUMPED) === 0) out.jump = true;
}

/** One tick of walking round, so that the kite comes from one side and Quill from the other. */
function around(brain: CpuBrain, s: MatchState, self: PlayerIndex, kite: SimProjectile, dist: number, out: InputFrame): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)];
  const level = Math.hypot(kite.dirX, kite.dirZ) || 1;
  const ux = kite.dirX / level;
  const uz = kite.dirZ / level;
  const rx = me.x - foe.x;
  const rz = me.z - foe.z;
  // Past them as the kite sees it, or there in a moment.
  if (standing(me) && rx * ux + rz * uz > dist * 0.5) {
    brain.planB = 0;
    startString(brain, s, self, chooseString(brain, s, self), out);
    return;
  }
  // Close by, and with the kite still a way off, straight through them: they turn after Quill and show it their back.
  const late = Math.hypot(foe.x - kite.x, foe.z - kite.z) < ROLL_IN_TIME;
  if (!late && standing(me) && dist <= ROLL_NEAR && foe.y === 0 && !me.guardBroken && me.guardStamina >= ROLL_COST) {
    out.guard = true;
    if (brain.heldGuard && me.action === 'guard') pressStep(brain, me, foe, 'roll', out);
    return;
  }
  // Else round the side it is already on.
  const side = rx * uz - rz * ux >= 0 ? 1 : -1;
  toward(out, foe.x + uz * side * PASS + ux * PASS - me.x, foe.z - ux * side * PASS + uz * PASS - me.z);
  if (me.dashCooldown === 0 && dist > ROLL_NEAR) out.dash = true;
}

/**
 * Flies in from above, or sends a kite and walks round it. `planA` counts down to the next time, `planB` the ticks of a flight,
 * or below zero those of a walk round.
 */
export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const p = profileOf(brain.difficulty, me.id);
  if (brain.planA > 0) brain.planA--;
  if (isReeling(me) || me.action === 'stagger' || me.action === 'down' || me.action === 'getup') brain.planB = 0;
  if (s.phase !== 'fight') return false;

  if (brain.planB > 0) {
    brain.planB++;
    if ((me.y === 0 && me.action !== 'jump' && brain.planB > 3) || brain.planB > LONGEST_PLAN) {
      brain.planB = 0;
      return false;
    }
    swoop(brain, s, self, dist, out);
    return true;
  }
  // A blow coming at them on the floor is answered like anyone's.
  const threatened = foe.action === 'attack' && foe.actionTick >= p.react && dist < 3;
  if (brain.planB < 0) {
    brain.planB--;
    const kite = flying(s, self);
    const gone = -brain.planB > (FIGHTERS.quill.moves.special!.startup + 4) && !kite;
    if (gone || threatened || brain.decoy || -brain.planB > LONGEST_PLAN) {
      brain.planB = 0;
      return false;
    }
    // As soon as the throw lets go: a dash out of it, or on foot.
    const letGo = me.action === 'attack' && me.move === 'special' && me.actionTick + 1 >= moveDef(me, 'special').cancelFrom;
    if (kite && (letGo || standing(me))) around(brain, s, self, kite, dist, out);
    return true;
  }

  if (!standing(me) || brain.planA > 0 || brain.leave > 0 || brain.untouchable || brain.decoy || brain.ultWait === 0
    || threatened || foe.y > 0 || foe.action === 'down') return false;
  const guarded = foe.action === 'guard' || foe.action === 'guardHit';
  if (!guarded && dist >= SEND_FROM && dist <= SEND_TO && ready(s as SimMatch, self) && nextRandom(brain) < habits.send) {
    out.special = true;
    brain.planA = between(brain, habits.restMin, habits.restMax);
    if (nextRandom(brain) < habits.round) brain.planB = -1;
    return true;
  }
  if (dist >= SWOOP_FROM && dist <= SWOOP_TO && me.rooted === 0 && nextRandom(brain) < habits.swoop) {
    out.jump = true;
    toward(out, foe.x - me.x, foe.z - me.z);
    brain.planA = between(brain, habits.restMin, habits.restMax);
    brain.planB = 1;
    return true;
  }
  return false;
}
