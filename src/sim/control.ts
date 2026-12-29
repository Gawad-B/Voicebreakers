/** One fighter's state machine: buttons and movement become actions. */
import type { AttackButton, InputFrame, MoveSlot, PlayerIndex, Routes } from '../core/types';
import {
  enter, frames, isDowned, isReeling, moveDef, nextAction, rollOf, specialReady, speedScale, startAttack,
} from './actions';
import { aimOf } from './aim';
import { canChase, startChase } from './chase';
import {
  ACCEL_TICKS, BUFFER_TICKS, CHASE_AIR_FROM, CHASE_TICKS, DASH_COOLDOWN, DASH_SAFE_FROM, DASH_SAFE_TO, DASH_SPEED,
  DASH_TICKS, DT, GRAB_STARTUP, GRAVITY, JUMP_SPEED, SHORT_HOP_HEIGHT, SHORT_HOP_TICKS, SIDESTEP_LEAVE_FROM, SPECIAL_COOLDOWN,
  STICK_DEAD, STICK_PRESS, STICK_REST, THROW_PRESS_GAP, WAKE_SAFE_TICKS,
} from './constants';
import { FIGHTERS } from './fighters';
import { lungeStep, turnToward, yawTo } from './physics';
import { routeOf } from './routes';
import { NEVER, other, type SimFighter, type SimMatch } from './state';
import { startStep } from './step';
import { startGrab } from './throw';
import { TRAITS } from './traits';

/** A direction pressed with the guard held all the way from rest: a sidestep or a roll to come. */
function recordStick(f: SimFighter, input: InputFrame, clock: number): void {
  const len = Math.hypot(input.moveX, input.moveZ);
  if (!input.guard) {
    f.stickReady = false;
  } else if (!Number.isFinite(len) || len < STICK_REST) {
    // As in the fight, a reading that is no number counts as a stick at rest.
    f.stickReady = true;
  } else if (len > STICK_PRESS && f.stickReady) {
    f.stickReady = false;
    f.stepAt = clock;
    f.stepX = input.moveX / len;
    f.stepZ = input.moveZ / len;
  }
}

/** Reeling, on the floor or in the air: nobody a throw could be meant for. */
const beyondThrow = (f: SimFighter): boolean => isReeling(f) || isDowned(f) || f.y > 0;

/** Light and guard together, or one close enough after the other, ask for a throw or to get out of one. */
function recordThrow(s: SimMatch, f: SimFighter, light: boolean, guard: boolean, guarding: boolean, clock: number): void {
  const held = f.action === 'held';
  if (held || isReeling(f) || isDowned(f) || f.action === 'guardHit') {
    f.boundTick = s.tick;
  } else if (f.action === 'attack' && beyondThrow(s.fighters[f === s.fighters[0] ? 1 : 0])) {
    // In the middle of a move with nobody to take, the light among them goes on with the string. Settled here, before either
    // has acted, so that the seat makes no difference.
    f.boundTick = s.tick;
    f.throwAt = NEVER;
  }
  // What was pressed on such a tick is no half of a throw afterwards.
  const since = held ? NEVER : f.boundTick;
  const both = (light && (guarding || (f.guardAt > since && s.tick - f.guardAt <= THROW_PRESS_GAP)))
    || (guard && f.lightTick > since && s.tick - f.lightTick <= THROW_PRESS_GAP);
  if (!both || f.y > 0) return;
  if (held) f.breakAsked = true;
  else if (f.boundTick !== s.tick) f.throwAt = clock;
}

export function recordButtons(s: SimMatch, f: SimFighter, input: InputFrame): void {
  // The next tick of the clock is the first a press can count on, in hit-stop or out of it.
  const clock = s.clock + 1;
  const light = input.attack && !f.heldAttack;
  const guard = input.guard && !f.heldGuard;
  recordStick(f, input, clock);
  if (input.jump && !f.heldJump) f.jumpAt = clock;
  if (light) {
    f.attackAt = clock;
    f.lightTick = s.tick;
  }
  if (input.heavy && !f.heldHeavy) f.heavyAt = clock;
  if (input.special && !f.heldSpecial) f.specialAt = clock;
  if (input.dash && !f.heldDash) f.dashAt = clock;
  if (input.tag && !f.heldTag) f.tagAt = clock;
  if (guard) f.guardAt = s.tick;
  if (input.slip && !f.heldSlip && isReeling(f)) f.slipAsked = true;
  recordThrow(s, f, light, guard, input.guard, clock);
  if (input.ult && !f.heldUlt) f.ultAt = s.tick;
  f.heldJump = input.jump;
  f.heldAttack = input.attack;
  f.heldHeavy = input.heavy;
  f.heldSpecial = input.special;
  f.heldDash = input.dash;
  f.heldGuard = input.guard;
  f.heldSlip = input.slip;
  f.heldUlt = input.ult;
  f.heldTag = input.tag;
}

/** The upward speed that tops out `rise` metres higher, with gravity stepped as `integrate` does. */
function speedFor(rise: number): number {
  const half = (GRAVITY * DT) / 2;
  return half + Math.sqrt(half * half + 2 * GRAVITY * rise);
}

/** Cuts the rise of a jump let go early, also when an attack has begun on the way. */
function shortenHop(f: SimFighter): void {
  f.hopLeft--;
  if (f.heldJump || f.y <= 0 || (f.action !== 'jump' && f.action !== 'attack')) return;
  f.vy = Math.min(f.vy, speedFor(SHORT_HOP_HEIGHT - f.y));
  f.hopLeft = 0;
}

function friction(f: SimFighter, keep: number): void {
  f.vx *= keep;
  f.vz *= keep;
}

function steer(f: SimFighter, x: number, z: number, speed: number, rate: number): void {
  const dx = x * speed - f.vx;
  const dz = z * speed - f.vz;
  const d = Math.hypot(dx, dz);
  const k = d > rate ? rate / d : 1;
  f.vx += dx * k;
  f.vz += dz * k;
}

function dashOff(f: SimFighter, x: number, z: number): void {
  if (Math.hypot(x, z) > STICK_DEAD) f.facing = Math.atan2(x, z);
  enter(f, 'dash');
  f.dashAt = NEVER;
  f.dashCooldown = DASH_TICKS + DASH_COOLDOWN;
  f.vx = Math.sin(f.facing) * DASH_SPEED;
  f.vz = Math.cos(f.facing) * DASH_SPEED;
}

function startDash(s: SimMatch, i: PlayerIndex, x: number, z: number): void {
  dashOff(s.fighters[i], x, z);
  s.events.push({ type: 'dash', who: i });
}

/** A second jump, from anywhere in the air. For a fighter whose own rule allows it. */
export function airJump(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.rooted > 0) return;
  enter(f, 'jump');
  f.jumpAt = f.throwAt = NEVER;
  f.airUsed = false;
  f.chaseLeft = f.hopLeft = 0;
  f.vy = JUMP_SPEED;
  s.events.push({ type: 'airJump', who: i });
}

/** A dash with nothing underfoot, level to its end. As after a second jump, an air string may follow. */
export function airDash(s: SimMatch, i: PlayerIndex, x: number, z: number): void {
  const f = s.fighters[i];
  if (f.rooted > 0) return;
  dashOff(f, x, z);
  f.vy = 0;
  f.airUsed = false;
  f.chaseLeft = f.hopLeft = 0;
  s.events.push({ type: 'airJump', who: i });
}

/** What only this fighter does with the buttons. True: the tick is dealt with. */
function ownWay(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): boolean {
  return TRAITS[s.fighters[i].id].control?.(s, i, input, x, z) ?? false;
}

function beginMove(s: SimMatch, i: PlayerIndex, slot: MoveSlot, x: number, z: number): void {
  const f = s.fighters[i];
  startAttack(f, TRAITS[f.id].instead?.(s, i, slot) ?? slot, slot);
  f.facing = yawTo(f, aimOf(s, i, x, z));
  if (slot === 'special') {
    f.specialAt = NEVER;
    f.specialCooldown = SPECIAL_COOLDOWN;
  }
  if (f.y === 0) friction(f, 0.3);
}

const wantsDash = (s: SimMatch, f: SimFighter): boolean =>
  f.rooted === 0 && f.dashCooldown === 0 && s.clock - f.dashAt <= BUFFER_TICKS;
const wantsSpecial = (s: SimMatch, i: PlayerIndex): boolean =>
  specialReady(s, i) && s.clock - s.fighters[i].specialAt <= BUFFER_TICKS;

/** The move a remembered button leads to from `from`, using that press up. The later press counts if it leads anywhere. */
function takeRoute(s: SimMatch, f: SimFighter, from: keyof Routes): MoveSlot | null {
  const def = FIGHTERS[f.id];
  const heavyFirst = f.heavyAt >= f.attackAt;
  for (let k = 0; k < 2; k++) {
    const button: AttackButton = heavyFirst === (k === 0) ? 'heavy' : 'light';
    if (s.clock - (button === 'heavy' ? f.heavyAt : f.attackAt) > BUFFER_TICKS) continue;
    // On the ground a light press that asked for a throw is not also a light attack.
    if (button === 'light' && f.y === 0 && f.throwAt >= f.attackAt) continue;
    const slot = routeOf(def, from, button, f.overheat > 0);
    if (slot === null) continue;
    if (button === 'heavy') f.heavyAt = NEVER;
    else f.attackAt = NEVER;
    return slot;
  }
  return null;
}

/**
 * What a remembered press makes of the move under way. A special in the air leads on as a jump does, once a jump: its own routes
 * are for the floor.
 */
function takeNext(s: SimMatch, f: SimFighter, slot: MoveSlot): MoveSlot | null {
  if (slot !== 'special' || f.y === 0) return takeRoute(s, f, slot);
  const next = f.airUsed ? null : takeRoute(s, f, 'jumping');
  if (next !== null) f.airUsed = true;
  return next;
}

/** Goes up after a launched opponent on a remembered jump or attack press, after their bounce if one is coming. */
function chase(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  if (f.rooted > 0 || !canChase(f, foe)) return;
  // Once it is asked for, what is pressed while the bounce is still to come is meant for up there.
  if (!f.chaseQueued) {
    const pressed = Math.max(f.attackAt, f.heavyAt);
    if (s.clock - f.jumpAt <= BUFFER_TICKS) f.jumpAt = NEVER;
    else if (s.clock - pressed > BUFFER_TICKS) return;
    else if (f.attackAt === pressed) f.attackAt = NEVER;
    else f.heavyAt = NEVER;
    f.throwAt = NEVER;
  }
  if (foe.bouncing) f.chaseQueued = true;
  else startChase(s, i);
}

/** Starts whatever a remembered press asks of a free fighter. False when there is nothing to start. */
function obey(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): boolean {
  const f = s.fighters[i];
  if (ownWay(s, i, input, x, z)) return true;
  if (wantsDash(s, f)) {
    startDash(s, i, x, z);
    return true;
  }
  if (f.rooted === 0 && s.clock - f.jumpAt <= BUFFER_TICKS) {
    enter(f, 'jump');
    f.jumpAt = f.throwAt = NEVER;
    f.airUsed = false;
    f.chaseLeft = 0;
    f.hopLeft = f.heldJump ? SHORT_HOP_TICKS : 0;
    f.vy = f.heldJump ? JUMP_SPEED : speedFor(SHORT_HOP_HEIGHT);
    s.events.push({ type: 'jump', who: i });
    return true;
  }
  if (wantsSpecial(s, i)) {
    beginMove(s, i, 'special', x, z);
    return true;
  }
  // A heavy pressed since the throw was asked for counts instead.
  if (s.clock - f.throwAt <= BUFFER_TICKS && f.throwAt >= f.heavyAt) {
    startGrab(s, i);
    return true;
  }
  const slot = takeRoute(s, f, 'stand');
  if (slot !== null) {
    beginMove(s, i, slot, x, z);
    return true;
  }
  if (!input.guard || f.rooted > 0 || s.clock - f.stepAt > BUFFER_TICKS) return false;
  f.stepAt = NEVER;
  return startStep(s, i);
}

/** What a free fighter does with nothing asked for: guard, then walking. */
function carryOn(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  const moving = f.rooted === 0 && Math.hypot(x, z) > STICK_DEAD;
  // Let the perfect-guard pose play out unless the player does something; a held guard still blocks meanwhile.
  if (f.action === 'perfectGuard' && f.actionTick < f.stun && (input.guard || !moving)) return;
  if (input.guard) {
    if (f.action !== 'guard') enter(f, 'guard');
    friction(f, 0.5);
    turnToward(f, yawTo(f, foe));
    return;
  }
  const speed = FIGHTERS[f.id].runSpeed * speedScale(f);
  steer(f, moving ? x : 0, moving ? z : 0, speed, speed / ACCEL_TICKS);
  if (f.rooted > 0) f.vx = f.vz = 0;
  turnToward(f, moving ? Math.atan2(x, z) : yawTo(f, foe));
  if (moving) {
    if (f.action !== 'run') enter(f, 'run');
  } else if (f.action !== 'idle' && f.action !== 'land') {
    enter(f, 'idle');
  }
}

/** Ground options from a free state. */
function act(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): void {
  if (!obey(s, i, input, x, z)) carryOn(s, i, input, x, z);
}

/** A sidestep can be left late on, for anything but the guard that was held all along. */
function leaveSidestep(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): void {
  const f = s.fighters[i];
  if (obey(s, i, input, x, z)) return;
  const raised = input.guard && s.tick - f.guardAt < f.actionTick;
  if (!raised && (input.guard || Math.hypot(x, z) <= STICK_DEAD)) return;
  enter(f, 'idle');
  carryOn(s, i, input, x, z);
}

function advanceAttack(s: SimMatch, i: PlayerIndex, x: number, z: number): void {
  const f = s.fighters[i];
  const slot = f.move!;
  const def = moveDef(f, slot);
  const startup = frames(f, def.startup);
  const active = frames(f, def.active);
  const t = f.actionTick;
  if (f.y === 0) friction(f, 0.8);
  // Guard a moment after light: the light attack that has not come out yet becomes the throw.
  const isLight = slot === 'light1' || slot === 'light2' || slot === 'light3' || slot === 'light4' || slot === 'dash';
  if (isLight && t < startup && f.y === 0 && f.attackAt === NEVER && s.clock - f.throwAt <= THROW_PRESS_GAP) {
    startGrab(s, i);
    return;
  }

  const opener = slot === 'ultOpener';
  const aim = aimOf(s, i, x, z);
  if (t <= startup) turnToward(f, yawTo(f, aim));
  if (opener) {
    if (f.rooted === 0 && t >= startup && t < startup + active) lungeStep(f, aim, def.lunge / active);
  } else if (t <= startup && def.lunge > 0 && f.rooted === 0) {
    lungeStep(f, aim, def.lunge / startup);
  }
  if (t === startup) {
    s.events.push({ type: 'swing', who: i, move: slot });
    // What is sent out or set off is not struck with as well.
    if (TRAITS[f.id].release?.(s, i, slot)) f.swingDone = true;
  }
  const over = nextAction(f);
  if (over !== null) {
    enter(f, over);
    return;
  }
  if (t < frames(f, def.cancelFrom)) return;
  // In the air a string only goes on.
  if (f.y === 0) {
    if (wantsDash(s, f)) return startDash(s, i, x, z);
    if (wantsSpecial(s, i) && slot !== 'special') return beginMove(s, i, 'special', x, z);
  }
  const next = takeNext(s, f, slot);
  if (next !== null) beginMove(s, i, next, x, z);
  else if (def.chase) chase(s, i);
}

/** A swing that has met something that is no fighter: nothing about it goes on, and nothing moves whoever threw it. */
export const standsStill = (f: SimFighter): boolean => f.caught > 0 && f.action === 'attack';

export function controlFighter(s: SimMatch, i: PlayerIndex, input: InputFrame): void {
  const f = s.fighters[i];
  const len = Math.hypot(input.moveX, input.moveZ);
  // A reading that is no number counts as a stick at rest, or the position would become none either.
  const steady = Number.isFinite(len);
  const x = !steady ? 0 : len > 1 ? input.moveX / len : input.moveX;
  const z = !steady ? 0 : len > 1 ? input.moveZ / len : input.moveZ;
  // Counted down where the bodies are moved, so that the last tick of it holds them too.
  const caught = standsStill(f);
  if (!caught) {
    f.caught = 0;
    f.actionTick++;
  }
  if (f.invulnerable > 0) f.invulnerable--;
  if (f.wakeSafe > 0) f.wakeSafe--;
  if (f.riseSafe > 0 && !isDowned(f)) f.riseSafe--;
  if (f.hopLeft > 0) shortenHop(f);
  if (caught) return;
  // Roots that take hold on the way stop it.
  if (f.rooted > 0 && f.y === 0 && (f.action === 'dash' || f.action === 'roll' || f.action === 'sidestep')) {
    enter(f, 'idle');
    f.vx = f.vz = 0;
  }
  if (f.action === 'down' && f.fallen > 0) f.fallen--;
  const next = f.action === 'attack' ? null : nextAction(f);

  switch (f.action) {
    case 'attack':
      if (f.y > 0 && ownWay(s, i, input, x, z)) return;
      advanceAttack(s, i, x, z);
      return;
    case 'dash':
      if (f.y > 0 && ownWay(s, i, input, x, z)) return;
      if (f.actionTick === DASH_SAFE_FROM) f.invulnerable = Math.max(f.riseSafe, DASH_SAFE_TO - DASH_SAFE_FROM + 1);
      if (f.y > 0) {
        const slot = f.airUsed ? null : takeRoute(s, f, 'jumping');
        if (slot !== null) {
          f.airUsed = true;
          beginMove(s, i, slot, x, z);
        } else if (next !== null) {
          enter(f, next);
          friction(f, 0.4);
        }
      } else {
        const slot = takeRoute(s, f, 'dashing');
        if (slot !== null) {
          beginMove(s, i, slot, x, z);
        } else if (next !== null) {
          enter(f, next);
          friction(f, 0.4);
          // A dash is longer than a press is remembered: a throw asked for at any time in it still comes.
          if (s.clock - f.throwAt < DASH_TICKS && f.throwAt >= f.heavyAt) f.throwAt = s.clock;
          act(s, i, input, x, z);
        }
      }
      return;
    case 'jump':
    case 'fall':
    case 'glide':
    case 'hover': {
      if (ownWay(s, i, input, x, z)) return;
      // On the way up after someone the stick does nothing.
      if (f.chaseLeft === 0 && Math.hypot(x, z) > STICK_DEAD) {
        const speed = FIGHTERS[f.id].runSpeed * speedScale(f);
        steer(f, x, z, speed, speed / (ACCEL_TICKS * 3));
        turnToward(f, Math.atan2(x, z));
      }
      if (f.airUsed || f.chaseLeft > CHASE_TICKS - CHASE_AIR_FROM) return;
      const slot = takeRoute(s, f, 'jumping');
      if (slot === null) return;
      f.airUsed = true;
      beginMove(s, i, slot, x, z);
      return;
    }
    case 'splat':
    case 'down':
      if (next !== null) enter(f, next);
      return;
    case 'slip':
      if (next === null) return;
      enter(f, next);
      break;
    case 'hit':
    case 'guardHit':
    case 'stagger':
      friction(f, 0.85);
      if (next === null) return;
      enter(f, input.guard ? 'guard' : next);
      break;
    case 'getup':
      if (next === null) return;
      enter(f, next);
      f.invulnerable = f.riseSafe || WAKE_SAFE_TICKS;
      // A blow pressed on the floor would throw all of that away on the first tick up.
      if (f.riseSafe > 0) f.attackAt = f.heavyAt = f.specialAt = f.throwAt = f.tagAt = NEVER;
      // Down twice in a row, they last through an attack: someone who only mashes would be knocked down again and again.
      if (f.knockdowns >= 2) f.wakeSafe = WAKE_SAFE_TICKS;
      break;
    case 'land':
      if (next !== null) enter(f, next);
      break;
    case 'sidestep':
      if (next === null) {
        if (f.actionTick >= SIDESTEP_LEAVE_FROM) leaveSidestep(s, i, input, x, z);
        return;
      }
      enter(f, next);
      break;
    case 'roll':
      if (next === null) {
        if (f.actionTick < rollOf(f).attackFrom) return;
        if (wantsSpecial(s, i)) return beginMove(s, i, 'special', x, z);
        const slot = takeRoute(s, f, 'stand');
        if (slot !== null) beginMove(s, i, slot, x, z);
        return;
      }
      enter(f, next);
      f.facing = yawTo(f, s.fighters[other(i)]);
      break;
    case 'grab':
      friction(f, 0.8);
      if (f.actionTick <= GRAB_STARTUP) turnToward(f, yawTo(f, s.fighters[other(i)]));
      if (next === null) return;
      enter(f, next);
      break;
    case 'throwing':
      if (next === null) return;
      enter(f, next);
      break;
    case 'idle':
    case 'run':
    case 'guard':
    case 'perfectGuard':
      break;
    default:
      return;
  }
  act(s, i, input, x, z);
}
