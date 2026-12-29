import { describe, expect, it } from 'vitest';
import type { FighterId, GameEvent } from '../../src/core/types';
import { angleDelta } from '../../src/core/math';
import { enter, startAttack } from '../../src/sim/actions';
import { GUARD_BREAK_TICKS, TURN_PER_TICK } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { yawTo } from '../../src/sim/physics';
import { strike } from '../../src/sim/combat';
import { loseHp } from '../../src/sim/resources';
import { blankProjectile, type SimMatch } from '../../src/sim/state';
import { fight, input, of, place, run, step, until } from './helpers';

const press = input({ attack: true });
const guard = input({ guard: true });

/** Player 0 presses attack `count` times, each just before the next combo step is due. */
function combo(s: SimMatch, count: number): ReturnType<typeof run> {
  const events = step(s, press);
  for (let k = 1; k < count; k++) {
    const move = s.fighters[0].move;
    events.push(...until(s, 'hit', 60));
    events.push(...step(s, press));
    for (let t = 0; t < 30 && s.fighters[0].move === move; t++) events.push(...step(s));
  }
  events.push(...until(s, 'hit', 60));
  return events;
}

describe('attacks', () => {
  it('hits on the startup tick, once per swing, with damage, meter and hit-stop', () => {
    const s = fight();
    step(s, press);
    const early = run(s, 7);
    expect(of(early, 'hit')).toHaveLength(0);
    const events = step(s);
    expect(of(events, 'swing')).toHaveLength(1);
    expect(of(events, 'hit')).toMatchObject([{ by: 0, on: 1, move: 'light1', damage: 23, strength: 'light' }]);
    expect(s.hitStop).toBe(4);
    expect(s.fighters[1].hp).toBe(1077);
    expect(s.fighters[0].meter).toBeCloseTo(4, 0);
    expect(s.fighters[1].meter).toBeCloseTo(3, 0);
    expect(of(run(s, 30), 'hit')).toHaveLength(0);
  });

  it('misses beyond reach plus radius and behind the arc', () => {
    const far = fight({ fighters: ['juno', 'juno'] }, 6);
    step(far, press);
    expect(of(run(far, 40), 'hit')).toHaveLength(0);
    const high = fight();
    step(high, press);
    run(high, 7);
    high.fighters[1].y = 2;
    expect(of(step(high), 'hit')).toHaveLength(0);
  });

  it('hits inside its arc and nowhere else', () => {
    const rad = (degrees: number): number => (degrees * Math.PI) / 180;
    for (const [move, degrees, hits] of [['light1', 69, 1], ['light1', 71, 0], ['light3', 179, 1]] as const) {
      // Touching, so that the lunge does not change the angle.
      const s = fight({}, 0.9);
      const [me] = s.fighters;
      startAttack(me, move);
      me.actionTick = move === 'light1' ? 7 : 9;
      // The attacker turns once more before the swing comes out.
      me.facing = rad(degrees) + TURN_PER_TICK;
      expect(of(run(s, 5), 'hit')).toHaveLength(hits);
    }
  });

  it('chains a four-hit combo ending in a launch, a knockdown and a get-up', () => {
    const s = fight();
    const events = combo(s, 4);
    expect(of(events, 'hit').map((e) => e.move)).toEqual(['light1', 'light2', 'light3', 'light4']);
    expect(s.fighters[0].comboHits).toBe(4);
    expect(s.fighters[1].action).toBe('launched');
    until(s, 'land', 80);
    expect(s.fighters[1].action).toBe('down');
    run(s, 24);
    expect(s.fighters[1].action).toBe('getup');
    const hp = s.fighters[1].hp;
    place(s, 1.5);
    step(s, press);
    run(s, 12);
    expect(s.fighters[1].hp).toBe(hp);
    run(s, 30);
    expect(s.fighters[1].action).toBe('idle');
  });

  it('scales a hit by its place in the combo', () => {
    for (const [before, damage] of [[2, 23], [3, 21], [4, 18]] as const) {
      const s = fight();
      s.fighters[1].action = 'hit';
      s.fighters[1].stun = 100;
      s.fighters[0].comboHits = before;
      step(s, press);
      expect(of(until(s, 'hit', 20), 'hit')[0]!.damage).toBe(damage);
    }
  });

  it('remembers a press made up to 10 ticks early', () => {
    const s = fight();
    step(s, press);
    run(s, 4);
    step(s, press);
    run(s, 20);
    expect(s.fighters[0].move).toBe('light2');
  });

  it('remembers a press for 12 ticks and no longer, not counting hit-stop', () => {
    for (const [early, move] of [[12, 'light4'], [13, 'light3']] as const) {
      const s = fight();
      const [me] = s.fighters;
      startAttack(me, 'light3');
      // light3 can be continued from its 17th tick, and its hit stops both for 7.
      run(s, 16 - early);
      step(s, press);
      while (me.move === 'light3' && me.actionTick < 17) step(s);
      expect(me.move).toBe(move);
    }
  });

  it('closes in by the lunge but not past touching distance', () => {
    const s = fight({}, 3);
    step(s, press);
    run(s, 8);
    expect(s.fighters[0].z).toBeCloseTo(-0.5, 1);
  });
});

describe('guarding', () => {
  it('takes 8% chip, costs stamina and gives 1 meter', () => {
    const s = fight();
    run(s, 20, input(), guard);
    step(s, press, guard);
    const events = until(s, 'guarded', 20, input(), guard);
    expect(of(events, 'guarded')[0]!.damage).toBe(2);
    expect(s.fighters[1].hp).toBe(1098);
    expect(s.fighters[1].guardStamina).toBeCloseTo(100 - 23 * 0.35, 1);
    expect(s.fighters[1].meter).toBeGreaterThan(1);
    run(s, 4 + 61, input(), input());
    expect(s.fighters[1].guardStamina).toBeGreaterThan(100 - 23 * 0.35);
  });

  it('breaks for 70 ticks when stamina runs out', () => {
    const s = fight();
    run(s, 20, input(), guard);
    s.fighters[1].guardStamina = 1;
    step(s, press, guard);
    expect(of(until(s, 'guarded', 20, input(), guard), 'guardBreak')).toEqual([{ type: 'guardBreak', who: 1 }]);
    run(s, 4 + 69, input(), guard);
    expect(s.fighters[1].action).toBe('stagger');
    step(s, input(), guard);
    expect(s.fighters[1].action).toBe('guard');
  });

  /** A match in which fighter 0 has just broken the guard of a foe who goes on holding it. */
  function broken(id: FighterId): SimMatch {
    const s = fight({ fighters: [id, id === 'juno' ? 'tamsin' : 'juno'] });
    run(s, 20, input(), guard);
    s.fighters[1].guardStamina = 1;
    step(s, press, guard);
    until(s, 'guardBreak', 20, input(), guard);
    return s;
  }

  it('is whole again after a break, so the next blow does not break it', () => {
    for (const id of ['tamsin', 'juno'] as const) {
      for (let late = 0; late <= 8; late++) {
        const s = broken(id);
        const over = s.clock + GUARD_BREAK_TICKS;
        while (s.clock < over + late - FIGHTERS[id].moves.light1!.startup - 1) step(s, input(), guard);
        // The jab lands `late` ticks after the break is over. From then on blow follows blow until the guard breaks again.
        const events: GameEvent[] = [];
        for (let k = 0; of(events, 'guardBreak').length === 0 && k < 600; k++) {
          const now = step(s, input({ attack: k % 2 === 0, moveZ: 1 }), guard);
          if (of(events, 'guarded').length === 0 && of(now, 'guarded').length > 0) expect(s.clock - over).toBe(late);
          events.push(...now);
        }
        expect(of(events, 'hit')).toHaveLength(0);
        // The last one is the blow that breaks it.
        expect(of(events, 'guarded').length - 1).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('fills up during the 70 ticks of a break, also when a blow ends the stagger', () => {
    for (const struck of [false, true]) {
      const s = broken('tamsin');
      const over = s.clock + GUARD_BREAK_TICKS;
      if (struck) {
        place(s, 1.5);
        step(s, press, guard);
        until(s, 'hit', 20, input(), guard);
      }
      while (s.clock < over - 1) step(s, input(), guard);
      expect(s.fighters[1].action).toBe(struck ? 'guard' : 'stagger');
      step(s, input(), guard);
      expect(s.fighters[1]).toMatchObject({ action: 'guard', guardStamina: 100, guardBroken: false });
    }
  });

  it('perfect guard: no damage, stagger, meter, and Juno vents heat and pushes 5 m', () => {
    const s = fight();
    step(s, press);
    run(s, 2);
    const events = until(s, 'perfectGuard', 20, input(), guard);
    expect(of(events, 'hit')).toHaveLength(0);
    expect(s.fighters[1].hp).toBe(1100);
    expect(s.fighters[1].meter).toBeGreaterThanOrEqual(10);
    expect(s.fighters[1].heat).toBe(20);
    expect(s.fighters[0]).toMatchObject({ action: 'stagger', stun: 45 });
    const from = s.fighters[0].z;
    run(s, 9 + 20);
    expect(from - s.fighters[0].z).toBeCloseTo(5, 1);
  });

  it('perfect guard: Tamsin rewinds recent damage up to 90', () => {
    const s = fight({ fighters: ['juno', 'tamsin'] });
    loseHp(s, s.fighters[1], 200);
    place(s, 1.5);
    step(s, press);
    run(s, 2);
    const events = until(s, 'perfectGuard', 20, input(), guard);
    expect(of(events, 'perfectGuard')[0]!.healed).toBe(90);
    expect(s.fighters[1].hp).toBe(890);
  });

  it('is perfect with the guard up 8 ticks before the hit, and a plain block with 9', () => {
    for (const [early, type] of [[8, 'perfectGuard'], [9, 'guarded']] as const) {
      const s = fight();
      startAttack(s.fighters[0], 'light3');
      const events = [...run(s, 9 - early), ...run(s, early + 1, input(), guard)];
      expect(events.map((e) => e.type)).toEqual(['swing', type]);
    }
  });

  it('refills stamina at 18 a second, from one second after the last block', () => {
    const s = fight();
    const [, foe] = s.fighters;
    run(s, 20, input(), guard);
    step(s, press, guard);
    until(s, 'guarded', 20, input(), guard);
    const left = foe.guardStamina;
    run(s, 4 + 59);
    expect(foe.guardStamina).toBe(left);
    run(s, 20);
    expect(foe.guardStamina).toBeCloseTo(left + 6);
    run(s, 60);
    expect(foe.guardStamina).toBe(100);
  });

  it('turns toward the foe at the same pace as standing', () => {
    for (const held of [guard, input()]) {
      const s = fight();
      const [, foe] = s.fighters;
      foe.facing = 0;
      run(s, 7, input(), held);
      expect(Math.abs(foe.facing)).toBeCloseTo(7 * TURN_PER_TICK);
      step(s, input(), held);
      expect(Math.abs(angleDelta(foe.facing, Math.PI))).toBeCloseTo(0);
    }
  });

  it('faces where a blow came from on the tick it is blocked or parried, and works from behind', () => {
    for (const [pressed, action] of [[20, 'guardHit'], [2, 'perfectGuard']] as const) {
      for (const from of ['front', 'blade'] as const) {
        const s = fight({}, 2);
        const [me, foe] = s.fighters;
        enter(foe, 'guard');
        foe.heldGuard = true;
        foe.guardAt = s.tick - pressed;
        if (from === 'front') {
          foe.facing = 0.2;
          startAttack(me, 'light1');
          me.actionTick = 7;
        } else {
          // On its way back to her, so it meets the foe from behind.
          s.projectiles.push({ ...blankProjectile(), y: 1.1, z: foe.z + 1.2, tick: 40, returning: true });
        }
        step(s, input(), guard);
        expect(foe).toMatchObject({ action, hp: action === 'guardHit' ? 1098 : 1100 });
        expect(Math.abs(angleDelta(foe.facing, from === 'front' ? yawTo(foe, me) : 0))).toBeCloseTo(0);
      }
    }
  });

  it('only blocks when the guard was pressed 9 ticks before the hit', () => {
    const s = fight();
    step(s, input(), guard);
    step(s, press, guard);
    const events = until(s, 'guarded', 20, input(), guard);
    expect(of(events, 'perfectGuard')).toHaveLength(0);
  });
});

describe('two blows on one tick', () => {
  /** What is left of each fighter after both blows of `stage` land on the coming tick, by seat. */
  function trade(fighters: [FighterId, FighterId], stage: (s: SimMatch) => void): { damage: number[]; left: object[] } {
    const s = fight({ fighters });
    stage(s);
    const hits = of(step(s), 'hit');
    expect(hits.map((e) => e.by).sort()).toEqual([0, 1]);
    return {
      damage: s.fighters.map((_, i) => hits.find((e) => e.by === i)!.damage),
      left: s.fighters.map(({ hp, maxHp, heat, comboHits, hitsTaken, action, stun }) => ({ lost: maxHp - hp, heat, comboHits, hitsTaken, action, stun })),
    };
  }
  const jabs = (s: SimMatch): void => {
    for (const f of s.fighters) {
      startAttack(f, 'light1');
      f.actionTick = f.id === 'juno' ? 5 : 7;
      if (f.id === 'juno') f.heat = 80;
    }
  };

  it('take the heat from before the tick and count one hit each', () => {
    const { damage, left } = trade(['juno', 'juno'], jabs);
    // 17 at 80 heat. At the 88 the first blow brings, the second would take 21.
    expect(damage).toEqual([20, 20]);
    expect(left[0]).toMatchObject({ heat: 93, comboHits: 1, hitsTaken: 1 });
    expect(left[1]).toEqual(left[0]);
  });

  it('come out the same from either seat', () => {
    const one = trade(['tamsin', 'juno'], jabs);
    const two = trade(['juno', 'tamsin'], jabs);
    expect(two.damage).toEqual([...one.damage].reverse());
    expect(two.left).toEqual([...one.left].reverse());
  });

  it('carry on both combos when two thrown blades meet their marks', () => {
    const { damage, left } = trade(['tamsin', 'tamsin'], (s) => {
      for (const [i, f] of s.fighters.entries()) {
        enter(f, 'hit', 30);
        f.comboHits = 4;
        s.projectiles.push({ ...blankProjectile(), owner: i === 0 ? 1 : 0, x: f.x - 0.5, y: 1.1, z: f.z, dirX: 1, dirZ: 0 });
      }
    });
    expect(damage).toEqual([32, 32]);
    expect(left[0]).toMatchObject({ comboHits: 5 });
    expect(left[1]).toEqual(left[0]);
  });
});

describe('specials and heat', () => {
  it('throws the pendulum so it hits once out and once back', () => {
    const s = fight({}, 5);
    step(s, input({ special: true }));
    expect(s.fighters[0].specialCooldown).toBe(239);
    const events = run(s, 100);
    expect(of(events, 'hit').map((e) => [e.move, e.damage])).toEqual([['special', 40], ['special', 26]]);
    expect(s.projectiles).toHaveLength(0);
    step(s, input({ special: true }));
    expect(s.fighters[0].move).toBeNull();
  });

  it('throws the pendulum 9 m', () => {
    const s = fight({}, 20);
    step(s, input({ special: true }));
    let far = 0;
    for (let k = 0; k < 100; k++) {
      step(s);
      const p = s.projectiles[0];
      if (p) far = Math.max(far, p.z - s.fighters[0].z);
    }
    expect(far).toBeCloseTo(9, 1);
  });

  it('charges Juno 6 m into a 66 launch', () => {
    const s = fight({ fighters: ['juno', 'tamsin'] }, 6.5);
    step(s, input({ special: true }));
    const events = until(s, 'hit', 40);
    expect(of(events, 'hit')[0]).toMatchObject({ damage: 66, strength: 'launch' });
    expect(s.fighters[0].z).toBeGreaterThan(1.5);
  });

  it('builds heat, starts Overheat at 100, adds Blast and ends after 600 ticks', () => {
    const s = fight({ fighters: ['juno', 'tamsin'] });
    s.fighters[0].heat = 96;
    step(s, press);
    const events = until(s, 'hit', 20);
    expect(of(events, 'overheatStart')).toEqual([{ type: 'overheatStart', who: 0 }]);
    expect(s.fighters[0].overheat).toBeGreaterThan(0);
    for (const move of ['light2', 'light3', 'light4', 'blast']) {
      step(s, move === 'blast' ? input({ heavy: true }) : press);
      expect(of(until(s, 'hit', 60), 'hit')[0]!.move).toBe(move);
    }
    place(s, 10);
    const rest = run(s, 700);
    expect(of(rest, 'overheatEnd')).toHaveLength(1);
    expect(s.fighters[0].heat).toBe(0);
  });

  it('adds up to 25% damage from heat and cools after 3 s without contact', () => {
    const s = fight({ fighters: ['juno', 'tamsin'] });
    s.fighters[0].heat = 80;
    step(s, press);
    expect(of(until(s, 'hit', 20), 'hit')[0]!.damage).toBe(20);
    place(s, 10);
    run(s, 4 + 170);
    expect(s.fighters[0].heat).toBeCloseTo(84.7);
    run(s, 60);
    expect(s.fighters[0].heat).toBeLessThan(84);
  });
});

describe('power', () => {
  it('multiplies what a hit takes, before rounding, for that player only', () => {
    const s = fight({ power: [0.8, 3] });
    s.fighters[1].action = 'hit';
    s.fighters[1].stun = 100;
    s.fighters[0].comboHits = 4;
    step(s, press);
    // 23 at 80% scaling and 0.8 power is 14.72. Rounded before the power it would be 14.
    expect(of(until(s, 'hit', 20), 'hit')[0]!.damage).toBe(15);
    expect(s.fighters[1].hp).toBe(1085);
  });

  it('reaches both hits of the thrown pendulum', () => {
    const s = fight({ power: [2, 1] }, 5);
    step(s, input({ special: true }));
    expect(of(run(s, 100), 'hit').map((e) => e.damage)).toEqual([80, 52]);
    expect(s.fighters[1].hp).toBe(1100 - 132);
  });

  it('leaves chip damage and guard stamina alone', () => {
    const s = fight({ power: [5, 1] });
    run(s, 20, input(), guard);
    step(s, press, guard);
    expect(of(until(s, 'guarded', 20, input(), guard), 'guarded')[0]!.damage).toBe(2);
    expect(s.fighters[1].hp).toBe(1098);
    expect(s.fighters[1].guardStamina).toBeCloseTo(100 - 23 * 0.35, 1);
  });

  it('leaves the ultimate alone, landed or guarded', () => {
    for (const [type, held, damage] of [['ultDamage', false, 300], ['guarded', true, 90]] as const) {
      const s = fight({ controllers: ['cpu', 'human'], power: [5, 1] }, 5);
      s.fighters[0].meter = 100;
      const events = [...step(s, input({ ult: true })), ...run(s, 500, input(), input({ guard: held }))];
      expect(of(events, type).map((e) => e.damage)).toEqual([damage]);
      expect(s.fighters[1].hp).toBe(1100 - damage);
    }
  });
});

describe('a counter hit', () => {
  /** Lands a light attack on Juno once `prepare` has set what she is doing. */
  const counters = (prepare: (d: SimMatch['fighters'][number]) => void): boolean => {
    const s = fight();
    const d = s.fighters[1];
    prepare(d);
    s.events.length = 0;
    const def = FIGHTERS.tamsin.moves.light1!;
    strike(s, 0, 'light1', def, def.damage, s.fighters[0].x, s.fighters[0].z);
    return of(s.events, 'hit')[0]!.counter;
  };
  const { startup, active } = FIGHTERS.juno.moves.heavy1!;
  const swinging = (tick: number) => (d: SimMatch['fighters'][number]): void => {
    startAttack(d, 'heavy1');
    d.actionTick = tick;
  };

  it.each([0, startup - 1, startup, startup + active - 1])('is one at tick %i of an attack, before it is over', (tick) => {
    expect(counters(swinging(tick))).toBe(true);
  });

  it('is none in recovery, idle, stun, the air or the wind-up of an ultimate', () => {
    expect(counters(swinging(startup + active))).toBe(false);
    expect(counters(() => {})).toBe(false);
    expect(counters((d) => enter(d, 'hit', 20))).toBe(false);
    expect(counters((d) => {
      enter(d, 'fall');
      d.y = 1;
    })).toBe(false);
    expect(counters((d) => startAttack(d, 'ultOpener'))).toBe(false);
  });
});
