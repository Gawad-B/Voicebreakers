/** What is sent out: a fighter's own rule moves it, and these say what it touches. */
import type { FighterId, MoveDef, MoveSlot, PlayerIndex, ShotKind } from '../core/types';
import { evades, isTouchable } from './actions';
import { FIGHTER_RADIUS, HIT_HEIGHT } from './constants';
import { strike, timesGuard, weigh, worth } from './combat';
import { blankProjectile, other, type SimMatch, type SimProjectile } from './state';
import { TRAITS } from './traits';
import type { Trait, Weight } from './traits/trait';

/** Where a thing leaves the hand, and where on a fighter it is aimed. */
export const HAND_HEIGHT = 1.1;

/** Sends something out from the fighter's hand, the way they face. A beam has no speed; its owner sets how far it reaches. */
export function sendShot(s: SimMatch, i: PlayerIndex, kind: ShotKind, speed: number, radius: number): SimProjectile {
  const f = s.fighters[i];
  const p = blankProjectile();
  p.id = s.nextProjectileId++;
  p.kind = kind;
  p.owner = i;
  p.x = f.x;
  p.y = f.y + HAND_HEIGHT;
  p.z = f.z;
  p.dirX = Math.sin(f.facing);
  p.dirZ = Math.cos(f.facing);
  p.speed = speed;
  p.radius = radius;
  p.moveTick = f.actionTick;
  s.projectiles.push(p);
  s.events.push({ type: 'shot', who: i, kind });
  return p;
}

/** Whether this can touch the fighter at all, coming at height `y`. Guard is settled when the blow lands. */
function open(s: SimMatch, on: PlayerIndex, y: number, def: MoveDef): boolean {
  const d = s.fighters[on];
  return isTouchable(d) && !evades(d, def) && Math.abs(d.y + HAND_HEIGHT - y) <= HIT_HEIGHT;
}

/** A double stands on the floor. Whether a round thing here meets it, and no later than it meets its owner. */
function meetsDouble(s: SimMatch, on: PlayerIndex, x: number, y: number, z: number, radius: number): boolean {
  const d = s.fighters[on];
  if (d.doubleTicks === 0 || Math.abs(HAND_HEIGHT - y) > HIT_HEIGHT) return false;
  const near = Math.hypot(d.doubleX - x, d.doubleZ - z);
  const first = !isTouchable(d) || Math.abs(d.y + HAND_HEIGHT - y) > HIT_HEIGHT || near <= Math.hypot(d.x - x, d.z - z);
  return near <= radius + FIGHTER_RADIUS && first;
}

export function circleTouches(s: SimMatch, on: PlayerIndex, x: number, y: number, z: number, radius: number, def: MoveDef): boolean {
  const d = s.fighters[on];
  return open(s, on, y, def) && Math.hypot(d.x - x, d.z - z) <= radius + FIGHTER_RADIUS && !meetsDouble(s, on, x, y, z, radius);
}

/** Metres from a point to the line that starts at the shot and runs `length` along it. */
function fromLine(p: { x: number; z: number; dirX: number; dirZ: number }, length: number, x: number, z: number): number {
  const along = Math.max(0, Math.min(length, (x - p.x) * p.dirX + (z - p.z) * p.dirZ));
  return Math.hypot(x - p.x - p.dirX * along, z - p.z - p.dirZ * along);
}

/** Metres along the shot's line to abreast of a point. */
const along = (p: SimProjectile, x: number, z: number): number => (x - p.x) * p.dirX + (z - p.z) * p.dirZ;

/** The same for a line: whether it meets the double before it meets its owner. */
function lineMeetsDouble(s: SimMatch, on: PlayerIndex, p: SimProjectile): boolean {
  const d = s.fighters[on];
  if (d.doubleTicks === 0 || Math.abs(HAND_HEIGHT - p.y) > HIT_HEIGHT) return false;
  if (fromLine(p, p.reach, d.doubleX, d.doubleZ) > p.radius + FIGHTER_RADIUS) return false;
  return !isTouchable(d) || Math.abs(d.y + HAND_HEIGHT - p.y) > HIT_HEIGHT || fromLine(p, p.reach, d.x, d.z) > p.radius + FIGHTER_RADIUS
    || along(p, d.doubleX, d.doubleZ) <= along(p, d.x, d.z);
}

/** The line from the shot's place as far as it reaches, `radius` to either side. */
export function lineTouches(s: SimMatch, on: PlayerIndex, p: SimProjectile, def: MoveDef): boolean {
  const d = s.fighters[on];
  return open(s, on, p.y, def) && fromLine(p, p.reach, d.x, d.z) <= p.radius + FIGHTER_RADIUS && !lineMeetsDouble(s, on, p);
}

/**
 * Spends a shot that can still strike on the foe's double, which falls; who sent it out is not held. A blade turns back from
 * there, anything else is gone.
 */
function spendOnDouble(s: SimMatch, p: SimProjectile): void {
  const blade = p.kind === 'pendulum';
  // A beam can strike again and again; the rest once a way, and only the blade has a way back.
  if (p.kind !== 'beam' && (p.returning ? !blade || p.hitBack : p.hitOut)) return;
  const on = other(p.owner);
  if (p.speed === 0 ? !lineMeetsDouble(s, on, p) : !meetsDouble(s, on, p.x, p.y, p.z, p.radius)) return;
  const d = s.fighters[on];
  d.doubleTicks = 0;
  s.events.push({ type: 'doubleGone', who: on, struck: true, x: d.doubleX, y: 0, z: d.doubleZ });
  if (!blade) p.gone = true;
  else if (p.returning) p.hitBack = true;
  else p.hitOut = p.returning = true;
}

/** Ends every shot of this kind that the fighter has out. It may be called at any time: they are dropped at the end of the tick. */
export function endShots(s: SimMatch, owner: PlayerIndex, kind: ShotKind): void {
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (p.owner === owner && p.kind === kind) p.gone = true;
  }
}

/** Ends everything the fighter has out. */
export function endOwnShots(s: SimMatch, owner: PlayerIndex): void {
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (p.owner === owner) p.gone = true;
  }
}

/** Takes the ended ones out, keeping the order of the rest. */
export function dropShots(s: SimMatch): void {
  let kept = 0;
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (!p.gone) s.projectiles[kept++] = p;
  }
  s.projectiles.length = kept;
}

/** What has touched someone on this tick and is still to land. The records are used again and again. */
interface Landing {
  by: PlayerIndex;
  slot: MoveSlot;
  def: MoveDef;
  damage: number;
  fromX: number;
  fromZ: number;
  factor: number;
  hold: number;
  accent: Weight['accent'];
  timed: boolean;
  sent: 'now' | 'before';
}
const LANDINGS: Landing[] = [];
let landings = 0;
/** Whether the shot now flying came from the move its owner is in. */
let sent: Landing['sent'] = 'before';

/**
 * For `fly`: lands what has touched the other, once all shots have moved. Guard, perfect guard and the owner's own rule count
 * as for any blow.
 */
export function landShot(
  s: SimMatch, by: PlayerIndex, slot: MoveSlot, def: MoveDef, damage: number, fromX: number, fromZ: number,
): void {
  const w = weigh(s, by, slot, def);
  const l = (LANDINGS[landings++] ??= { by, slot, def, damage, fromX, fromZ, factor: 1, hold: 0, accent: null, timed: false, sent });
  l.by = by;
  l.slot = slot;
  l.def = def;
  l.damage = damage;
  l.fromX = fromX;
  l.fromZ = fromZ;
  l.factor = w.factor;
  l.hold = w.hold;
  l.accent = w.accent;
  l.timed = timesGuard(s, other(by));
  l.sent = sent;
}

/** Perfect guards come last: the stagger of one stands, whichever seat it comes from. */
function landAll(s: SimMatch): void {
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < landings; k++) {
      const l = LANDINGS[k]!;
      // One already thrown clear by another of the same tick is out of reach.
      if (l.timed !== (pass === 1) || !isTouchable(s.fighters[other(l.by)])) continue;
      const raw = worth(s.fighters[l.by], l.damage, l.factor);
      strike(s, l.by, l.slot, l.def, raw, l.fromX, l.fromZ, l.hold, l.accent, l.timed, l.sent);
    }
  }
}

/** What runs along the floor passes under a beam. */
const UNDER_BEAMS: readonly ShotKind[] = ['root', 'wave'];

/** A beam stops whatever of the other's is thrown into it. What two beams do is their owners' affair. */
function stopThrown(s: SimMatch): void {
  for (let k = 0; k < s.projectiles.length; k++) {
    const beam = s.projectiles[k]!;
    if (beam.kind !== 'beam' || beam.gone) continue;
    for (let j = 0; j < s.projectiles.length; j++) {
      const p = s.projectiles[j]!;
      if (p.gone || p.kind === 'beam' || UNDER_BEAMS.includes(p.kind) || p.owner === beam.owner || Math.abs(p.y - beam.y) > HIT_HEIGHT) continue;
      if (fromLine(beam, beam.reach, p.x, p.z) > beam.radius + p.radius) continue;
      s.events.push({ type: 'shotClash', winner: null, x: p.x, y: p.y, z: p.z });
      p.gone = true;
    }
  }
}

function ruleFor(kind: ShotKind): Trait | undefined {
  for (const id in TRAITS) {
    const trait = TRAITS[id as FighterId];
    if (trait.shot === kind) return trait;
  }
  return undefined;
}

/** Follows the move a shot came from. Its ticks only count up, so with a lower one another move has begun. */
function followMove(s: SimMatch, p: SimProjectile): void {
  const f = s.fighters[p.owner];
  p.moveTick = p.moveTick >= 0 && f.action === 'attack' && f.actionTick >= p.moveTick ? f.actionTick : -1;
}

/** All are moved and tested before any lands, so two on one tick treat both seats alike. */
export function stepProjectiles(s: SimMatch): void {
  landings = 0;
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (p.gone) continue;
    p.tick++;
    followMove(s, p);
    sent = p.moveTick >= 0 ? 'now' : 'before';
    if (!ruleFor(p.kind)?.fly?.(s, p)) p.gone = true;
    else spendOnDouble(s, p);
  }
  landAll(s);
  stopThrown(s);
}
