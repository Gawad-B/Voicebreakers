/** The computer opponent. It only presses buttons, and reads the match the way a player sees it. */
import type { FighterState, InputFrame, MatchState, MoveDef, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { evade, standing, watchEvade } from './cpu-evade';
import { grabAfterBlock, grapple, grapplePlan, watchGrapple } from './cpu-grapple';
import type { CpuBrain } from './cpu-brain';
import { between } from './cpu-brain';
import { chooseString, pickCombo } from './cpu-choose';
import {
  ARENA_RADIUS, BUFFER_TICKS, GRAB_ACTIVE, GRAB_RECOVERY, GRAB_STARTUP, METER_MAX, SIDESTEP_LEAVE_FROM, STICK_REST,
  THROW_PRESS_GAP,
} from './constants';
import { dashClear } from './cpu-dash';
import { pointAt, targetOf, watchDouble } from './cpu-decoy';
import { defend, ESCAPE_RANGE, isStunned } from './cpu-defend';
import { profileOf, STYLES } from './cpu-profile';
import { notice, slipNow } from './cpu-slip';
import { endString, playString, startString } from './cpu-string';
import { carryOn, changeNow, watchTeams } from './cpu-tag';
import { isReeling, specialReady } from './actions';
import { FIGHTERS } from './fighters';
import { other, wasUp, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';

export { createCpu, type CpuBrain } from './cpu-brain';
export { cpuPower } from './cpu-profile';

/** After so many ticks without an attack by the foe it takes the first step whatever they might do. */
const CALM = 60;

/** True when the foe is not open and their quicker jab already reaches, so a swing started now loses the trade. */
function outpaced(brain: CpuBrain, jab: MoveDef, foe: FighterState, foeDef: MoveDef | undefined, dist: number): boolean {
  // Whoever has just come on is taken for the one before them until that is seen.
  const theirs = FIGHTERS[brain.foeId ?? foe.id].moves.light1!;
  if (theirs.startup >= jab.startup || dist > theirs.reach + theirs.lunge) return false;
  const spent = foeDef !== undefined && foe.actionTick >= foeDef.startup + foeDef.active;
  return !spent && foe.action !== 'hit' && foe.action !== 'stagger' && foe.action !== 'land';
}

const isFreeNow = (f: FighterState): boolean =>
  standing(f) || (f.action === 'sidestep' && f.actionTick >= SIDESTEP_LEAVE_FROM);

/** Acts on what it chose to do after a slip or a block. True while that is all it does. */
function answer(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  if (brain.answer === null) return false;
  const me = s.fighters[self];
  const foe = s.fighters[other(self)];
  if (brain.answerIn > 0) {
    brain.answerIn--;
    return true;
  }
  const away = brain.answer === 'dash' && me.dashCooldown === 0;
  // A dash also gets it out of its own swing, from where that can be cancelled.
  const cancels = away && me.action === 'attack' && me.y === 0 && me.actionTick + 1 >= FIGHTERS[me.id].moves[me.move!]!.cancelFrom;
  if (!cancels && !isFreeNow(me)) return true;
  if (grabAfterBlock(brain, s, self)) {
    brain.answer = null;
    return true;
  }
  // A strike waits for a swing already under way to pass, or it walks into it.
  const swing = foe.action === 'attack' && foe.move !== null ? FIGHTERS[foe.id].moves[foe.move] : undefined;
  if (brain.answer === 'strike' && swing && foe.actionTick < swing.startup + swing.active) return true;
  if (away) {
    dashClear(brain, me, me.x - foe.x, me.z - foe.z, out);
  } else if (brain.answer !== 'strike') {
    brain.guardTicks = between(brain, 15, 35);
  } else if (dist < ESCAPE_RANGE && (!brain.untouchable || brain.blind)) {
    startString(brain, s, self, chooseString(brain, s, self), out);
  } else {
    brain.rest = 0;
  }
  brain.answer = null;
  return true;
}

function think(brain: CpuBrain, s: MatchState, self: PlayerIndex, out: InputFrame): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  // What it does about the foe's own doings goes by where they really are, what it does to them by where it takes them to be.
  const real = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
  const at = targetOf(brain, foe);
  const dx = at.x - me.x;
  const dz = at.z - me.z;
  const dist = Math.hypot(dx, dz) || 1;
  const ux = dx / dist;
  const uz = dz / dist;
  const free = isFreeNow(me);
  if (brain.rest > 0) brain.rest--;
  if (brain.retreat > 0) brain.retreat--;
  if (me.partner !== null || foe.partner !== null) watchTeams(brain, s, self);

  if (me.meter < METER_MAX) brain.ultWait = -1;
  else if (brain.ultWait < 0) brain.ultWait = 60 + Math.floor(nextRandom(brain) * 150);
  // That someone who has lost a round is no longer safe is noticed as late as anything else.
  else if (foe.riseSafe > 0) brain.ultWait = Math.max(brain.ultWait - 1, p.react + 1);
  else if (brain.ultWait > 0) brain.ultWait--;

  // Someone who does nothing is not waited for, and someone who runs is caught.
  brain.waited = me.action === 'attack' || me.action === 'throwing' || me.action === 'held' || isStunned(me) || isStunned(foe)
    ? 0 : brain.waited + 1;
  brain.bored = brain.waited > p.patience && brain.calm > CALM;
  if (brain.bored) brain.rest = brain.retreat = brain.guardTicks = 0;

  notice(brain, s, self);
  if (slipNow(brain, s, self, out)) return;
  if (isReeling(me) || me.action === 'stagger' || me.action === 'down' || me.action === 'getup') {
    brain.striking = brain.wasBlocked = false;
    brain.answer = brain.evade = null;
    brain.grabWalk = brain.hop = 0;
  }
  if (me.fallen > 0 || foe.fallen > 0) {
    dropPlans(brain);
    if (me.fallen === 0) waitFor(brain, me, foe, p.pace, out);
    return;
  }
  brain.lull = -1;
  watchEvade(brain, s, self, real);
  watchGrapple(brain, s, self, real);
  if (grapple(brain, s, self, out)) return;
  if (changeNow(brain, s, self, real, out) || carryOn(brain, s, self, real, out)) return;
  if (brain.striking) {
    playString(brain, s, self, out);
    return;
  }
  if (answer(brain, s, self, dist, out)) return;
  if (TRAITS[me.id].plan?.(brain, s, self, dist, out)) return;
  if (s.phase === 'fight' && (evade(brain, s, self, real, out) || grapplePlan(brain, s, self, real, out))) return;
  if (defend(brain, s, self, real, out)) return;

  // Someone who cannot be touched is not swung at, unless it has not noticed. Nor is someone stepping or rolling out of the way.
  const stepping = foe.action === 'sidestep' || foe.action === 'roll';
  const open = (!brain.untouchable || brain.blind) && brain.leave === 0 && (!stepping || brain.difficulty === 'easy');
  if (brain.ultWait === 0 && s.phase === 'fight' && free && dist < 8 && open) {
    out.ult = true;
    return;
  }
  if (me.action === 'attack') return;

  const foeDef = foe.action === 'attack' && foe.move !== null ? FIGHTERS[foe.id].moves[foe.move] : undefined;
  const first = FIGHTERS[me.id].moves.light1!;
  // A blow or a reach for a throw that met nothing leaves them open until it is over.
  const spent = foe.action === 'grab' ? GRAB_STARTUP + GRAB_ACTIVE : foeDef ? foeDef.startup + foeDef.active : -1;
  if (spent >= 0 && foe.actionTick >= spent && foe.actionTick >= p.react) {
    const left = spent + (foeDef ? foeDef.recovery : GRAB_RECOVERY) - foe.actionTick;
    if (!brain.punishSeen && open && left > first.startup && dist < first.reach + first.lunge) {
      // Decided during blockstun too, so the answer comes out as soon as it is free.
      if (!free && me.action !== 'guardHit') return;
      brain.punishSeen = true;
      if (nextRandom(brain) < p.punish) {
        startString(brain, s, self, chooseString(brain, s, self), out);
        return;
      }
    }
  } else {
    brain.punishSeen = false;
  }

  if (nextRandom(brain) < 0.012) brain.strafe = -brain.strafe;
  const share = me.hp / me.maxHp;
  if (brain.retreat === 0 && !brain.bored && share < 0.3 && foe.hp / foe.maxHp > share && nextRandom(brain) < 0.008) {
    brain.retreat = 45 + Math.floor(nextRandom(brain) * 45);
  }

  const style = STYLES[me.id];
  const sideX = uz * brain.strafe;
  const sideZ = -ux * brain.strafe;
  let toward = 0;
  let side = 0.6;
  if (dist > style.far) {
    toward = 1;
    side = 0.35;
  } else if (dist < style.close) {
    toward = -0.8;
  }
  if (brain.retreat > 0) {
    toward = -1;
    side = 0.7;
  }
  const pace = brain.bored ? 1 : p.pace;
  out.moveX = (ux * toward + sideX * side) * pace;
  out.moveZ = (uz * toward + sideZ * side) * pace;
  if (Math.hypot(me.x, me.z) > ARENA_RADIUS - 3) {
    out.moveX -= me.x / ARENA_RADIUS;
    out.moveZ -= me.z / ARENA_RADIUS;
  }

  if (brain.bored && me.action === 'dash') {
    // Out of the dash itself: by its end someone who runs would be gone again.
    const lunge = FIGHTERS[me.id].moves.dash!;
    if (open && dist <= lunge.reach + lunge.lunge) {
      out.attack = true;
      brain.rest = between(brain, p.restMin, p.restMax);
    }
    return;
  }
  if (!free || brain.retreat > 0) return;
  if (me.dashCooldown === 0 && (brain.bored ? dist > style.poke : dist > 4 && nextRandom(brain) < style.rush)) {
    out.dash = true;
    out.moveX = ux;
    out.moveZ = uz;
  } else if (brain.rest === 0 && dist <= style.poke && open) {
    if (brain.calm > CALM || !outpaced(brain, first, foe, foeDef, dist) || nextRandom(brain) < p.trade) {
      startString(brain, s, self, chooseString(brain, s, self), out);
    } else if (me.dashCooldown === 0 && nextRandom(brain) < 0.5) {
      dashClear(brain, me, -ux + sideX * 0.4, -uz + sideZ * 0.4, out);
    } else {
      brain.guardTicks = between(brain, 15, 35);
    }
  } else if (brain.rest === 0 && dist > style.specialFrom && dist < style.specialTo && specialReady(s, self) && open) {
    brain.rest = p.restMin;
    if (nextRandom(brain) >= p.special || foe.action === 'guard') return;
    // From out here a combo that opens with the special, if it knows one; otherwise just the special.
    const combo = pickCombo(brain, s, self, 'special');
    if (combo) startString(brain, s, self, combo, out);
    else out.special = true;
  }
}

/** So far it stands off from someone who lies after a lost round, and about so far it goes round them, at this share of full stick. */
const ROOM = 3;
const ROUND = 3.5;
const WALK = 0.5;
/** How often it stands there for a moment first, and for how long, from and to. */
const LULL = 0.5;
const LULL_FROM = 12;
const LULL_TO = 30;

/** A lost round cuts off whatever either of them was in the middle of. */
function dropPlans(brain: CpuBrain): void {
  brain.striking = brain.wasBlocked = brain.willGuard = brain.meets = false;
  brain.answer = brain.evade = brain.escape = null;
  brain.grabWalk = brain.hop = brain.guardTicks = brain.threatTicks = brain.planA = brain.planB = brain.run.step = 0;
  brain.slipAt = -1;
  // Nobody but an easy one swings on at someone who has just gone down before its eyes.
  brain.blind = brain.difficulty === 'easy';
}

/** The time until someone who lies after a lost round is up again: some room first, then a moment's rest or a walk round them. */
function waitFor(brain: CpuBrain, me: FighterState, foe: FighterState, pace: number, out: InputFrame): void {
  if (brain.lull < 0) {
    brain.lull = nextRandom(brain) < LULL ? between(brain, LULL_FROM, LULL_TO) : 0;
    if (nextRandom(brain) < 0.5) brain.strafe = -brain.strafe;
  }
  const dist = Math.hypot(me.x - foe.x, me.z - foe.z) || 1;
  if (dist < ROOM) giveRoom(brain, me, foe, pace, out);
  else if (brain.lull > 0) brain.lull--;
  else goRound(brain, me, foe, dist, out);
}

function goRound(brain: CpuBrain, me: FighterState, foe: FighterState, dist: number, out: InputFrame): void {
  const ux = (me.x - foe.x) / dist;
  const uz = (me.z - foe.z) / dist;
  // Back the other way where the wall is.
  if (Math.hypot(me.x, me.z) > ARENA_RADIUS - 1 && (uz * me.x - ux * me.z) * brain.strafe > 0) brain.strafe = -brain.strafe;
  const off = Math.max(-1, Math.min(1, ROUND - dist));
  const x = uz * brain.strafe + ux * off;
  const z = -ux * brain.strafe + uz * off;
  const length = Math.hypot(x, z);
  out.moveX = (x / length) * WALK;
  out.moveZ = (z / length) * WALK;
}

/** Steps back, round along the wall where there is no room behind. */
function giveRoom(brain: CpuBrain, me: FighterState, foe: FighterState, pace: number, out: InputFrame): void {
  const dist = Math.hypot(me.x - foe.x, me.z - foe.z) || 1;
  let x = (me.x - foe.x) / dist;
  let z = (me.z - foe.z) / dist;
  const r = Math.hypot(me.x, me.z);
  if (r > ARENA_RADIUS - ROOM && x * me.x + z * me.z > 0) {
    x = (-me.z / r) * brain.strafe - me.x / r / 2;
    z = (me.x / r) * brain.strafe - me.z / r / 2;
  }
  out.moveX = x * pace;
  out.moveZ = z * pace;
}

/** No accidents: buttons and stick that the sim would read as a throw, a sidestep or a roll that was not meant stay up. */
function holdBack(brain: CpuBrain, s: MatchState, me: SimFighter, out: InputFrame): void {
  if (me.y === 0 && !brain.meansGrab) {
    if (out.attack && (out.guard || s.tick - brain.guardPressAt <= THROW_PRESS_GAP)) out.attack = false;
    // Held by a blow there is no throw to make of it, so a guard may go up at once.
    if (out.guard && !brain.heldGuard && !isReeling(me) && s.tick - brain.lightPressAt <= THROW_PRESS_GAP) out.guard = false;
  }
  if (out.guard && brain.heldGuard && !brain.meansStep && Math.hypot(out.moveX, out.moveZ) >= STICK_REST) out.moveX = out.moveZ = 0;
}

/** What runs along the floor stays in the hand while the foe, as far as it has seen, is off it. A string that waits for it is given up. */
function keepLow(brain: CpuBrain, s: MatchState, self: PlayerIndex, out: InputFrame): void {
  if (!out.special) return;
  const me = s.fighters[self] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  if (!TRAITS[me.id].flight?.('special', me)?.low || !wasUp(s.fighters[other(self)] as SimFighter, p.react)) return;
  out.special = false;
  endString(brain, p);
}

export function cpuInput(brain: CpuBrain, s: MatchState, self: PlayerIndex, out: InputFrame): void {
  out.moveX = out.moveZ = 0;
  out.jump = out.attack = out.heavy = out.special = out.dash = out.guard = out.slip = out.ult = out.tag = false;
  brain.meansGrab = brain.meansStep = false;
  watchDouble(brain, s.fighters[self] as SimFighter, s.fighters[other(self)] as SimFighter);
  if (s.phase === 'fight' || s.phase === 'ultOpener') {
    think(brain, s, self, out);
    pointAt(brain, s.fighters[self] as SimFighter, s.fighters[other(self)] as SimFighter, out);
  } else {
    brain.threatTicks = brain.guardTicks = brain.hitsSeen = brain.calm = brain.airTicks = brain.waited = brain.slipSeenIn = brain.unseen = 0;
    brain.meets = brain.untouchable = false;
    brain.grabWait = brain.passive = brain.grabWalk = brain.leave = brain.guarding = brain.blowAge = brain.cornered = 0;
    brain.hop = brain.guardAge = brain.hopWait = 0;
    brain.grabbing = brain.wasBlocked = brain.held = brain.evading = false;
    brain.evade = null;
    brain.breakAt = -1;
    brain.grabFrom = Infinity;
    brain.planA = brain.planB = 0;
    brain.willGuard = brain.striking = brain.slipped = brain.foeSlipped = false;
    brain.escape = brain.answer = null;
    brain.carry = 0;
    brain.slipHit = brain.slipAt = -1;
  }

  const len = Math.hypot(out.moveX, out.moveZ);
  if (len > 1) {
    out.moveX /= len;
    out.moveZ /= len;
  }
  // The sim acts on presses, so a button must come up before it can go down again.
  if (brain.heldJump) out.jump = false;
  if (brain.heldAttack) out.attack = false;
  if (brain.heldHeavy) out.heavy = false;
  if (brain.heldSpecial) out.special = false;
  if (brain.heldDash) out.dash = false;
  if (brain.heldSlip) out.slip = false;
  if (brain.heldUlt) out.ult = false;
  keepLow(brain, s, self, out);
  const me = s.fighters[self] as SimFighter;
  holdBack(brain, s, me, out);
  // Let go too soon, a jump would be a short hop: held until that is past, and while the press still waits to be used.
  if (brain.heldJump && brain.hop === 0 && (me.hopLeft > 0 || (s as SimMatch).clock - me.jumpAt <= BUFFER_TICKS)) out.jump = true;
  if (out.guard && !brain.heldGuard) brain.guardPressAt = s.tick;
  if (out.attack && !brain.heldAttack) brain.lightPressAt = s.tick;
  brain.heldJump = out.jump;
  brain.heldAttack = out.attack;
  brain.heldHeavy = out.heavy;
  brain.heldSpecial = out.special;
  brain.heldDash = out.dash;
  brain.heldGuard = out.guard;
  brain.heldSlip = out.slip;
  brain.heldUlt = out.ult;
  brain.heldTag = out.tag;
}
