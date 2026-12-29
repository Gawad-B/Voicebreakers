/** Teams: two fighters a side, changed during the fight. */
import { describe, expect, it } from 'vitest';
import type { FighterAction, FighterId, InputFrame, MatchPhase, PlayerIndex } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import {
  BUFFER_TICKS, CINEMATIC_FULL_TICKS, METER_MAX, SLIP_MAX, TAG_GUARD_TICKS, TAG_HEIGHT, TAG_TICKS,
} from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { copyMatch, createMatch } from '../../src/sim/match';
import type { SimFighter, SimMatch } from '../../src/sim/state';
import { teamShare } from '../../src/sim/tag';
import { HEAT_FALL_DELAY } from '../../src/sim/traits/juno';
import { CAUGHT_TICKS } from '../../src/sim/traits/nell';
import { EVERYONE, fight, input, of, run, step, type Options } from './helpers';

const tag = input({ tag: true });
const none = input();
const SEATS: readonly PlayerIndex[] = [0, 1];
const PARTNERS = ['ibo', 'nell'] as const;

const team = (options: Options = {}, gap = 6): SimMatch => fight({ partners: PARTNERS, ...options }, gap);
/** Steps with one seat pressing and the other at rest. */
const press = (s: SimMatch, i: PlayerIndex, frame: InputFrame = tag) => step(s, i === 0 ? frame : none, i === 1 ? frame : none);
/** Presses and lets go, and returns what was seen. */
const swap = (s: SimMatch, i: PlayerIndex) => [...press(s, i), ...step(s)];
/** Until both stand, with nothing held back. */
const settle = (s: SimMatch): void => {
  run(s, 90);
  expect(s.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
};
/** Lets the wait pass and changes back. */
const back = (s: SimMatch, i: PlayerIndex): void => {
  s.fighters[i].tagWait = 0;
  swap(s, i);
  settle(s);
};

describe('a team', () => {
  it('has one on the court and one off it', () => {
    const s = team();
    expect(s.fighters.map((f) => [f.id, f.partner, f.tagWait])).toEqual([['tamsin', 'ibo', 0], ['juno', 'nell', 0]]);
  });

  it('is nothing without partners: the button does nothing', () => {
    const s = fight({}, 6);
    const events = [...swap(s, 0), ...run(s, 30, tag, tag)];
    expect(of(events, 'tag')).toEqual([]);
    expect(s.fighters.map((f) => [f.id, f.partner, f.action])).toEqual([['tamsin', null, 'idle'], ['juno', null, 'idle']]);
  });

  for (const i of SEATS) {
    for (const controller of ['human', 'cpu'] as const) {
      it(`changes places on the tick of the press, seat ${i}, ${controller}`, () => {
        const s = team({ controllers: [controller, controller] });
        const f = s.fighters[i];
        const [from, to] = [f.id, f.partner!];
        const { x, z } = f;
        const [event, ...more] = of(press(s, i), 'tag');
        expect(more).toEqual([]);
        expect(event).toEqual({ type: 'tag', who: i, from, to, x, z });
        expect(s.fighters[i]).toBe(f);
        expect([f.id, f.partner, f.action, f.tagWait]).toEqual([to, from, 'fall', TAG_TICKS - 1]);
        expect(f.maxHp).toBe(FIGHTERS[to].maxHp);
        expect([f.x, f.z]).toEqual([x, z]);
        expect(f.y).toBeCloseTo(TAG_HEIGHT, 1);
        const foe = s.fighters[i === 0 ? 1 : 0];
        expect(Math.cos(f.facing - Math.atan2(foe.x - x, foe.z - z))).toBeCloseTo(1);
      });
    }
  }

  it('changes both sides on one tick alike', () => {
    const s = team();
    const events = step(s, tag, tag);
    expect(of(events, 'tag').map((e) => [e.who, e.from, e.to])).toEqual([[0, 'tamsin', 'ibo'], [1, 'juno', 'nell']]);
    expect(s.fighters[0].y).toBe(s.fighters[1].y);
  });
});

describe('when a change can be made', () => {
  const at = (action: FighterAction, change: (s: SimMatch) => void = () => {}): number => {
    const s = team();
    enter(s.fighters[0], action, 30);
    change(s);
    return of(press(s, 0), 'tag').length;
  };

  it('is free on the floor', () => {
    for (const action of ['idle', 'run', 'guard', 'land'] as const) expect([action, at(action)]).toEqual([action, 1]);
  });

  it('is never anything else', () => {
    const busy: FighterAction[] = [
      'intro', 'dash', 'jump', 'fall', 'glide', 'hover', 'hit', 'launched', 'splat', 'guardHit', 'stagger', 'perfectGuard', 'sidestep',
      'roll', 'grab', 'throwing', 'held', 'down', 'getup', 'slip', 'ultPose', 'ultCast', 'ultVictim', 'win', 'lose',
    ];
    for (const action of busy) expect([action, at(action)]).toEqual([action, 0]);
    expect(at('idle', (s) => (s.fighters[0].y = 1))).toBe(0);
    expect(at('idle', (s) => (s.fighters[0].rooted = 30))).toBe(0);
    expect(at('idle', (s) => (s.fighters[0].tagWait = 30))).toBe(0);
    for (const action of ['idle', 'run', 'guard', 'land'] as const) {
      expect([action, at(action, (s) => Object.assign(s.fighters[0], { guardBroken: true, guardStamina: 40 }))]).toEqual([action, 0]);
    }
    for (const phase of ['intro', 'ultOpener', 'ultWindow', 'ultCinematic', 'ko', 'roundEnd', 'matchEnd'] as MatchPhase[]) {
      const change = (s: SimMatch): void => {
        s.phase = phase;
        s.ult = phase.startsWith('ult') ? { owner: 1, tier: 'full', signOk: false, shoutOk: false, shoutPower: 0, holdTicks: 0, duration: 400 } : null;
        s.winner = phase === 'ko' || phase === 'roundEnd' ? 1 : null;
      };
      expect([phase, at('idle', change)]).toEqual([phase, 0]);
    }
  });

  it('remembers a press as long as any other, and no longer', () => {
    for (const [early, count] of [[BUFFER_TICKS - 1, 1], [BUFFER_TICKS + 1, 0]] as const) {
      const s = team();
      enter(s.fighters[0], 'hit', early);
      const events = [...press(s, 0), ...run(s, 40)];
      expect([early, of(events, 'tag').length]).toEqual([early, count]);
    }
  });

  it('forgets a press made before the fight starts', () => {
    const s = fight({ partners: PARTNERS }, 6);
    s.phase = 'intro';
    s.phaseTick = 89;
    expect(of([...press(s, 0), ...run(s, 30)], 'tag')).toEqual([]);
  });

  it('waits out its time, which runs only in the fight', () => {
    const s = team();
    swap(s, 0);
    run(s, TAG_TICKS - 3);
    expect(s.fighters[0].tagWait).toBe(1);
    s.phase = 'ko';
    s.winner = 1;
    run(s, 5);
    expect(s.fighters[0].tagWait).toBe(1);
    s.phase = 'fight';
    s.winner = null;
    enter(s.fighters[0], 'idle');
    enter(s.fighters[1], 'idle');
    step(s);
    expect(of(press(s, 0), 'tag').length).toBe(1);
  });

  it('cannot be made twice within the wait', () => {
    const s = team();
    swap(s, 0);
    settle(s);
    expect(of(swap(s, 0), 'tag')).toEqual([]);
    run(s, TAG_TICKS);
    expect(of(swap(s, 0), 'tag').length).toBe(1);
  });
});

describe('out of a blow', () => {
  /** A light blow from seat `i`, stepped until it has hit or been guarded. */
  const blow = (i: PlayerIndex, guard: boolean): SimMatch => {
    const s = team({}, 1.4);
    const foe = guard ? input({ guard: true }) : none;
    const a = (frame: InputFrame) => step(s, i === 0 ? frame : foe, i === 1 ? frame : foe);
    run(s, 20, i === 0 ? none : foe, i === 1 ? none : foe);
    a(input({ attack: true }));
    for (let k = 0; k < 40; k++) if (a(none).some((e) => e.type === 'hit' || e.type === 'guarded')) return s;
    throw new Error('no blow');
  };

  for (const i of SEATS) {
    it(`goes on from the tick of the hit, and the string with it, seat ${i}`, () => {
      const s = blow(i, false);
      const foe = s.fighters[i === 0 ? 1 : 0];
      const events = [...press(s, i), ...run(s, 10)];
      expect(of(events, 'tag').length).toBe(1);
      expect(s.fighters[i].comboHits).toBe(1);
      expect(foe.hitsTaken).toBe(1);
    });

    it(`is no way out of a guarded blow, seat ${i}`, () => {
      const s = blow(i, true);
      // The guard is held on until the move is over: not one tick of it may give a change.
      const events = [...step(s, i === 0 ? tag : input({ guard: true }), i === 1 ? tag : input({ guard: true })), ...run(s, 4)];
      expect(of(events, 'tag')).toEqual([]);
    });

    it(`is no way out for the one who guarded it either, with the guard held or let go, seat ${i}`, () => {
      const j = i === 0 ? 1 : 0;
      // How long after the blow the button is pressed, once, and when the change comes: remembered as long as any press, no longer.
      for (const [pressed, came] of [[TAG_GUARD_TICKS + 1 - BUFFER_TICKS, TAG_GUARD_TICKS + 1], [TAG_GUARD_TICKS - BUFFER_TICKS, -1]] as const) {
        for (const guard of [true, false]) {
          const s = blow(i, true);
          const ago = (): number => s.clock - s.fighters[j].blockAt;
          let at = -1;
          for (let k = 0; k < 60; k++) {
            const frame = input({ guard, tag: s.hitStop === 0 && ago() + 1 === pressed });
            if (of(press(s, j, frame), 'tag').length > 0) at = ago();
          }
          expect([pressed, guard, at]).toEqual([pressed, guard, came]);
        }
      }
    });

    it(`leaves the string all it has spent, seat ${i}`, () => {
      const s = blow(i, false);
      const f = s.fighters[i];
      const foe = s.fighters[i === 0 ? 1 : 0];
      while (s.hitStop > 0) step(s);
      enter(foe, 'launched');
      foe.y = 1;
      foe.vy = 3;
      foe.bounced = foe.splatted = true;
      foe.hitsTaken = f.comboHits = 6;
      foe.heldTicks = 100;
      foe.knockdowns = 1;
      expect(of(press(s, i), 'tag').length).toBe(1);
      expect([foe.bounced, foe.splatted, foe.hitsTaken, f.comboHits, foe.heldTicks, foe.knockdowns]).toEqual([true, true, 6, 6, 101, 1]);
    });
  }

  it('wants the foe still reeling and both feet on the floor', () => {
    for (const [change, count] of [
      [(_a: SimFighter, _d: SimFighter) => {}, 1],
      [(_a: SimFighter, d: SimFighter) => enter(d, 'idle'), 0],
      [(a: SimFighter) => (a.y = 1), 0],
      [(a: SimFighter) => (a.hitLanded = false), 0],
      [(a: SimFighter) => (a.move = 'ultOpener'), 0],
    ] as const) {
      const s = team({}, 1.4);
      const [a, d] = s.fighters;
      startAttack(a, 'light1');
      a.actionTick = 12;
      a.hitLanded = true;
      enter(d, 'hit', 30);
      change(a, d);
      expect(of(press(s, 0), 'tag').length).toBe(count);
    }
  });
});

describe('dropping in', () => {
  for (const i of SEATS) {
    it(`cannot be touched until down, then can, seat ${i}`, () => {
      const s = team();
      press(s, i);
      const f = s.fighters[i];
      let ticks = 1;
      while (f.y > 0) {
        expect(f.invulnerable).toBeGreaterThan(0);
        expect(of(step(s), 'land').length).toBe(f.y > 0 ? 0 : 1);
        ticks++;
      }
      expect(f.action).toBe('land');
      expect(ticks).toBeLessThan(40);
      step(s);
      expect(f.invulnerable).toBe(0);
    });

    it(`may strike on the way down, which ends the safety, seat ${i}`, () => {
      const s = team();
      press(s, i);
      step(s);
      press(s, i, input({ attack: true }));
      const f = s.fighters[i];
      expect([f.action, f.move, f.invulnerable]).toEqual(['attack', 'air1', 0]);
    });
  }

  it('is the same out of anything the other one was in the middle of', () => {
    // Left as they are: what the team shares and where it stands, the history of the body, and directions that say nothing by themselves.
    const kept = new Set<keyof SimFighter>([
      'id', 'controller', 'maxHp', 'partner', 'tagWait', 'heldTag', 'x', 'y', 'z', 'action', 'move', 'rooted', 'fallen', 'riseSafe',
      'hp', 'meter', 'slips', 'guardStamina', 'guardBroken', 'blockAt', 'comboHits', 'hitsTaken', 'freeTicks', 'heldTicks',
      'knockdowns', 'bounced', 'splatted', 'lossAmount', 'lossClock', 'upLately', 'boundTick',
      'pushX', 'pushZ', 'stepX', 'stepZ', 'stepSide', 'swept', 'rollX', 'rollZ', 'doubleX', 'doubleZ', 'doubleFacing',
    ]);
    for (const i of SEATS) {
      for (const action of ['guard', 'attack'] as const) {
        const clean = team({}, 1.4);
        enter(clean.fighters[i === 0 ? 1 : 0], 'hit', 30);
        const dirty = createMatch(clean.config) as SimMatch;
        copyMatch(clean, dirty);
        const f = dirty.fighters[i];
        const all = f as unknown as Record<string, unknown>;
        for (const key of Object.keys(f)) {
          if (kept.has(key as keyof SimFighter)) continue;
          all[key] = typeof all[key] === 'number' ? 7 : typeof all[key] === 'boolean' ? !all[key] : 'light1';
        }
        f.action = action;
        f.move = action === 'attack' ? 'light1' : null;
        for (const s of [clean, dirty]) expect(of(press(s, i), 'tag').length).toBe(1);
        f.boundTick = clean.fighters[i].boundTick;
        expect(f).toEqual(clean.fighters[i]);
      }
    }
  });

  it('is not safe for longer by jumping or gliding up there', () => {
    const s = team({ partners: ['quill', 'marlo'] });
    step(s, tag, tag);
    run(s, 2);
    const up = input({ jump: true });
    run(s, 40, up, up);
    expect(s.fighters[0].y).toBeGreaterThan(0);
    expect(s.fighters.map((f) => f.invulnerable)).toEqual([0, 0]);
  });
});

describe('what a team shares', () => {
  for (const i of SEATS) {
    it(`health as a share, meter, guard and slips, seat ${i}`, () => {
      const s = team({ fighters: ['nell', 'nell'], partners: ['tavi', 'juno'] });
      const f = s.fighters[i];
      f.hp = f.maxHp * 0.6;
      f.meter = 40;
      f.guardStamina = 30;
      f.blockAt = s.clock - TAG_GUARD_TICKS;
      f.slips = 4.5;
      s.wins[i] = 1;
      swap(s, i);
      expect(f.hp).toBe(Math.round(0.6 * f.maxHp));
      expect(f.meter).toBeCloseTo(40, 0);
      expect(f.guardStamina).toBe(30);
      expect(f.slips).toBe(SLIP_MAX);
      expect(s.wins[i]).toBe(1);
    });
  }

  it('leaves at least one point of health to someone alive', () => {
    const s = team({ partners: ['tavi', 'juno'], healthBars: 1 });
    s.fighters[0].hp = 1;
    swap(s, 0);
    settle(s);
    expect(s.fighters[0].hp).toBe(1);
    back(s, 0);
    expect(s.fighters[0].hp).toBe(1);
  });

  it('never gains or loses more than the one rounding, back and forth and with blows between', () => {
    for (const [a, b] of [['tavi', 'marlo'], ['ibo', 'quill'], ['nell', 'odalys']] as const) {
      const s = team({ fighters: [a, 'juno'], partners: [b, 'ibo'] });
      const f = s.fighters[0];
      let share = 1;
      for (let k = 0; k < 40; k++) {
        const damage = (k * 7) % 23;
        f.hp -= damage;
        share -= damage / f.maxHp;
        swap(s, 0);
        settle(s);
        expect(Math.abs(f.hp - share * f.maxHp)).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(teamShare(s, 0)).toBeCloseTo(share, 9);
        f.tagWait = 0;
      }
    }
  });

  it('judges time up by the exact share', () => {
    const s = team({ fighters: ['tamsin', 'tamsin'], partners: ['tavi', 'tavi'] });
    s.fighters[0].hp = s.fighters[1].hp = Math.round(s.fighters[0].maxHp * 0.337);
    swap(s, 0);
    settle(s);
    s.timer = 1;
    expect(of(step(s), 'timeUp').map((e) => e.winner)).toEqual([null]);
  });

  it('moves the record of lost health over in the same share', () => {
    const s = team({ partners: ['tavi', 'juno'] });
    const f = s.fighters[0];
    f.lossClock[0] = s.clock;
    f.lossAmount[0] = f.maxHp / 10;
    swap(s, 0);
    expect(f.lossAmount[0]).toBeCloseTo(f.maxHp / 10);
  });
});

/** What a fighter keeps to themselves. */
const ownOf = (f: SimFighter) => [f.own, f.heat, f.overheat, f.specialCooldown, f.dashCooldown, f.memA, f.memB, f.memC];

describe('every fighter leaving and every fighter coming', () => {
  for (const a of EVERYONE) {
    for (const b of EVERYONE) {
      if (a === b) continue;
      it(`${a} for ${b}, with what they have out`, () => {
        for (const i of SEATS) {
          const foes: [FighterId, FighterId] = [EVERYONE.find((x) => x !== a && x !== b)!, EVERYONE.findLast((x) => x !== a && x !== b)!];
          const s = team({
            fighters: i === 0 ? [a, foes[0]] : [foes[0], a],
            partners: i === 0 ? [b, foes[1]] : [foes[1], b],
          }, 9);
          const f = s.fighters[i];
          const foe = s.fighters[i === 0 ? 1 : 0];
          const fresh = ownOf(createMatch({ ...s.config, fighters: s.config.partners! }).fighters[i] as SimFighter);
          press(s, i, input({ special: true }));
          for (let k = 0; k < 200 && !(f.y === 0 && f.action === 'idle'); k++) step(s);
          if (b === 'juno') f.heat = 0;
          if (a === 'juno') f.heat = 50;
          foe.seeds = a === 'ibo' ? 2 : 0;
          foe.rooted = a === 'ibo' ? 10 : 0;
          if (a === 'ibo') f.memA = f.memB = 100;
          f.seeds = 1;
          f.tagWait = 0;
          const events = press(s, i);
          expect(of(events, 'tag').length).toBe(1);
          expect(s.projectiles.filter((p) => p.owner === i)).toEqual([]);
          expect([f.doubleTicks, f.seeds, f.rooted, foe.seeds, foe.rooted]).toEqual([0, 0, 0, 0, 0]);
          // The one who came has rested all along: a tick in the fight is all that has happened to them.
          expect([f.own, f.memB]).toEqual([fresh[0], fresh[6]]);
          // Tavi's count of idle ticks has had its first.
          expect(f.memA).toBe(b === 'tavi' ? 1 : fresh[5]);
          expect(f.specialCooldown).toBe(0);
          const came = f.id;
          expect(came).toBe(b);
          settle(s);
          f.hp = f.maxHp;
          f.tagWait = 0;
          const events2 = swap(s, i);
          expect(of(events2, 'tag').map((e) => e.to)).toEqual([a]);
          settle(s);
          if (a === 'ibo') expect([f.own, f.memA, f.memB, f.memC]).toEqual([0, 0, 0, 0]);
          if (a === 'juno') expect(f.heat).toBeGreaterThan(40);
        }
      });
    }
  }

  it('takes every shot and double in flight along, and leaves the other side theirs', () => {
    let thrown = 0;
    for (const id of EVERYONE) {
      const foe = id === 'sable' ? 'tamsin' : 'sable';
      const partner = id === 'ibo' ? 'nell' : 'ibo';
      const s = team({ fighters: [id, foe], partners: [partner, 'juno'] }, 12);
      const [f] = s.fighters;
      const out = (who: PlayerIndex) => s.projectiles.filter((p) => p.owner === who).length;
      step(s, input({ special: true }), input({ special: true }));
      for (let k = 0; k < 90 && out(0) === 0 && f.doubleTicks === 0; k++) step(s);
      if (out(0) === 0 && f.doubleTicks === 0) continue;
      thrown++;
      const theirs = out(1);
      enter(f, 'idle');
      f.y = 0;
      s.hitStop = 0;
      expect([id, of(press(s, 0), 'tag').length]).toEqual([id, 1]);
      expect([id, out(0), f.doubleTicks, out(1)]).toEqual([id, 0, 0, theirs]);
    }
    expect(thrown).toBeGreaterThanOrEqual(5);
  });

  it('lets go of whoever is held in the double of the one leaving', () => {
    for (const i of SEATS) {
      const s = team({ fighters: ['nell', 'nell'], partners: ['ibo', 'marlo'] }, 6);
      const f = s.fighters[i];
      const foe = s.fighters[i === 0 ? 1 : 0];
      f.doubleX = foe.x;
      f.doubleZ = foe.z + Math.sign(f.z - foe.z);
      f.doubleTicks = 200;
      press(s, i === 0 ? 1 : 0, input({ attack: true }));
      for (let k = 0; k < 30 && foe.caught === 0; k++) step(s);
      expect(foe.caught).toBeGreaterThan(CAUGHT_TICKS - 2);
      while (s.hitStop > 0) step(s);
      const at = foe.actionTick;
      expect(of(press(s, i), 'tag').length).toBe(1);
      // Their swing goes on from the tick of the change.
      expect([foe.caught, foe.actionTick]).toEqual([0, at + 1]);
    }
  });

  it('is rid of what the foe has fixed to the one leaving, for good', () => {
    for (const i of SEATS) {
      const s = team({ fighters: i === 0 ? ['tamsin', 'ibo'] : ['ibo', 'tamsin'], partners: ['juno', 'marlo'] });
      const f = s.fighters[i];
      const ibo = s.fighters[i === 0 ? 1 : 0];
      ibo.memA = 60;
      ibo.memB = 90;
      ibo.own = f.seeds = 2;
      const events = [...press(s, i), ...run(s, 120)];
      expect(of(events, 'tag').length).toBe(1);
      expect(of(events, 'seedSprout')).toEqual([]);
      expect([ibo.own, f.seeds]).toEqual([0, 0]);
    }
  });

  it('gives nobody the heat of another, and lets it fall no sooner for the rest', () => {
    for (const i of SEATS) {
      const s = team({ fighters: ['juno', 'juno'], partners: ['sable', 'tavi'] });
      const f = s.fighters[i];
      f.heat = 80;
      f.contactAt = s.clock;
      swap(s, i);
      expect(f.heat).toBe(0);
      expect(s.clock - f.contactAt).toBeGreaterThan(HEAT_FALL_DELAY);
      run(s, 700);
      f.tagWait = 0;
      swap(s, i);
      run(s, HEAT_FALL_DELAY - 10);
      expect(f.heat).toBe(80);
      run(s, 20);
      expect(f.heat).toBeLessThan(80);
    }
  });

  it('rests off the court: nothing fills, cools or runs down', () => {
    for (const id of EVERYONE) {
      const other = id === 'juno' ? 'tamsin' : 'juno';
      const s = team({ fighters: [id, 'ibo'], partners: [other, 'nell'] });
      const f = s.fighters[0];
      f.specialCooldown = 100;
      f.dashCooldown = 30;
      if (id === 'juno') f.heat = 80;
      f.contactAt = s.clock;
      press(s, 0);
      const bench = { ...s.bench[0] };
      run(s, 700);
      expect(s.bench[0]).toEqual(bench);
      expect(bench.id).toBe(id);
      expect(bench.dashCooldown).toBe(30);
      back(s, 0);
      if (id === 'juno') expect(f.heat).toBeGreaterThan(70);
    }
  });
});

describe('a lost round', () => {
  for (const i of SEATS) {
    it(`gets the same fighter up, keeps the wait and bars the fallen side only, seat ${i}`, () => {
      const s = team({ fighters: ['tamsin', 'juno'] });
      const f = s.fighters[i];
      const j = i === 0 ? 1 : 0;
      f.tagWait = 100;
      f.hp = 0;
      step(s);
      expect([f.id, f.tagWait > 90, f.fallen > 0]).toEqual([i === 0 ? 'tamsin' : 'juno', true, true]);
      f.tagWait = 0;
      expect(of(swap(s, i), 'tag')).toEqual([]);
      expect(of(press(s, j), 'tag').length).toBe(1);
      // The button again and again from the floor on: the change comes only once they have stood.
      let changed = 0;
      for (let k = 0; k < 200 && changed === 0; k++) {
        f.tagWait = 0;
        const before = f.action;
        changed = of(press(s, i, k % 2 === 0 ? tag : none), 'tag').length;
        if (changed > 0) expect(before).toBe('idle');
      }
      expect(changed).toBe(1);
      expect(f.hp).toBe(f.maxHp);
    });

    it(`leaves what is left of the safety after it to the partner, seat ${i}`, () => {
      const j = i === 0 ? 1 : 0;
      /** The tick after standing up on which the ultimate opens that the other side asks for again and again. */
      const opens = (mine: (k: number) => InputFrame): number => {
        const s = team();
        const f = s.fighters[i];
        f.hp = 0;
        for (let k = 0; k < 200 && !(f.action === 'idle' && f.riseSafe > 0); k++) step(s);
        s.fighters[j].meter = METER_MAX;
        for (let k = 0; k < 90; k++) {
          const theirs = input({ ult: k % 2 === 0 });
          const events = step(s, i === 0 ? mine(k) : theirs, i === 1 ? mine(k) : theirs);
          if (of(events, 'ultWindowOpen').length > 0) return k;
          if (f.riseSafe > 0) expect(f.invulnerable).toBeGreaterThan(0);
        }
        return -1;
      };
      const stays = opens(() => none);
      expect(stays).toBeGreaterThan(30);
      expect(opens((k) => input({ tag: k === 0 }))).toBe(stays);
      // A blow of the partner's own ends it, as it would have ended before.
      expect(opens((k) => input({ tag: k === 0, attack: k === 8 }))).toBeLessThan(12);
    });
  }
});

describe('the ultimate and the copy', () => {
  it('belongs to whoever is on the court', () => {
    const s = team();
    s.fighters[0].meter = METER_MAX;
    swap(s, 0);
    settle(s);
    const events = press(s, 0, input({ ult: true }));
    expect(of(events, 'ultWindowOpen').map((e) => e.who)).toEqual([0]);
    step(s, none, none, { sign: true, shout: true, shoutPower: 1 });
    expect([s.fighters[0].id, s.fighters[0].action]).toEqual(['ibo', 'ultCast']);
    run(s, CINEMATIC_FULL_TICKS);
    expect(s.fighters[1].hp).toBeLessThan(s.fighters[1].maxHp);
  });

  it('copies who waits, and the same inputs give the same match', () => {
    const s = team();
    s.fighters[0].hp = 500;
    swap(s, 0);
    const copy = createMatch(s.config) as SimMatch;
    copyMatch(s, copy);
    expect(copy).toEqual(s);
    expect(copy.bench[0]).not.toBe(s.bench[0]);
    for (const m of [s, copy]) {
      run(m, TAG_TICKS);
      m.fighters[0].tagWait = 0;
      swap(m, 0);
      run(m, 60, input({ attack: true }), input({ special: true }));
    }
    expect(copy).toEqual(s);
  });
});

