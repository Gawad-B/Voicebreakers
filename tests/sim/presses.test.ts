/** Which presses are remembered for what, and which are meant for nothing any more. */
import { describe, expect, it } from 'vitest';
import type { FighterAction, GameEvent, InputFrame, PlayerIndex, UltSignal } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { other, type SimFighter } from '../../src/sim/state';
import { fight, input, of, run, step } from './helpers';

const guard = input({ guard: true });
const light = input({ attack: true });
const both = input({ attack: true, guard: true });

describe('a throw asked for by someone who cannot act', () => {
  const states: readonly [FighterAction, number][] = [['hit', 8], ['guardHit', 8], ['down', 0], ['getup', 0]];

  it.each(states)('is no throw once they can: %s', (action, stun) => {
    for (const presses of [[both], [guard, both], [light, guard]]) {
      const s = fight({}, 8);
      const [me] = s.fighters;
      me.slips = 0;
      enter(me, action, stun);
      // So late that the press is still remembered when it is over.
      me.actionTick = { hit: 1, guardHit: 1, down: 18, getup: 14 }[action as 'hit'];
      const events = presses.flatMap((press) => step(s, press));
      events.push(...run(s, 60));
      expect(of(events, 'grab')).toHaveLength(0);
      expect(me.action).toBe('idle');
    }
  });

  it('is none after a slip either, and the light with it is a light', () => {
    const s = fight({}, 1.5);
    const [me] = s.fighters;
    enter(me, 'hit', 30);
    const events = [...step(s, input({ ...both, slip: true })), ...run(s, 20, guard)];
    expect(of(events, 'slip')).toHaveLength(1);
    expect(of(events, 'grab')).toHaveLength(0);
  });

  it('does not count half of it either: the other press has to come after, with the first still down', () => {
    // Light in the stun, guard after it; guard in the stun, let go, light after it.
    for (const [first, then] of [[light, guard], [guard, light]] as const) {
      const s = fight({}, 8);
      const [me] = s.fighters;
      me.slips = 0;
      enter(me, 'guardHit', 4);
      me.actionTick = 1;
      const events = [...step(s, first), ...run(s, 1), ...step(s, then), ...run(s, 40)];
      expect(of(events, 'grab')).toHaveLength(0);
    }
    const s = fight({}, 8);
    enter(s.fighters[0], 'guardHit', 4);
    const events = [...run(s, 6, guard), ...step(s, both)];
    expect(of(events, 'grab')).toHaveLength(1);
  });

  it('made while held is for getting out of it alone', () => {
    const s = fight({}, 1.2);
    step(s, both);
    run(s, 6);
    const [me, foe] = s.fighters;
    expect(foe.action).toBe('held');
    while (s.hitStop > 0) step(s);
    // Too late to break it, and time runs out at once.
    run(s, 12);
    step(s, input(), both);
    enter(me, 'idle');
    enter(foe, 'idle');
    expect(of(run(s, 20), 'grab')).toHaveLength(0);
  });
});

describe('a direction pressed with the guard', () => {
  const way = (x: number, held: boolean): InputFrame => input({ moveX: x, guard: held });

  /** What it has come to after these ticks. */
  const after = (...frames: InputFrame[]): string => {
    const s = fight({}, 8);
    for (const frame of frames) step(s, frame);
    return s.fighters[0].action;
  };

  it('counts from the first tick on with a key', () => {
    expect(after(guard, way(1, true))).toBe('sidestep');
  });

  it('counts for nothing when the guard was not held from rest to press', () => {
    expect(after(way(1, true), way(1, true))).toBe('guard');
    // A stick on its way already when the guard goes up.
    expect(after(input(), way(0.45, false), way(0.45, true), way(0.7, true))).toBe('guard');
    expect(after(input(), way(0.45, true), way(0.7, true))).toBe('guard');
    // Let go on the way.
    expect(after(guard, way(0.45, false), way(0.45, true), way(0.7, true))).toBe('guard');
    expect(after(guard, way(0.45, true), way(0.7, true))).toBe('sidestep');
  });
});

describe('light and guard in the middle of a string', () => {
  /** Light, and the guard two ticks later, with the foe in the state given. */
  function string(prepare: (foe: ReturnType<typeof fight>['fighters'][1]) => void): string[] {
    const s = fight({}, 1.4);
    const [me, foe] = s.fighters;
    prepare(foe);
    const events = [...step(s, light), ...step(s, light), ...step(s, both), ...run(s, 24)];
    expect(me.action === 'attack' || me.action === 'grab' || me.action === 'throwing' || me.action === 'idle').toBe(true);
    return events.filter((e) => (e.type === 'swing' && e.who === 0) || e.type === 'grab').map((e) => e.type);
  }

  it('is a throw of someone who can be taken', () => {
    expect(string(() => {})).toEqual(['grab']);
  });

  it('goes on with the string when they reel, are in the air or on the floor', () => {
    expect(string((foe) => enter(foe, 'hit', 40))).toEqual(['swing']);
    expect(string((foe) => { enter(foe, 'fall'); foe.y = 2; })).toEqual(['swing']);
    expect(string((foe) => enter(foe, 'down'))).toEqual(['swing']);
    expect(string((foe) => enter(foe, 'getup'))).toEqual(['swing']);
  });
});

describe('light and guard once a blow has landed', () => {
  /** The presses from tick 9 of the first blow on, one frame a tick, by the one in this seat. */
  const PRESSES: readonly (readonly [string, readonly InputFrame[], boolean])[] = [
    ['light alone', [light], false],
    ['both on one tick', [both], false],
    ['light with the guard already held', [both], true],
    ['light, and the guard two ticks later', [light, light, both], false],
    ['guard, and the light two ticks later', [guard, guard, both], false],
  ];

  /** Every swing and reach of theirs from then on. `prepare` is for the start of the blow, `late` for just before the first press. */
  function played(
    seat: PlayerIndex, presses: readonly InputFrame[], guarded: boolean,
    prepare: (foe: SimFighter) => void = () => {}, late: (foe: SimFighter) => void = () => {},
  ) {
    const s = fight({ fighters: ['tamsin', 'tamsin'] }, 1.4);
    const me = s.fighters[seat];
    const foe = s.fighters[other(seat)];
    foe.slips = 0;
    const go = (mine: InputFrame): GameEvent[] => (seat === 0 ? step(s, mine) : step(s, input(), mine));
    startAttack(me, 'light1');
    prepare(foe);
    const held = guarded ? guard : input();
    while (me.actionTick < 8 || s.hitStop > 0) go(held);
    late(foe);
    const { action } = foe;
    const seen: string[] = [];
    for (let k = 0; k < 90; k++) {
      // The last of them stays down for one tick more, then only a guard that was held all along does.
      for (const e of go(k <= presses.length ? presses[Math.min(k, presses.length - 1)]! : held)) {
        if (e.type === 'swing' && e.who === seat) seen.push(e.move);
        if (e.type === 'grab' && e.who === seat) seen.push('grab');
      }
    }
    return { action, seen };
  }

  it.each([0, 1] as const)('goes on with the string in any order while the foe reels, in seat %i', (seat) => {
    for (const [name, presses, guarded] of PRESSES) {
      const { action, seen } = played(seat, presses, guarded);
      expect(action, name).toBe('hit');
      expect(seen, name).toEqual(['light2']);
    }
  });

  it.each([0, 1] as const)('is a light too with the foe on the floor or in the air, in seat %i', (seat) => {
    for (const prepare of [
      (foe: SimFighter) => { enter(foe, 'down'); },
      (foe: SimFighter) => { enter(foe, 'getup'); },
      (foe: SimFighter) => { enter(foe, 'fall'); foe.y = 4; },
    ]) {
      for (const [name, presses, guarded] of PRESSES) {
        const { seen } = played(seat, presses, guarded, prepare);
        expect(seen, name).toEqual(['light2']);
      }
    }
  });

  it.each([0, 1] as const)('is no throw after the move either, with the guard only pressed then, in seat %i', (seat) => {
    for (let at = 9; at <= 28; at++) {
      for (let gap = 1; gap <= 4; gap++) {
        const s = fight({ fighters: ['tamsin', 'tamsin'] }, 1.4);
        const me = s.fighters[seat];
        const foe = s.fighters[other(seat)];
        startAttack(me, 'light1');
        // The blow is over and the foe reels for longer than all of this takes.
        me.actionTick = at - 1;
        me.swingDone = true;
        enter(foe, 'hit', 300);
        const presses = [light, ...Array.from({ length: gap - 1 }, () => light), both, both];
        const events = presses.flatMap((mine) => (seat === 0 ? step(s, mine) : step(s, input(), mine)));
        events.push(...run(s, 40));
        expect(of(events, 'grab'), `light on tick ${at}, guard ${gap} later`).toHaveLength(0);
      }
    }
  });

  it('comes out the same from either seat, however soon the foe is free again', () => {
    const strings = new Set<string>();
    for (let left = 0; left <= 6; left++) {
      const late = (foe: SimFighter): void => {
        enter(foe, 'hit', 30);
        foe.actionTick = 29 - left;
      };
      for (const [name, presses, guarded] of PRESSES) {
        const first = played(0, presses, guarded, undefined, late).seen;
        expect(played(1, presses, guarded, undefined, late).seen, `${name}, ${left} ticks left`).toEqual(first);
        strings.add(first.join());
      }
    }
    expect(strings.size).toBeGreaterThan(1);
  });

  it.each([0, 1] as const)('stays the throw with one who can be taken, in seat %i', (seat) => {
    // Out of reach of the blow, so standing there all along.
    const away = (foe: SimFighter): void => { foe.z *= 6; };
    for (const [name, presses, guarded] of PRESSES.slice(1)) {
      const s = played(seat, presses, guarded, away);
      expect(s.action, name).toBe('idle');
      expect(s.seen, name).not.toContain('light2');
    }
    // Late enough in the blow to be remembered at its end.
    const s = fight({}, 8);
    const pressed = seat === 0 ? [both, input()] as const : [input(), both] as const;
    startAttack(s.fighters[seat], 'light1');
    s.fighters[seat].actionTick = 20;
    expect(of([...step(s, ...pressed), ...run(s, 20)], 'grab')).toEqual([{ type: 'grab', who: seat }]);
  });
});

describe('a throw asked for in a dash', () => {
  it('comes after it from the first tick on, but not from before it', () => {
    for (let at = 1; at <= 13; at++) {
      const s = fight({}, 12);
      const [me] = s.fighters;
      step(s, input({ dash: true }));
      run(s, at - 1);
      expect([me.action, me.actionTick]).toEqual(['dash', at - 1]);
      const events = [...step(s, both), ...run(s, 16)];
      expect(of(events, 'grab'), `asked on tick ${at}`).toHaveLength(1);
    }
    const s = fight({}, 12);
    const events = [...step(s, input({ dash: true, attack: true, guard: true })), ...run(s, 20)];
    expect(of(events, 'grab')).toHaveLength(0);
  });

  it('gives way to a heavy pressed since', () => {
    const s = fight({}, 12);
    step(s, input({ dash: true }));
    step(s, both);
    s.fighters[0].heavyAt = s.clock + 1;
    // The dash has a heavy of its own; without it the press waits for the end.
    const events = run(s, 20);
    expect(of(events, 'grab')).toHaveLength(0);
  });
});

describe('what was pressed while the fight stood still', () => {
  const read: UltSignal = { sign: true, shout: true, shoutPower: 0.5 };
  const all = input({ jump: true, attack: true, heavy: true, special: true, dash: true, guard: true });

  const open = () => {
    const s = fight({}, 6);
    s.fighters[0].meter = 100;
    step(s, input({ ult: true }));
    expect(s.phase).toBe('ultWindow');
    return s;
  };

  it('is forgotten when the window ends in the opener, by the one who opened it and by the other', () => {
    const s = open();
    run(s, 44, input({ ult: true }));
    const events = [...step(s, input({ ult: true }), all)];
    expect(s.phase).toBe('ultOpener');
    const [, foe] = s.fighters;
    events.push(...run(s, 10, input({ ult: true }), all));
    // Everything is still down, so nothing is a press; and the guard that is held is a plain one.
    expect(foe.action).toBe('guard');
    expect(s.tick - foe.guardAt).toBeGreaterThan(1000);
    for (const type of ['dash', 'jump', 'swing', 'grab'] as const) expect(of(events, type), type).toHaveLength(0);
    // Pressed anew it counts.
    run(s, 1, input(), input());
    expect(of(step(s, input(), input({ dash: true })), 'dash')).toHaveLength(1);
  });

  it('is forgotten when the window is called off or runs out', () => {
    for (const cancels of [true, false]) {
      const s = open();
      if (!cancels) run(s, 418);
      const events = step(s, cancels ? guard : input(), all);
      if (!cancels) events.push(...step(s, input(), all));
      expect(of(events, 'ultFizzle')).toHaveLength(1);
      expect(s.phase).toBe('fight');
      events.push(...run(s, 14, cancels ? guard : input(), all));
      expect(s.fighters.map((f) => f.action)).toEqual([cancels ? 'guard' : 'idle', 'guard']);
      for (const f of s.fighters) expect(s.tick - f.guardAt).toBeGreaterThan(1000);
    }
  });

  it('is forgotten when the cinematic ends', () => {
    const s = open();
    step(s, input(), input(), read);
    expect(s.phase).toBe('ultCinematic');
    run(s, 415);
    const events = run(s, 10, all, all);
    expect(s.phase).toBe('fight');
    expect(s.fighters[0].action).toBe('guard');
    for (const f of s.fighters) expect(s.tick - f.guardAt).toBeGreaterThan(1000);
    expect(events.filter((e) => e.type === 'dash' || e.type === 'jump' || e.type === 'swing' || e.type === 'grab')).toEqual([]);
  });
});
