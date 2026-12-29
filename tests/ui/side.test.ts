import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FighterState } from '../../src/core/types';
import { specialReady } from '../../src/sim/actions';
import { NO_BEAT, SPECIAL_COOLDOWN } from '../../src/sim/constants';
import { ON_BEAT } from '../../src/sim/traits/odalys';
import { hudSide } from '../../src/ui/hud/side';
import { newMatch } from '../sim/helpers';
import { FakeElement, fakePage } from './fakeDom';

const dial = vi.hoisted(() => ({ special: [] as number[], beat: [] as boolean[] }));

vi.mock('../../src/ui/hud/gauge', async (original) => ({
  ...await original<typeof import('../../src/ui/hud/gauge')>(),
  gauge: () => ({
    el: new FakeElement(), set: (_meter: number, special: number) => { dial.special.push(special); },
    setKind: () => {}, setOwn: () => {}, setPrompt: () => {}, setBeat: (on: boolean) => { dial.beat.push(on); },
  }),
}));

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

describe('the dial of the special', () => {
  it('is full whenever the special may start, and else shows how much of the wait is over', () => {
    const [f] = newMatch().fighters;
    const side = hudSide(0);
    const shows = (cooldown: number, ready?: boolean): number => {
      f.specialCooldown = cooldown;
      side.update(f, 0, 2, true, 'juno', ready);
      return dial.special.at(-1)!;
    };
    expect(shows(SPECIAL_COOLDOWN, true)).toBe(1);
    expect(shows(SPECIAL_COOLDOWN / 4, true)).toBe(1);
    expect(shows(SPECIAL_COOLDOWN / 4, false)).toBeCloseTo(0.75, 10);
    // Without word from the rules it goes by the wait alone.
    expect(shows(0)).toBe(1);
    expect(shows(SPECIAL_COOLDOWN)).toBe(0);
    expect(shows(SPECIAL_COOLDOWN / 2)).toBeCloseTo(0.5, 10);
  });

  it('goes by the wait that has begun, however long that one is', () => {
    const [f] = newMatch().fighters;
    const side = hudSide(0);
    const shows = (cooldown: number): number => {
      f.specialCooldown = cooldown;
      side.update(f, 0, 2, true, 'juno', false);
      return dial.special.at(-1)!;
    };
    expect([shows(180), shows(90), shows(0), shows(60), shows(15)]).toEqual([0, 0.5, 0, 0, 0.75]);
  });

  it('never leaves 0 to 1, whoever comes on with whatever is left of their wait', () => {
    const s = newMatch({ fighters: ['nell', 'juno'], partners: ['marlo', 'ibo'] });
    const [f] = s.fighters;
    const side = hudSide(0);
    dial.special.length = 0;
    const steps: readonly [FighterState['id'], number][] = [
      ['nell', 0], ['marlo', 0], ['nell', 230], ['nell', 115], ['marlo', 60], ['nell', 100], ['nell', 240], ['marlo', 10], ['nell', 0],
    ];
    const shows = steps.map(([id, cooldown]) => {
      Object.assign(f, { id, specialCooldown: cooldown });
      side.update(f, 0, 2, true, 'juno', false);
      return dial.special.at(-1)!;
    });
    expect(shows).toEqual([0, 0, 0, 0.5, 0, 1 - 100 / 230, 0, 1 - 10 / 60, 0]);
    // The next match begins with nothing of it.
    side.reset();
    Object.assign(f, { id: 'tamsin', specialCooldown: 90 });
    side.update(f, 0, 2, true, 'juno', false);
    expect(dial.special.at(-1)).toBe(0);
    for (const share of dial.special) expect(share >= 0 && share <= 1).toBe(true);
  });

  it('is empty when the special may not start and no wait is running', () => {
    const s = newMatch({ fighters: ['quill', 'juno'] });
    const [f] = s.fighters;
    const side = hudSide(0);
    const shows = (): number => {
      side.update(f, 0, 2, true, 'juno', specialReady(s, 0));
      return dial.special.at(-1)!;
    };
    expect([f.own, f.specialCooldown, shows()]).toEqual([2, 0, 1]);
    // Both kites are out.
    f.own = 0;
    expect(shows()).toBe(0);
    f.own = 1;
    expect(shows()).toBe(1);
  });
});

describe('the beat at the gauge', () => {
  it('shows for as long as a blow would be on it, and only for one who fights in time', () => {
    const s = newMatch({ fighters: ['odalys', 'quill'] });
    const sides = [hudSide(0), hudSide(1)] as const;
    const shows = (i: 0 | 1, beat: number): boolean => {
      sides[i].update(s.fighters[i], 0, 2, true, 'juno', false, beat);
      return dial.beat.at(-1)!;
    };
    expect([11, ON_BEAT + 0.1, ON_BEAT, 0, -ON_BEAT, -ON_BEAT - 0.1, NO_BEAT].map((beat) => shows(0, beat)))
      .toEqual([false, false, true, true, true, false, false]);
    expect(shows(1, 0)).toBe(false);
  });
});
