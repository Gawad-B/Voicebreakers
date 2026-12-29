/** Hit detection and what a hit does. */
import type { MoveDef, MoveSlot, PlayerIndex } from '../core/types';
import { angleDelta } from '../core/math';
import {
  enter, evades, frames, isAirborne, isDowned, isFree, isGuarding, isReeling, isTouchable, moveDef, outOfReachFromAbove,
} from './actions';
import {
  AIR_POP, BOUNCE_SPEED, CHIP_SHARE, COMBO_SCALING, FIGHTER_RADIUS, GUARD_BREAK_TICKS, GUARD_COST_SHARE, HIT_ABOVE, HIT_HEIGHT,
  HIT_STOP, METER_WHEN_BLOCKING, METER_WHEN_HIT, PERFECT_METER, PERFECT_POSE_TICKS, PERFECT_STAGGER, PERFECT_WINDOW,
  ESCAPE_FREE_TICKS, ESCAPE_HELD_TICKS, ESCAPE_HITS, ESCAPE_KNOCKBACK, ESCAPE_LIFT, JUGGLE_POP, SLAM_FALL,
} from './constants';
import { distance, yawTo } from './physics';
import { gainMeter, loseHp } from './resources';
import { other, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';
import type { Weight } from './traits/trait';

/** `above`: how far over `a` it still reaches. */
export function inSwing(
  a: SimFighter, d: { x: number; y: number; z: number }, def: MoveDef, above = def.antiAir ? HIT_ABOVE : HIT_HEIGHT,
): boolean {
  if (d.y - a.y > above || a.y - d.y > HIT_HEIGHT) return false;
  const dist = distance(a, d);
  if (dist > def.reach + FIGHTER_RADIUS) return false;
  return def.halfArc >= Math.PI || Math.abs(angleDelta(a.facing, yawTo(a, d))) <= def.halfArc;
}

/** The blow that can hit something on this tick. */
function swinging(a: SimFighter): MoveSlot | null {
  if (a.action !== 'attack' || a.swingDone || a.move === null || a.move === 'ultOpener') return null;
  const def = moveDef(a, a.move);
  const startup = frames(a, def.startup);
  return a.actionTick < startup || a.actionTick >= startup + frames(a, def.active) ? null : a.move;
}

function meleeConnects(s: SimMatch, i: PlayerIndex): boolean {
  const a = s.fighters[i];
  const slot = swinging(a);
  if (slot === null) return false;
  const def = moveDef(a, slot);
  const d = s.fighters[other(i)];
  return isTouchable(d) && !evades(d, def) && !outOfReachFromAbove(d, a) && inSwing(a, d, def);
}

const DOUBLE = { x: 0, y: 0, z: 0 };

/** A swing that comes to the foe's double before it comes to the foe is spent on it. */
function meetDouble(s: SimMatch, i: PlayerIndex): void {
  const a = s.fighters[i];
  const d = s.fighters[other(i)];
  const slot = d.doubleTicks > 0 ? swinging(a) : null;
  if (slot === null) return;
  const def = moveDef(a, slot);
  DOUBLE.x = d.doubleX;
  DOUBLE.z = d.doubleZ;
  if (!inSwing(a, DOUBLE, def) || (meleeConnects(s, i) && distance(a, d) <= distance(a, DOUBLE))) return;
  a.swingDone = a.metDouble = true;
  TRAITS[d.id].met?.(s, other(i), i, slot);
}

function perfectGuard(s: SimMatch, by: PlayerIndex, x: number, y: number, z: number): void {
  const a = s.fighters[by];
  const who = other(by);
  const d = s.fighters[who];
  enter(d, 'perfectGuard', PERFECT_POSE_TICKS);
  d.vx = d.vz = 0;
  gainMeter(s, who, PERFECT_METER);
  // A thrown blade can be parried while its owner is already on the floor or in the air. Two that parry each other's on one
  // tick have both done it.
  const alike = a.action === 'perfectGuard' && a.actionTick === 0;
  if (!isDowned(a) && a.action !== 'launched' && !alike) {
    enter(a, 'stagger', PERFECT_STAGGER);
    a.vx = a.vz = 0;
  }
  const event = { type: 'perfectGuard' as const, who, against: by, healed: 0, x, y, z };
  s.events.push(event);
  // Told after the event, so that whatever it sets off follows it.
  event.healed = TRAITS[d.id].parried?.(s, who, by) ?? 0;
}

const WEIGHT: Weight = { factor: 1, hold: 0, accent: null };

/** What the fighter's own rule makes of a blow about to land. The same object every time. */
export function weigh(s: SimMatch, by: PlayerIndex, slot: MoveSlot, def: MoveDef): Weight {
  WEIGHT.factor = 1;
  WEIGHT.hold = 0;
  WEIGHT.accent = null;
  TRAITS[s.fighters[by].id].weigh?.(s, by, slot, def, WEIGHT);
  return WEIGHT;
}

/** What the next hit of `f` is worth, by its own factor and its place in the combo. */
export function worth(f: SimFighter, damage: number, factor = 1): number {
  const place = Math.min(f.comboHits, COMBO_SCALING.length - 1);
  return damage * factor * COMBO_SCALING[place]!;
}

/**
 * The flight a hit gives: the bounce, the slam, two juggled level in the air, or a plain lift. Only a blow of the hand takes its
 * maker along: what was sent out leaves them as they are, and the foe flies as from someone on the floor.
 */
function fling(s: SimMatch, by: PlayerIndex, def: MoveDef, wasAirborne: boolean, sent: boolean): void {
  const a = s.fighters[by];
  const on = other(by);
  const d = s.fighters[on];
  const along = a.y > 0 && !sent;
  // A bounce still to come belonged to the flight that this one replaces.
  d.bouncing = false;
  if (def.bounce) {
    if (def.lift < 0 && along) {
      a.vy = -SLAM_FALL;
      a.chaseLeft = 0;
    }
    if (d.bounced) {
      d.vy = def.lift < 0 ? def.lift : wasAirborne ? 0 : AIR_POP;
      return;
    }
    d.bounced = true;
    if (wasAirborne) {
      d.bouncing = true;
      d.vy = def.lift < 0 ? def.lift : AIR_POP;
    } else {
      d.vy = BOUNCE_SPEED;
      s.events.push({ type: 'bounce', who: on });
    }
  } else if (along && wasAirborne) {
    a.vy = d.vy = AIR_POP;
    a.vx = d.vx;
    a.vz = d.vz;
    a.chaseLeft = 0;
  } else {
    d.vy = def.lift > 0 ? def.lift : JUGGLE_POP;
  }
}

/** Caught in an attack that has not come out or is still dangerous. A wound-up ultimate does not count. */
function caughtAttacking(d: SimFighter): boolean {
  if (d.action !== 'attack' || d.move === null || d.move === 'ultOpener') return false;
  const def = moveDef(d, d.move);
  return d.actionTick < frames(d, def.startup) + frames(d, def.active);
}

/** Whether a blow landing now would meet a guard raised just in time. */
export function timesGuard(s: SimMatch, on: PlayerIndex): boolean {
  const d = s.fighters[on];
  return isGuarding(d) && s.tick - d.guardAt <= PERFECT_WINDOW;
}

/**
 * Lands one attack worth `raw` from player `by`. `fromX/fromZ` is where it comes from and sets the push direction. `hold` and
 * `accent` are what weighing it gave, `timed` whether it meets a guard raised just in time, if that was settled before. `sent`
 * says of something sent out whether the move now under way sent it or one before; null is a blow of the hand.
 */
export function strike(
  s: SimMatch, by: PlayerIndex, move: MoveSlot, def: MoveDef, raw: number, fromX: number, fromZ: number,
  hold = 0, accent: Weight['accent'] = null, timed = timesGuard(s, other(by)), sent: 'now' | 'before' | null = null,
): void {
  const a = s.fighters[by];
  const on = other(by);
  const d = s.fighters[on];
  const dx = d.x - fromX;
  const dz = d.z - fromZ;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const x = d.x - ux * FIGHTER_RADIUS;
  const y = d.y + 1.1;
  const z = d.z - uz * FIGHTER_RADIUS;
  const guarding = timed || isGuarding(d);
  s.hitStop = Math.max(s.hitStop, HIT_STOP[def.strength]);
  a.contactAt = d.contactAt = s.clock;
  if (guarding) d.facing = Math.atan2(-ux, -uz);

  if (timed) {
    perfectGuard(s, by, x, y, z);
    return;
  }

  if (guarding) {
    const chip = Math.round(raw * CHIP_SHARE);
    loseHp(s, d, chip);
    d.guardStamina = Math.max(0, d.guardStamina - raw * GUARD_COST_SHARE);
    d.blockAt = s.clock;
    d.vx = ux * def.knockback;
    d.vz = uz * def.knockback;
    s.events.push({ type: 'guarded', by, on, move, damage: chip, x, y, z });
    if (d.guardStamina === 0) {
      d.guardBroken = true;
      enter(d, 'stagger', GUARD_BREAK_TICKS);
      s.events.push({ type: 'guardBreak', who: on });
    } else {
      enter(d, 'guardHit', def.guardstun);
    }
    gainMeter(s, on, METER_WHEN_BLOCKING);
    TRAITS[a.id].blocked?.(s, by, move, def);
    return;
  }

  const counter = caughtAttacking(d);
  const damage = Math.round(raw * (s.config.power?.[by] ?? 1));
  loseHp(s, d, damage);
  a.comboHits++;

  // A fighter winding up the ultimate takes the damage but does not flinch.
  const armoured = s.phase === 'ultOpener' && s.ult?.owner === on;
  d.freeTicks = 0;
  d.hitsTaken++;
  const escape = !armoured && (d.hitsTaken >= ESCAPE_HITS || d.heldTicks >= ESCAPE_HELD_TICKS);
  d.escaping = escape;
  const strength = escape ? 'launch' : def.strength;
  s.hitStop = Math.max(s.hitStop, HIT_STOP[strength]);
  s.events.push(accent === null
    ? { type: 'hit', by, on, move, strength, damage, counter, x, y, z }
    : { type: 'hit', by, on, move, strength, damage, counter, accent, x, y, z });
  // The blade coming back is not the move now under way, nor is what an earlier move of the same kind has sent out.
  if (a.move === move && sent !== 'before') a.hitLanded = true;
  if (!armoured) {
    const push = escape ? Math.max(ESCAPE_KNOCKBACK, def.knockback) : def.knockback;
    const wasAirborne = isAirborne(d);
    d.vx = ux * push;
    d.vz = uz * push;
    d.splatArmed = def.splat === true && !escape;
    d.slipAsked = false;
    d.chaseLeft = 0;
    if (strength === 'launch' || wasAirborne) {
      enter(d, 'launched');
      if (escape) {
        d.vy = ESCAPE_LIFT;
        d.bouncing = false;
      } else {
        fling(s, by, def, wasAirborne, sent !== null);
      }
    } else {
      enter(d, 'hit', def.hitstun + hold);
    }
  }
  gainMeter(s, by, def.meterGain);
  gainMeter(s, on, METER_WHEN_HIT);
  TRAITS[a.id].landed?.(s, by, move, def);
  TRAITS[d.id].struck?.(s, on);
}

export function resolveMelee(s: SimMatch): void {
  const a = s.fighters[0];
  const b = s.fighters[1];
  meetDouble(s, 0);
  meetDouble(s, 1);
  // Both are tested and weighed before either lands, so attacks can trade and the seat makes no difference.
  const moveA = meleeConnects(s, 0) ? a.move : null;
  const moveB = meleeConnects(s, 1) ? b.move : null;
  let rawA = 0;
  let holdA = 0;
  let accentA: Weight['accent'] = null;
  if (moveA !== null) {
    const w = weigh(s, 0, moveA, moveDef(a, moveA));
    rawA = worth(a, moveDef(a, moveA).damage, w.factor);
    holdA = w.hold;
    accentA = w.accent;
  }
  let rawB = 0;
  let holdB = 0;
  let accentB: Weight['accent'] = null;
  if (moveB !== null) {
    const w = weigh(s, 1, moveB, moveDef(b, moveB));
    rawB = worth(b, moveDef(b, moveB).damage, w.factor);
    holdB = w.hold;
    accentB = w.accent;
  }
  if (moveA !== null) a.swingDone = true;
  if (moveB !== null) b.swingDone = true;
  if (moveA !== null) strike(s, 0, moveA, moveDef(a, moveA), rawA, a.x, a.z, holdA, accentA);
  if (moveB !== null) strike(s, 1, moveB, moveDef(b, moveB), rawB, b.x, b.z, holdB, accentB);
}

/** Notes whether a fighter is off the floor, and forgets the hits and knockdowns of one who has had long enough to act. */
export function trackFreedom(f: SimFighter): void {
  f.upLately = (f.upLately << 1) | (isAirborne(f) ? 1 : 0);
  if (!isFree(f)) {
    f.freeTicks = 0;
    f.heldTicks++;
    return;
  }
  f.heldTicks = 0;
  if (++f.freeTicks >= ESCAPE_FREE_TICKS) f.hitsTaken = f.knockdowns = 0;
}

/** A combo lasts while the victim stays in stun, and so does what it has spent. */
export function dropBrokenCombos(s: SimMatch): void {
  for (let i = 0; i < 2; i++) {
    const victim = s.fighters[i === 0 ? 1 : 0];
    if (isReeling(victim) || victim.action === 'stagger') continue;
    s.fighters[i as PlayerIndex].comboHits = 0;
    victim.bounced = victim.bouncing = victim.splatted = false;
  }
}
