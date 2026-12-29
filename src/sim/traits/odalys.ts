/** Odalys's own: the beat, the seven pipes, the Chord, and the computer that plays in time. */
import type { Difficulty, InputFrame, MatchState, MoveSlot, PlayerIndex, MoveDef } from '../../core/types';
import { nextRandom } from '../../core/math';
import { isGuarding, isReeling } from '../actions';
import { between, type CpuBrain } from '../cpu-brain';
import { chooseString } from '../cpu-choose';
import { ESCAPE_RANGE } from '../cpu-defend';
import { standing } from '../cpu-evade';
import { profileOf, STYLES } from '../cpu-profile';
import { NO_BEAT, TICKS_PER_SECOND, WAKE_SAFE_TICKS, GETUP_TICKS } from '../constants';
import { FIGHTERS } from '../fighters';
import { startRecipe, stepRecipe } from '../recipe';
import { routeOf } from '../routes';
import { NEVER, other, wasUp, type SimFighter, type SimMatch } from '../state';
import type { Weight } from './trait';

/** A blow that lands this near a beat is on it. */
export const ON_BEAT = 4;
export const BEAT_FACTOR = 1.2;
export const PIPES = 7;
export const PARRY_PIPES = 2;
export const THROW_COST = 2;
export const CHORD_WAIT = 180;
/** 156 beats a minute. */
export const BEAT_TICKS = (60 * TICKS_PER_SECOND) / 156;

/** In `memC`: the chord has hit in the combo under way. */
const CHORDED = 1;

/*
 * `memA` is the tick of the beat that lit the last pipe.
 */

export function reset(f: SimFighter): void {
  f.memA = NEVER;
}

/** `NO_BEAT` is far from any beat. */
const onBeat = (s: SimMatch): boolean => Math.abs(s.beat) <= ON_BEAT;
const isChord = (slot: MoveSlot): boolean => slot === 'special' || slot === 'blast';

function light(s: SimMatch, i: PlayerIndex, count: number): void {
  const f = s.fighters[i];
  if (f.own === PIPES) return;
  f.own = Math.min(PIPES, f.own + count);
  if (f.own === PIPES) s.events.push({ type: 'ownFull', who: i });
}

function empty(s: SimMatch, i: PlayerIndex, count: number): void {
  const f = s.fighters[i];
  if (f.own === 0) return;
  f.own = Math.max(0, f.own - count);
  if (f.own === 0) s.events.push({ type: 'ownSpent', who: i });
}

export function weigh(s: SimMatch, by: PlayerIndex, slot: MoveSlot, _def: MoveDef, out: Weight): void {
  if (isChord(slot) || !onBeat(s) || isGuarding(s.fighters[other(by)])) return;
  out.factor = BEAT_FACTOR;
  out.accent = 'beat';
}

/** A chord sent before she left says nothing about the combo she comes back into. */
export function left(s: SimMatch, i: PlayerIndex): void {
  s.fighters[i].memC &= ~CHORDED;
}

/** One pipe a beat. The chord and what follows it in the same combo light none. */
export function landed(s: SimMatch, by: PlayerIndex, slot: MoveSlot): void {
  const f = s.fighters[by];
  if (f.comboHits === 1) f.memC &= ~CHORDED;
  if (isChord(slot)) {
    f.memC |= CHORDED;
    return;
  }
  if ((f.memC & CHORDED) !== 0 || !onBeat(s)) return;
  const beat = s.tick + s.beat;
  if (Math.abs(beat - f.memA) < BEAT_TICKS / 2) return;
  f.memA = beat;
  light(s, by, 1);
}

/** Being hit costs nothing; being thrown does. */
export function struck(s: SimMatch, on: PlayerIndex): void {
  if (s.fighters[other(on)].action === 'throwing') empty(s, on, THROW_COST);
}

export function parried(s: SimMatch, who: PlayerIndex): number {
  light(s, who, PARRY_PIPES);
  return 0;
}

/** Which of the two chords it is, is settled as it begins. */
export function instead(s: SimMatch, i: PlayerIndex, slot: MoveSlot): MoveSlot {
  return slot === 'special' && s.fighters[i].own === PIPES ? 'blast' : slot;
}

export function during(s: SimMatch, i: PlayerIndex, slot: MoveSlot): void {
  const f = s.fighters[i];
  if (isChord(slot) && f.actionTick === 0) f.specialCooldown = CHORD_WAIT;
}

/** The full chord spends the pipes when it sounds, hit or miss. It strikes as any blow does. */
export function release(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean {
  if (slot === 'blast') empty(s, i, PIPES);
  return false;
}

/** The chord is for the floor, and a press up there is not saved for the landing. */
export function control(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  if (f.y > 0) f.specialAt = NEVER;
  return false;
}

export function ready(s: SimMatch, i: PlayerIndex): boolean {
  const f = s.fighters[i];
  return f.y <= 0 && f.specialCooldown === 0;
}

/** How readily the computer does each of these, once for each occasion. */
interface Habits {
  /** Holds its first blow back for the beat. */
  timed: number;
  /** Plays its strings itself and holds every press on the floor for the beat, not only the first. */
  inTime?: true;
  /** The plain chord at someone who steps or rolls round it, and at someone still close when a string is over. */
  round: number;
  after: number;
  /** The full chord into a recovery, at someone getting up and at someone jumping in. */
  punish: number;
  wake: number;
  air: number;
}

const HABITS: Record<Difficulty, Habits> = {
  easy: { timed: 0, round: 0.1, after: 0.08, punish: 0.25, wake: 0.1, air: 0.1 },
  normal: { timed: 0.25, round: 0.6, after: 0.25, punish: 0.8, wake: 0.5, air: 0.6 },
  hard: { timed: 0.95, inTime: true, round: 0.9, after: 0.35, punish: 0.95, wake: 0.8, air: 0.85 },
};

/** It never stands and waits for a beat longer than this. */
export const WAIT_MOST = 12;
/** The plain chord is sent at someone this near. */
const CHORD_NEAR = 2.6;
/** The tick of getting up until which the full chord is still worth beginning. */
const WAKE_TO = 20;
/** A jump is answered when it has been seen for no longer than this. */
const JUMP_FRESH = 8;
/** In `planB`: the foe's step, rising, jump or recovery has been weighed. */
const STEP = 1;
const WAKE = 2;
const JUMP = 4;
const PUNISH = 8;
/** In `planA`: it was in a blow of its own when the plan last looked, or a string it plays itself is under way. */
const SWUNG = 1;
const PLAYING = 2;
/** A press this near the tick that would put its blow right on the beat is as good. */
const NEAR_ENOUGH = 4;
/** In the air there is not so long to wait, or the foe is gone. */
const WAIT_ALOFT = 12;

/** True once for each time `on` begins to hold. */
function first(brain: CpuBrain, bit: number, on: boolean): boolean {
  if (!on) {
    brain.planB &= ~bit;
    return false;
  }
  if ((brain.planB & bit) !== 0) return false;
  brain.planB |= bit;
  return true;
}

/** Ticks to hold a blow back so that it lands on a beat. The state's beat is that of the tick before the press. */
function untilBeat(beat: number, startup: number): number {
  return Math.round(((beat - 1 - startup) % BEAT_TICKS + BEAT_TICKS) % BEAT_TICKS) % Math.round(BEAT_TICKS);
}

function chord(out: InputFrame): boolean {
  out.special = true;
  return true;
}

/** The blow of the foe's that has passed, once it has been seen for long enough. */
function recovering(foe: SimFighter, react: number): MoveDef | undefined {
  if (foe.action !== 'attack' || foe.move === null || foe.actionTick < react) return undefined;
  const def = FIGHTERS[foe.id].moves[foe.move]!;
  return foe.actionTick >= def.startup + def.active ? def : undefined;
}

/** Whether the full chord is sure to matter now. Nothing of the foe's is used that is younger than `react`. */
function sure(brain: CpuBrain, me: SimFighter, foe: SimFighter, dist: number, react: number): boolean {
  const habits = HABITS[brain.difficulty];
  const full = FIGHTERS[me.id].moves.blast!;
  const near = dist < full.reach;
  const def = recovering(foe, react);
  const open = def !== undefined && def.startup + def.active + def.recovery - foe.actionTick > full.startup;
  if (first(brain, PUNISH, open && near) && nextRandom(brain) < habits.punish) return true;
  // Untouchable while getting up and a little after: begun now, it sounds as that ends.
  const rising = foe.action === 'getup' && foe.actionTick >= react && foe.actionTick >= GETUP_TICKS + WAKE_SAFE_TICKS - full.startup
    && foe.actionTick <= WAKE_TO;
  if (first(brain, WAKE, rising && near) && nextRandom(brain) < habits.wake) return true;
  const jumping = wasUp(foe, react) && !wasUp(foe, react + JUMP_FRESH) && !isReeling(foe);
  return first(brain, JUMP, jumping && near) && nextRandom(brain) < habits.air;
}

/** Ticks by which a blow pressed for now would miss the nearest beat. */
function miss(beat: number, startup: number): number {
  const wait = untilBeat(beat, startup);
  return Math.min(wait, BEAT_TICKS - wait);
}

function endOwn(brain: CpuBrain, me: SimFighter): boolean {
  const p = profileOf(brain.difficulty, me.id);
  brain.planA = 0;
  brain.rest = between(brain, p.restMin, p.restMax);
  return false;
}

/**
 * The string under way, played as `playString` plays one, but with each press held until its blow falls on a beat,
 * if the move under way lasts that long. `late` counts how long the present press has been held.
 */
function playOwn(brain: CpuBrain, s: SimMatch, self: PlayerIndex, out: InputFrame): boolean {
  const me = s.fighters[self];
  const foe = s.fighters[other(self)];
  const { run } = brain;
  const step = run.step;
  if (stepRecipe(run, s, self, out) !== 'going') return endOwn(brain, me);
  if (run.step !== step) {
    brain.late = 0;
    if (nextRandom(brain) < profileOf(brain.difficulty, me.id).drop) return endOwn(brain, me);
  }
  // Only more blows into a guard are not worth a string, and a blow that met nothing ends it.
  if (foe.action === 'guardHit' && !me.hitLanded) return endOwn(brain, me);
  const def = me.action === 'attack' && me.move !== null ? FIGHTERS[me.id].moves[me.move]! : undefined;
  if (def && !me.hitLanded && me.actionTick >= def.startup + def.active) return endOwn(brain, me);
  const press = out.attack || out.heavy;
  if (!press || s.beat === NO_BEAT || brain.late >= (me.y > 0 ? WAIT_ALOFT : WAIT_MOST)) return true;
  const fighter = FIGHTERS[me.id];
  const button = out.heavy ? 'heavy' : 'light';
  const next = fighter.moves[routeOf(fighter, run.from, button, false) ?? routeOf(fighter, 'stand', button, false)!]!;
  const lasts = !def || me.actionTick + 2 < def.startup + def.active + def.recovery;
  if (lasts && miss(s.beat, next.startup) > NEAR_ENOUGH) {
    out.attack = out.heavy = false;
    run.down = false;
    brain.late++;
  }
  return true;
}

/** Begins a string of its own where the poke or the punish would come. */
function startOwn(brain: CpuBrain, s: SimMatch, self: PlayerIndex, dist: number, react: number, out: InputFrame): boolean {
  const me = s.fighters[self];
  const foe = s.fighters[other(self)];
  if (brain.bored || brain.willGuard || brain.guardTicks > 0) return false;
  const jab = FIGHTERS[me.id].moves.light1!;
  const def = recovering(foe, react);
  const punish = def !== undefined && def.startup + def.active + def.recovery - foe.actionTick > jab.startup + WAIT_MOST
    && dist < jab.reach + jab.lunge;
  const stepping = (foe.action === 'sidestep' || foe.action === 'roll') && foe.actionTick >= react;
  // Out of a blow's hold and meaning to strike back, unless a swing it has seen is coming.
  const back = brain.escape === 'strike' && dist < ESCAPE_RANGE && brain.threatTicks < react;
  if (!punish && !back && (brain.rest !== 0 || dist > STYLES[me.id].poke || stepping)) return false;
  brain.escape = null;
  startRecipe(brain.run, chooseString(brain, s, self));
  brain.planA = PLAYING;
  brain.late = 0;
  return playOwn(brain, s, self, out);
}

/**
 * The two chords, and the beat: it walks in as everybody does and holds its blows back until they would land in time.
 */
export function plan(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean {
  const me = s.fighters[self] as SimFighter;
  const foe = s.fighters[other(self)] as SimFighter;
  const habits = HABITS[brain.difficulty];
  const { react } = profileOf(brain.difficulty, me.id);
  if (s.phase !== 'fight' || brain.leave > 0 || brain.untouchable || brain.decoy || brain.ultWait === 0 || isReeling(me)) {
    brain.planA = 0;
    return false;
  }
  if (brain.planA === PLAYING) return playOwn(brain, s as SimMatch, self, out);
  if (me.action === 'attack') {
    brain.planA = me.move !== null && !isChord(me.move) ? SWUNG : 0;
    return false;
  }
  if (!standing(me)) {
    brain.planA = 0;
    return false;
  }
  const over = brain.planA === SWUNG;
  brain.planA = 0;

  if (ready(s as SimMatch, self)) {
    if (me.own === PIPES) {
      if (sure(brain, me, foe, dist, react)) return chord(out);
    } else {
      const stepping = (foe.action === 'sidestep' || foe.action === 'roll') && foe.actionTick >= react && dist < CHORD_NEAR;
      if (first(brain, STEP, stepping) && nextRandom(brain) < habits.round) return chord(out);
      if (over && dist < CHORD_NEAR && !wasUp(foe, react) && nextRandom(brain) < habits.after) return chord(out);
    }
  }

  if (habits.inTime) return startOwn(brain, s as SimMatch, self, dist, react, out);
  keepTime(brain, s as SimMatch, me, foe, dist, react);
  return false;
}

/**
 * Holds the blow that would come now back until it lands on a beat: the poke that follows the plan waits until `rest` is over,
 * and the walking in goes on. A recovery it has seen is punished that way too, if there is time for it after the wait.
 */
function keepTime(brain: CpuBrain, s: SimMatch, me: SimFighter, foe: SimFighter, dist: number, react: number): void {
  if (s.beat === NO_BEAT || brain.bored || brain.punishSeen) return;
  const jab = FIGHTERS[me.id].moves.light1!;
  const def = recovering(foe, react);
  const left = def ? def.startup + def.active + def.recovery - foe.actionTick : 0;
  const punish = left > jab.startup && dist < jab.reach + jab.lunge;
  if (!punish && (brain.rest !== 0 || dist > STYLES[me.id].poke)) return;
  const wait = untilBeat(s.beat, jab.startup);
  if (wait === 0 || wait > WAIT_MOST || nextRandom(brain) >= HABITS[brain.difficulty].timed) return;
  if (punish) {
    if (left - wait <= jab.startup) return;
    brain.punishSeen = true;
  }
  brain.rest = wait;
}
