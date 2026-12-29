/** Two health bars, a fight that goes on when a round is lost, and slips on their own button. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, InputFrame, PlayerIndex } from '../../src/core/types';
import { enter, isDowned, isTouchable, startAttack } from '../../src/sim/actions';
import {
  ARENA_RADIUS, BUFFER_TICKS, DOWN_TICKS, FALLEN_TICKS, FIGHTER_RADIUS, GETUP_TICKS, PERFECT_WINDOW, RISE_SAFE_TICKS, SLIP_FILL_FAST_TICKS,
  SLIP_FILL_TICKS, SLIP_MAX, TOUCH_DISTANCE,
} from '../../src/sim/constants';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { copyMatch, createMatch, stepMatch } from '../../src/sim/match';
import { blankProjectile, other, slipsOf, type SimFighter, type SimMatch } from '../../src/sim/state';
import { startGrab } from '../../src/sim/throw';
import { EVERYONE, fight, input, newMatch, of, run, step, until, type Options } from './helpers';

const SEATS = [0, 1] as const;
const bars = (options: Options = {}, gap = 1.5): SimMatch => fight({ healthBars: 2, ...options }, gap);
const pair = (s: SimMatch, i: PlayerIndex): [SimFighter, SimFighter] => [s.fighters[i], s.fighters[other(i)]];
const full = (i: PlayerIndex, frame: InputFrame, rest = input()): [InputFrame, InputFrame] => (i === 0 ? [frame, rest] : [rest, frame]);
const go = (s: SimMatch, i: PlayerIndex, frame: InputFrame, rest = input()): GameEvent[] => step(s, ...full(i, frame, rest));

/** Takes `i` out of health and steps once. */
function drop(s: SimMatch, i: PlayerIndex): GameEvent[] {
  s.fighters[i].hp = 0;
  return step(s);
}

const inCourt = (f: SimFighter): boolean => Math.hypot(f.x, f.z) <= ARENA_RADIUS - FIGHTER_RADIUS + 1e-6;

/** Steps until both are free again and asserts that nothing is left broken. */
function settles(s: SimMatch, label: string): void {
  for (let k = 0; k < 400 && s.fighters.some((f) => f.action !== 'idle'); k++) {
    step(s);
    for (const f of s.fighters) expect(inCourt(f), `${label}: in the court`).toBe(true);
  }
  const [a, b] = s.fighters;
  expect(s.phase, label).toBe('fight');
  expect(s.ult, label).toBeNull();
  for (const f of s.fighters) expect([f.action, f.y, f.fallen, f.rooted, f.passing], label).toEqual(['idle', 0, 0, 0, 0]);
  expect(Math.hypot(a.x - b.x, a.z - b.z), `${label}: apart`).toBeGreaterThanOrEqual(TOUCH_DISTANCE - 1e-6);
}

describe('two health bars', () => {
  it('are the fighter\'s health twice over, and the first can be lost without anything happening', () => {
    const s = bars();
    expect(s.fighters.map((f) => [f.hp, f.maxHp])).toEqual([[2000, 2000], [2200, 2200]]);
    expect(newMatch({ healthBars: 3 }).fighters[0].maxHp).toBe(3000);
    s.fighters[1].hp = 1000;
    expect(of(step(s), 'roundLost')).toHaveLength(0);
    expect(s.wins).toEqual([0, 0]);
  });

  it('are two where the match says nothing', () => {
    const { healthBars: _one, ...config } = newMatch().config;
    expect(createMatch(config).fighters.map((f) => [f.hp, f.maxHp])).toEqual([[2000, 2000], [2200, 2200]]);
  });
});

describe('a lost round that does not decide', () => {
  it('goes straight on, from either seat: the other wins it and everyone is told once', () => {
    for (const i of SEATS) {
      const s = bars({ roundsToWin: 3 });
      run(s, 100);
      const timer = 90 * 60;
      const events = drop(s, i);
      expect(of(events, 'roundLost')).toEqual([{ type: 'roundLost', who: i, round: 2, onTime: false }]);
      for (const type of ['ko', 'timeUp', 'roundEnd', 'roundStart'] as const) expect(of(events, type)).toHaveLength(0);
      expect(s).toMatchObject({ phase: 'fight', round: 2, winner: null, timer });
      expect(s.wins).toEqual(i === 0 ? [0, 1] : [1, 0]);
      const [me] = pair(s, i);
      expect([me.hp, me.fallen]).toEqual([me.maxHp, FALLEN_TICKS]);
      expect(of(run(s, 200), 'roundLost')).toHaveLength(0);
      expect(s.phase).toBe('fight');
    }
  });

  it('lays the loser down for FALLEN_TICKS, gets them up and keeps them safe for RISE_SAFE_TICKS more', () => {
    for (const i of SEATS) {
      const s = bars();
      drop(s, i);
      const [me, foe] = pair(s, i);
      let down = 0;
      let up = 0;
      let safe = 0;
      for (let k = 0; k < 400; k++) {
        // The other never stops swinging at them.
        foe.x = me.x;
        foe.z = me.z - 1.2;
        foe.facing = 0;
        if (foe.action === 'idle') startAttack(foe, 'light1');
        s.hitStop = 0;
        step(s);
        if (me.action === 'down') down++;
        if (me.action === 'getup') up++;
        if (me.action === 'idle' && !isTouchable(me)) safe++;
        if (me.hp < me.maxHp) break;
      }
      expect(down).toBe(FALLEN_TICKS);
      expect(up).toBe(GETUP_TICKS);
      // The tick on which they stand is one of them.
      expect(safe).toBe(RISE_SAFE_TICKS);
      expect(me.hp).toBeLessThan(me.maxHp);
      expect(FALLEN_TICKS).toBeGreaterThan(DOWN_TICKS);
    }
  });

  it('counts the ticks on the floor, not those of the flight there', () => {
    const s = bars();
    drop(s, 1);
    const me = s.fighters[1];
    expect(me.action).toBe('launched');
    for (let k = 0; k < 100 && me.action === 'launched'; k++) {
      // Lying already, as far as everyone else is concerned.
      expect(isDowned(me)).toBe(true);
      expect(me.fallen).toBe(FALLEN_TICKS);
      step(s);
    }
    expect([me.action, me.fallen]).toEqual(['down', FALLEN_TICKS]);
    step(s);
    expect(me.fallen).toBe(FALLEN_TICKS - 1);
  });

  it('lets the fallen do nothing until they stand, and ends their safe ticks when they attack', () => {
    for (const i of SEATS) {
      const s = bars({}, 3);
      drop(s, i);
      const [me] = pair(s, i);
      me.meter = 100;
      const mash = input({ attack: true, heavy: true, special: true, jump: true, dash: true, guard: true, ult: true, slip: true, moveX: 1 });
      for (let k = 0; k < 400 && (me.fallen > 0 || me.action === 'getup' || me.action === 'launched'); k++) {
        // No way of moving and no ultimate pressed just before they stand: those are remembered, as after any knock-down.
        const last = me.action === 'getup' && me.actionTick >= GETUP_TICKS - BUFFER_TICKS - 1;
        const events = go(s, i, k % 2 === 0 ? input() : last ? { ...mash, jump: false, dash: false, guard: false, moveX: 0, ult: false } : mash);
        expect(events.filter((e) => ['swing', 'jump', 'dash', 'slip', 'grab', 'ultWindowOpen', 'sidestep', 'roll'].includes(e.type))).toEqual([]);
      }
      expect([me.action, me.invulnerable]).toEqual(['idle', RISE_SAFE_TICKS]);
      go(s, i, input());
      go(s, i, input({ attack: true }));
      expect([me.action, me.invulnerable]).toEqual(['attack', 0]);
    }
  });

  it('gives the fallen full slips and guard, and leaves meter and their own gauge', () => {
    const s = bars({ fighters: ['juno', 'tamsin'] });
    const me = s.fighters[0];
    Object.assign(me, { slips: 0.5, guardStamina: 0, guardBroken: true, meter: 42, heat: 60 });
    drop(s, 0);
    expect(me).toMatchObject({ slips: SLIP_MAX, guardStamina: 100, guardBroken: false, hitsTaken: 0, knockdowns: 0 });
    expect(me.meter).toBeCloseTo(42, 0);
    expect(me.heat).toBeCloseTo(60, 0);
  });

  it('leaves the other everything, and their combo ends as any other: once nobody is held by it', () => {
    for (const i of SEATS) {
      const s = bars({}, 4);
      const [me, foe] = pair(s, i);
      Object.assign(foe, { hp: 123, slips: 1.5, meter: 50, guardStamina: 30, comboHits: 4, x: 3, z: 3, seeds: 0 });
      startAttack(foe, 'heavy1');
      foe.actionTick = 3;
      enter(me, 'hit', 30);
      s.projectiles.push({ ...blankProjectile(), owner: other(i), x: -3, reach: 1 });
      drop(s, i);
      expect(foe).toMatchObject({ hp: 123, action: 'attack', move: 'heavy1', actionTick: 4, comboHits: 4 });
      expect(foe.slips).toBeCloseTo(1.5, 1);
      expect(foe.guardStamina).toBeCloseTo(30, 0);
      expect([me.fallen, me.hitsTaken]).toEqual([FALLEN_TICKS, 0]);
      while (me.action === 'launched') {
        expect(foe.comboHits).toBe(4);
        step(s);
      }
      step(s);
      expect(foe.comboHits).toBe(0);
    }
  });

  it('takes the fallen\'s own shots and leaves the other\'s', () => {
    const s = bars({ fighters: ['tamsin', 'tamsin'] }, 8);
    step(s, input({ special: true }), input({ special: true }));
    run(s, 20);
    expect(s.projectiles.map((p) => p.owner).sort()).toEqual([0, 1]);
    drop(s, 0);
    expect(s.projectiles.map((p) => p.owner)).toEqual([1]);
  });

  it('takes what was fixed to them: seeds, roots and their double', () => {
    for (const i of SEATS) {
      const fighters: [FighterId, FighterId] = i === 0 ? ['nell', 'ibo'] : ['ibo', 'nell'];
      const s = bars({ fighters }, 5);
      const [me, ibo] = pair(s, i);
      Object.assign(ibo, { memA: 200, memB: 100, own: 2 });
      Object.assign(me, { seeds: 2, rooted: 10, doubleTicks: 200, memA: 90 });
      const events = drop(s, i);
      expect([me.seeds, me.rooted, me.doubleTicks, ibo.own, ibo.memA, ibo.memB]).toEqual([0, 0, 0, 0, 0, 0]);
      expect(of(events, 'doubleGone')).toMatchObject([{ who: i, struck: false }]);
      const later = run(s, 400);
      expect(of(later, 'seedSprout')).toHaveLength(0);
      expect(me.hp).toBe(me.maxHp);
    }
  });

  it('keeps the seeds of a fallen Ibo and the double of the other', () => {
    const s = bars({ fighters: ['ibo', 'nell'] }, 5);
    const [ibo, nell] = s.fighters;
    Object.assign(ibo, { memA: 200, own: 1 });
    Object.assign(nell, { seeds: 1, doubleTicks: 300 });
    drop(s, 0);
    expect([ibo.own, nell.seeds]).toEqual([1, 1]);
    expect(nell.doubleTicks).toBeGreaterThan(0);
  });

  it('forgets the health the fallen lost, so that no rewind brings it back', () => {
    const s = bars();
    const me = s.fighters[0];
    me.lossAmount[0] = 500;
    me.lossClock[0] = s.clock;
    drop(s, 0);
    expect(me.lossAmount.every((v) => v === 0)).toBe(true);
  });

  it('of both at once is nobody\'s: both lie, both get up full, under the same number', () => {
    const s = bars();
    s.fighters[0].hp = s.fighters[1].hp = 0;
    const events = step(s);
    expect(of(events, 'roundLost')).toEqual([{ type: 'roundLost', who: null, round: 1, onTime: false }]);
    expect(s).toMatchObject({ wins: [0, 0], round: 1, phase: 'fight' });
    expect(s.fighters.map((f) => [f.hp === f.maxHp, f.fallen])).toEqual([[true, FALLEN_TICKS], [true, FALLEN_TICKS]]);
    settles(s, 'both');
  });

  it('of both is called even at match point, as a double cannot decide', () => {
    const s = bars();
    s.wins[0] = s.wins[1] = 1;
    s.fighters[0].hp = s.fighters[1].hp = 0;
    expect(of(step(s), 'ko')).toHaveLength(0);
    expect(s.phase).toBe('fight');
  });
});

describe('the clock', () => {
  it('takes the round from the smaller share, and the fight goes on', () => {
    for (const i of SEATS) {
      const s = bars({ roundSeconds: 2 });
      const [me, foe] = pair(s, i);
      me.hp = 500;
      foe.x = 5;
      const events = run(s, 120);
      expect(of(events, 'roundLost')).toEqual([{ type: 'roundLost', who: i, round: 2, onTime: true }]);
      expect(of(events, 'timeUp')).toHaveLength(0);
      expect(s).toMatchObject({ phase: 'fight', round: 2, timer: 120 });
      expect([me.hp, me.fallen > 0]).toEqual([me.maxHp, true]);
    }
  });

  it('starts afresh without anything else when the two are level', () => {
    const s = bars({ roundSeconds: 2 });
    run(s, 119);
    expect(step(s)).toEqual([{ type: 'timeUp', winner: null }]);
    expect(s).toMatchObject({ phase: 'fight', round: 1, wins: [0, 0], timer: 120 });
    expect(s.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
  });

  it('is not there at all with no seconds', () => {
    const s = bars({ roundSeconds: 0 });
    s.fighters[0].hp = 10;
    const events = run(s, 600);
    expect(of(events, 'timeUp')).toHaveLength(0);
    expect(of(events, 'roundLost')).toHaveLength(0);
    expect(s).toMatchObject({ timer: 0, phase: 'fight' });
    expect(of(drop(s, 0), 'roundLost')).toHaveLength(1);
    expect(s.timer).toBe(0);
  });

  it('can end a match while the winner of it still lies, and the end comes through', () => {
    const s = bars({ roundSeconds: 2 });
    s.wins[0] = 1;
    s.timer = 3;
    drop(s, 0);
    s.wins[0] = 1;
    s.fighters[1].hp = 100;
    s.timer = 2;
    until(s, 'matchEnd', 600);
    expect(s.winner).toBe(0);
  });
});

describe('the round that decides', () => {
  it('ends as ever: ko, round end, match end', () => {
    for (const i of SEATS) {
      const s = bars({ roundsToWin: 1 });
      expect(of(drop(s, i), 'ko')).toEqual([{ type: 'ko', winner: other(i) }]);
      expect(s).toMatchObject({ phase: 'ko', winner: other(i) });
      until(s, 'matchEnd', 600);
      expect(s.wins[other(i)]).toBe(1);
    }
  });
});

describe('every way of losing a round', () => {
  const cases: [string, Options, number, (s: SimMatch, i: PlayerIndex) => void][] = [
    ['a throw', {}, 1.2, (s, i) => startGrab(s, other(i))],
    ['a shot', { fighters: ['tamsin', 'tamsin'] }, 5, (s, i) => go(s, other(i), input({ special: true }))],
    ['chip', {}, 1.2, (s, i) => {
      for (let k = 0; k < 20; k++) go(s, i, input({ guard: true }));
      s.fighters[i].hp = 1;
      go(s, other(i), input({ attack: true }), input({ guard: true }));
      for (let k = 0; k < 30; k++) go(s, i, input({ guard: true }));
    }],
    ['a blow in the air', {}, 1.2, (s, i) => {
      const f = s.fighters[i];
      enter(f, 'jump');
      f.y = 1;
      f.vy = 3;
      startAttack(s.fighters[other(i)], 'light1');
      s.fighters[other(i)].actionTick = 5;
    }],
    ['on the wall', {}, 1.2, (s, i) => {
      const f = s.fighters[i];
      enter(f, 'splat');
      f.x = 0;
      f.z = ARENA_RADIUS - FIGHTER_RADIUS;
      f.y = 1;
      f.hp = 0;
    }],
    ['the air on the way down', {}, 1.5, (s, i) => {
      const f = s.fighters[i];
      enter(f, 'launched');
      f.y = 2;
      f.hp = 0;
    }],
  ];

  it.each(cases)('leaves nothing held, flying or broken after %s', (name, options, gap, arrange) => {
    for (const i of SEATS) {
      const s = bars(options, gap);
      s.fighters[i].hp = 1;
      arrange(s, i);
      let lost = 0;
      for (let k = 0; k < 200 && lost === 0; k++) lost += of(step(s), 'roundLost').length;
      if (lost === 0) lost = s.round - 1;
      expect(s.round, `${name} ${i}`).toBe(2);
      settles(s, `${name} ${i}`);
    }
  });

  it('lets go of a hold, whoever of the two falls', () => {
    for (const i of SEATS) {
      for (const who of SEATS) {
        const s = bars({}, 1.2);
        startGrab(s, i);
        for (let k = 0; k < 40 && s.fighters[other(i)].action !== 'held'; k++) step(s);
        expect(s.fighters[other(i)].action).toBe('held');
        s.hitStop = 0;
        drop(s, who);
        expect(s.fighters[0].action).not.toBe('held');
        expect(s.fighters[1].action).not.toBe('held');
        expect(s.fighters[0].action).not.toBe('throwing');
        expect(s.fighters[1].action).not.toBe('throwing');
        settles(s, `${i} holds, ${who} falls`);
      }
    }
  });

  it('frees the owner after a cinematic and lays the other down', () => {
    for (const i of SEATS) {
      const s = bars({ controllers: ['cpu', 'cpu'] }, 3);
      const [me, foe] = pair(s, i);
      me.meter = 100;
      foe.hp = 10;
      go(s, i, input({ ult: true }));
      until(s, 'roundLost', 800);
      expect(s).toMatchObject({ phase: 'fight', ult: null });
      expect([me.action, foe.action, foe.fallen, foe.hp]).toEqual(['idle', 'down', FALLEN_TICKS, foe.maxHp]);
      settles(s, `cinematic ${i}`);
    }
  });

  it('closes the opener, whoever of the two falls', () => {
    for (const i of SEATS) {
      for (const who of SEATS) {
        const s = bars({ controllers: ['cpu', 'cpu'] }, 6);
        s.fighters[i].meter = 100;
        go(s, i, input({ ult: true }));
        expect(s.phase).toBe('ultOpener');
        drop(s, who);
        expect(s).toMatchObject({ phase: 'fight', ult: null });
        settles(s, `${i} winds up, ${who} falls`);
        const loser = s.fighters[who];
        expect(loser.hp).toBe(loser.maxHp);
      }
    }
  });

  it('works for every fighter, on either side', () => {
    for (const id of EVERYONE) {
      for (const i of SEATS) {
        const s = bars({ fighters: i === 0 ? [id, 'tamsin'] : ['tamsin', id] }, 5);
        go(s, i, input({ special: true }));
        run(s, 8);
        drop(s, i);
        settles(s, `${id} falls`);
        const t = bars({ fighters: i === 0 ? [id, 'tamsin'] : ['tamsin', id] }, 5);
        go(t, i, input({ special: true }));
        run(t, 8);
        drop(t, other(i));
        settles(t, `${id} wins`);
      }
    }
  });
});

describe('slips', () => {
  const held = (i: PlayerIndex): SimMatch => {
    const s = bars();
    enter(s.fighters[i], 'hit', 60);
    return s;
  };

  it('are four, five for Nell', () => {
    expect(SLIP_MAX).toBe(4);
    expect(newMatch({ fighters: ['tamsin', 'nell'] }).fighters.map((f) => f.slips)).toEqual([4, 5]);
  });

  it('come back fast while one is ready and slowly from none', () => {
    const s = bars();
    const f = s.fighters[0];
    f.slips = 0;
    run(s, SLIP_FILL_TICKS - 1);
    expect(f.slips).toBeLessThan(1);
    step(s);
    expect(f.slips).toBe(1);
    run(s, SLIP_FILL_FAST_TICKS - 1);
    expect(f.slips).toBeLessThan(2);
    step(s);
    expect(f.slips).toBe(2);
  });

  it('are spent by the slip button, once a press, and by nothing else', () => {
    for (const i of SEATS) {
      const s = held(i);
      expect(of(go(s, i, input({ guard: true })), 'slip')).toHaveLength(0);
      go(s, i, input());
      expect(of(go(s, i, input({ slip: true })), 'slip')).toHaveLength(1);
      expect(s.fighters[i].slips).toBeCloseTo(SLIP_MAX - 1, 1);
    }
  });

  it('are not spent by a button held from before the blow', () => {
    const s = bars();
    step(s, input({ slip: true }));
    enter(s.fighters[0], 'hit', 60);
    expect(of(run(s, 10, input({ slip: true })), 'slip')).toHaveLength(0);
    expect(s.fighters[0].slips).toBe(SLIP_MAX);
  });

  it('cost nothing when nothing holds the one who presses', () => {
    const s = bars();
    expect(of(step(s, input({ slip: true })), 'slip')).toHaveLength(0);
    expect(s.fighters[0].slips).toBe(SLIP_MAX);
    expect(s.fighters[0].action).toBe('idle');
  });

  it('leave a guard held through a stun to go up when it ends', () => {
    const s = held(0);
    s.fighters[0].stun = 6;
    run(s, 8, input({ guard: true }));
    expect(s.fighters[0].action).toBe('guard');
    expect(s.fighters[0].slips).toBe(SLIP_MAX);
  });
});

describe('a copy', () => {
  it('carries what is new and goes on the same', () => {
    const s = bars();
    drop(s, 1);
    const t = bars({ seed: 9 });
    copyMatch(s, t);
    for (let k = 0; k < 200; k++) expect(step(t)).toEqual(step(s));
    expect(t.fighters).toEqual(s.fighters);
  });
});

describe('the computer', () => {
  const think = (s: SimMatch, i: PlayerIndex, ticks: number, brain = createCpu('hard', 5), each?: (out: InputFrame) => void): void => {
    for (let k = 0; k < ticks; k++) {
      const out = input();
      cpuInput(brain, s, i, out);
      each?.(out);
      go(s, i, out);
    }
  };

  it('leaves someone who lies alone and steps back from them', () => {
    for (const id of EVERYONE) {
      for (const i of SEATS) {
        const s = bars({ fighters: i === 0 ? [id, 'tamsin'] : ['tamsin', id], controllers: ['cpu', 'cpu'] }, 1.2);
        const [me, foe] = pair(s, i);
        me.meter = 100;
        drop(s, other(i));
        foe.vx = foe.vz = 0;
        const brain = createCpu('hard', 5);
        let ticks = 0;
        const pressed = new Set<string>();
        while (foe.fallen > 0 && ticks++ < 300) {
          think(s, i, 1, brain, (out) => {
            for (const b of ['attack', 'heavy', 'special', 'ult'] as const) if (out[b]) pressed.add(b);
          });
        }
        expect([...pressed], id).toEqual([]);
        expect(Math.hypot(me.x - foe.x, me.z - foe.z), id).toBeGreaterThan(2.5);
      }
    }
  });

  it('presses nothing while it lies', () => {
    const s = bars({ controllers: ['cpu', 'cpu'] });
    drop(s, 0);
    const brain = createCpu('hard', 5);
    while (s.fighters[0].fallen > 0) {
      const out = input();
      cpuInput(brain, s, 0, out);
      expect(out).toEqual(input());
      step(s, out);
    }
  });

  /** Puts seat 0 through combos and says how often it pressed to slip, and on which hit of the combo. */
  function slipsAt(slips: number, level: 'normal' | 'hard', id: FighterId = 'tamsin'): number[] {
    const at: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const s = bars({ fighters: [id, 'juno'], controllers: ['cpu', 'cpu'] });
      const [me, foe] = s.fighters;
      const brain = createCpu(level, seed);
      me.slips = slips;
      enter(me, 'hit', 200);
      for (let k = 0; k < 120; k++) {
        if (k % 20 === 0) foe.comboHits++;
        me.actionTick = 0;
        const out = input();
        cpuInput(brain, s, 0, out);
        expect(out.guard && !brain.heldSlip && out.slip).toBe(false);
        if (out.slip) {
          at.push(foe.comboHits);
          break;
        }
        s.tick++;
      }
    }
    return at;
  }

  it('slips out of anything only while at most one slip is missing, and else out of a combo worth it', () => {
    for (const level of ['normal', 'hard'] as const) {
      for (const id of ['tamsin', 'nell'] as const) {
        const most = slipsOf(newMatch({ fighters: [id, 'juno'] }).fighters[0]);
        for (let slips = 1; slips <= most; slips++) {
          const at = slipsAt(slips, level, id);
          const label = `${id}, ${level}, ${slips} of ${most}`;
          expect(at.length, label).toBeGreaterThan(0);
          expect(at.some((hits) => hits < 4), label).toBe(slips >= most - 1);
        }
      }
    }
  });

  it('means to guard out of a hit and presses it as the hit ends, so that it can still be a perfect guard, on normal and hard', () => {
    for (const level of ['normal', 'hard'] as const) {
      let guards = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const s = bars({ controllers: ['cpu', 'cpu'] });
        const [me] = s.fighters;
        me.slips = 0;
        enter(me, 'hit', 18);
        const brain = createCpu(level, seed);
        while (me.action === 'hit') {
          think(s, 0, 1, brain, (out) => {
            if (brain.escape === 'guard') expect(out.guard, `${level}, seed ${seed}, ${me.actionTick}`).toBe(me.actionTick + 1 >= me.stun);
          });
        }
        if (me.action !== 'guard') continue;
        guards++;
        expect(me.guardAt, `${level}, seed ${seed}`).toBe(s.tick);
      }
      expect(guards, level).toBeGreaterThan(0);
    }
  });

  it('holds that guard all through the hit on easy, so that it is an ordinary one', () => {
    let guards = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = bars({ controllers: ['cpu', 'cpu'] });
      const [me] = s.fighters;
      me.slips = 0;
      enter(me, 'hit', 18);
      const brain = createCpu('easy', seed);
      while (me.action === 'hit') {
        think(s, 0, 1, brain, (out) => {
          if (brain.escape === 'guard') expect(out.guard, `seed ${seed}, ${me.actionTick}`).toBe(true);
        });
      }
      if (me.action !== 'guard') continue;
      guards++;
      expect(s.tick - me.guardAt, `seed ${seed}`).toBeGreaterThan(PERFECT_WINDOW);
    }
    expect(guards).toBeGreaterThan(0);
  });

  /** Perfect guards a minute by the second seat, over matches of everyone against changing others. */
  function perfectGuards(level: Difficulty): number {
    let perfect = 0;
    let ticks = 0;
    for (let k = 0; k < 27; k++) {
      const fighters = [EVERYONE[k % EVERYONE.length]!, EVERYONE[(k * 4 + 1 + Math.floor(k / EVERYONE.length)) % EVERYONE.length]!] as const;
      const s = newMatch({ fighters, controllers: ['cpu', 'cpu'], healthBars: 2, roundsToWin: 1, seed: 500 + k });
      const brains = [createCpu(level, k + 1), createCpu(level, k + 999)] as const;
      const frames = [input(), input()] as const;
      for (; s.phase !== 'matchEnd' && s.tick < 20000; ticks++) {
        for (const i of SEATS) cpuInput(brains[i], s, i, frames[i]);
        for (const e of stepMatch(s, frames, null)) if (e.type === 'perfectGuard' && e.who === 1) perfect++;
      }
    }
    return (perfect * 3600) / ticks;
  }

  it('makes clearly fewer perfect guards on easy than on normal', () => {
    const normal = perfectGuards('normal');
    expect(normal).toBeGreaterThan(1);
    expect(perfectGuards('easy')).toBeLessThan(normal * 0.6);
  });
});
