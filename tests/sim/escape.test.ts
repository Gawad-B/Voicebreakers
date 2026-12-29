import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, MoveSlot } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { ESCAPE_FREE_TICKS, GETUP_TICKS } from '../../src/sim/constants';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { FIGHTERS } from '../../src/sim/fighters';
import { blankProjectile, type SimMatch } from '../../src/sim/state';
import { fight, input, of, place, run, step, until } from './helpers';

const press = input({ attack: true });
const FIGHTER_IDS = ['tamsin', 'juno'] as const;
const against = (id: FighterId): [FighterId, FighterId] => [id, id === 'juno' ? 'tamsin' : 'juno'];

describe('escape rule', () => {
  /** Lands fifteen separate jabs with `pause` ticks between them and returns their strengths. */
  function jabs(pause: number): string[] {
    const s = fight();
    const strengths: string[] = [];
    for (let k = 0; k < 15; k++) {
      place(s, 1.5);
      step(s, press);
      strengths.push(of(until(s, 'hit', 20), 'hit')[0]!.strength);
      run(s, pause);
    }
    return strengths;
  }

  const lights = (count: number): string[] => new Array<string>(count).fill('light');

  it('knocks down on the fifteenth hit taken without 30 free ticks', () => {
    expect(jabs(24)).toEqual([...lights(14), 'launch']);
  });

  it('forgets earlier hits after 30 free ticks', () => {
    expect(jabs(60)).toEqual(lights(15));
  });

  /** The fifteenth hit, made with `move` on a victim `height` metres up. */
  function fifteenth(id: FighterId, move: MoveSlot, height = 0): SimMatch {
    const s = fight({ fighters: against(id) });
    const [me, foe] = s.fighters;
    foe.hitsTaken = 14;
    startAttack(me, move);
    me.actionTick = FIGHTERS[id].moves[move]!.startup - 1;
    if (height > 0) {
      enter(foe, 'launched');
      foe.y = height;
      if (move === 'air1' || move === 'slam') me.y = height;
    }
    expect(of(step(s), 'hit')).toMatchObject([{ move, strength: 'launch' }]);
    return s;
  }

  it('lifts at 4 m/s and pushes at 7 m/s or more, whatever the fifteenth hit is and wherever it lands', () => {
    for (const [id, move, push] of [
      ['tamsin', 'light1', 7], ['tamsin', 'light4', 7], ['tamsin', 'smash', 12], ['juno', 'light4', 7], ['juno', 'blast', 10],
    ] as const) {
      for (const height of [0, 1]) {
        const foe = fifteenth(id, move, height).fighters[1];
        expect(foe).toMatchObject({ action: 'launched', vy: 4 });
        expect(Math.hypot(foe.vx, foe.vz)).toBeCloseTo(push);
      }
    }
    // The aerial slams everyone else down.
    expect(fifteenth('juno', 'slam', 1).fighters[1]).toMatchObject({ action: 'launched', vy: 4 });
  });

  it('lets nothing touch the victim until they are up again, and then counts from nothing', () => {
    const s = fifteenth('tamsin', 'light1');
    const [me, foe] = s.fighters;
    const { hp } = foe;
    const seen = new Set<string>();
    for (let k = 0; foe.action !== 'idle' && k < 200; k++) {
      // A blow, the thrown blade and the opener all meet the victim on every tick of the fall.
      me.x = foe.x;
      me.z = foe.z - 1.5;
      startAttack(me, 'light3');
      me.actionTick = 10;
      s.projectiles = [{ ...blankProjectile(), x: foe.x, y: foe.y + 1.1, z: foe.z }];
      expect(of(step(s), 'hit')).toHaveLength(0);
      if (foe.action === 'launched' && s.hitStop === 0) {
        s.phase = 'ultOpener';
        s.ult = { ...s.ultStore };
        startAttack(me, 'ultOpener');
        me.actionTick = 26;
        step(s);
        expect(s.phase).toBe('ultOpener');
        s.phase = 'fight';
        s.ult = null;
      }
      seen.add(foe.action);
    }
    expect([...seen]).toEqual(['launched', 'down', 'getup', 'idle']);
    expect(foe).toMatchObject({ hp, hitsTaken: 0, invulnerable: 10 });
  });

  it('counts launchers and hits in the air, and starts again on landing', () => {
    const s = fight();
    const [me, foe] = s.fighters;
    foe.hitsTaken = 3;
    startAttack(me, 'light4');
    until(s, 'hit', 20);
    expect(foe).toMatchObject({ action: 'launched', vy: 10, hitsTaken: 4 });
    // Late enough in the flight for the jab to reach, after the 9 ticks of hit-stop.
    run(s, 9 + 32);
    place(s, 1.5);
    startAttack(me, 'light1');
    expect(of(until(s, 'hit', 12), 'hit')).toMatchObject([{ strength: 'light' }]);
    expect(foe).toMatchObject({ action: 'launched', vy: 4.5, hitsTaken: 5 });
    until(s, 'land', 80);
    expect(foe).toMatchObject({ action: 'down', hitsTaken: 0 });
  });
});

describe('no infinites', () => {
  for (const id of FIGHTER_IDS) {
    for (const overheat of [0, 600]) {
      for (const move of ['light1', 'light2', 'light3'] as const) {
        it(`leaves 5 free ticks when ${id} restarts after ${move}, overheat ${overheat}`, () => {
          const s = fight({ fighters: against(id) });
          s.fighters[0].overheat = overheat;
          startAttack(s.fighters[0], move);
          until(s, 'hit', 30);
          let free = 0;
          for (let k = 0; k < 80; k++) {
            const attacker = s.fighters[0].action === 'attack' ? input() : press;
            if (of(step(s, attacker), 'hit').length > 0) {
              expect(free).toBeGreaterThanOrEqual(5);
              return;
            }
            if (s.fighters[1].action !== 'hit') free++;
          }
          throw new Error('the restart never landed');
        });
      }
    }
  }

  it('knocks down with every string finisher', () => {
    for (const [id, move] of [
      ['tamsin', 'light4'], ['tamsin', 'heavy3'], ['tamsin', 'smash'], ['juno', 'light4'], ['juno', 'hammer'], ['juno', 'blast'],
    ] as [FighterId, MoveSlot][]) {
      const s = fight({ fighters: against(id) });
      startAttack(s.fighters[0], move);
      until(s, 'hit', 30);
      expect(s.fighters[1].action).toBe('launched');
    }
  });
});

describe('getting up', () => {
  it('is untouchable for 10 ticks, ended early by attacking', () => {
    const s = fight();
    enter(s.fighters[1], 'getup');
    run(s, 22);
    expect(s.fighters[1]).toMatchObject({ action: 'idle', invulnerable: 10 });
    step(s, press);
    run(s, 8);
    expect(s.fighters[1].hp).toBe(1100);
    run(s, 1);
    expect(s.fighters[1].invulnerable).toBe(0);

    enter(s.fighters[1], 'getup');
    run(s, 22);
    step(s, input(), press);
    expect(s.fighters[1].invulnerable).toBe(0);
  });
});

describe('getting up with an attack', () => {
  /** Fighter 1 presses attack on every second tick and is knocked down once. `rise` runs on to the tick before they are up. */
  function floored(id: FighterId): { s: SimMatch; mash: (ticks: number) => GameEvent[]; rise: () => void; swing: (late: number) => void } {
    const s = fight({ fighters: [id === 'juno' ? 'tamsin' : 'juno', id] });
    const [me, foe] = s.fighters;
    let down = false;
    const mash = (ticks: number): GameEvent[] => {
      const events: GameEvent[] = [];
      for (const end = s.clock + ticks; s.clock < end;) events.push(...step(s, input(), input({ attack: (down = !down) })));
      return events;
    };
    /** Fighter 0 throws a light4 that is active from `late` ticks after the coming one. */
    const swing = (late: number): void => {
      place(s, 1.5);
      startAttack(me, 'light4');
      me.actionTick = FIGHTERS[me.id].moves.light4!.startup - late - 1;
    };
    const rise = (): void => {
      expect(foe.action).toBe('launched');
      for (let k = 0; foe.action !== 'getup' || foe.actionTick < GETUP_TICKS - 1; k++) {
        if (k > 200) throw new Error('never got up');
        mash(1);
      }
    };
    swing(0);
    mash(1);
    return { s, mash, rise, swing };
  }

  // A light4 is active for 5 ticks, so these three cover the first 10.
  for (const id of FIGHTER_IDS) {
    for (const late of [0, 3, 5]) {
      it(`can be hit the first time and not the second, ${id}, blow on tick ${late}`, () => {
        const { s, mash, rise, swing } = floored(id);
        rise();
        swing(late);
        expect(of(mash(10), 'hit')).toMatchObject([{ by: 0, on: 1, move: 'light4' }]);
        rise();
        swing(late);
        expect(of(mash(10), 'hit')).toMatchObject([{ by: 1, on: 0, move: 'light1' }]);
        expect(s.fighters[1].knockdowns).toBe(2);
      });
    }
  }

  it('starts counting the knockdowns again after 30 free ticks', () => {
    const { s, mash, rise, swing } = floored('juno');
    rise();
    mash(ESCAPE_FREE_TICKS - 1);
    expect(s.fighters[1].knockdowns).toBe(1);
    mash(1);
    expect(s.fighters[1].knockdowns).toBe(0);
    swing(0);
    mash(1);
    rise();
    swing(0);
    expect(of(mash(10), 'hit')).toMatchObject([{ by: 0, on: 1 }]);
  });

  it('gives up the safe ticks of a dash, but the second time not what is left of the 10', () => {
    for (const [knockdowns, wait, left] of [[1, 0, 0], [2, 0, 5], [2, 3, 2], [2, 12, 0]] as const) {
      const s = fight({}, 5);
      const [me] = s.fighters;
      me.knockdowns = knockdowns;
      enter(me, 'getup');
      run(s, GETUP_TICKS);
      expect(me).toMatchObject({ action: 'idle', invulnerable: 10 });
      run(s, wait);
      step(s, input({ dash: true }));
      run(s, 3);
      expect(me).toMatchObject({ action: 'dash', actionTick: 3, invulnerable: 7 });
      step(s, press);
      expect(me).toMatchObject({ move: 'dash', invulnerable: left });
    }
  });
});

describe('calm rhythm', () => {
  for (const id of FIGHTER_IDS) {
    it(`completes the ${id} string with four taps 14 ticks apart`, () => {
      const s = fight({ fighters: against(id) });
      const hits: string[] = [];
      for (let t = 0; t < 120; t++) {
        const tap = t % 14 === 0 && t <= 42;
        hits.push(...of(step(s, tap ? press : input()), 'hit').map((e) => e.move));
      }
      expect(hits).toEqual(['light1', 'light2', 'light3', 'light4']);
    });
  }
});

describe('cpu against the opener', () => {
  function answers(level: Difficulty): { taken: number; guarded: number; dodged: number } {
    const count = { taken: 0, guarded: 0, dodged: 0 };
    for (let seed = 1; seed <= 100; seed++) {
      const s = fight({ controllers: ['human', 'cpu'] }, 5);
      s.fighters[0].meter = 100;
      run(s, 46, input({ ult: true }));
      const brain = createCpu(level, seed);
      const reply = input();
      let chosen: string | null = null;
      for (let k = 0; k < 60 && s.phase === 'ultOpener'; k++) {
        cpuInput(brain, s, 1, reply);
        chosen ??= brain.opener;
        expect(brain.opener).toBe(chosen);
        const events = step(s, input(), reply);
        if (of(events, 'ultCinematic').length > 0) count.taken++;
        for (const e of of(events, 'ultFizzle')) count[e.reason === 'guarded' ? 'guarded' : 'dodged']++;
      }
    }
    return count;
  }

  it('rolls once: mostly takes it on easy, often answers it on hard', () => {
    const easy = answers('easy');
    expect(easy.taken).toBeGreaterThan(65);
    const hard = answers('hard');
    expect(hard.guarded).toBeGreaterThan(15);
    expect(hard.dodged).toBeGreaterThan(20);
    expect(hard.taken).toBeGreaterThan(15);
  });
});
