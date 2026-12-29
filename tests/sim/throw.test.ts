import { describe, expect, it } from 'vitest';
import type { FighterAction, GameEvent, InputFrame, PlayerIndex } from '../../src/core/types';
import { nextRandom } from '../../src/core/math';
import { enter, isFree, isReeling, isTouchable, startAttack } from '../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, SLIP_MAX, TURN_PER_TICK } from '../../src/sim/constants';
import { stepMatch } from '../../src/sim/match';
import { distance } from '../../src/sim/physics';
import { blankProjectile, other, type SimMatch } from '../../src/sim/state';
import { fight, input, newMatch, of, run, step } from './helpers';

const guard = input({ guard: true });
const light = input({ attack: true });
const both = input({ attack: true, guard: true });
const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;

/** Steps with player `by` giving `a` and the other `b`. */
const as = (s: SimMatch, by: PlayerIndex, a: InputFrame = input(), b: InputFrame = input()): GameEvent[] =>
  by === 0 ? step(s, a, b) : step(s, b, a);

/** Player `by` has just taken hold of the other. */
function caught(s: SimMatch = fight({}, 1.2), by: PlayerIndex = 0): SimMatch {
  const events = as(s, by, both);
  for (let k = 0; k < 6; k++) events.push(...as(s, by));
  expect(of(events, 'grabbed')).toHaveLength(1);
  return s;
}

/** Steps `ticks` on, those of a hit-stop not counted, the other giving `b` on the last. */
function hold(s: SimMatch, ticks: number, b: InputFrame = input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 1; k <= ticks; k++) {
    while (s.hitStop > 0) events.push(...step(s));
    events.push(...as(s, 0, input(), k === ticks ? b : input()));
  }
  return events;
}

describe('asking for a throw', () => {
  it('is light while guarding, or both within 4 ticks in either order', () => {
    const after = (first: InputFrame, wait: number, then: InputFrame): string => {
      const s = fight({}, 8);
      const [me] = s.fighters;
      step(s, first);
      run(s, wait - 1);
      step(s, then);
      return me.move ?? me.action;
    };
    for (const first of [both, guard]) {
      const s = fight({}, 8);
      step(s, first);
      step(s, both);
      expect(s.fighters[0].action).toBe('grab');
    }
    expect(after(guard, 4, light)).toBe('grab');
    expect(after(guard, 5, light)).toBe('light1');
    expect(after(light, 4, guard)).toBe('grab');
    expect(after(light, 5, guard)).toBe('light1');
  });

  it('turns a light attack that has not come out into the throw, and not one that has', () => {
    for (const id of ['tamsin', 'juno'] as const) {
      const s = fight({ fighters: [id, id] }, 8);
      const [me] = s.fighters;
      step(s, light);
      run(s, 3, light);
      const events = step(s, both);
      expect([me.action, me.actionTick]).toEqual(['grab', 0]);
      expect(of(events, 'grab')).toEqual([{ type: 'grab', who: 0 }]);
    }
    const s = fight({}, 8);
    const [me] = s.fighters;
    startAttack(me, 'light1');
    me.actionTick = 9;
    step(s, light);
    step(s, both);
    expect(me.move).toBe('light1');
  });

  it('leaves heavy and special as they are, and the air too', () => {
    for (const [patch, move] of [[{ heavy: true }, 'heavy1'], [{ special: true }, 'special']] as const) {
      const s = fight({}, 8);
      step(s, guard);
      step(s, input({ guard: true, ...patch }));
      expect(s.fighters[0].move).toBe(move);
    }
    const s = fight({}, 8);
    step(s, input({ jump: true }));
    step(s, input({ jump: true, guard: true }));
    step(s, input({ jump: true, guard: true, attack: true }));
    expect(s.fighters[0].move).toBe('air1');
    const events = run(s, 90);
    expect(of(events, 'grab')).toHaveLength(0);
  });
});

describe('the reach', () => {
  it('takes on the seventh tick and misses with 34 ticks in all', () => {
    const s = fight({}, 1.2);
    step(s, both);
    expect(of(run(s, 5), 'grabbed')).toHaveLength(0);
    expect(of(step(s), 'grabbed')).toEqual([{ type: 'grabbed', by: 0, on: 1, x: 0, y: 1.1, z: expect.any(Number) }]);
    const miss = fight({}, 8);
    step(miss, both);
    run(miss, 33);
    expect(miss.fighters[0].action).toBe('grab');
    step(miss);
    expect(miss.fighters[0].action).toBe('idle');
  });

  it('turns to the foe and does not lunge', () => {
    const s = fight({}, 3);
    const [me] = s.fighters;
    me.facing = Math.PI;
    step(s, both);
    run(s, 6);
    // Six ticks of turning, not the whole way at once.
    expect(me.facing).toBeCloseTo(Math.PI - 6 * TURN_PER_TICK, 6);
    expect(me.z).toBeCloseTo(-1.5, 6);
  });

  /** One step with the reach at its first tick. */
  function tries(prepare: (s: SimMatch) => void, gap = 1.2): boolean {
    const s = fight({}, gap);
    const [me] = s.fighters;
    enter(me, 'grab');
    me.actionTick = 5;
    prepare(s);
    return of(step(s), 'grabbed').length === 1;
  }

  it('reaches 1.3 m, level, in front', () => {
    expect(tries(() => {}, 1.3)).toBe(true);
    expect(tries(() => {}, 1.31)).toBe(false);
    // Turned right round, it cannot turn back in time.
    expect(tries((s) => { s.fighters[0].facing = Math.PI; s.fighters[0].actionTick = 6; })).toBe(false);
    expect(tries((s) => { s.fighters[1].y = 0.6; enter(s.fighters[1], 'idle'); })).toBe(false);
  });

  it('takes who stands, walks, lands, guards, sidesteps, rolls or grabs, and no one else', () => {
    const takes: FighterAction[] = ['idle', 'run', 'land', 'guard', 'perfectGuard', 'sidestep', 'roll', 'grab'];
    const all: FighterAction[] = [...takes, 'dash', 'jump', 'fall', 'hit', 'guardHit', 'stagger', 'launched', 'splat', 'down', 'getup', 'slip'];
    for (const action of all) {
      const inAir = action === 'jump' || action === 'fall' || action === 'launched';
      expect([action, tries((s) => {
        const foe = s.fighters[1];
        enter(foe, action, 30);
        foe.actionTick = 3;
        if (inAir) foe.y = 0.3;
      })]).toEqual([action, takes.includes(action)]);
    }
    expect(tries((s) => startAttack(s.fighters[1], 'light1'))).toBe(false);
    expect(tries((s) => { s.fighters[1].invulnerable = 5; })).toBe(false);
  });

  it('takes through the safe ticks of a sidestep and a roll, and a real one of each', () => {
    for (const action of ['sidestep', 'roll'] as const) {
      expect(tries((s) => { enter(s.fighters[1], action); s.fighters[1].actionTick = 4; })).toBe(true);
    }
    // Across, and in toward the grabber.
    for (const way of [{ moveX: -1 }, { moveZ: -1 }]) {
      const s = fight({}, 1.1);
      step(s, both, guard);
      step(s, input(), input({ guard: true, ...way }));
      const events = run(s, 8, input(), guard);
      expect(of(events, 'grabbed')).toHaveLength(1);
    }
  });

  it('is beaten by a jump, a dash and an attack on the same tick', () => {
    for (const patch of [{ jump: true }, { dash: true, moveZ: 1 }]) {
      const s = fight({}, 1.2);
      step(s, both);
      expect(of(run(s, 40, input(), input(patch)), 'grabbed')).toHaveLength(0);
    }
    for (const seat of [0, 1] as const) {
      const s = fight({}, 1.2);
      const grabber = s.fighters[seat];
      const hitter = s.fighters[other(seat)];
      enter(grabber, 'grab');
      grabber.actionTick = 5;
      startAttack(hitter, 'light1');
      hitter.actionTick = 7;
      const events = step(s);
      expect(of(events, 'hit')).toHaveLength(1);
      expect(of(events, 'grabbed')).toHaveLength(0);
    }
    const s = fight({}, 1.2);
    s.projectiles.push({ ...blankProjectile(), id: 1, owner: 1, x: 0, y: 1.1, z: 0, dirZ: -1 });
    enter(s.fighters[0], 'grab');
    s.fighters[0].actionTick = 5;
    expect(of(step(s), 'grabbed')).toHaveLength(0);
  });

  it('breaks when both take each other at once, whichever seat', () => {
    const s = fight({ fighters: ['juno', 'juno'] }, 1.2);
    const [a, b] = s.fighters;
    step(s, both, both);
    const events = run(s, 6);
    expect(of(events, 'throwBreak')).toHaveLength(1);
    expect(of(events, 'grabbed')).toHaveLength(0);
    expect([a.action, b.action]).toEqual(['idle', 'idle']);
    run(s, 12);
    expect(a.z).toBeCloseTo(-b.z, 10);
    expect(distance(a, b)).toBeCloseTo(3.2, 6);
    expect([a.hp, b.hp]).toEqual([1100, 1100]);
  });

  it('treats both seats alike', () => {
    for (const seat of [0, 1] as const) {
      const s = caught(fight({ fighters: ['juno', 'juno'] }, 1.2), seat);
      expect([s.fighters[seat].action, s.fighters[other(seat)].action]).toEqual(['throwing', 'held']);
    }
  });
});

describe('the hold', () => {
  it('draws them in over 4 ticks and then stands still for 6, alike from both seats', () => {
    for (const seat of [0, 1] as const) {
      const s = caught(fight({ fighters: ['juno', 'juno'] }, 1.3), seat);
      const [a, b] = s.fighters;
      const me = s.fighters[seat];
      const stood = [me.x, me.z];
      // On the tick of the catch nothing has moved and nothing is held back.
      expect(distance(a, b)).toBeCloseTo(1.3, 10);
      expect(s.hitStop).toBe(0);
      const ticks = [[1.2, 0, 1], [1.1, 0, 2], [1, 0, 3], [0.9, 6, 4], [0.9, 5, 4], [0.9, 4, 4], [0.9, 3, 4], [0.9, 2, 4], [0.9, 1, 4], [0.9, 0, 4], [0.9, 0, 5], [0.9, 0, 6]];
      for (const [gap, stop, held] of ticks) {
        step(s);
        expect(distance(a, b)).toBeCloseTo(gap!, 5);
        expect([s.hitStop, a.actionTick, b.actionTick]).toEqual([stop, held, held]);
        expect([me.x, me.z]).toEqual([expect.closeTo(stood[0]!, 5), expect.closeTo(stood[1]!, 5)]);
      }
    }
  });

  it('does so at the wall, where both make room, and from on top of each other', () => {
    for (const seat of [0, 1] as const) {
      const s = fight({ fighters: ['juno', 'juno'] }, 1.2);
      const me = s.fighters[seat];
      const foe = s.fighters[other(seat)];
      // The one who takes hold has the wall at the side, the other is in the corner of it.
      Object.assign(me, { x: LIMIT - 0.02, z: 0 });
      Object.assign(foe, { x: Math.sqrt(LIMIT ** 2 - 1.2 ** 2), z: 1.2 });
      caught(s, seat);
      const steps: number[] = [];
      for (let t = 0; t < 5; t++) {
        const { x, z } = foe;
        step(s);
        expect(s.hitStop).toBe([0, 0, 0, 6, 5][t]);
        steps.push(Math.hypot(foe.x - x, foe.z - z));
        for (const f of s.fighters) expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(LIMIT + 1e-9);
      }
      for (const way of steps.slice(0, 4)) expect(way).toBeCloseTo(steps[0]!, 4);
      expect(steps[0]).toBeGreaterThan(0.05);
      expect(steps[4]).toBeCloseTo(0, 4);
      expect(distance(me, foe)).toBeCloseTo(0.9, 5);
    }
    // Taken in the middle of rolling through.
    const s = fight({}, 1.2);
    const [me, foe] = s.fighters;
    foe.z = me.z + 0.3;
    enter(foe, 'roll');
    foe.actionTick = 5;
    foe.rollX = foe.rollZ = 0;
    enter(me, 'grab');
    me.actionTick = 5;
    expect(of(step(s), 'grabbed')).toHaveLength(1);
    for (const gap of [0.45, 0.6, 0.75, 0.9, 0.9]) {
      step(s);
      expect(distance(me, foe)).toBeCloseTo(gap, 5);
    }
  });

  it('has them face to face, still, and out of everything', () => {
    const s = fight({}, 1.1);
    s.fighters[1].pushTicks = 9;
    s.fighters[1].vx = 1;
    caught(s);
    const [me, foe] = s.fighters;
    expect([me.facing, foe.facing]).toEqual([0, expect.closeTo(Math.PI)]);
    expect([foe.vx, foe.vz, foe.pushTicks, s.hitStop]).toEqual([0, 0, 4, 0]);
    for (const f of s.fighters) expect([isTouchable(f), isReeling(f)]).toEqual([false, false]);
    expect(isFree(foe)).toBe(false);
    s.projectiles.push({ ...blankProjectile(), id: 1, owner: 0, x: 0, y: 1.1, z: foe.z });
    foe.meter = me.meter = 100;
    hold(s, 1, input({ guard: true, ult: true, jump: true, dash: true }));
    expect([foe.action, s.phase, foe.hp, foe.slips]).toEqual(['held', 'fight', foe.maxHp, SLIP_MAX]);
  });

  it('throws on tick 22 for 90, and the thrower is free after 40', () => {
    const s = caught(fight({ power: [1.2, 1] }, 1.2));
    const [me, foe] = s.fighters;
    me.meter = foe.meter = 0;
    const before = hold(s, 21);
    expect(of(before, 'thrown')).toHaveLength(0);
    const events = step(s);
    expect(of(events, 'thrown')).toEqual([expect.objectContaining({ by: 0, on: 1, damage: 108 })]);
    expect([foe.action, foe.hp, me.comboHits, foe.hitsTaken, s.hitStop]).toEqual(['launched', foe.maxHp - 108, 0, 0, 9]);
    expect(me.meter).toBeCloseTo(8, 0);
    expect(foe.meter).toBeCloseTo(3, 0);
    const from = me.z + 0.9;
    const rest: GameEvent[] = [];
    for (let k = 0; k < 17; k++) rest.push(...hold(s, 1));
    expect(me.action).toBe('throwing');
    hold(s, 1);
    expect(me.action).toBe('idle');
    rest.push(...run(s, 20));
    expect(of(rest, 'land')).toEqual([{ type: 'land', who: 1, hard: true }]);
    expect(foe.action).toBe('down');
    expect(foe.z - from).toBeCloseTo(2.5, 1);
  });

  it('cannot be hit or slipped on the way down', () => {
    const s = caught();
    const foe = s.fighters[1];
    hold(s, 22);
    while (s.hitStop > 0) step(s);
    s.projectiles.push({ ...blankProjectile(), id: 1, owner: 0, x: foe.x, y: foe.y + 1.1, z: foe.z });
    const events = step(s, input(), guard);
    expect(of(events, 'hit')).toHaveLength(0);
    expect(of(events, 'slip')).toHaveLength(0);
    expect(isTouchable(foe)).toBe(false);
  });

  it('breaks on a new press within 10 ticks, and not after', () => {
    // On the first tick they have not been drawn in yet.
    for (const [tick, out, apart] of [[1, true, 3.2], [4, true, 2.975], [10, true, 2.9], [11, false, 0]] as const) {
      const s = caught();
      const [me, foe] = s.fighters;
      const events = hold(s, tick, both);
      events.push(...run(s, 30));
      expect(of(events, 'throwBreak')).toHaveLength(out ? 1 : 0);
      expect(of(events, 'thrown')).toHaveLength(out ? 0 : 1);
      if (out) {
        expect([me.hp, foe.hp]).toEqual([me.maxHp, foe.maxHp]);
        expect(distance(me, foe)).toBeCloseTo(apart, 5);
      }
    }
  });

  it('leaves both free on the same tick after a break, with no freeze left of one while they are drawn in', () => {
    for (const seat of [0, 1] as const) for (const tick of [1, 2, 3, 4]) {
      const s = caught(fight({ fighters: ['juno', 'juno'] }, 1.2), seat);
      for (let k = 1; k < tick; k++) step(s);
      as(s, seat, input(), both);
      expect(s.fighters.map((f) => [f.action, f.actionTick])).toEqual([['idle', 0], ['idle', 0]]);
      expect(s.hitStop, `tick ${tick}`).toBe(0);
      step(s, input({ jump: true }), input({ jump: true }));
      expect(s.fighters.map((f) => f.action)).toEqual(['jump', 'jump']);
    }
  });

  it('breaks on any press during the freeze, on the first tick after it', () => {
    for (const seat of [0, 1] as const) for (let frozen = 1; frozen <= 6; frozen++) {
      const s = caught(fight({ fighters: ['juno', 'juno'] }, 1.2), seat);
      hold(s, 4);
      const events: GameEvent[] = [];
      for (let k = 1; k <= 6; k++) events.push(...as(s, seat, input(), k === frozen ? both : input()));
      expect([s.hitStop, of(events, 'throwBreak').length]).toEqual([0, 0]);
      expect(of(step(s), 'throwBreak'), `frozen tick ${frozen}`).toHaveLength(1);
      expect(s.hitStop).toBe(0);
    }
  });

  it('breaks with guard then light, light then guard, or both', () => {
    for (const presses of [[guard, both], [light, guard], [both]]) {
      const s = caught();
      const events: GameEvent[] = [];
      for (const b of presses) events.push(...step(s, input(), b));
      events.push(...run(s, 12));
      expect(of(events, 'throwBreak')).toHaveLength(1);
    }
    // A plain light press is no throw.
    const s = caught();
    const events = hold(s, 2, light);
    events.push(...run(s, 30));
    expect(of(events, 'thrown')).toHaveLength(1);
  });

  it('does not count what was pressed or held before the catch', () => {
    const s = fight({}, 1.2);
    enter(s.fighters[1], 'roll');
    step(s, both, both);
    const events = run(s, 6, input(), both);
    expect(of(events, 'grabbed')).toHaveLength(1);
    events.push(...run(s, 3, input(), both));
    events.push(...run(s, 40));
    expect(of(events, 'throwBreak')).toHaveLength(0);
    expect(of(events, 'thrown')).toHaveLength(1);
  });

  it('keeps both inside the wall, and the thrown does not stick to it', () => {
    for (const way of [1, -1]) {
      const s = fight({}, 1.2);
      const [me, foe] = s.fighters;
      me.z = way * (LIMIT - (way > 0 ? 1.2 : 0));
      foe.z = way > 0 ? LIMIT : -LIMIT + 1.2;
      me.z = way > 0 ? LIMIT - 1.2 : -LIMIT;
      if (way < 0) { me.z = -LIMIT + 1.2; foe.z = -LIMIT; me.facing = Math.PI; }
      caught(s);
      const events: GameEvent[] = [];
      for (let k = 0; k < 90; k++) {
        events.push(...step(s));
        for (const f of s.fighters) expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(LIMIT + 1e-9);
      }
      expect(of(events, 'splat')).toHaveLength(0);
      expect(of(events, 'thrown')).toHaveLength(1);
    }
  });

  it('ends a round, and leaves nobody held or throwing', () => {
    const s = caught();
    s.fighters[1].hp = 40;
    const events = run(s, 350);
    expect(of(events, 'roundLost')).toEqual([{ type: 'roundLost', who: 1, round: 2, onTime: false }]);
    for (const f of s.fighters) expect(f.action).toBe('idle');
  });

  it('lets go when time runs out', () => {
    for (const ticks of [3, 25]) {
      const s = caught();
      hold(s, ticks);
      while (s.hitStop > 0) step(s);
      s.config.roundsToWin = 1;
      // The thrower has less to lose, so the clock goes against them.
      s.fighters[0].hp -= 1;
      s.timer = 1;
      const events = step(s);
      expect(of(events, 'timeUp')).toHaveLength(1);
      expect(s.fighters.map((f) => f.action)).not.toContain('held');
      const rest = [...events, ...run(s, 100)];
      expect(of(rest, 'roundEnd')).toHaveLength(1);
      expect(of(rest, 'thrown')).toHaveLength(0);
      for (const f of s.fighters) expect(['win', 'lose', 'down', 'idle']).toContain(f.action);
    }
  });

  it('cannot take again while the thrown gets up', () => {
    const s = caught();
    run(s, 22 + 30);
    const [me, foe] = s.fighters;
    for (let k = 0; k < 300 && foe.action !== 'idle'; k++) step(s);
    me.x = foe.x;
    me.z = foe.z - 1.1;
    me.facing = 0;
    step(s, both, input({ jump: true }));
    expect(of(run(s, 8), 'grabbed')).toHaveLength(0);
  });
});

/** Buttons and stick that change every few ticks, the same for the same seed. */
function storm(seed: number): (out: InputFrame) => void {
  const holder = { rng: seed };
  let wait = 0;
  return (out) => {
    if (wait-- > 0) return;
    wait = Math.floor(nextRandom(holder) * 8);
    const way = Math.floor(nextRandom(holder) * 12);
    const length = way > 7 ? 0 : nextRandom(holder) < 0.7 ? 1 : nextRandom(holder);
    out.moveX = Math.sin((way * Math.PI) / 4) * length;
    out.moveZ = Math.cos((way * Math.PI) / 4) * length;
    out.jump = nextRandom(holder) < 0.12;
    out.attack = nextRandom(holder) < 0.3;
    out.heavy = nextRandom(holder) < 0.12;
    out.special = nextRandom(holder) < 0.06;
    out.dash = nextRandom(holder) < 0.08;
    out.guard = nextRandom(holder) < 0.4;
    out.ult = nextRandom(holder) < 0.02;
  };
}

/** Plays the storm and returns what happened and how it ended. */
function weather(seed: number, ticks: number): { counts: Record<string, number>; end: string; longest: number } {
  const s = newMatch({ seed, roundSeconds: 30 });
  let match = s;
  const inputs: [InputFrame, InputFrame] = [input(), input()];
  const players = [storm(seed), storm(seed + 100)];
  const counts: Record<string, number> = {};
  const since = [0, 0];
  const was = ['', ''];
  const last = [0, 0];
  let longest = 0;
  for (let k = 0; k < ticks; k++) {
    players[0]!(inputs[0]);
    players[1]!(inputs[1]);
    for (const e of stepMatch(match, inputs, null)) counts[e.type] = (counts[e.type] ?? 0) + 1;
    for (let i = 0; i < 2; i++) {
      const f = match.fighters[i as PlayerIndex];
      if (![f.x, f.y, f.z, f.vx, f.vy, f.vz, f.facing, f.hp, f.meter, f.guardStamina].every(Number.isFinite)) throw new Error(`not finite at ${k}`);
      if (Math.hypot(f.x, f.z) > LIMIT + 1e-6) throw new Error(`outside the wall at ${k}`);
      const now = `${match.round} ${f.action} ${f.move}`;
      // Only time in which the fight goes on counts, and a blow that starts the action anew starts it again.
      if (now !== was[i] || f.actionTick < last[i]! || match.phase !== 'fight') since[i] = 0;
      else since[i]!++;
      was[i] = now;
      last[i] = f.actionTick;
      longest = Math.max(longest, since[i]!);
    }
    if (match.phase === 'matchEnd') match = newMatch({ seed: seed + k, roundSeconds: 30 });
  }
  return { counts, end: JSON.stringify(match.fighters), longest };
}

describe('a storm of inputs', () => {
  // Blind presses break a throw about once in 80,000 ticks.
  it('breaks nothing over 200,000 ticks, and uses every new move', () => {
    const { counts, longest } = weather(7, 200_000);
    expect(longest).toBeLessThan(300);
    for (const type of ['sidestep', 'roll', 'grab', 'grabbed', 'thrown', 'throwBreak', 'ko', 'roundStart']) {
      expect(counts[type] ?? 0, type).toBeGreaterThan(0);
    }
  });

  it('gives the same match for the same inputs', () => {
    expect(weather(11, 4000)).toEqual(weather(11, 4000));
  });
});
