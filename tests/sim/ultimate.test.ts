import { describe, expect, it } from 'vitest';
import type { Controller, FighterId, UltSignal } from '../../src/core/types';
import { angleDelta } from '../../src/core/math';
import { enter, startAttack } from '../../src/sim/actions';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { FIGHTERS } from '../../src/sim/fighters';
import { blankProjectile, type SimMatch } from '../../src/sim/state';
import { EVERYONE, fight, input, of, run, step, until } from './helpers';

const ult = input({ ult: true });
const both: UltSignal = { sign: true, shout: true, shoutPower: 0.5 };

function ready(controllers: readonly [Controller, Controller] = ['human', 'human'], gap = 5): SimMatch {
  const s = fight({ controllers }, gap);
  s.fighters[0].meter = 100;
  return s;
}

function open(): SimMatch {
  const s = ready();
  expect(of(step(s, ult), 'ultWindowOpen')).toEqual([{ type: 'ultWindowOpen', who: 0 }]);
  expect(s.phase).toBe('ultWindow');
  return s;
}

/** Holds the key long enough to start the weak version's opener. */
function opener(gap = 5): SimMatch {
  const s = ready(['human', 'human'], gap);
  run(s, 46, ult);
  expect(s.phase).toBe('ultOpener');
  return s;
}

describe('an opener at one in the air', () => {
  /** The first tick the opener is out, with the other `y` up and `gap` off. Rooted feet keep it from lunging. */
  function met(id: FighterId, y: number, gap = 2): SimMatch {
    const s = fight({ fighters: ['tamsin', id], controllers: ['cpu', 'human'] }, gap);
    s.fighters[0].meter = 100;
    step(s, ult);
    expect(s.phase).toBe('ultOpener');
    Object.assign(s.fighters[0], { actionTick: FIGHTERS.tamsin.moves.ultOpener!.startup - 1, rooted: 60 });
    const d = s.fighters[1];
    enter(d, 'fall');
    Object.assign(d, { y, vy: 0.4, chaseLeft: 9, chaseQueued: true, hopLeft: 5 });
    step(s);
    return s;
  }

  it('reaches 3.2 m up, whoever it is, and stands them on the floor with nothing of the flight left', () => {
    for (const id of EVERYONE) {
      const s = met(id, 3.19);
      expect(s.phase, id).toBe('ultCinematic');
      expect(s.fighters[1], id)
        .toMatchObject({ action: 'ultVictim', y: 0, vx: 0, vy: 0, vz: 0, chaseLeft: 0, chaseQueued: false, hopLeft: 0 });
      expect(met(id, 3.3).phase, id).toBe('ultOpener');
    }
  });

  it('reaches no farther along the floor for it', () => {
    const reach = FIGHTERS.tamsin.moves.ultOpener!.reach + 0.45;
    expect([-0.05, 0.05].map((more) => met('juno', 3, reach + more).phase)).toEqual(['ultCinematic', 'ultOpener']);
  });
});

describe('ultimate window', () => {
  it('freezes fighters and the timer', () => {
    const s = open();
    const before = [s.timer, s.fighters[1].z];
    run(s, 30, input(), input({ moveZ: -1 }));
    expect([s.timer, s.fighters[1].z]).toEqual(before);
  });

  it('starts the full cinematic when sign and shout are read, damage 60 ticks before the end', () => {
    const s = open();
    expect(of(step(s, input(), input(), { sign: true, shout: false, shoutPower: 0 }), 'ultSign')).toHaveLength(1);
    const events = step(s, input(), input(), both);
    expect(of(events, 'ultSign')).toHaveLength(0);
    expect(of(events, 'ultShout')).toEqual([{ type: 'ultShout', who: 0, power: 0.5 }]);
    expect(of(events, 'ultCinematic')).toEqual([{ type: 'ultCinematic', who: 0, tier: 'full', duration: 420 }]);
    expect(of(run(s, 359), 'ultDamage')).toHaveLength(0);
    expect(of(step(s), 'ultDamage')).toEqual([{ type: 'ultDamage', by: 0, on: 1, damage: 380 }]);
    run(s, 60);
    expect(s.phase).toBe('fight');
    expect(s.fighters[1]).toMatchObject({ action: 'down', hp: 720, knockdowns: 1 });
    expect(Math.hypot(s.fighters[1].x - s.fighters[0].x, s.fighters[1].z - s.fighters[0].z)).toBeCloseTo(6);
    expect(s.fighters[0].meter).toBeLessThan(1);
  });

  it('goes to ko when the cinematic takes the last health', () => {
    const s = open();
    s.config.roundsToWin = 1;
    s.fighters[1].hp = 10;
    step(s, input(), input(), both);
    const events = run(s, 420);
    expect(of(events, 'ko')).toEqual([{ type: 'ko', winner: 0 }]);
    expect(s.phase).toBe('ko');
  });

  it('gives the weak version when time runs out with one of the two', () => {
    const s = open();
    step(s, input(), input(), { sign: false, shout: true, shoutPower: 1 });
    run(s, 419);
    expect(s.phase).toBe('ultOpener');
    expect(s.ult?.tier).toBe('weak');
  });

  it('costs 40 meter when time runs out with neither', () => {
    const s = open();
    const events = run(s, 420);
    expect(of(events, 'ultFizzle')).toEqual([{ type: 'ultFizzle', who: 0, reason: 'timeout' }]);
    expect(s.phase).toBe('fight');
    expect(s.fighters[0].meter).toBe(60);
  });

  it('cancels on guard for 25 meter', () => {
    const s = open();
    expect(of(step(s, input({ guard: true })), 'ultFizzle')[0]!.reason).toBe('cancel');
    expect(s.phase).toBe('fight');
    expect(s.fighters[0].meter).toBe(75);
  });

  it('opens for one of two who press together, by turns, and leaves the other their meter', () => {
    const owners = [0, 1].map((late) => {
      const s = ready();
      s.fighters[1].meter = 100;
      run(s, late);
      expect(of(step(s, ult, ult), 'ultWindowOpen')).toHaveLength(1);
      const { owner } = s.ult!;
      const waiting = s.fighters[owner === 0 ? 1 : 0];
      expect(of(step(s, input({ guard: owner === 0 }), input({ guard: owner === 1 })), 'ultFizzle')).toHaveLength(1);
      expect(s.phase).toBe('fight');
      expect(waiting.meter).toBe(100);
      step(s);
      step(s, owner === 0 ? input() : ult, owner === 0 ? ult : input());
      expect(s.ult).toMatchObject({ owner: owner === 0 ? 1 : 0 });
      return owner;
    });
    expect(owners.sort()).toEqual([0, 1]);
  });

  it('takes no damage from a shout without a loudness', () => {
    const s = open();
    step(s, input(), input(), { sign: true, shout: true, shoutPower: NaN });
    expect(of(run(s, 420), 'ultDamage')).toMatchObject([{ damage: 340 }]);
  });

  it('needs a full meter', () => {
    const s = fight();
    step(s, ult);
    expect(s.phase).toBe('fight');
  });
});

describe('opener', () => {
  it('lands into the weak cinematic for 220', () => {
    const s = opener(8);
    const events = until(s, 'ultCinematic', 60);
    expect(of(events, 'ultCinematic')[0]).toMatchObject({ tier: 'weak', duration: 150 });
    expect(of(run(s, 150), 'ultDamage')[0]!.damage).toBe(220);
  });

  it('is cut to 30% by a guard, with no cinematic', () => {
    const s = opener();
    const events = until(s, 'ultFizzle', 60, input(), input({ guard: true }));
    expect(of(events, 'ultFizzle')[0]!.reason).toBe('guarded');
    expect(of(events, 'guarded')[0]!.damage).toBe(66);
    expect(s.phase).toBe('fight');
  });

  it('is avoided by a dash', () => {
    const s = opener();
    run(s, 21);
    step(s, input(), input({ dash: true, moveX: 1 }));
    const events = until(s, 'ultFizzle', 60);
    expect(of(events, 'ultFizzle')[0]!.reason).toBe('whiff');
    expect(s.phase).toBe('fight');
    expect(s.fighters[1].hp).toBe(1100);
    expect(s.fighters[0].meter).toBeLessThan(1);
  });

  it('turns the guard that stops it toward it', () => {
    const s = opener(3);
    const [, foe] = s.fighters;
    enter(foe, 'guard');
    foe.guardAt = -100;
    s.fighters[0].actionTick = 23;
    foe.facing = 0;
    expect(of(step(s, input(), input({ guard: true })), 'guarded')).toHaveLength(1);
    expect(Math.abs(angleDelta(foe.facing, Math.PI))).toBeCloseTo(0);
  });

  it('winds up for 24 ticks in Overheat too', () => {
    const s = fight({ fighters: ['juno', 'tamsin'], controllers: ['cpu', 'human'] }, 5);
    Object.assign(s.fighters[0], { meter: 100, overheat: 600 });
    step(s, ult);
    expect(of(run(s, 23), 'swing')).toHaveLength(0);
    expect(of(step(s), 'swing')).toMatchObject([{ move: 'ultOpener' }]);
  });

  it('misses every computer that means to dodge it, in Overheat too', () => {
    for (const overheat of [0, 600]) {
      for (let seed = 1; seed <= 20; seed++) {
        const s = fight({ fighters: ['juno', 'tamsin'], controllers: ['cpu', 'cpu'] }, 5);
        Object.assign(s.fighters[0], { meter: 100, overheat });
        step(s, ult);
        const brain = createCpu('hard', seed);
        brain.opener = 'dodge';
        const reply = input();
        const events: ReturnType<typeof step> = [];
        while (s.phase === 'ultOpener') {
          cpuInput(brain, s, 1, reply);
          events.push(...step(s, input(), reply));
        }
        expect(of(events, 'ultFizzle')).toEqual([{ type: 'ultFizzle', who: 0, reason: 'whiff' }]);
      }
    }
  });

  it('gives way to a knock-out on the tick it connects', () => {
    const s = opener(1.5);
    s.config.roundsToWin = 1;
    const [me, foe] = s.fighters;
    me.hp = 1;
    me.actionTick = 23;
    startAttack(foe, 'light1');
    foe.actionTick = 5;
    const events = step(s);
    expect(of(events, 'hit')).toHaveLength(1);
    expect(of(events, 'ultCinematic')).toHaveLength(0);
    expect(of(events, 'ko')).toEqual([{ type: 'ko', winner: 1 }]);
  });

  it('gives way to a returning blade that takes the last health on that tick', () => {
    for (const [hp, type] of [[1000, 'ultCinematic'], [26, 'ko']] as const) {
      const s = opener(1.5);
      s.config.roundsToWin = 1;
      const [me, foe] = s.fighters;
      foe.hp = hp;
      me.actionTick = 23;
      s.projectiles.push({ ...blankProjectile(), y: 1.1, z: foe.z + 1, tick: 40, returning: true });
      const events = step(s);
      expect(events.map((e) => e.type)).toEqual(['swing', 'hit', type]);
      expect(s.phase).toBe(type);
    }
  });

  it('is what the CPU uses, with the full cinematic for 300', () => {
    const s = ready(['cpu', 'human']);
    step(s, ult);
    expect(s.phase).toBe('ultOpener');
    expect(of(until(s, 'ultCinematic', 60), 'ultCinematic')[0]!.duration).toBe(420);
    expect(of(run(s, 420), 'ultDamage')[0]!.damage).toBe(300);
  });
});
