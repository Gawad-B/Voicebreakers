/** The ultimate: the recognition window, the opener and the cinematic. */
import type { PlayerIndex, UltSignal, UltTier } from '../core/types';
import { clamp01 } from '../core/math';
import { aimOf } from './aim';
import { enter, evades, frames, isGuarding, isTouchable, knockDown, moveDef, startAttack } from './actions';
import {
  ARENA_RADIUS, CINEMATIC_DAMAGE_LEAD, CINEMATIC_FULL_TICKS, CINEMATIC_SPACING, CINEMATIC_WEAK_TICKS, FIGHTER_RADIUS, HIT_ABOVE,
  HIT_STOP, METER_MAX, ULT_CANCEL_COST, ULT_CPU_DAMAGE, ULT_FULL_DAMAGE, ULT_GUARDED_SHARE, ULT_HOLD_TICKS, ULT_SHOUT_BONUS,
  ULT_TIMEOUT_COST, ULT_WEAK_DAMAGE, ULT_WINDOW_TICKS,
} from './constants';
import { inSwing } from './combat';
import { yawTo } from './physics';
import { gainMeter, loseHp } from './resources';
import { checkKo, setPhase } from './rounds';
import { clearBuffers, NEVER, other, type SimFighter, type SimMatch } from './state';

const PRESS_MEMORY = 10;
const GUARDED_STUN = 30;

function canUlt(s: SimMatch, f: SimFighter): boolean {
  if (f.meter < METER_MAX || f.y > 0 || s.tick - f.ultAt > PRESS_MEMORY) return false;
  return f.action === 'idle' || f.action === 'run' || f.action === 'guard' || f.action === 'land';
}

function startOpener(s: SimMatch, owner: PlayerIndex): void {
  const f = s.fighters[owner];
  f.meter = 0;
  setPhase(s, 'ultOpener');
  startAttack(f, 'ultOpener');
  f.facing = yawTo(f, aimOf(s, owner, 0, 0));
  f.vx = f.vz = 0;
}

/** Starts an ultimate if someone asked for one this tick. */
export function tryStartUlt(s: SimMatch): boolean {
  // One asked for while the other is out of a round, or still safe after it, is forgotten and costs nothing.
  if (s.fighters[0].riseSafe > 0) s.fighters[1].ultAt = NEVER;
  if (s.fighters[1].riseSafe > 0) s.fighters[0].ultAt = NEVER;
  // Alternating who is looked at first keeps a simultaneous press fair.
  const first: PlayerIndex = s.tick % 2 === 0 ? 0 : 1;
  const owner = canUlt(s, s.fighters[first]) ? first : other(first);
  const f = s.fighters[owner];
  if (!canUlt(s, f)) return false;
  clearBuffers(f);
  const ult = s.ultStore;
  ult.owner = owner;
  ult.tier = 'full';
  ult.signOk = ult.shoutOk = false;
  ult.shoutPower = ult.holdTicks = ult.duration = 0;
  s.ult = ult;
  if (f.controller === 'cpu') {
    startOpener(s, owner);
    return true;
  }
  setPhase(s, 'ultWindow');
  enter(f, 'ultPose');
  f.vx = f.vz = 0;
  s.events.push({ type: 'ultWindowOpen', who: owner });
  return true;
}

/** What either pressed while the fight stood still was not meant for it. A button still down stays down, so it is no new press. */
function forgetPresses(s: SimMatch): void {
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    clearBuffers(f);
    f.guardAt = NEVER;
  }
}

function backToFight(s: SimMatch): void {
  s.ult = null;
  setPhase(s, 'fight');
  clearBuffers(s.fighters[0]);
  clearBuffers(s.fighters[1]);
}

function startCinematic(s: SimMatch, tier: UltTier): void {
  const ult = s.ult!;
  const owner = ult.owner;
  ult.tier = tier;
  ult.duration = tier === 'full' ? CINEMATIC_FULL_TICKS : CINEMATIC_WEAK_TICKS;
  setPhase(s, 'ultCinematic');
  s.projectiles.length = 0;
  s.hitStop = 0;
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    enter(f, k === owner ? 'ultCast' : 'ultVictim');
    f.y = 0;
    f.vx = f.vy = f.vz = 0;
    f.pushTicks = f.passing = f.chaseLeft = f.hopLeft = 0;
    f.chaseQueued = false;
    f.invulnerable = f.riseSafe = 0;
    // Cardboard that stood in for anyone is cleared away, not struck down.
    f.doubleTicks = f.caught = 0;
    f.comboHits = 0;
    clearBuffers(f);
  }
  // At the start, so the cinematic is staged on the same two spots it ends on.
  standApart(s.fighters[owner], s.fighters[other(owner)]);
  s.events.push({ type: 'ultCinematic', who: owner, tier, duration: ult.duration });
}

export function stepWindow(s: SimMatch, signal: UltSignal | null): void {
  const ult = s.ult!;
  const owner = ult.owner;
  const f = s.fighters[owner];
  if (signal?.sign && !ult.signOk) {
    ult.signOk = true;
    s.events.push({ type: 'ultSign', who: owner });
  }
  if (signal?.shout && !ult.shoutOk) {
    ult.shoutOk = true;
    // A loudness that is no number would spread to the damage and the health.
    ult.shoutPower = clamp01(signal.shoutPower || 0);
    s.events.push({ type: 'ultShout', who: owner, power: ult.shoutPower });
  }
  if (ult.signOk && ult.shoutOk) {
    f.meter = 0;
    startCinematic(s, 'full');
    return;
  }
  if (f.guardAt === s.tick) {
    gainMeter(s, owner, -ULT_CANCEL_COST);
    s.events.push({ type: 'ultFizzle', who: owner, reason: 'cancel' });
    enter(f, 'idle');
    forgetPresses(s);
    backToFight(s);
    return;
  }
  ult.holdTicks = f.heldUlt ? ult.holdTicks + 1 : 0;
  const expired = s.phaseTick >= ULT_WINDOW_TICKS;
  if (ult.holdTicks >= ULT_HOLD_TICKS || (expired && (ult.signOk || ult.shoutOk))) {
    ult.tier = 'weak';
    forgetPresses(s);
    startOpener(s, owner);
  } else if (expired) {
    gainMeter(s, owner, -ULT_TIMEOUT_COST);
    s.events.push({ type: 'ultFizzle', who: owner, reason: 'timeout' });
    enter(f, 'idle');
    forgetPresses(s);
    backToFight(s);
  }
}

function damageOf(s: SimMatch): number {
  const ult = s.ult!;
  if (s.fighters[ult.owner].controller === 'cpu') return ULT_CPU_DAMAGE;
  if (ult.tier === 'weak') return ULT_WEAK_DAMAGE;
  return ULT_FULL_DAMAGE + Math.round(ULT_SHOUT_BONUS * ult.shoutPower);
}

function whiff(s: SimMatch, owner: PlayerIndex): void {
  s.events.push({ type: 'ultFizzle', who: owner, reason: 'whiff' });
  backToFight(s);
}

/** Checked each fight tick while the opener is out. */
export function stepOpener(s: SimMatch): void {
  const ult = s.ult!;
  const owner = ult.owner;
  const on = other(owner);
  const a = s.fighters[owner];
  const d = s.fighters[on];
  // A knock-out on this tick comes before anything the opener would start.
  if (a.hp <= 0 || d.hp <= 0) return;
  if (a.action !== 'attack' || a.move !== 'ultOpener') return whiff(s, owner);
  const def = moveDef(a, 'ultOpener');
  const startup = frames(a, def.startup);
  if (a.actionTick < startup) return;
  if (a.actionTick >= startup + frames(a, def.active)) return whiff(s, owner);
  if (!inSwing(a, d, def, HIT_ABOVE)) return;
  // Dashing through it spends the whole opener, not just the tick it met. A fall or a wake-up only delays it.
  if (!isTouchable(d) || evades(d, def)) return d.action === 'dash' ? whiff(s, owner) : undefined;
  a.swingDone = true;
  if (!isGuarding(d)) return startCinematic(s, ult.tier);

  const damage = Math.round(damageOf(s) * ULT_GUARDED_SHARE);
  loseHp(s, d, damage);
  s.hitStop = HIT_STOP.heavy;
  enter(d, 'guardHit', GUARDED_STUN);
  d.facing = yawTo(d, a);
  d.blockAt = s.clock;
  d.vx = Math.sin(a.facing) * 6;
  d.vz = Math.cos(a.facing) * 6;
  s.events.push({
    type: 'guarded', by: owner, on, move: 'ultOpener', damage,
    x: d.x - Math.sin(a.facing) * FIGHTER_RADIUS, y: d.y + 1.1, z: d.z - Math.cos(a.facing) * FIGHTER_RADIUS,
  });
  s.events.push({ type: 'ultFizzle', who: owner, reason: 'guarded' });
  backToFight(s);
}

/** Stands the two 6 m apart, along the line they were on, with the whole line inside the wall. */
function standApart(a: SimFighter, d: SimFighter): void {
  const yaw = a.x === d.x && a.z === d.z ? a.facing : yawTo(a, d);
  const half = CINEMATIC_SPACING / 2;
  let mx = (a.x + d.x) / 2;
  let mz = (a.z + d.z) / 2;
  const limit = ARENA_RADIUS - FIGHTER_RADIUS - half;
  const r = Math.hypot(mx, mz);
  if (r > limit) {
    mx *= limit / r;
    mz *= limit / r;
  }
  a.x = mx - Math.sin(yaw) * half;
  a.z = mz - Math.cos(yaw) * half;
  d.x = mx + Math.sin(yaw) * half;
  d.z = mz + Math.cos(yaw) * half;
  a.facing = yawTo(a, d);
  d.facing = yawTo(d, a);
}

export function stepCinematic(s: SimMatch): void {
  const ult = s.ult!;
  const owner = ult.owner;
  const on = other(owner);
  const a = s.fighters[owner];
  const d = s.fighters[on];
  a.actionTick++;
  d.actionTick++;
  if (s.phaseTick === ult.duration - CINEMATIC_DAMAGE_LEAD) {
    const damage = damageOf(s);
    loseHp(s, d, damage);
    s.events.push({ type: 'ultDamage', by: owner, on, damage });
  }
  if (s.phaseTick < ult.duration) return;
  enter(a, 'idle');
  knockDown(d);
  forgetPresses(s);
  checkKo(s);
  if (s.phase === 'ultCinematic') backToFight(s);
}
