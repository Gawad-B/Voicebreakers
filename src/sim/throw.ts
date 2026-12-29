/** The throw: the reach for it, the hold, getting out of it and the fall. */
import type { FighterAction, PlayerIndex } from '../core/types';
import { angleDelta } from '../core/math';
import { enter, giveUpSafety } from './actions';
import {
  DT, GRAB_ACTIVE, GRAB_HALF_ARC, GRAB_HEIGHT, GRAB_HIT_STOP, GRAB_REACH, GRAB_STARTUP, HIT_STOP,
  HOLD_DISTANCE, HOLD_DRAW_TICKS, METER_WHEN_HIT, THROW_AT, THROW_BREAK_PUSH, THROW_BREAK_PUSH_TICKS, THROW_BREAK_TICKS, THROW_DAMAGE,
  THROW_KNOCKBACK, THROW_LIFT, THROW_METER,
} from './constants';
import { FIGHTERS } from './fighters';
import { distance, separate, yawTo } from './physics';
import { gainMeter, loseHp } from './resources';
import { clearBuffers, NEVER, other, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';

const TAKEABLE: readonly FighterAction[] = ['idle', 'run', 'land', 'guard', 'perfectGuard', 'sidestep', 'roll', 'grab'];

export function startGrab(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  enter(f, 'grab');
  f.throwAt = f.attackAt = NEVER;
  f.hitLanded = f.chaseQueued = false;
  giveUpSafety(f);
  if (f.y === 0) {
    f.vx *= 0.3;
    f.vz *= 0.3;
  }
  s.events.push({ type: 'grab', who: i });
}

function reaches(a: SimFighter, d: SimFighter): boolean {
  if (a.action !== 'grab' || a.actionTick < GRAB_STARTUP || a.actionTick >= GRAB_STARTUP + GRAB_ACTIVE) return false;
  if (!TAKEABLE.includes(d.action) || d.y > 0 || d.invulnerable > 0 || Math.abs(d.y - a.y) >= GRAB_HEIGHT) return false;
  return distance(a, d) <= (FIGHTERS[a.id].grab?.reach ?? GRAB_REACH) && Math.abs(angleDelta(a.facing, yawTo(a, d))) <= GRAB_HALF_ARC;
}

/** Both get clear of the other, unhurt and free on the same tick. */
function breakApart(s: SimMatch): void {
  const [a, b] = s.fighters;
  const yaw = yawTo(a, b);
  const speed = THROW_BREAK_PUSH / (THROW_BREAK_PUSH_TICKS * DT);
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    const away = k === 0 ? -speed : speed;
    enter(f, 'idle');
    clearBuffers(f);
    f.vx = f.vz = 0;
    f.pushTicks = THROW_BREAK_PUSH_TICKS;
    f.pushX = Math.sin(yaw) * away;
    f.pushZ = Math.cos(yaw) * away;
  }
  s.events.push({ type: 'throwBreak', x: (a.x + b.x) / 2, y: 1.1, z: (a.z + b.z) / 2 });
}

/** Sends a fighter from `x`, `z` to where they stand now, over the first ticks of the hold. */
function drawFrom(f: SimFighter, x: number, z: number): void {
  const time = HOLD_DRAW_TICKS * DT;
  f.pushTicks = HOLD_DRAW_TICKS;
  f.pushX = (f.x - x) / time;
  f.pushZ = (f.z - z) / time;
  f.x = x;
  f.z = z;
}

function catchHold(s: SimMatch, by: PlayerIndex): void {
  const a = s.fighters[by];
  const on = other(by);
  const d = s.fighters[on];
  const yaw = yawTo(a, d);
  const { x: ax, z: az } = a;
  const { x: dx, z: dz } = d;
  enter(a, 'throwing');
  enter(d, 'held');
  for (let k = 0; k < 2; k++) {
    const f = s.fighters[k as PlayerIndex];
    clearBuffers(f);
    f.vx = f.vy = f.vz = 0;
    f.pushTicks = f.chaseLeft = f.hopLeft = f.invulnerable = f.passing = 0;
  }
  // Where the hold will be, and then back to be drawn there.
  d.x = a.x + Math.sin(yaw) * HOLD_DISTANCE;
  d.z = a.z + Math.cos(yaw) * HOLD_DISTANCE;
  // At the wall both make room.
  separate(a, d);
  a.facing = yawTo(a, d);
  d.facing = yawTo(d, a);
  drawFrom(a, ax, az);
  drawFrom(d, dx, dz);
  s.events.push({ type: 'grabbed', by, on, x: (a.x + d.x) / 2, y: 1.1, z: (a.z + d.z) / 2 });
}

/** Both reaches are tried before either takes hold, so two at once break and the seat makes no difference. */
export function resolveGrabs(s: SimMatch): void {
  const [a, b] = s.fighters;
  const first = reaches(a, b);
  const second = reaches(b, a);
  if (first && second) breakApart(s);
  else if (first) catchHold(s, 0);
  else if (second) catchHold(s, 1);
}

/** The fall: nothing can touch the thrown on the way, and they stay down as after any launch. */
function hurl(s: SimMatch, by: PlayerIndex): void {
  const a = s.fighters[by];
  const on = other(by);
  const d = s.fighters[on];
  const yaw = yawTo(a, d);
  const damage = Math.round((FIGHTERS[a.id].grab?.damage ?? THROW_DAMAGE) * (s.config.power?.[by] ?? 1));
  loseHp(s, d, damage);
  a.contactAt = d.contactAt = s.clock;
  a.comboHits = 0;
  enter(d, 'launched');
  d.escaping = true;
  d.hitsTaken = d.freeTicks = 0;
  d.bounced = d.bouncing = d.splatted = d.splatArmed = d.slipAsked = false;
  d.vx = Math.sin(yaw) * THROW_KNOCKBACK;
  d.vz = Math.cos(yaw) * THROW_KNOCKBACK;
  d.vy = THROW_LIFT;
  s.hitStop = Math.max(s.hitStop, HIT_STOP.launch);
  s.events.push({ type: 'thrown', by, on, damage, x: d.x, y: 1.1, z: d.z });
  gainMeter(s, by, THROW_METER);
  gainMeter(s, on, METER_WHEN_HIT);
  TRAITS[a.id].threw?.(s, by);
  TRAITS[d.id].struck?.(s, on);
}

/** Run after both have acted: the one held may break out, or else is thrown. */
export function stepThrows(s: SimMatch): void {
  for (let k = 0; k < 2; k++) {
    const by = k as PlayerIndex;
    const a = s.fighters[by];
    const d = s.fighters[other(by)];
    if (a.action !== 'throwing' || d.action !== 'held') continue;
    if (d.breakAsked && d.actionTick <= THROW_BREAK_TICKS) breakApart(s);
    // Drawn in on this tick: the fight stands still with the hands on the body.
    else if (d.actionTick === HOLD_DRAW_TICKS) s.hitStop = Math.max(s.hitStop, GRAB_HIT_STOP);
    else if (a.actionTick >= THROW_AT) hurl(s, by);
  }
}

/** Ends a hold that will not be finished. One who has already thrown carries on. */
export function letGo(s: SimMatch): void {
  for (let k = 0; k < 2; k++) {
    const by = k as PlayerIndex;
    const a = s.fighters[by];
    const d = s.fighters[other(by)];
    if (d.action !== 'held') continue;
    enter(d, 'idle');
    if (a.action === 'throwing') enter(a, 'idle');
  }
}
