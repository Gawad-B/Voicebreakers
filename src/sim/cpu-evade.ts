/** Getting out of the way: the sidestep, the roll and the short hop. */
import type { FighterState, InputFrame, MatchState, MoveDef, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import type { CpuBrain, Evade } from './cpu-brain';
import { MOVES, profileOf } from './cpu-profile';
import { isAloft, rollOf } from './actions';
import { ARENA_RADIUS, DT, FIGHTER_RADIUS, SIDESTEP_CATCH_ARC, SIDESTEP_LEAVE_FROM } from './constants';
import { FIGHTERS } from './fighters';
import { other, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';

/** The direction press that makes a sidestep across the line to the foe, or a roll along it. The guard is already held. */
export function pressStep(brain: CpuBrain, me: FighterState, foe: FighterState, kind: Evade, out: InputFrame): void {
  const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
  const ux = (foe.x - me.x) / d;
  const uz = (foe.z - me.z) / d;
  out.guard = true;
  // A roll goes toward them: through the blow, and off the wall.
  out.moveX = kind === 'roll' ? ux : uz * brain.strafe;
  out.moveZ = kind === 'roll' ? uz : -ux * brain.strafe;
  brain.meansStep = true;
}

/** On the floor and free to begin anything. */
export const standing = (f: FighterState): boolean =>
  f.y === 0 && (f.action === 'idle' || f.action === 'run' || f.action === 'land' || f.action === 'guard' || f.action === 'perfectGuard');

function canRoll(me: SimFighter): boolean {
  const { cost } = rollOf(me);
  return cost === 0 || (!me.guardBroken && me.guardStamina >= cost);
}

/** A blow that comes alone: the plain heavy ones and the special. */
function singleBlow(foe: FighterState): MoveDef | undefined {
  if (foe.action !== 'attack' || (foe.move !== 'heavy1' && foe.move !== 'dashHeavy' && foe.move !== 'special')) return undefined;
  return FIGHTERS[foe.id].moves[foe.move];
}

/** Ticks until a thrown thing on its way out reaches `me`, or -1 when none does. */
function bladeIn(s: MatchState, self: PlayerIndex): number {
  const me = s.fighters[self];
  for (let k = 0; k < s.projectiles.length; k++) {
    const shot = (s as SimMatch).projectiles[k]!;
    const ahead = (me.x - shot.x) * shot.dirX + (me.z - shot.z) * shot.dirZ;
    // One that stands is not on its way.
    if (shot.owner === self || shot.returning || shot.speed === 0 || ahead <= 0) continue;
    return Math.max(0, Math.ceil((ahead - shot.radius - FIGHTER_RADIUS) / (shot.speed * DT)));
  }
  return -1;
}

/** Ticks until the blow it has seen arrives, or -1 when there is none any more. */
function arrives(s: MatchState, self: PlayerIndex): number {
  const blade = bladeIn(s, self);
  if (blade >= 0) return blade;
  const foe = s.fighters[other(self)] as SimFighter;
  const def = singleBlow(foe);
  if (!def) return -1;
  const flying = TRAITS[foe.id].flight?.(foe.move!, foe);
  if (!flying) return Math.max(0, def.startup - foe.actionTick);
  if (foe.actionTick >= def.startup) return -1;
  // Still in the hand: the way it has to fly counts too.
  const me = s.fighters[self];
  const flight = (Math.hypot(foe.x - me.x, foe.z - me.z) - flying.radius - FIGHTER_RADIUS) / (flying.speed * DT);
  return def.startup - foe.actionTick + Math.max(0, Math.ceil(flight));
}

const cornered = (me: FighterState, foe: FighterState, dist: number): boolean =>
  Math.hypot(me.x, me.z) > ARENA_RADIUS - MOVES.wallNear && dist < MOVES.wallFoe && foe.y === 0
  && (me.x - foe.x) * me.x + (me.z - foe.z) * me.z > 0;

/** Weighs each blow and each tight spot once. */
export function watchEvade(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number): void {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  // A hop it was too busy to start is not saved up.
  if (brain.hop === MOVES.hopLimit) brain.hop = 0;
  if (brain.hopWait > 0) brain.hopWait--;
  if (foe.action === 'guard' || foe.action === 'guardHit') brain.guardAge++;
  else brain.guardAge = brain.hopWait = 0;

  const stepping = me.action === 'roll' || me.action === 'sidestep';
  if (brain.evading && !stepping) {
    // Out of the way of it: no guard is held for that blow any more, so what it left open can be struck.
    brain.willGuard = false;
    brain.guardTicks = 0;
    if (brain.threatTicks > 0) brain.threatTicks = p.react + 1;
  }
  brain.evading = stepping;

  brain.cornered = cornered(me, foe, dist) ? brain.cornered + 1 : 0;
  if (brain.cornered === p.react && p.roll > 0 && canRoll(me) && nextRandom(brain) < p.roll) brain.evade = 'roll';

  const def = singleBlow(foe);
  if (!def && bladeIn(s, self) < 0) {
    brain.blowAge = 0;
    return;
  }
  if (++brain.blowAge !== p.react || dist > MOVES.wallFoe * 3) return;
  const thrown = !def || TRAITS[foe.id].flight?.(foe.move!, foe) != null;
  const long = !thrown && def.startup + def.active >= MOVES.longMove;
  if (long && p.roll > 0 && canRoll(me) && nextRandom(brain) < p.roll) brain.evade = 'roll';
  else if ((thrown || def.halfArc < SIDESTEP_CATCH_ARC) && p.sidestep > 0 && nextRandom(brain) < p.sidestep) brain.evade = 'sidestep';
  // A hop is a blow as well, and that would be meant for the double.
  else if (def && def.startup >= MOVES.slowMove && dist < MOVES.hopFar && p.hop > 0 && !brain.decoy && nextRandom(brain) < p.hop) {
    brain.hop = MOVES.hopLimit;
  }
}

/** Carries on a short hop: the button let go at once, and the blow pressed on the way. */
function hopOn(brain: CpuBrain, me: FighterState, foe: FighterState, dist: number, out: InputFrame): boolean {
  brain.hop--;
  const up = me.y > 0 && (isAloft(me) || me.action === 'attack');
  if (up) {
    out.moveX = (foe.x - me.x) / dist;
    out.moveZ = (foe.z - me.z) / dist;
    const air = FIGHTERS[me.id].moves.air1!;
    const gone = MOVES.hopLimit - brain.hop;
    out.attack = gone >= MOVES.hopStrike && dist <= air.reach + air.lunge;
    return true;
  }
  if (brain.hop < MOVES.hopLimit - 1) {
    // Landed, or the press was never used.
    if (me.action === 'jump' || me.action === 'attack' || brain.hop > MOVES.hopLimit - MOVES.hopStrike) return true;
    brain.hop = 0;
    return false;
  }
  out.jump = true;
  out.moveX = (foe.x - me.x) / dist;
  out.moveZ = (foe.z - me.z) / dist;
  return true;
}

/** True when it is busy getting out of the way. */
export function evade(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)];
  const p = profileOf(brain.difficulty, me.id);
  if (me.action === 'roll') return true;
  if (me.action === 'sidestep' && me.actionTick < SIDESTEP_LEAVE_FROM) return true;
  if (p.hop > 0 && brain.hop === 0 && brain.evade === null && brain.hopWait === 0 && brain.guardAge >= p.react && !brain.decoy && !brain.untouchable
    && standing(me) && me.action !== 'guard' && dist >= MOVES.hopNear && dist <= MOVES.hopFar) {
    brain.hopWait = MOVES.hopAgain;
    if (nextRandom(brain) < p.hop) brain.hop = MOVES.hopLimit;
  }
  if (brain.hop > 0) {
    if (brain.hop === MOVES.hopLimit && (!standing(me) || brain.heldJump || brain.leave > 0)) brain.hop = 0;
    else return hopOn(brain, me, foe, dist, out);
  }

  const kind = brain.evade;
  if (kind !== null) {
    const blow = arrives(s, self);
    const off = blow < 0 && brain.cornered > 0 && kind === 'roll' ? 0 : blow;
    const late = kind === 'roll' ? MOVES.rollLate : MOVES.stepLate;
    const early = kind === 'roll' ? MOVES.rollEarly : MOVES.stepEarly;
    // Too late for it: the guard that is up will have to do.
    if (off < 0 || (blow >= 0 && blow < late) || (kind === 'roll' && !canRoll(me))) {
      brain.evade = null;
    } else {
      if (!standing(me)) return false;
      out.guard = true;
      if (brain.heldGuard && me.action === 'guard' && off <= early) {
        pressStep(brain, me, foe, kind, out);
        brain.evade = null;
      }
      return true;
    }
  }
  return false;
}
