/** Health, meter, slips and guard stamina. */
import type { PlayerIndex } from '../core/types';
import {
  GUARD_BREAK_TICKS, GUARD_REFILL_DELAY, GUARD_REFILL_PER_TICK, LOSS_TICKS, METER_MAX, METER_PER_TICK, SLIP_FILL_FAST_TICKS,
  SLIP_FILL_TICKS,
} from './constants';
import { slipsOf, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';

export function gainMeter(s: SimMatch, i: PlayerIndex, amount: number): void {
  const f = s.fighters[i];
  const before = f.meter;
  f.meter = Math.max(0, Math.min(METER_MAX, before + amount));
  // Summed passive gain can stop a rounding error short of full.
  if (f.meter > METER_MAX - 1e-6) f.meter = METER_MAX;
  if (before < METER_MAX && f.meter === METER_MAX) s.events.push({ type: 'meterFull', who: i });
}

export function loseHp(s: SimMatch, f: SimFighter, amount: number): void {
  // Without an end nobody gives their last health, and the first player may be spared all of it.
  const { endless } = s.config;
  const most = !endless ? f.hp : endless.health && f === s.fighters[0] ? 0 : f.hp - 1;
  const lost = Math.min(most, amount);
  f.hp -= lost;
  const slot = s.clock % LOSS_TICKS;
  if (f.lossClock[slot] !== s.clock) {
    f.lossClock[slot] = s.clock;
    f.lossAmount[slot] = 0;
  }
  f.lossAmount[slot]! += lost;
}

function countDown(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  if (f.specialCooldown > 0) f.specialCooldown--;
  if (f.dashCooldown > 0) f.dashCooldown--;
  if (f.tagWait > 0) f.tagWait--;
  gainMeter(s, i, METER_PER_TICK);
  const most = slipsOf(f);
  if (f.slips < most) {
    // An empty rack is the slow one.
    f.slips = Math.min(most, f.slips + 1 / (f.slips < 1 ? SLIP_FILL_TICKS : SLIP_FILL_FAST_TICKS));
    // Summed, a slip can stop a rounding error short of ready.
    if (Math.abs(f.slips - Math.round(f.slips)) < 1e-6) f.slips = Math.round(f.slips);
  }
  if (f.guardBroken) {
    // Whole again when the stagger is over, or the next jab would break it anew.
    f.guardStamina += 100 / GUARD_BREAK_TICKS;
    // Summed, this can stop a rounding error short of full.
    if (f.guardStamina > 100 - 1e-6) {
      f.guardStamina = 100;
      f.guardBroken = false;
    }
  } else if (s.clock - f.blockAt >= GUARD_REFILL_DELAY) {
    f.guardStamina = Math.min(100, f.guardStamina + GUARD_REFILL_PER_TICK);
  }
  if (f.rooted > 0) f.rooted--;
  if (f.passing > 0) f.passing--;
}

/** Both are counted down before either's own rule is asked, so that what one sets on the other lasts as long from either seat. */
export function tickResources(s: SimMatch): void {
  countDown(s, 0);
  countDown(s, 1);
  TRAITS[s.fighters[0].id].tick?.(s, 0);
  TRAITS[s.fighters[1].id].tick?.(s, 1);
}
