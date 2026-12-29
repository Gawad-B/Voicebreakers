/** The opponents of the practice room that are no computer. */
import { describe, expect, it } from 'vitest';
import type { Dummy, Difficulty, GameEvent, InputFrame } from '../../src/core/types';
import { dummyInput } from '../../src/sim/dummy';
import { createMatch } from '../../src/sim/match';
import { restart } from '../../src/sim/rounds';
import type { SimMatch } from '../../src/sim/state';
import { EVERYONE, input, of, place, run, step } from './helpers';

type Still = Exclude<Dummy, Difficulty>;

function room(fighter: (typeof EVERYONE)[number] = 'juno', gap = 1.5): SimMatch {
  const s = createMatch({
    fighters: ['tamsin', fighter], controllers: ['human', 'cpu'], roundsToWin: 1, roundSeconds: 0, healthBars: 1, seed: 5,
    endless: { meter: false, health: false },
  }) as SimMatch;
  run(s, 90);
  place(s, gap);
  return s;
}

const OUT: InputFrame = input();

/** Ticks with the dummy in the second seat; `first` is what the person holds on the tick `k`. */
function play(s: SimMatch, kind: Still, ticks: number, first: (k: number) => InputFrame = () => input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    dummyInput(kind, s, 1, OUT);
    events.push(...step(s, first(k), OUT));
  }
  return events;
}

const jabs = (k: number): InputFrame => input({ attack: k % 2 === 0 });

describe('the dummy', () => {
  it('stands still, and clears whatever was in the frame it is handed', () => {
    const s = room();
    Object.assign(OUT, input({ moveX: 1, attack: true, ult: true, slip: true }));
    dummyInput('still', s, 1, OUT);
    expect(OUT).toEqual(input());
    play(s, 'still', 120);
    expect([s.fighters[1].action, s.fighters[1].x, s.fighters[1].z]).toEqual(['idle', 0, 0.75]);
  });

  it.each(EVERYONE)('%s holds the guard against blows and does not slip', (fighter) => {
    const s = room(fighter);
    play(s, 'guard', 20);
    const events = play(s, 'guard', 60, jabs);
    expect(of(events, 'guarded').length).toBeGreaterThan(1);
    expect(of(events, 'hit')).toEqual([]);
    expect(of(events, 'slip')).toEqual([]);
  });

  it('turns to the foe', () => {
    const s = room();
    s.fighters[1].facing = 0;
    play(s, 'guard', 30);
    expect(Math.abs(s.fighters[1].facing)).toBeCloseTo(Math.PI);
  });

  it('guards again once its guard has been broken', () => {
    const s = room();
    play(s, 'guard', 20);
    s.fighters[1].guardStamina = 1;
    const events = play(s, 'guard', 30, jabs);
    expect(of(events, 'guardBreak')).toHaveLength(1);
    play(s, 'guard', 120);
    expect(s.fighters[1].action).toBe('guard');
  });

  it('guards after the first hit, until 60 ticks have passed without a blow', () => {
    const s = room();
    expect(play(s, 'guardAfter', 30).length).toBe(0);
    expect(s.fighters[1].action).toBe('idle');
    // One blow, and once that is over a second one.
    const events = play(s, 'guardAfter', 70, (k) => input({ attack: k === 0 || k === 50 }));
    expect(of(events, 'hit')).toHaveLength(1);
    expect(of(events, 'guarded')).toHaveLength(1);
    expect(of(events, 'perfectGuard')).toEqual([]);
    const at = s.fighters[1].contactAt;
    while (s.fighters[1].heldGuard && s.clock - at < 200) play(s, 'guardAfter', 1);
    expect(s.clock - at).toBe(61);
  });

  it('guards as it gets up, when the first hit put it down', () => {
    const s = room('juno', 1);
    play(s, 'guardAfter', 4, (k) => input({ attack: k === 0, guard: true }));
    const d = s.fighters[1];
    for (let k = 0; k < 300 && d.action !== 'getup'; k++) play(s, 'guardAfter', 1);
    expect(d.action).toBe('getup');
    for (let k = 0; k < 60 && d.action === 'getup'; k++) play(s, 'guardAfter', 1);
    expect(d.action).toBe('guard');
  });

  it('forgets the hit when the room is started again', () => {
    const s = room();
    play(s, 'guardAfter', 20, jabs);
    restart(s);
    play(s, 'guardAfter', 2);
    expect(s.fighters[1].action).toBe('idle');
  });

  it('jumps, full height, over and over', () => {
    const s = room('juno', 4);
    let top = 0;
    let jumps = 0;
    for (let k = 0; k < 300; k++) {
      jumps += of(play(s, 'jump', 1), 'jump').length;
      top = Math.max(top, s.fighters[1].y);
    }
    expect(jumps).toBeGreaterThanOrEqual(3);
    expect(top).toBeGreaterThan(1.2);
  });
});
