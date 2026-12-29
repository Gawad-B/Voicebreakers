import { describe, expect, it } from 'vitest';
import { SABLE_STYLE } from '../../src/characters/sable';
import { FIGHTERS } from '../../src/sim/fighters';

describe("Sable's umbrella", () => {
  const open = SABLE_STYLE.open!;

  it('is open behind a guard, after a win and at the end of the great thrust', () => {
    for (const action of ['guard', 'guardHit', 'perfectGuard', 'aftermath'] as const) expect(open(action, null, 0), action).toBe(true);
    expect([open('finish', null, 0.55), open('finish', null, 0.66)]).toEqual([false, true]);
    expect([open('win', null, 0), open('win', null, 30)]).toEqual([false, true]);
    expect([open('intro', null, 0), open('intro', null, 60)]).toEqual([true, false]);
  });

  it('opens with the first tick the last light blow can hit and shuts before it is over', () => {
    const { startup, active, recovery } = FIGHTERS.sable.moves.light4!;
    const end = startup + active + recovery;
    const ticks = Array.from({ length: end + 1 }, (_, t) => open('attack', 'light4', t));
    expect(ticks.indexOf(true)).toBe(startup);
    expect(ticks.lastIndexOf(true)).toBe(end - 7);
  });

  it('turns once on a perfect guard and at no other time', () => {
    const spin = SABLE_STYLE.spin!;
    expect([spin('perfectGuard', 0), spin('perfectGuard', 40), spin('guard', 10)]).toEqual([0, Math.PI * 2, 0]);
  });

  it('looks at the sky now and then while waiting, and back', () => {
    const glance = SABLE_STYLE.glance!;
    expect([glance(0), glance(2), glance(8)]).toEqual([0, 0, 0]);
    expect(glance(4.9)).toBeCloseTo(-0.5, 9);
  });

  it('stays shut otherwise', () => {
    expect([open('attack', 'light1', 10), open('idle', null, 5), open('held', null, 5)]).toEqual([false, false, false]);
  });
});
