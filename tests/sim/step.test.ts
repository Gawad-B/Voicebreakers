import { describe, expect, it } from 'vitest';
import type { FighterId, InputFrame, MoveSlot, PlayerIndex } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import {
  ARENA_RADIUS, FIGHTER_RADIUS, GUARD_REFILL_DELAY, ROLL_COST, SIDESTEP_MOST, TOUCH_DISTANCE,
} from '../../src/sim/constants';
import { distance, yawTo } from '../../src/sim/physics';
import { blankProjectile, other, type SimMatch } from '../../src/sim/state';
import { fight, input, of, run, step } from './helpers';
import { made, MADE } from './made';

const guard = input({ guard: true });
const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;

/** A direction as a player sees it, for either seat standing as `fight` places them. */
function stick(seat: PlayerIndex, ahead: number, left: number, patch: Partial<InputFrame> = {}): InputFrame {
  const k = seat === 0 ? 1 : -1;
  return input({ moveX: left * k, moveZ: ahead * k, guard: true, ...patch });
}

/** Raises the guard, then presses a direction, and returns the events of that tick. */
function press(s: SimMatch, seat: PlayerIndex, ahead: number, left: number) {
  step(s, seat === 0 ? guard : input(), seat === 1 ? guard : input());
  const way = stick(seat, ahead, left);
  return step(s, seat === 0 ? way : input(), seat === 1 ? way : input());
}

describe('a direction pressed while guarding', () => {
  it('sidesteps across and rolls along the line, for both seats', () => {
    for (const seat of [0, 1] as const) {
      for (const [ahead, left, action, side] of [
        [0, 1, 'sidestep', 1], [0, -1, 'sidestep', -1], [1, 0, 'roll', 1], [-1, 0, 'roll', -1],
        [0.71, 0.7, 'roll', 1], [0.69, 0.72, 'sidestep', 1], [-0.71, -0.7, 'roll', -1],
      ] as const) {
        const s = fight({}, 5);
        const events = press(s, seat, ahead, left);
        const f = s.fighters[seat];
        expect([f.action, f.stepSide]).toEqual([action, side]);
        expect(of(events, action)).toEqual([{ type: action, who: seat, side }]);
      }
    }
  });

  it('does nothing when someone walks into a guard', () => {
    const s = fight({}, 8);
    run(s, 20, input({ moveX: 1 }));
    run(s, 20, input({ moveX: 1, guard: true }));
    expect(s.fighters[0].action).toBe('guard');
    // Nor when both arrive on one tick.
    run(s, 5);
    step(s, input({ moveX: 1, guard: true }));
    expect(s.fighters[0].action).toBe('guard');
  });

  it('counts a slow stick once it passes 0.6 and wants it back under 0.3 before the next', () => {
    const s = fight({}, 8);
    const [me] = s.fighters;
    step(s, guard);
    for (const x of [0.2, 0.35, 0.5, 0.6]) {
      step(s, input({ moveX: x, guard: true }));
      expect(me.action).toBe('guard');
    }
    step(s, input({ moveX: 0.65, guard: true }));
    expect(me.action).toBe('sidestep');
    run(s, 30, input({ moveX: 0.65, guard: true }));
    expect(me.action).toBe('guard');
    step(s, input({ moveX: 0.4, guard: true }));
    step(s, input({ moveX: 1, guard: true }));
    expect(me.action).toBe('guard');
    step(s, input({ moveX: 0.2, guard: true }));
    step(s, input({ moveX: 1, guard: true }));
    expect(me.action).toBe('sidestep');
  });

  it('is remembered until free, and used only with the guard still held', () => {
    for (const [held, action] of [[true, 'sidestep'], [false, 'idle']] as const) {
      const s = fight({}, 8);
      const [me] = s.fighters;
      step(s, guard);
      enter(me, 'guardHit', 8);
      step(s, input({ moveX: 1, guard: true }));
      run(s, 10, input({ guard: held }));
      expect(me.action).toBe(action);
    }
  });
});

describe('sidestep', () => {
  it('goes 1.8 m round the foe in 18 ticks, quick at first, facing them', () => {
    const s = fight({}, 4);
    const [me, foe] = s.fighters;
    press(s, 0, 0, 1);
    const steps: number[] = [];
    let { x, z } = me;
    steps.push(Math.hypot(x, z + 2));
    for (let t = 1; t < 18; t++) {
      step(s, guard);
      steps.push(Math.hypot(me.x - x, me.z - z));
      ({ x, z } = me);
      expect(me.action).toBe('sidestep');
      expect(me.facing).toBeCloseTo(yawTo(me, foe), 10);
      expect(distance(me, foe)).toBeCloseTo(4, 6);
    }
    expect(steps.reduce((a, b) => a + b, 0)).toBeCloseTo(1.8, 2);
    for (let t = 1; t < 18; t++) expect(steps[t]!).toBeLessThan(steps[t - 1]!);
    expect(me.x).toBeGreaterThan(1.6);
    step(s, guard);
    expect(me.action).toBe('guard');
  });

  it('never goes more than 80 degrees round', () => {
    const s = fight({}, 0.95);
    const [me, foe] = s.fighters;
    press(s, 0, 0, 1);
    run(s, 17, guard);
    const from = Math.PI;
    const to = Math.atan2(me.x - foe.x, me.z - foe.z);
    expect(from - to).toBeCloseTo(SIDESTEP_MOST, 6);
  });

  it('moves both alike when both step at once', () => {
    const s = fight({}, 3);
    const [a, b] = s.fighters;
    step(s, guard, guard);
    step(s, stick(0, 0, 1), stick(1, 0, 1));
    run(s, 15, guard, guard);
    expect(a.x).toBeCloseTo(-b.x, 10);
    expect(a.z).toBeCloseTo(-b.z, 10);
  });

  it('stays inside the wall', () => {
    const s = fight({}, 3);
    const [me, foe] = s.fighters;
    me.x = LIMIT;
    me.z = 0;
    foe.x = LIMIT - 3;
    foe.z = 0;
    step(s, guard);
    step(s, input({ moveZ: 1, guard: true }));
    for (let t = 0; t < 18; t++) {
      step(s, guard);
      expect(Math.hypot(me.x, me.z)).toBeLessThanOrEqual(LIMIT + 1e-9);
    }
  });

  it('can be left from tick 11, and not by the guard that was held all along', () => {
    const at = (tick: number, then: InputFrame): string => {
      const s = fight({}, 6);
      const [me] = s.fighters;
      press(s, 0, 0, 1);
      run(s, tick - 1, guard);
      step(s, then);
      return me.move ?? me.action;
    };
    expect(at(10, input({ dash: true }))).toBe('sidestep');
    expect(at(11, input({ dash: true }))).toBe('dash');
    expect(at(11, input({ attack: true }))).toBe('light1');
    expect(at(11, input({ attack: true, guard: true }))).toBe('grab');
    expect(at(11, input({ heavy: true, guard: true }))).toBe('heavy1');
    expect(at(11, input({ jump: true }))).toBe('jump');
    expect(at(11, input({ moveX: 1 }))).toBe('run');
    expect(at(11, guard)).toBe('sidestep');
    expect(at(11, input({ moveX: 1, guard: true }))).toBe('sidestep');
    // A guard raised anew is a guard.
    const s = fight({}, 6);
    const [me] = s.fighters;
    press(s, 0, 0, 1);
    run(s, 10);
    step(s, guard);
    expect(me.action).toBe('guard');
  });

  it('asks a rule of one\'s own once a tick, also on the tick it is left', () => {
    for (const [leave, action] of [[input({ moveX: 1 }), 'run'], [guard, 'guard'], [input(), 'sidestep']] as const) {
      const asked: number[] = [];
      made({ control: (s, i) => { if (i === 0) asked.push(s.tick); return false; } });
      const s = fight(MADE, 6);
      press(s, 0, 0, 1);
      run(s, 10);
      asked.length = 0;
      step(s, leave);
      expect(s.fighters[0].action).toBe(action);
      expect(asked, action).toEqual([s.tick]);
      run(s, 20, leave);
      expect(asked.filter((tick, k) => tick === asked[k - 1]), action).toEqual([]);
    }
  });
});

describe('roll', () => {
  it('covers 3.4 m in 28 ticks in a straight line and does nothing else meanwhile', () => {
    for (const [ahead, facing] of [[1, 0], [-1, 0]] as const) {
      const s = fight({}, 8);
      const [me] = s.fighters;
      press(s, 0, ahead, 0);
      for (let t = 1; t < 28; t++) {
        step(s, input({ attack: t === 5, dash: t === 6, jump: t === 7, moveX: 1 }));
        expect(me.action).toBe('roll');
        expect(me.facing).toBeCloseTo(facing, 10);
      }
      expect(me.z).toBeCloseTo(-4 + 3.4 * ahead, 6);
      expect(me.x).toBe(0);
      step(s);
      expect(me.action).toBe('idle');
    }
  });

  it('passes through the foe, then turns to them', () => {
    const s = fight({}, 1.2);
    const [me, foe] = s.fighters;
    press(s, 0, 1, 0);
    run(s, 27);
    expect(me.z).toBeGreaterThan(foe.z);
    expect(foe.z).toBeCloseTo(0.6, 10);
    step(s);
    expect(Math.abs(me.facing)).toBeCloseTo(Math.PI, 10);
  });

  it('is parted from a foe it ends inside of', () => {
    const s = fight({}, 3.4);
    const [me, foe] = s.fighters;
    press(s, 0, 1, 0);
    run(s, 40);
    expect(distance(me, foe)).toBeGreaterThanOrEqual(TOUCH_DISTANCE);
  });

  it('is stopped by the wall', () => {
    const s = fight({}, 3);
    const [me, foe] = s.fighters;
    me.z = -LIMIT + 1;
    foe.z = -LIMIT + 4;
    press(s, 0, -1, 0);
    run(s, 27);
    expect(me.z).toBeCloseTo(-LIMIT, 9);
  });

  it('costs 15 guard stamina and holds back the refill, and needs it and a whole guard', () => {
    const s = fight({}, 8);
    const [me] = s.fighters;
    press(s, 0, -1, 0);
    expect(me.guardStamina).toBe(100 - ROLL_COST);
    run(s, GUARD_REFILL_DELAY - 2);
    expect(me.guardStamina).toBe(100 - ROLL_COST);
    run(s, 10);
    expect(me.guardStamina).toBeGreaterThan(100 - ROLL_COST);
    for (const [stamina, broken] of [[14.9, false], [50, true]] as const) {
      const low = fight({}, 8);
      const [f] = low.fighters;
      f.guardStamina = stamina;
      f.guardBroken = broken;
      f.blockAt = low.clock;
      const events = press(low, 0, 1, 0);
      expect(f.action).toBe('guard');
      expect(of(events, 'roll')).toHaveLength(0);
    }
  });
});

/** The defender is put into the move at tick `tick` as an attack reaches them. */
function meets(action: 'sidestep' | 'roll', tick: number, move: MoveSlot, id: FighterId = 'tamsin'): boolean {
  const s = fight({ fighters: [id, 'juno'] }, 1.2);
  const [me, foe] = s.fighters;
  startAttack(me, move);
  const def = { light1: 8, light3: 10, special: 12, blast: 12 }[move as 'light1'];
  me.actionTick = (id === 'juno' && move === 'light1' ? 6 : def) - 1;
  enter(foe, action);
  foe.actionTick = tick - 1;
  return of(step(s), 'hit').length === 1;
}

describe('what a sidestep and a roll are safe from', () => {
  it('lets attacks pass on ticks 2 to 9 of a sidestep and 3 to 19 of a roll', () => {
    for (let t = 0; t < 18; t++) expect(meets('sidestep', t, 'light1')).toBe(t < 2 || t > 9);
    for (let t = 0; t < 28; t++) expect(meets('roll', t, 'light1')).toBe(t < 3 || t > 19);
  });

  it('is caught by a move that reaches round, but only while stepping', () => {
    for (const [move, id] of [['light3', 'tamsin'], ['blast', 'juno']] as const) {
      expect(meets('sidestep', 5, move, id)).toBe(true);
      expect(meets('roll', 5, move, id)).toBe(false);
    }
    expect(meets('sidestep', 5, 'special', 'juno')).toBe(false);
  });

  it('lets the thrown pendulum pass', () => {
    for (const [action, tick, hits] of [['sidestep', 5, 0], ['sidestep', 12, 1], ['roll', 5, 0], ['roll', 22, 1]] as const) {
      const s = fight({}, 4);
      const foe = s.fighters[other(0)];
      s.projectiles.push({ ...blankProjectile(), id: 1, x: 0, y: 1.1, z: foe.z - 0.8 });
      enter(foe, action);
      foe.actionTick = tick - 1;
      expect(of(step(s), 'hit')).toHaveLength(hits);
    }
  });

  it('delays the catch of an ultimate opener', () => {
    const s = fight({ controllers: ['cpu', 'human'] }, 1.5);
    const [me, foe] = s.fighters;
    me.meter = 100;
    step(s, input({ ult: true }));
    me.actionTick = 23;
    enter(foe, 'roll');
    foe.actionTick = 4;
    step(s);
    expect(s.phase).toBe('ultOpener');
  });
});
