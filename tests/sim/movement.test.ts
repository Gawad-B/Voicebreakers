import { describe, expect, it } from 'vitest';
import { ARENA_RADIUS, FIGHTER_RADIUS } from '../../src/sim/constants';
import type { FighterAction } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { fight, input, newMatch, of, run, step } from './helpers';

const gap = (s: ReturnType<typeof fight>): number => Math.hypot(s.fighters[1].x - s.fighters[0].x, s.fighters[1].z - s.fighters[0].z);

describe('movement and flow', () => {
  it('starts 3.5 m either side and announces the round and the fight', () => {
    const s = newMatch();
    expect([s.fighters[0].z, s.fighters[1].z, s.fighters[1].facing]).toEqual([-3.5, 3.5, Math.PI]);
    expect(of(step(s), 'roundStart')).toHaveLength(1);
    const rest = run(s, 89);
    expect(of(rest, 'fightStart')).toHaveLength(1);
    expect(s.phase).toBe('fight');
  });

  it('reaches full run speed in about 6 ticks', () => {
    const s = fight({}, 10);
    run(s, 6, input({ moveX: 1 }), input({ moveX: 1 }));
    expect(Math.hypot(s.fighters[0].vx, s.fighters[0].vz)).toBeCloseTo(7.2, 1);
    expect(Math.hypot(s.fighters[1].vx, s.fighters[1].vz)).toBeCloseTo(6.4, 1);
    expect(s.fighters[0].action).toBe('run');
  });

  it('dashes 14 ticks, untouchable on ticks 2 to 9, with a cooldown', () => {
    const s = fight({}, 10);
    const f = s.fighters[0];
    const events = step(s, input({ dash: true, moveX: 1 }));
    expect(of(events, 'dash')).toHaveLength(1);
    const safe: number[] = [];
    for (let k = 1; k <= 13; k++) {
      step(s);
      if (f.invulnerable > 0) safe.push(f.actionTick);
    }
    expect(safe).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(f.x).toBeGreaterThan(3);
    step(s);
    expect(f.action).not.toBe('dash');
    step(s, input({ dash: true }));
    expect(f.action).not.toBe('dash');
    run(s, 20);
    step(s, input({ dash: true }));
    expect(f.action).toBe('dash');
  });

  it('jumps at 8.5 m/s, falls under gravity and lands once', () => {
    const s = fight({}, 10);
    const events = step(s, input({ jump: true }));
    expect(of(events, 'jump')).toHaveLength(1);
    expect(s.fighters[0].vy).toBeCloseTo(8.5 - 24 / 60);
    const rest = run(s, 60);
    expect(of(rest, 'land')).toEqual([{ type: 'land', who: 0, hard: false }]);
    expect(s.fighters[0].y).toBe(0);
  });

  it('never overlaps or leaves the arena', () => {
    const s = fight({}, 6);
    for (let k = 0; k < 400; k++) {
      const towardWall = input({ moveZ: 1 });
      step(s, towardWall, k < 200 ? input({ moveZ: -1 }) : towardWall);
      expect(gap(s)).toBeGreaterThanOrEqual(FIGHTER_RADIUS * 2);
      for (const f of s.fighters) expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(ARENA_RADIUS - FIGHTER_RADIUS + 1e-9);
    }
  });

  it('keeps every number finite whatever the stick says', () => {
    const actions: FighterAction[] = ['idle', 'run', 'dash', 'jump', 'fall', 'land', 'attack', 'guard', 'hit', 'launched', 'getup'];
    for (const [moveX, moveZ] of [[Infinity, 0], [-Infinity, Infinity], [NaN, 1], [1e308, 1e308], [Infinity, NaN]] as const) {
      for (const action of actions) {
        for (const extra of [{}, { dash: true }, { attack: true }, { jump: true }]) {
          const s = fight({}, 4);
          const [f] = s.fighters;
          if (action === 'attack') startAttack(f, 'light1');
          else enter(f, action, 5);
          if (action === 'jump' || action === 'fall' || action === 'launched') f.y = 1;
          run(s, 40, input({ moveX, moveZ, ...extra }));
          for (const value of [f.x, f.y, f.z, f.vx, f.vy, f.vz, f.facing]) expect(value).toSatisfy(Number.isFinite);
        }
      }
    }
  });

  it('raises a guard from a run at once', () => {
    const s = fight({}, 10);
    run(s, 10, input({ moveX: 1 }));
    step(s, input({ moveX: 1, guard: true }));
    expect(s.fighters[0].action).toBe('guard');
  });
});
