/** Small shared helpers for reading and changing what a fighter is doing. */
import type { FighterAction, FighterState, MatchState, MoveDef, MoveSlot, PlayerIndex } from '../core/types';
import {
  DASH_TICKS, DOWN_TICKS, GETUP_TICKS, GRAB_ACTIVE, GRAB_RECOVERY, GRAB_STARTUP, LAND_TICKS, ROLL_COST, ROLL_SAFE_FROM,
  ROLL_SAFE_TO, ROLL_TICKS, SIDESTEP_CATCH_ARC, SIDESTEP_SAFE_FROM, SIDESTEP_SAFE_TO, SIDESTEP_TICKS, SLIP_TICKS, SPLAT_TICKS,
  THROW_TICKS,
} from './constants';
import { FIGHTERS } from './fighters';
import type { SimFighter, SimMatch } from './state';
import { TRAITS } from './traits';
import type { Roll } from './traits/trait';

const ROLL: Roll = { ticks: ROLL_TICKS, cost: ROLL_COST, attackFrom: Infinity };

export function rollOf(f: Pick<FighterState, 'id'>): Roll {
  return TRAITS[f.id].roll ?? ROLL;
}

/** Whether the special may start now. */
export function specialReady(s: MatchState, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  return TRAITS[f.id].ready?.(s as SimMatch, i) ?? f.specialCooldown === 0;
}

/** Off the floor by their own doing: they can strike from there. */
export function isAloft(f: FighterState): boolean {
  return f.action === 'jump' || f.action === 'fall' || f.action === 'glide' || f.action === 'hover' || (f.action === 'dash' && f.y > 0);
}

/** While a move made against the air can hit, blows from someone up there miss its maker. */
export function outOfReachFromAbove(d: SimFighter, a: SimFighter): boolean {
  if (a.y <= 0 || d.action !== 'attack' || d.move === null) return false;
  const def = moveDef(d, d.move);
  const startup = frames(d, def.startup);
  return def.antiAir === true && d.actionTick >= startup && d.actionTick < startup + frames(d, def.active);
}

export function enter(f: SimFighter, action: FighterAction, stun = 0): void {
  f.action = action;
  f.actionTick = 0;
  f.stun = stun;
  f.move = null;
}

export function moveDef(f: SimFighter, slot: MoveSlot): MoveDef {
  return FIGHTERS[f.id].moves[slot]!;
}

/** A frame count at the speed of the current attack. */
export function frames(f: SimFighter, ticks: number): number {
  return Math.round(ticks / f.haste);
}

/** How long an attack lasts. Overheat quickens the swing but not the recovery, so restarting a string always leaves a way out. */
export function attackTicks(f: SimFighter, def: MoveDef): number {
  return frames(f, def.startup) + frames(f, def.active) + def.recovery;
}

/** What follows once the present action has run its course, the same in the fight and after it. Null while it lasts. */
export function nextAction(f: SimFighter): FighterAction | null {
  const t = f.actionTick;
  switch (f.action) {
    case 'attack': return t < attackTicks(f, moveDef(f, f.move!)) ? null : f.y > 0 ? 'fall' : 'idle';
    case 'dash': return t < DASH_TICKS ? null : f.y > 0 ? 'fall' : 'idle';
    case 'hit':
    case 'guardHit':
    case 'stagger': return t < f.stun || f.y > 0 ? null : 'idle';
    case 'perfectGuard': return t < f.stun ? null : 'idle';
    case 'splat': return t < SPLAT_TICKS ? null : 'launched';
    case 'slip': return t <= SLIP_TICKS ? null : 'idle';
    // Who has lost a round lies until that count, run down by the fight, is over.
    case 'down': return f.fallen > 0 || t < DOWN_TICKS ? null : 'getup';
    case 'getup': return t < GETUP_TICKS ? null : 'idle';
    case 'land': return t < LAND_TICKS ? null : 'idle';
    case 'sidestep': return t < SIDESTEP_TICKS ? null : 'idle';
    case 'roll': return t < rollOf(f).ticks ? null : 'idle';
    case 'grab': return t < GRAB_STARTUP + GRAB_ACTIVE + GRAB_RECOVERY ? null : 'idle';
    // The one held is let go by the one throwing.
    case 'throwing': return t < THROW_TICKS ? null : 'idle';
    default: return null;
  }
}

export function speedScale(f: SimFighter): number {
  return TRAITS[f.id].haste?.(f) ?? 1;
}

export function isGuarding(f: SimFighter): boolean {
  return f.action === 'guard' || f.action === 'guardHit' || (f.action === 'perfectGuard' && f.heldGuard);
}

/** On the floor, or on the way there after a lost round: nothing can touch them. */
export function isDowned(f: SimFighter): boolean {
  return f.action === 'down' || f.action === 'getup' || f.fallen > 0;
}

export function isFree(f: SimFighter): boolean {
  return !isReeling(f) && f.action !== 'stagger' && f.action !== 'held' && !isDowned(f);
}

/** Held by a blow that a slip gets out of. */
export function isReeling(f: SimFighter): boolean {
  return f.action === 'hit' || f.action === 'launched' || f.action === 'splat';
}

/** Off the ground for what a hit does: in flight, about to leave the floor, or stuck to the wall. */
export function isAirborne(f: SimFighter): boolean {
  return f.y > 0 || f.action === 'launched' || f.action === 'splat';
}

/** Thrown clear by the last hit of a combo. */
function isEscaping(f: SimFighter): boolean {
  return f.action === 'launched' && f.escaping;
}

/** Out of a round they have lost, from the fall until they stand: nothing moves them either. */
export function isFallen(f: SimFighter): boolean {
  return f.riseSafe > 0 && isDowned(f);
}

export function isTouchable(f: SimFighter): boolean {
  return !isDowned(f) && !isEscaping(f) && f.action !== 'held' && f.action !== 'throwing' && f.invulnerable === 0;
}

/** Whether a sidestep or a roll takes the fighter out of the way of this attack. It does nothing against a throw. */
export function evades(f: SimFighter, def: MoveDef): boolean {
  const t = f.actionTick;
  if (f.action === 'roll') return t >= ROLL_SAFE_FROM && t <= ROLL_SAFE_TO;
  return f.action === 'sidestep' && t >= SIDESTEP_SAFE_FROM && t <= SIDESTEP_SAFE_TO && def.halfArc < SIDESTEP_CATCH_ARC;
}

/** Puts a fighter on the floor, which ends the combo it was in. */
export function knockDown(f: SimFighter): void {
  enter(f, 'down');
  f.hitsTaken = 0;
  f.bouncing = false;
  f.knockdowns++;
}

/** Striking or reaching out gives up the safe ticks of a dash and, the first time, those of getting up. Those of a slip stay. */
export function giveUpSafety(f: SimFighter): void {
  f.invulnerable = Math.min(f.invulnerable, f.wakeSafe);
  f.riseSafe = 0;
}

/** `asked` is what the buttons led to, when the fighter's own rule has made another move of it. */
export function startAttack(f: SimFighter, slot: MoveSlot, asked = slot): void {
  enter(f, 'attack');
  f.move = slot;
  f.asked = asked;
  f.swingDone = f.hitLanded = f.metDouble = f.chaseQueued = false;
  giveUpSafety(f);
  // The opener's wind-up is the warning to dodge or guard, so Overheat does not shorten it.
  f.haste = slot === 'ultOpener' ? 1 : speedScale(f);
}
