/** The fight without an end, for the practice room. */
import { describe, expect, it } from 'vitest';
import type { FighterId, GameEvent, InputFrame, MatchConfig, MatchState, UltSignal } from '../../src/core/types';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { copyMatch, createMatch, stepMatch } from '../../src/sim/match';
import { restart } from '../../src/sim/rounds';
import { slipsOf, type SimMatch } from '../../src/sim/state';
import { EVERYONE, input, of, place, run, step, until } from './helpers';

const SIGNAL: UltSignal = { sign: true, shout: true, shoutPower: 1 };
const foeOf = (a: FighterId): FighterId => (a === 'juno' ? 'tamsin' : 'juno');

function config(patch: Partial<MatchConfig> = {}, meter = false, health = false): MatchConfig {
  return {
    fighters: ['tamsin', 'juno'], controllers: ['human', 'human'], roundsToWin: 1, roundSeconds: 1, healthBars: 1, seed: 3,
    endless: { meter, health }, ...patch,
  };
}

/** Past the intro, the two `gap` apart. */
function room(patch: Partial<MatchConfig> = {}, meter = false, health = false, gap = 1.5): SimMatch {
  const s = createMatch(config(patch, meter, health)) as SimMatch;
  run(s, 90);
  place(s, gap);
  return s;
}

/** Leaves a fighter so much health, as after a blow: left alone it would be full again on the next step. */
function weaken(s: SimMatch, i: 0 | 1, hp: number): void {
  s.fighters[i].hp = hp;
  s.calm = 0;
}

/** Presses the ultimate with a full meter and follows it until the fight is back. */
function ult(s: SimMatch, signal: UltSignal | null, guard = false): GameEvent[] {
  s.fighters[0].meter = 100;
  const b = input({ guard });
  const events = step(s, input({ ult: true }), b);
  for (let k = 0; k < 900 && (s.phase !== 'fight' || s.ult !== null); k++) {
    events.push(...step(s, input({ ult: signal === null }), b, s.phase === 'ultWindow' ? signal : null));
  }
  expect(s.phase).toBe('fight');
  return events;
}

/** Light presses until a blow has landed. */
function jab(s: SimMatch): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < 40; k++) {
    events.push(...step(s, input({ attack: k % 2 === 0 })));
    if (of(events, 'hit').length > 0) return events;
  }
  throw new Error('the jab never landed');
}

const ENDINGS = ['ko', 'timeUp', 'roundLost', 'roundEnd', 'matchEnd'];
const PHASES = ['fight', 'ultWindow', 'ultOpener', 'ultCinematic'];

describe('a fight without an end', () => {
  it('has no clock: the time never runs and nothing is decided', () => {
    const s = room();
    const timer = s.timer;
    const events = run(s, 400);
    expect(s.phase).toBe('fight');
    expect(s.timer).toBe(timer);
    expect(events.filter((e) => ENDINGS.includes(e.type))).toEqual([]);
  });

  it('never takes the last health, and nobody falls', () => {
    const s = room();
    weaken(s, 1, 3);
    const events = jab(s);
    events.push(...run(s, 30));
    expect(s.fighters[1].hp).toBe(1);
    expect(events.filter((e) => ENDINGS.includes(e.type))).toEqual([]);
    expect(of(events, 'hit')[0]!.damage).toBeGreaterThan(3);
  });

  it('gives everybody their health back 90 ticks after the last one has stood again', () => {
    const s = room();
    jab(s);
    const b = s.fighters[1];
    weaken(s, 0, 100);
    let calm = 0;
    for (let k = 0; k < 400 && b.hp < b.maxHp; k++) {
      step(s);
      calm = b.action === 'idle' && s.hitStop === 0 ? calm + 1 : 0;
    }
    expect(calm).toBe(90);
    expect(b.hp).toBe(b.maxHp);
    expect(s.fighters[0].hp).toBe(s.fighters[0].maxHp);
  });

  it('starts the wait anew with each blow', () => {
    const s = room();
    const once = (): void => {
      place(s, 1.5);
      step(s, input({ attack: true }));
      run(s, 70);
    };
    once();
    once();
    expect(s.fighters[1].hp).toBeLessThan(s.fighters[1].maxHp);
    run(s, 60);
    expect(s.fighters[1].hp).toBe(s.fighters[1].maxHp);
  });

  it('has slips full again at once', () => {
    const s = room();
    jab(s);
    const events = run(s, 8, input(), input());
    events.push(...step(s, input(), input({ slip: true })));
    events.push(...run(s, 12));
    expect(of(events, 'slip')).toHaveLength(1);
    expect(s.fighters[1].slips).toBe(slipsOf(s.fighters[1]));
  });

  it('keeps the meter of the first player full, and fills it 60 ticks after an ultimate', () => {
    const s = room({}, true);
    expect(s.fighters[0].meter).toBe(100);
    expect(s.fighters[1].meter).toBeLessThan(100);
    ult(s, SIGNAL);
    let waited = 0;
    while (s.fighters[0].meter < 100 && waited < 200) {
      step(s);
      waited++;
    }
    expect(waited).toBe(60);
  });

  it('leaves the meter as in a fight when it is not to be full, and follows the next step when that changes', () => {
    const s = room();
    expect(s.fighters[0].meter).toBeLessThan(5);
    s.config.endless!.meter = true;
    const events = step(s);
    expect(s.fighters[0].meter).toBe(100);
    expect(of(events, 'meterFull')).toEqual([{ type: 'meterFull', who: 0 }]);
    s.config.endless!.meter = false;
    ult(s, SIGNAL);
    run(s, 90);
    expect(s.fighters[0].meter).toBeLessThan(10);
  });

  it('spares the first player all loss when so set, and only then', () => {
    const s = room({}, false, true);
    const tap = (k: number): InputFrame => input({ attack: k % 2 === 0 });
    const events: GameEvent[] = [];
    for (let k = 0; k < 40; k++) events.push(...step(s, input(), tap(k)));
    expect(of(events, 'hit').length).toBeGreaterThan(0);
    expect(s.fighters[0].hp).toBe(s.fighters[0].maxHp);
    s.config.endless!.health = false;
    run(s, 200);
    place(s, 1.5);
    for (let k = 0; k < 40; k++) step(s, input(), tap(k));
    expect(s.fighters[0].hp).toBeLessThan(s.fighters[0].maxHp);
  });

  it('goes back to the middle with everything full but the other one\'s meter', () => {
    const s = room({ fighters: ['sable', 'ibo'] }, false, false, 6);
    for (let k = 0; k < 40; k++) step(s, input({ special: k === 0 }), input());
    expect(s.projectiles.length).toBeGreaterThan(0);
    jab((place(s, 1.5), s));
    const [a, b] = s.fighters;
    b.doubleTicks = 100;
    b.seeds = 2;
    a.meter = b.meter = 4;
    a.slips = 0;
    const tick = s.tick;
    restart(s);
    expect(s.tick).toBe(tick);
    expect(s.phase).toBe('fight');
    expect(s.projectiles).toHaveLength(0);
    expect(s.hitStop).toBe(0);
    for (const f of s.fighters) {
      expect([f.x, f.y, f.action, f.hp, f.meter, f.slips]).toEqual([0, 0, 'idle', f.maxHp, f === a ? 100 : 0, slipsOf(f)]);
      expect([f.comboHits, f.doubleTicks, f.seeds, f.specialCooldown]).toEqual([0, 0, 0, 0]);
    }
    expect([a.z, b.z]).toEqual([-3.5, 3.5]);
    expect(step(s)).toEqual([]);
  });

  it('can be restarted in the middle of an ultimate', () => {
    const s = room();
    s.fighters[0].meter = 100;
    step(s, input({ ult: true }));
    step(s, input(), input(), SIGNAL);
    expect(s.phase).toBe('ultCinematic');
    restart(s);
    expect([s.phase, s.ult]).toEqual(['fight', null]);
  });

  it('is not restarted when the fight has an end', () => {
    const s = room({ endless: undefined, roundSeconds: 0 });
    s.fighters[1].hp = 7;
    restart(s);
    expect(s.fighters[1].hp).toBe(7);
  });

  it('runs the same for the same input, and a copy of it goes on the same', () => {
    const play = (copyAt: number): string => {
      let s = createMatch(config({ controllers: ['cpu', 'cpu'], healthBars: 0.1 }, true)) as SimMatch;
      const brains = [createCpu('hard', 1), createCpu('normal', 2)] as const;
      const inputs: [InputFrame, InputFrame] = [input(), input()];
      for (let k = 0; k < 1500; k++) {
        if (k === copyAt) {
          const to = createMatch(config({}, true)) as SimMatch;
          copyMatch(s, to);
          s = to;
        }
        cpuInput(brains[0], s, 0, inputs[0]);
        cpuInput(brains[1], s, 1, inputs[1]);
        stepMatch(s, inputs, null);
      }
      return JSON.stringify(s);
    };
    expect(play(-1)).toBe(play(-1));
    expect(play(700)).toBe(play(-1));
  });
});

describe.each(EVERYONE)('%s in a fight without an end', (id) => {
  const fighters: readonly [FighterId, FighterId] = [id, foeOf(id)];
  const last = (s: MatchState): number => s.fighters[1].hp;

  it.each([['full', SIGNAL], ['weak', null]] as const)('leaves the last health to the %s ultimate', (tier, signal) => {
    const s = room({ fighters }, true);
    weaken(s, 1, 2);
    const events = ult(s, signal);
    expect(of(events, 'ultCinematic')[0]?.tier).toBe(tier);
    expect(of(events, 'ultDamage')).toHaveLength(1);
    expect(last(s)).toBe(1);
    expect(events.filter((e) => ENDINGS.includes(e.type))).toEqual([]);
    run(s, 250);
    expect(last(s)).toBe(s.fighters[1].maxHp);
    expect(s.fighters[0].meter).toBe(100);
  });

  it('leaves the last health to an ultimate met by the guard', () => {
    const s = room({ fighters }, true);
    weaken(s, 1, 1);
    const events = ult(s, null, true);
    expect(of(events, 'guarded').length).toBeGreaterThan(0);
    expect(last(s)).toBe(1);
  });

  it('leaves the last health to a throw', () => {
    const s = room({ fighters }, false, false, 1);
    weaken(s, 1, 2);
    step(s, input({ attack: true, guard: true }));
    const events = until(s, 'thrown', 90);
    expect(of(events, 'thrown')).toHaveLength(1);
    expect(last(s)).toBe(1);
  });

  it('never ends, however long two computers go at it', () => {
    const s = createMatch(config({ fighters, controllers: ['cpu', 'cpu'], healthBars: 0.15 }, true)) as SimMatch;
    const brains = [createCpu('hard', 11), createCpu('hard', 12)] as const;
    const inputs: [InputFrame, InputFrame] = [input(), input()];
    let low = false;
    for (let k = 0; k < 5000; k++) {
      cpuInput(brains[0], s, 0, inputs[0]);
      cpuInput(brains[1], s, 1, inputs[1]);
      for (const e of stepMatch(s, inputs, null)) if (ENDINGS.includes(e.type)) throw new Error(`${e.type} at ${s.tick}`);
      if (s.tick <= 90) continue;
      for (const f of s.fighters) {
        if (!(f.hp >= 1) || f.slips !== slipsOf(f)) throw new Error(`hp ${f.hp}, slips ${f.slips} at ${s.tick}`);
        low ||= f.hp === 1;
      }
      if (!PHASES.includes(s.phase)) throw new Error(`${s.phase} at ${s.tick}`);
    }
    expect(low).toBe(true);
  });
});
