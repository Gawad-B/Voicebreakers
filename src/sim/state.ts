/** The sim's own view of a match: the public contract plus the bookkeeping the rules need. */
import type {
  FighterId, FighterState, GameEvent, MatchConfig, MatchState, MoveSlot, PlayerIndex, ProjectileState, UltState,
} from '../core/types';
import { HEALTH_BARS, LOSS_TICKS, SLIP_MAX, START_OFFSET } from './constants';
import { FIGHTERS } from './fighters';
import { TRAITS } from './traits';

export const NEVER = -100000;

export interface SimFighter extends FighterState {
  heldJump: boolean;
  heldAttack: boolean;
  heldHeavy: boolean;
  heldSpecial: boolean;
  heldDash: boolean;
  heldGuard: boolean;
  heldSlip: boolean;
  heldUlt: boolean;
  heldTag: boolean;
  /** Buffered presses, on the match clock (which stands still during hit-stop). */
  jumpAt: number;
  attackAt: number;
  heavyAt: number;
  specialAt: number;
  dashAt: number;
  tagAt: number;
  /** Guard and ultimate presses, on the raw tick. */
  guardAt: number;
  ultAt: number;
  /** Length of the current hit, guard, stagger or perfect-guard state. */
  stun: number;
  swingDone: boolean;
  /** The move the buttons asked for when the current attack began: the fighter's own rule may have made it another. */
  asked: MoveSlot | null;
  /** The current or last attack was spent on the opponent's double. */
  metDouble: boolean;
  /** The current or last attack struck an unguarded opponent. */
  hitLanded: boolean;
  /** This jump or chase has had its air string. */
  airUsed: boolean;
  /** Ticks until a chaser is level with the opponent, and a chase asked for that waits for their bounce. */
  chaseLeft: number;
  chaseQueued: boolean;
  /** Slip was pressed since the blow that is holding this fighter. */
  slipAsked: boolean;
  /** After a lost round, the safe ticks still to come once they stand. 0: no such round behind them, or it is over with. */
  riseSafe: number;
  /** What this combo has spent: one bounce, one wall splat. `bouncing` and `splatArmed` are still to happen. */
  bounced: boolean;
  bouncing: boolean;
  splatted: boolean;
  splatArmed: boolean;
  /** Ticks for which a swing stands still, having met something that is not a fighter. */
  caught: number;
  /** Ticks for which this fighter goes through the other. */
  passing: number;
  /** For the fighter's own rule to keep count in. Nothing else reads them. */
  memA: number;
  memB: number;
  memC: number;
  /** Frame-speed factor fixed when the current attack began. */
  haste: number;
  pushTicks: number;
  pushX: number;
  pushZ: number;
  /** Hits taken since last free for long enough or knocked down, and the length of the current free run. */
  hitsTaken: number;
  freeTicks: number;
  /** Ticks without a free one, hit-stop included, and whether the last hit threw this fighter clear. */
  heldTicks: number;
  escaping: boolean;
  /** On which of the last 32 ticks this fighter was off the floor or about to leave it, one bit each, the latest lowest. */
  upLately: number;
  /** Times knocked down since last free for long enough, and the safe ticks that attacking does not end: a slip's or of getting up. */
  knockdowns: number;
  wakeSafe: number;
  /** From a guard break until the stamina is full again. */
  guardBroken: boolean;
  blockAt: number;
  contactAt: number;
  /** Ticks left in which letting go of jump makes a short hop. */
  hopLeft: number;
  /** The stick has been at rest under the guard held now, so it can be pressed; and the last direction pressed that way. */
  stickReady: boolean;
  stepAt: number;
  stepX: number;
  stepZ: number;
  /** How far round the opponent this sidestep has gone, and the line of this roll. */
  swept: number;
  rollX: number;
  rollZ: number;
  /**
   * A throw asked for, on the match clock; the last light press, on the raw tick; and the last raw tick on which a press could ask
   * for none, because something had hold of the fighter or they were in a move with nobody to take.
   */
  throwAt: number;
  lightTick: number;
  boundTick: number;
  /** The same two buttons pressed since being taken hold of: to get out of it. */
  breakAsked: boolean;
  lossAmount: number[];
  lossClock: number[];
}

export interface SimProjectile extends ProjectileState {
  /** Metres a second, 0 for one that stands, and how near its middle has to come. */
  speed: number;
  radius: number;
  hitOut: boolean;
  hitBack: boolean;
  /** How often it has hit, for one that can do so again and again. */
  hits: number;
  /** The tick its owner has come to in the move that sent it out, -1 once they are no longer in that move. */
  moveTick: number;
  /** Over: it does nothing any more and is dropped at the end of the tick. */
  gone: boolean;
}

/**
 * The one who waits off the court: what they keep to themselves, all of it at rest. `quiet` is how long they had been without a
 * blow given or taken. `carry` is the team's, not theirs: the health its exact share has over what the one on the court shows.
 */
export interface Bench {
  id: FighterId;
  maxHp: number;
  own: number;
  heat: number;
  overheat: number;
  specialCooldown: number;
  dashCooldown: number;
  memA: number;
  memB: number;
  memC: number;
  quiet: number;
  carry: number;
}

export interface SimMatch extends MatchState {
  fighters: [SimFighter, SimFighter];
  /** Without partners nobody ever comes of it. */
  bench: [Bench, Bench];
  projectiles: SimProjectile[];
  clock: number;
  /** Ticks from this tick to the nearest beat of the fight, negative once that one has passed. */
  beat: number;
  nextProjectileId: number;
  events: GameEvent[];
  /** Spare projectile objects, so copying into this match allocates nothing. */
  pool: SimProjectile[];
  ultStore: UltState;
  /** Only in a fight without an end: ticks since anyone was hit or down from a blow, and since the last ultimate. */
  calm?: number;
  sinceUlt?: number;
}

export function other(i: PlayerIndex): PlayerIndex {
  return i === 0 ? 1 : 0;
}

export function slipsOf(f: FighterState): number {
  return FIGHTERS[f.id].slips ?? SLIP_MAX;
}

/** Whether this fighter was off the floor, or about to leave it, `ago` ticks back: what someone knows who sees that late. */
export function wasUp(f: SimFighter, ago: number): boolean {
  return ((f.upLately >>> ago) & 1) === 1;
}

/** A fighter as the match begins. Meter and held buttons are left as they are. */
export function resetFighter(f: SimFighter, i: PlayerIndex): void {
  f.x = 0;
  f.y = 0;
  f.z = i === 0 ? -START_OFFSET : START_OFFSET;
  f.vx = f.vy = f.vz = 0;
  f.facing = i === 0 ? 0 : Math.PI;
  f.hp = f.maxHp;
  f.guardStamina = 100;
  f.guardBroken = false;
  f.heat = 0;
  f.overheat = 0;
  f.action = 'intro';
  f.actionTick = 0;
  f.move = null;
  f.comboHits = 0;
  f.specialCooldown = 0;
  f.dashCooldown = 0;
  f.invulnerable = f.wakeSafe = 0;
  f.jumpAt = f.attackAt = f.heavyAt = f.specialAt = f.dashAt = f.guardAt = f.ultAt = f.tagAt = NEVER;
  f.stun = 0;
  f.asked = null;
  f.swingDone = f.hitLanded = f.metDouble = false;
  f.airUsed = false;
  f.chaseLeft = 0;
  f.chaseQueued = f.slipAsked = false;
  f.bounced = f.bouncing = f.splatted = f.splatArmed = false;
  f.slips = slipsOf(f);
  f.haste = 1;
  f.pushTicks = 0;
  f.pushX = f.pushZ = 0;
  f.blockAt = f.contactAt = NEVER;
  f.hitsTaken = f.freeTicks = f.knockdowns = f.heldTicks = f.upLately = 0;
  f.escaping = false;
  f.lossAmount.fill(0);
  f.lossClock.fill(NEVER);
  f.hopLeft = 0;
  f.stickReady = false;
  f.stepX = f.stepZ = f.swept = f.rollX = f.rollZ = 0;
  f.stepAt = f.throwAt = f.lightTick = f.boundTick = NEVER;
  f.breakAsked = false;
  f.stepSide = 1;
  f.caught = f.passing = 0;
  f.memA = f.memB = f.memC = 0;
  f.seeds = f.rooted = 0;
  f.fallen = 0;
  f.riseSafe = 0;
  f.doubleX = f.doubleZ = f.doubleFacing = f.doubleTicks = 0;
  f.own = 0;
  TRAITS[f.id].reset?.(f);
}

/** Forgets every remembered press. */
export function clearBuffers(f: SimFighter): void {
  f.jumpAt = f.attackAt = f.heavyAt = f.specialAt = f.dashAt = f.ultAt = f.tagAt = NEVER;
  f.stepAt = f.throwAt = f.lightTick = NEVER;
  f.slipAsked = f.breakAsked = false;
}

export function createFighter(id: FighterId, config: MatchConfig, i: PlayerIndex): SimFighter {
  const def = FIGHTERS[id];
  const f = {
    id,
    controller: config.controllers[i],
    maxHp: def.maxHp * (config.healthBars ?? HEALTH_BARS),
    meter: 0,
    partner: config.partners?.[i] ?? null,
    tagWait: 0,
    heldJump: false,
    heldAttack: false,
    heldHeavy: false,
    heldSpecial: false,
    heldDash: false,
    heldGuard: false,
    heldSlip: false,
    heldUlt: false,
    heldTag: false,
    lossAmount: new Array<number>(LOSS_TICKS).fill(0),
    lossClock: new Array<number>(LOSS_TICKS).fill(NEVER),
  } as unknown as SimFighter;
  resetFighter(f, i);
  return f;
}

export function blankProjectile(): SimProjectile {
  return {
    id: 0, kind: 'pendulum', owner: 0, x: 0, y: 0, z: 0, dirX: 0, dirY: 0, dirZ: 1, reach: 0, tick: 0, returning: false,
    speed: 0, radius: 0, hitOut: false, hitBack: false, hits: 0, moveTick: -1, gone: false,
  };
}
