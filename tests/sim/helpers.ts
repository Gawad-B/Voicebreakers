import type { Controller, FighterId, GameEvent, InputFrame, MatchState, UltSignal } from '../../src/core/types';
import { FIGHTERS } from '../../src/sim/fighters';
import { createMatch, stepMatch } from '../../src/sim/match';
import type { SimMatch } from '../../src/sim/state';

/** Every fighter there is, so that a new one is tried by the shared tests from its first day. */
export const EVERYONE = Object.keys(FIGHTERS) as readonly FighterId[];

export function input(patch: Partial<InputFrame> = {}): InputFrame {
  return { moveX: 0, moveZ: 0, jump: false, attack: false, heavy: false, special: false, dash: false, guard: false, slip: false, ult: false, tag: false, ...patch };
}

export interface Options {
  fighters?: readonly [FighterId, FighterId];
  partners?: readonly [FighterId, FighterId];
  controllers?: readonly [Controller, Controller];
  roundSeconds?: number;
  roundsToWin?: number;
  /** One, so that a fighter's health is what their entry says; more where a test is about the bars. */
  healthBars?: number;
  seed?: number;
  power?: readonly [number, number];
}

export function newMatch(options: Options = {}): SimMatch {
  return createMatch({
    fighters: options.fighters ?? ['tamsin', 'juno'],
    partners: options.partners,
    controllers: options.controllers ?? ['human', 'human'],
    roundsToWin: options.roundsToWin ?? 2,
    roundSeconds: options.roundSeconds ?? 90,
    healthBars: options.healthBars ?? 1,
    seed: options.seed ?? 1,
    power: options.power,
  }) as SimMatch;
}

/** Steps once and returns a copy of the events, which the sim reuses. */
export function step(s: MatchState, a: InputFrame = input(), b: InputFrame = input(), signal: UltSignal | null = null): GameEvent[] {
  return [...stepMatch(s, [a, b], signal)];
}

export function run(s: MatchState, ticks: number, a: InputFrame = input(), b: InputFrame = input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) events.push(...step(s, a, b));
  return events;
}

/** A match that has reached the fight, with the two `gap` metres apart around the centre. */
export function fight(options: Options = {}, gap = 1.5): SimMatch {
  const s = newMatch(options);
  run(s, 90);
  place(s, gap);
  return s;
}

export function place(s: MatchState, gap: number): void {
  const [a, b] = s.fighters;
  a.x = b.x = 0;
  a.z = -gap / 2;
  b.z = gap / 2;
  a.facing = 0;
  b.facing = Math.PI;
}

export function of<T extends GameEvent['type']>(events: readonly GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}

/** Steps with fixed inputs until an event of this type appears, returning everything seen. */
export function until(s: MatchState, type: GameEvent['type'], limit: number, a: InputFrame = input(), b: InputFrame = input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < limit; k++) {
    const now = step(s, a, b);
    events.push(...now);
    if (now.some((e) => e.type === type)) return events;
  }
  throw new Error(`no ${type} within ${limit} ticks`);
}
