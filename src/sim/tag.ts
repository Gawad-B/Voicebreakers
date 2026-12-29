/**
 * A team changes places: the one on the court is gone and their partner drops in on the same spot. That saves nobody from an
 * ultimate, not even on the way down; only the safety after a lost round does, and what is left of it goes over to the partner.
 */
import type { FighterAction, MatchConfig, PlayerIndex } from '../core/types';
import { enter, isReeling } from './actions';
import { BUFFER_TICKS, DT, GRAVITY, TAG_GUARD_TICKS, TAG_HEIGHT, TAG_TICKS } from './constants';
import { yawTo } from './physics';
import { dropShots, endOwnShots } from './projectiles';
import { clearBuffers, createFighter, NEVER, other, slipsOf, type Bench, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';

/** From these, on the floor, a change is free. */
const FREE: readonly FighterAction[] = ['idle', 'run', 'guard', 'land'];

/** Ticks a plain fall from that high lasts, stepped as `integrate` does. */
export const DROP_TICKS = ((): number => {
  let ticks = 0;
  for (let y = TAG_HEIGHT, vy = 0; y > 0; ticks++) {
    vy -= GRAVITY * DT;
    y += vy * DT;
  }
  return ticks;
})();

/** The partner of this side as a match begins. Without partners the fighter's own, never used. */
export function createBench(config: MatchConfig, i: PlayerIndex): Bench {
  const f = createFighter(config.partners?.[i] ?? config.fighters[i], config, i);
  const { id, maxHp, own, heat, overheat, specialCooldown, dashCooldown, memA, memB, memC } = f;
  return { id, maxHp, own, heat, overheat, specialCooldown, dashCooldown, memA, memB, memC, quiet: -NEVER, carry: 0 };
}

/** The health of a side as a share: the team's, exact over every change. Full is full again. */
export function teamShare(s: SimMatch, i: PlayerIndex): number {
  const f = s.fighters[i];
  if (f.partner === null) return f.hp / f.maxHp;
  return f.hp === f.maxHp ? 1 : Math.min(1, (f.hp + s.bench[i].carry) / f.maxHp);
}

/** Whether a press of the button would change places now. */
export function canTag(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  if (f.partner === null || s.phase !== 'fight' || f.tagWait > 0 || f.y > 0 || f.rooted > 0) return false;
  if (f.action !== 'attack') {
    // Not between two blows of a string on the guard, nor with it broken, whether the guard is still up or let go for a moment.
    return FREE.includes(f.action) && !f.guardBroken && s.clock - f.blockAt > TAG_GUARD_TICKS;
  }
  // Out of a blow of one's own that has hit, for as long as they are reeling from it: never a way out of a guarded one.
  return f.hitLanded && f.move !== 'ultOpener' && isReeling(s.fighters[other(i)]);
}

/** Trades what each keeps to themselves. */
function exchange(s: SimMatch, f: SimFighter, b: Bench): void {
  const { id, maxHp, own, heat, overheat, specialCooldown, dashCooldown, memA, memB, memC } = f;
  const quiet = s.clock - f.contactAt;
  f.id = b.id;
  f.maxHp = b.maxHp;
  f.own = b.own;
  f.heat = b.heat;
  f.overheat = b.overheat;
  f.specialCooldown = b.specialCooldown;
  f.dashCooldown = b.dashCooldown;
  f.memA = b.memA;
  f.memB = b.memB;
  f.memC = b.memC;
  f.contactAt = s.clock - b.quiet;
  f.partner = b.id = id;
  b.maxHp = maxHp;
  b.own = own;
  b.heat = heat;
  b.overheat = overheat;
  b.specialCooldown = specialCooldown;
  b.dashCooldown = dashCooldown;
  b.memA = memA;
  b.memB = memB;
  b.memC = memC;
  b.quiet = quiet;
}

/** What the one leaving has out goes with them, and what the foe has fixed to them falls off. */
function clearAway(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  endOwnShots(s, i);
  dropShots(s);
  if (f.doubleTicks > 0) {
    f.doubleTicks = 0;
    s.events.push({ type: 'doubleGone', who: i, struck: false, x: f.doubleX, y: 0, z: f.doubleZ });
  }
  f.seeds = 0;
  TRAITS[f.id].left?.(s, i);
  TRAITS[s.fighters[other(i)].id].foeFell?.(s, other(i));
}

/** Brings the health, the record of what was lost of it and the slips over to the one now on the court. */
function takeOver(s: SimMatch, i: PlayerIndex, share: number, was: number): void {
  const f = s.fighters[i];
  const exact = share * f.maxHp;
  f.hp = Math.max(share > 0 ? 1 : 0, Math.round(exact));
  s.bench[i].carry = exact - f.hp;
  for (let k = 0; k < f.lossAmount.length; k++) f.lossAmount[k]! *= f.maxHp / was;
  f.slips = Math.min(f.slips, slipsOf(f));
}

/** Nothing of where the other one was going or what they were at goes on. Untouchable until down. */
function dropIn(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  enter(f, 'fall');
  f.y = TAG_HEIGHT;
  f.vx = f.vy = f.vz = 0;
  f.facing = yawTo(f, s.fighters[other(i)]);
  f.haste = 1;
  f.asked = null;
  f.swingDone = f.hitLanded = f.metDouble = f.chaseQueued = f.airUsed = false;
  f.chaseLeft = f.hopLeft = f.pushTicks = f.passing = 0;
  f.splatArmed = f.escaping = false;
  f.wakeSafe = 0;
  // One more, for the tick this is. The safety after a lost round may outlast the way down.
  f.invulnerable = Math.max(f.riseSafe, DROP_TICKS + 1);
  clearBuffers(f);
  f.guardAt = NEVER;
}

function change(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  const from = f.id;
  const was = f.maxHp;
  clearAway(s, i);
  const share = teamShare(s, i);
  exchange(s, f, s.bench[i]);
  takeOver(s, i, share, was);
  dropIn(s, i);
  f.tagWait = TAG_TICKS;
  s.events.push({ type: 'tag', who: i, from, to: f.id, x: f.x, z: f.z });
}

const asks = (s: SimMatch, i: PlayerIndex): boolean => s.clock - s.fighters[i].tagAt <= BUFFER_TICKS && canTag(s, i);

/** Both are asked before either changes, so the seat makes no difference. */
export function stepTags(s: SimMatch): void {
  const first = asks(s, 0);
  const second = asks(s, 1);
  if (first) change(s, 0);
  if (second) change(s, 1);
}
