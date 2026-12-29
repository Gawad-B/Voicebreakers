/** A lost round in a fight that goes on: the loser goes down where they are and gets up whole. */
import type { PlayerIndex } from '../core/types';
import { enter } from './actions';
import { FALLEN_TICKS, RISE_SAFE_TICKS } from './constants';
import { yawTo } from './physics';
import { dropShots, endOwnShots } from './projectiles';
import { clearBuffers, NEVER, other, slipsOf, type SimMatch } from './state';
import { letGo } from './throw';
import { TRAITS } from './traits';

export function fall(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const foe = s.fighters[other(i)];
  if (f.action === 'held' || f.action === 'throwing') letGo(s);
  if (f.action === 'down' || f.action === 'getup') {
    enter(f, 'down');
    f.vx = f.vz = 0;
  } else if (f.action !== 'launched') {
    const away = yawTo(foe, f);
    enter(f, 'launched');
    f.vx = Math.sin(away) * 4;
    f.vz = Math.cos(away) * 4;
    f.vy = 5;
  }
  f.fallen = FALLEN_TICKS;
  f.riseSafe = RISE_SAFE_TICKS;
  f.hp = f.maxHp;
  s.bench[i].carry = 0;
  f.guardStamina = 100;
  f.guardBroken = false;
  f.slips = slipsOf(f);
  clearBuffers(f);
  f.guardAt = NEVER;
  f.invulnerable = f.wakeSafe = 0;
  f.escaping = true;
  f.hitsTaken = f.freeTicks = f.heldTicks = f.knockdowns = 0;
  f.airUsed = f.hitLanded = f.chaseQueued = false;
  f.bounced = f.bouncing = f.splatted = f.splatArmed = false;
  f.chaseLeft = f.hopLeft = f.pushTicks = f.caught = f.passing = 0;
  // Or a perfect guard could give back what belonged to the round that is over.
  f.lossAmount.fill(0);
  f.lossClock.fill(NEVER);
  f.seeds = f.rooted = 0;
  if (f.doubleTicks > 0) {
    f.doubleTicks = 0;
    s.events.push({ type: 'doubleGone', who: i, struck: false, x: f.doubleX, y: 0, z: f.doubleZ });
  }
  endOwnShots(s, i);
  dropShots(s);
  TRAITS[f.id].fallen?.(s, i);
  TRAITS[foe.id].foeFell?.(s, other(i));
  // There is nobody to go up after. Combos end as they always do, once nobody is held by them: they are still on the screen.
  foe.chaseQueued = false;
}
