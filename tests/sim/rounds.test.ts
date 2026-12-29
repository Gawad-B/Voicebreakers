import { describe, expect, it } from 'vitest';
import type { GameEvent, MoveSlot } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { loseHp } from '../../src/sim/resources';
import type { SimMatch } from '../../src/sim/state';
import { fight, input, of, run, step, until } from './helpers';

const guard = input({ guard: true });

/** Both throw a light1 that lands on the coming tick. */
function trade(s: SimMatch): GameEvent[] {
  for (const f of s.fighters) {
    startAttack(f, 'light1');
    f.actionTick = f.id === 'juno' ? 5 : 7;
  }
  return step(s);
}

describe('rounds', () => {
  it('goes on after the first lost round and ends the match with ko, round end and match end, keeping meter', () => {
    const s = fight();
    const [me, foe] = s.fighters;
    foe.hp = 1;
    step(s, input({ attack: true }));
    expect(of(until(s, 'roundLost', 20), 'roundLost')).toEqual([{ type: 'roundLost', who: 1, round: 2, onTime: false }]);
    expect(s).toMatchObject({ phase: 'fight', round: 2, wins: [1, 0] });
    const meter = me.meter;
    expect(meter).toBeGreaterThan(0);
    run(s, 300);
    expect(me.meter).toBeGreaterThanOrEqual(meter);
    expect([foe.action, foe.hp]).toEqual(['idle', 1100]);

    foe.hp = 0;
    expect(of(step(s), 'ko')).toEqual([{ type: 'ko', winner: 0 }]);
    expect(of(run(s, 119), 'roundEnd')).toHaveLength(0);
    expect(of(step(s), 'roundEnd')).toEqual([{ type: 'roundEnd', winner: 0 }]);
    expect(s.wins).toEqual([2, 0]);
    const after = run(s, 150);
    expect(of(after, 'matchEnd')).toEqual([{ type: 'matchEnd', winner: 0 }]);
    expect(of(after, 'roundStart')).toHaveLength(0);
    expect(s.phase).toBe('matchEnd');
  });

  it('gives a timed-out round to the higher share of health', () => {
    const s = fight({ roundSeconds: 2, roundsToWin: 1 });
    s.fighters[0].hp = 950; // 95% against 93.6%, though Juno has more points
    s.fighters[1].hp = 1030;
    const events = run(s, 120);
    expect(of(events, 'timeUp')).toEqual([{ type: 'timeUp', winner: 0 }]);
    expect(s.phase).toBe('roundEnd');
    expect(s.wins).toEqual([1, 0]);
  });

  it('gets the loser up clean, with only meter and gauge kept', () => {
    const s = fight();
    const me = s.fighters[1];
    loseHp(s, me, 80);
    Object.assign(me, {
      meter: 42, guardStamina: 3, comboHits: 4, hitsTaken: 5, freeTicks: 7, invulnerable: 3, pushTicks: 50, pushX: 1,
      airUsed: true, guardBroken: true, knockdowns: 2, wakeSafe: 4, slips: 0.5,
    });
    me.hp = 0;
    step(s);
    run(s, 300);
    // Meter goes on filling by itself, so it is only never less.
    expect(me.meter).toBeGreaterThanOrEqual(42);
    expect(me).toMatchObject({
      action: 'idle', fallen: 0, hp: 1100, guardStamina: 100, guardBroken: false, comboHits: 0,
      hitsTaken: 0, invulnerable: 0, pushTicks: 0, airUsed: false, knockdowns: 0, wakeSafe: 0, slips: 4,
    });
    expect(me.lossAmount.every((v) => v === 0)).toBe(true);
  });

  it('starts the clock afresh when the two are level, and nothing else', () => {
    const s = fight({ roundSeconds: 2 });
    expect(of(run(s, 120), 'timeUp')).toEqual([{ type: 'timeUp', winner: null }]);
    expect(s).toMatchObject({ phase: 'fight', round: 1, wins: [0, 0], timer: 120 });
    expect(s.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
    expect(of(run(s, 120), 'timeUp')).toEqual([{ type: 'timeUp', winner: null }]);
  });
});

describe('knock-outs', () => {
  it('come from chip damage, the thrown blade and a blocked opener too', () => {
    const chip = fight({ roundsToWin: 1 });
    chip.fighters[1].hp = 2;
    run(chip, 20, input(), guard);
    step(chip, input({ attack: true }), guard);
    const chipped = until(chip, 'ko', 20, input(), guard);

    const blade = fight({ roundsToWin: 1 }, 5);
    blade.fighters[1].hp = 40;
    step(blade, input({ special: true }));
    const thrown = until(blade, 'ko', 60);

    const blocked = fight({ controllers: ['cpu', 'human'], roundsToWin: 1 }, 5);
    blocked.fighters[0].meter = 100;
    blocked.fighters[1].hp = 90;
    step(blocked, input({ ult: true }));
    const opened = until(blocked, 'ko', 60, input(), guard);

    expect(of(chipped, 'guarded')).toHaveLength(1);
    expect(of(thrown, 'hit')).toMatchObject([{ move: 'special' }]);
    expect(of(opened, 'guarded')).toMatchObject([{ move: 'ultOpener' }]);
    for (const [s, events] of [[chip, chipped], [blade, thrown], [blocked, opened]] as const) {
      expect(of(events, 'ko')).toEqual([{ type: 'ko', winner: 0 }]);
      expect(s).toMatchObject({ phase: 'ko', winner: 0, ult: null, projectiles: [] });
    }
  });

  it('of both on one tick count for nobody and both get up again', () => {
    const s = fight();
    s.fighters[0].hp = s.fighters[1].hp = 1;
    const events = trade(s);
    expect(of(events, 'roundLost')).toEqual([{ type: 'roundLost', who: null, round: 1, onTime: false }]);
    expect(of(events, 'ko')).toHaveLength(0);
    expect(s.fighters.map((f) => f.action)).toEqual(['launched', 'launched']);
    run(s, 400);
    expect(s).toMatchObject({ phase: 'fight', round: 1, wins: [0, 0] });
    expect(s.fighters.map((f) => [f.action, f.hp])).toEqual([['idle', 1000], ['idle', 1100]]);
  });

  it('let a swing in Overheat take as long as in the fight', () => {
    for (const move of ['light1', 'light4', 'blast', 'special'] as const) {
      const lengths = [false, true].map((ko) => {
        const s = fight({ fighters: ['juno', 'tamsin'], roundsToWin: 1 }, 9);
        const [me, foe] = s.fighters;
        me.overheat = 600;
        startAttack(me, move);
        run(s, 2);
        if (ko) foe.hp = 0;
        let ticks = 2;
        while (me.action === 'attack' && ticks < 100) {
          step(s);
          ticks++;
        }
        expect(s.phase).toBe(ko ? 'ko' : 'fight');
        return ticks;
      });
      expect(lengths[1]).toBe(lengths[0]);
    }
  });

  it('leave the last blow on the combo counter until the round ends', () => {
    const s = fight({ roundsToWin: 1 });
    const [me, foe] = s.fighters;
    Object.assign(foe, { hp: 1, action: 'hit', stun: 100 });
    me.comboHits = 2;
    step(s, input({ attack: true }));
    until(s, 'ko', 20);
    expect(me.comboHits).toBe(3);
    run(s, 119);
    expect(me.comboHits).toBe(3);
    expect(of(step(s), 'roundEnd')).toHaveLength(1);
    expect(me.comboHits).toBe(0);
  });
});

describe('the winner of a knock-out', () => {
  /** Kills with `pose` set up on the winner and returns what they were seen doing until the round ends, and for how long. */
  function after(pose: (s: SimMatch) => void): { seen: string[]; ticks: number; s: SimMatch } {
    const s = fight({ roundsToWin: 1 });
    const [me, foe] = s.fighters;
    pose(s);
    foe.hp = 0;
    step(s);
    expect(s).toMatchObject({ phase: 'ko', winner: 0 });
    const seen: string[] = [me.action];
    let ticks = 0;
    for (; s.phase === 'ko'; ticks++) {
      if (me.action === 'idle' || me.action === 'run') expect(me.y).toBe(0);
      const { y } = me;
      step(s);
      expect(y - me.y).toBeLessThan(0.5);
      if (s.phase === 'ko' && me.action !== seen.at(-1)) seen.push(me.action);
    }
    return { seen, ticks, s };
  }
  const airborne = (move: MoveSlot) => (s: SimMatch): void => {
    startAttack(s.fighters[0], move);
    s.fighters[0].actionTick = 7;
    s.fighters[0].y = 2.6;
    s.fighters[0].vy = 3.5;
  };

  it('falls and lands after a blow in the air, then stands', () => {
    for (const move of ['air1', 'air2', 'air3'] as const) {
      expect(after(airborne(move)), move).toMatchObject({ seen: ['attack', 'fall', 'land', 'idle'], ticks: 120 });
    }
    expect(after((s) => { airborne('slam')(s); s.fighters[0].vy = -8; }).seen).toEqual(['attack', 'land', 'idle']);
  });

  it('comes off the wall, off the floor and out of a stun', () => {
    const cases: [string, (s: SimMatch) => void, string[]][] = [
      ['wall', (s) => { enter(s.fighters[0], 'splat'); s.fighters[0].y = 0.8; }, ['splat', 'launched', 'down', 'getup', 'idle']],
      ['flight', (s) => { enter(s.fighters[0], 'launched'); s.fighters[0].vy = 11; }, ['launched', 'down', 'getup', 'idle']],
      ['floor', (s) => enter(s.fighters[0], 'down'), ['down', 'getup', 'idle']],
      ['hit', (s) => enter(s.fighters[0], 'hit', 20), ['hit', 'idle']],
    ];
    for (const [name, pose, seen] of cases) {
      const r = after(pose);
      expect(r.seen, name).toEqual(seen);
      expect(r.ticks, name).toBe(120);
      expect(r.s.fighters.map((f) => f.action), name).toEqual(['win', 'down']);
    }
  });
});

describe('time', () => {
  const ult = input({ ult: true });

  it('lets everyone finish and come down before the round ends', () => {
    const poses: [string, string, (s: SimMatch) => void][] = [
      ['swing in the air', 'lose', (s) => { startAttack(s.fighters[0], 'air2'); s.fighters[0].y = 2; }],
      ['juggled', 'down', (s) => { enter(s.fighters[1], 'launched'); s.fighters[1].y = 2; s.fighters[1].vy = 3.5; }],
      ['winner juggled', 'lose', (s) => { enter(s.fighters[0], 'launched'); s.fighters[0].y = 2; s.fighters[0].vy = 3.5; }],
      ['jump', 'lose', (s) => { enter(s.fighters[1], 'jump'); s.fighters[1].y = 0.5; s.fighters[1].vy = 6; }],
    ];
    for (const [name, end, pose] of poses) {
      const s = fight({ roundsToWin: 1 }, 4);
      const [me, foe] = s.fighters;
      foe.hp = 500;
      pose(s);
      s.timer = 1;
      expect(of(step(s), 'timeUp'), name).toEqual([{ type: 'timeUp', winner: 0 }]);
      let ticks = 0;
      const heights = [me.y, foe.y];
      for (; s.phase !== 'roundEnd'; ticks++) {
        expect(ticks, name).toBeLessThan(120);
        step(s);
        s.fighters.forEach((f, i) => {
          expect(heights[i]! - f.y, name).toBeLessThan(0.5);
          heights[i] = f.y;
        });
      }
      expect(ticks, name).toBeGreaterThan(5);
      expect([me.hp, foe.hp, me.action, foe.action], name).toEqual([1000, 500, 'win', end]);
      expect(s.wins).toEqual([1, 0]);
      // Nobody gets up again to have lost.
      const { actionTick } = foe;
      run(s, 149);
      expect([foe.action, foe.actionTick], name).toEqual([end, actionTick + 149]);
    }
  });

  it('waits for an opener, and for the cinematic if it lands', () => {
    for (const [gap, winner] of [[5, 0], [14, null]] as const) {
      const s = fight({ controllers: ['cpu', 'human'], roundsToWin: 1 }, gap);
      s.fighters[0].meter = 100;
      step(s, ult);
      s.timer = 5;
      expect(of(run(s, 20), 'timeUp')).toHaveLength(0);
      expect(s).toMatchObject({ phase: 'ultOpener', timer: 0 });
      const events = until(s, 'timeUp', 500);
      expect(of(events, 'ultDamage')).toHaveLength(winner === 0 ? 1 : 0);
      expect(of(events, 'timeUp')).toEqual([{ type: 'timeUp', winner }]);
    }
  });

  it('stands still in the window and the cinematic', () => {
    const s = fight({ roundsToWin: 1 }, 5);
    s.fighters[0].meter = 100;
    step(s, ult);
    s.timer = 1;
    run(s, 100);
    expect(s).toMatchObject({ phase: 'ultWindow', timer: 1 });
    step(s, input(), input(), { sign: true, shout: true, shoutPower: 0 });
    expect(of(run(s, 420), 'timeUp')).toHaveLength(0);
    expect(s).toMatchObject({ phase: 'fight', timer: 1 });
    expect(of(step(s), 'timeUp')).toEqual([{ type: 'timeUp', winner: 0 }]);
  });
});
