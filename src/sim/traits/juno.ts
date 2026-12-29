/** Juno's own: heat from every blow given and taken, Overheat when it is full, and the vent of a perfect guard. */
import type { MoveDef, MoveSlot, PlayerIndex } from '../../core/types';
import { isDowned } from '../actions';
import { DT, OVERHEAT_SPEED, OVERHEAT_TICKS, TICKS_PER_SECOND } from '../constants';
import { yawTo } from '../physics';
import type { SimFighter, SimMatch } from '../state';
import type { Weight } from './trait';

export const HEAT_ON_HIT = 5;
export const HEAT_WHEN_HIT = 8;
export const HEAT_FALL_PER_TICK = 3 / TICKS_PER_SECOND;
export const HEAT_FALL_DELAY = 180;
export const HEAT_DAMAGE_BONUS = 0.25;
export const VENT_HEAT = 20;
export const VENT_PUSH = 5;
export const VENT_PUSH_TICKS = 15;

function addHeat(s: SimMatch, i: PlayerIndex, amount: number): void {
  const f = s.fighters[i];
  if (f.overheat > 0) return;
  f.heat = Math.min(100, f.heat + amount);
  if (f.heat === 100) {
    f.overheat = OVERHEAT_TICKS;
    s.events.push({ type: 'overheatStart', who: i });
  }
}

export function weigh(s: SimMatch, by: PlayerIndex, _slot: MoveSlot, _def: MoveDef, out: Weight): void {
  out.factor = 1 + (HEAT_DAMAGE_BONUS * s.fighters[by].heat) / 100;
}

export function landed(s: SimMatch, by: PlayerIndex): void {
  addHeat(s, by, HEAT_ON_HIT);
}

export function threw(s: SimMatch, by: PlayerIndex): void {
  addHeat(s, by, HEAT_ON_HIT);
}

export function struck(s: SimMatch, on: PlayerIndex): void {
  addHeat(s, on, HEAT_WHEN_HIT);
}

export function parried(s: SimMatch, who: PlayerIndex, against: PlayerIndex): number {
  const a = s.fighters[against];
  // One who is on the floor or in the air is not pushed.
  if (!isDowned(a) && a.action !== 'launched') {
    const yaw = yawTo(s.fighters[who], a);
    const speed = VENT_PUSH / (VENT_PUSH_TICKS * DT);
    a.pushTicks = VENT_PUSH_TICKS;
    a.pushX = Math.sin(yaw) * speed;
    a.pushZ = Math.cos(yaw) * speed;
  }
  addHeat(s, who, VENT_HEAT);
  return 0;
}

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.overheat > 0) {
    f.overheat--;
    if (f.overheat === 0) {
      f.heat = 0;
      s.events.push({ type: 'overheatEnd', who: i });
    }
  } else if (s.clock - f.contactAt >= HEAT_FALL_DELAY) {
    f.heat = Math.max(0, f.heat - HEAT_FALL_PER_TICK);
  }
}

export function haste(f: SimFighter): number {
  return f.overheat > 0 ? OVERHEAT_SPEED : 1;
}
