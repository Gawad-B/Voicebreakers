/** Ibo's own: the seeds he plants, the long root and the perfect guard that plants. */
import type {
  ComboRecipe, FighterAction, FighterState, InputFrame, MatchState, MoveSlot, PlayerIndex, ShotKind,
} from '../../core/types';
import { nextRandom } from '../../core/math';
import { attackTicks, frames, moveDef, specialReady } from '../actions';
import type { CpuBrain } from '../cpu-brain';
import { canStart, pickCombo } from '../cpu-choose';
import { standing } from '../cpu-evade';
import { profileOf, STYLES } from '../cpu-profile';
import { startString } from '../cpu-string';
import { DT, GRAB_ACTIVE, GRAB_STARTUP } from '../constants';
import { FIGHTERS } from '../fighters';
import { circleTouches, HAND_HEIGHT, landShot, sendShot } from '../projectiles';
import { loseHp } from '../resources';
import { other, wasUp, type SimFighter, type SimMatch, type SimProjectile } from '../state';
import type { Flight } from './trait';

export const SEED_TICKS = 300;
export const SEED_DAMAGE = 30;
export const SEED_ROOT_TICKS = 12;
export const ROOT_SPEED = 15;
export const ROOT_RANGE = 5.5;
export const ROOT_HEIGHT = 0.5;
export const ROOT_RADIUS = 0.3;
export const ROOT_BACK_TICKS = 20;
export const ROOT_COOLDOWN = 150;
export const ROOT_DRAW_TO = 1.2;
export const ROOT_DRAW_TICKS = 10;

/** The ticks of recovery left once the root is back in the arm. */
const ROOT_SETTLE = 4;
const OUT_STEP = ROOT_SPEED * DT;
const BACK_STEP = ROOT_RANGE / ROOT_BACK_TICKS;
/** Where the root is drawn, just over the floor. */
const ROOT_LEVEL = 0.2;
const FLIGHT: Flight = { speed: ROOT_SPEED, radius: ROOT_RADIUS, low: true };
/** The doings in which sprouting roots take hold of the feet. */
const ROOTABLE: readonly FighterAction[] = ['idle', 'run', 'land', 'guard', 'guardHit', 'perfectGuard'];

export const shot: ShotKind = 'root';

/** Each seed has its own clock, kept in one of the three memories; 0 is no seed. */
const running = (f: SimFighter): number => (f.memA > 0 ? 1 : 0) + (f.memB > 0 ? 1 : 0) + (f.memC > 0 ? 1 : 0);

function show(s: SimMatch, by: PlayerIndex): void {
  s.fighters[by].own = s.fighters[other(by)].seeds = running(s.fighters[by]);
}

/** Costs health and holds the feet, and is no blow: no stun, no combo, no meter, and never the last health. */
function sprout(s: SimMatch, on: PlayerIndex, count: number): void {
  const d = s.fighters[on];
  const damage = Math.max(0, Math.min(count * SEED_DAMAGE, d.hp - 1));
  loseHp(s, d, damage);
  if (d.y === 0 && ROOTABLE.includes(d.action)) d.rooted = SEED_ROOT_TICKS;
  s.events.push({ type: 'seedSprout', on, count, damage, x: d.x, y: d.y, z: d.z });
}

function plant(s: SimMatch, by: PlayerIndex): void {
  const f = s.fighters[by];
  // One more than the wait, as the clocks run on this very tick.
  const clock = SEED_TICKS + 1;
  if (f.memA === 0) f.memA = clock;
  else if (f.memB === 0) f.memB = clock;
  else if (f.memC === 0) f.memC = clock;
  else {
    // The oldest is the one with the least time left.
    sprout(s, other(by), 1);
    if (f.memA <= f.memB && f.memA <= f.memC) f.memA = clock;
    else if (f.memB <= f.memC) f.memB = clock;
    else f.memC = clock;
  }
  show(s, by);
  s.events.push({ type: 'seedPlanted', on: other(by), count: f.own });
}

export function tick(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  let ripe = 0;
  if (f.memA > 0 && --f.memA === 0) ripe++;
  if (f.memB > 0 && --f.memB === 0) ripe++;
  if (f.memC > 0 && --f.memC === 0) ripe++;
  if (ripe === 0) return;
  show(s, i);
  sprout(s, other(i), ripe);
}

export function foeFell(s: SimMatch, i: PlayerIndex): void {
  const f = s.fighters[i];
  f.memA = f.memB = f.memC = 0;
  show(s, i);
}

export function left(s: SimMatch, i: PlayerIndex): void {
  foeFell(s, i);
  s.fighters[other(i)].rooted = 0;
}

export function threw(s: SimMatch, by: PlayerIndex): void {
  const f = s.fighters[by];
  const count = running(f);
  if (count === 0) return;
  f.memA = f.memB = f.memC = 0;
  show(s, by);
  sprout(s, other(by), count);
}

export function parried(s: SimMatch, who: PlayerIndex): number {
  plant(s, who);
  return 0;
}

/** Pulls the one the root has caught in to where his arms are. The wall stops them where it stops anyone. */
function draw(s: SimMatch, by: PlayerIndex): void {
  const a = s.fighters[by];
  const d = s.fighters[other(by)];
  if (d.escaping || (d.action !== 'hit' && d.action !== 'launched')) return;
  const dx = d.x - a.x;
  const dz = d.z - a.z;
  const dist = Math.hypot(dx, dz) || 1;
  const speed = (ROOT_DRAW_TO - dist) / (ROOT_DRAW_TICKS * DT);
  d.pushTicks = ROOT_DRAW_TICKS;
  d.pushX = (dx / dist) * speed;
  d.pushZ = (dz / dist) * speed;
}

export function landed(s: SimMatch, by: PlayerIndex, slot: MoveSlot): void {
  if (slot === 'special') draw(s, by);
  else if (slot === 'heavy2' || slot === 'smash' || slot === 'hammer') plant(s, by);
}

function rootOut(s: SimMatch, i: PlayerIndex): boolean {
  for (let k = 0; k < s.projectiles.length; k++) {
    const p = s.projectiles[k]!;
    if (p.owner === i && p.kind === shot && !p.gone) return true;
  }
  return false;
}

export function ready(s: SimMatch, i: PlayerIndex): boolean {
  return s.fighters[i].specialCooldown === 0 && !rootOut(s, i);
}

export function flight(slot: MoveSlot): Flight | null {
  return slot === 'special' ? FLIGHT : null;
}

export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot !== 'special') return false;
  sendShot(s, i, shot, ROOT_SPEED, ROOT_RADIUS).y = ROOT_LEVEL;
  return true;
}

/** He stands until the root is back, and the wait for the next one counts from then. */
export function during(s: SimMatch, i: PlayerIndex, slot: MoveSlot): void {
  if (slot !== 'special') return;
  const f = s.fighters[i];
  f.vx = f.vz = 0;
  f.specialCooldown = ROOT_COOLDOWN;
  const def = moveDef(f, slot);
  if (f.actionTick > frames(f, def.startup) && !rootOut(s, i)) {
    f.actionTick = Math.max(f.actionTick, attackTicks(f, def) - ROOT_SETTLE);
  }
}

export function fly(s: SimMatch, p: SimProjectile): boolean {
  const owner = s.fighters[p.owner];
  // Whatever takes him out of the move takes the root with it.
  if (owner.action !== 'attack' || owner.move !== 'special') return false;
  p.reach = p.returning ? p.reach - BACK_STEP : Math.min(ROOT_RANGE, p.reach + OUT_STEP);
  if (p.reach <= 0) return false;
  p.x = owner.x + p.dirX * p.reach;
  p.z = owner.z + p.dirZ * p.reach;
  if (p.returning) return true;
  const on = other(p.owner);
  const d = s.fighters[on];
  const def = moveDef(owner, 'special');
  if (d.y < ROOT_HEIGHT && circleTouches(s, on, p.x, d.y + HAND_HEIGHT, p.z, ROOT_RADIUS, def)) {
    p.returning = true;
    landShot(s, p.owner, 'special', def, def.damage, p.x - p.dirX, p.z - p.dirZ);
  } else if (p.reach >= ROOT_RANGE) {
    p.returning = true;
  }
  return true;
}

/** However good the opening, the computer lets some go by: nobody can count on the root. */
const ROOT_MOST = 0.85;
/** For how many ticks someone who has come down counts as just landed. */
const LANDED_TICKS = 12;
/** What it strikes with once the root has drawn the foe in: the smash at the end plants. */
const FOLLOW: ComboRecipe = { name: '', steps: ['light', 'light', 'heavy'] };

/** Past the dangerous part of a blow or a reach that met nothing, seen late enough to answer. */
function missed(foe: FighterState, react: number): boolean {
  if (foe.action === 'grab') return foe.actionTick >= Math.max(react, GRAB_STARTUP + GRAB_ACTIVE);
  if (foe.action !== 'attack' || foe.move === null) return false;
  const def = FIGHTERS[foe.id].moves[foe.move]!;
  return foe.actionTick >= Math.max(react, def.startup + def.active);
}

/**
 * The root for someone who has just missed or landed, a string once it has drawn them in, and on hard a planting one for someone
 * left open close by. `planA` says the opening has been weighed, `planB` counts the ticks since it saw the foe come down.
 */
export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const p = profileOf(brain.difficulty, me.id);
  const up = wasUp(foe, p.react);
  if (up) brain.planB = 1;
  else if (brain.planB > 0) brain.planB++;
  if (s.phase !== 'fight') return false;

  if (me.action === 'attack' && me.move === 'special' && me.hitLanded && brain.difficulty !== 'easy') {
    startString(brain, s, self, FOLLOW, out);
    return true;
  }
  const landedNow = brain.planB > 1 && brain.planB <= 1 + LANDED_TICKS;
  if (!landedNow && !missed(foe, p.react)) {
    brain.planA = 0;
    return false;
  }
  if (brain.planA !== 0 || !standing(me) || brain.untouchable || brain.decoy || brain.leave > 0 || up) return false;
  const style = STYLES[me.id];
  if (dist >= style.specialFrom && dist <= style.specialTo) {
    if (!specialReady(s, self)) return false;
    brain.planA = 1;
    // Twice as ready to send it here as at someone who only stands there.
    if (nextRandom(brain) >= Math.min(ROOT_MOST, 2 * p.special)) {
      // Let go by, it is not weighed again a moment later as if they only stood there.
      brain.rest = Math.max(brain.rest, p.restMin);
      return false;
    }
    const taught = pickCombo(brain, s, self, 'special');
    if (taught) startString(brain, s, self, taught, out);
    else out.special = true;
    return true;
  }
  const planting = FIGHTERS[me.id].combos[0]!;
  if (brain.difficulty !== 'hard' || foe.seeds >= 3 || !canStart(s, self, planting)) return false;
  brain.planA = 1;
  if (nextRandom(brain) >= p.punish) return false;
  startString(brain, s, self, planting, out);
  return true;
}
