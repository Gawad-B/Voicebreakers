import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FighterState } from '../../src/core/types';
import { FALLEN_TICKS, HEALTH_BARS, SLIP_MAX } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { newRecipeRun, stepRecipe } from '../../src/sim/recipe';
import { createHud } from '../../src/ui/hud/hud';
import { hudSide } from '../../src/ui/hud/side';
import { fight, input, newMatch, of, step } from '../sim/helpers';
import { faked, FakeElement, fakePage } from './fakeDom';

vi.mock('../../src/ui/hud/gauge', async (original) => ({
  ...await original<typeof import('../../src/ui/hud/gauge')>(),
  gauge: () => ({ el: new FakeElement(), set: () => {}, setKind: () => {}, setOwn: () => {}, setPrompt: () => {}, setBeat: () => {} }),
}));

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

function side(bars = HEALTH_BARS) {
  const s = newMatch();
  const f: FighterState = s.fighters[0];
  // Whatever the rules give by now, the display shares it out over the bars.
  f.maxHp = f.hp = 1000 * bars;
  const hud = hudSide(0);
  let won = 0;
  const update = (patch: Partial<FighterState> = {}, wins = won) => {
    won = wins;
    Object.assign(f, patch);
    hud.update(f, won, 2, true, 'juno', false, 0, bars);
  };
  update();
  const root = faked(hud.els[0]!);
  const health = root.find('vb-health');
  return {
    f, hud, update, root, health,
    rulers: () => health.children,
    /** How full each ruler is, from the outer end to the clock. */
    fills: () => health.children.map((r) => r.find('vb-hp').style['transform']),
    says: () => [health.getAttribute('aria-valuenow'), health.getAttribute('aria-valuetext')],
  };
}

describe('the health bars', () => {
  it('are as many as the match gives, and the one next to the clock empties first', () => {
    const t = side();
    expect(t.fills()).toEqual(['scaleX(1)', 'scaleX(1)']);
    expect(t.says()).toEqual(['100', '2 bars, 100 percent of the first']);
    t.update({ hp: 1400 });
    expect(t.fills()).toEqual(['scaleX(1)', 'scaleX(0.4)']);
    expect(t.says()).toEqual(['70', '2 bars, 40 percent of the first']);
    t.update({ hp: 800 });
    expect(t.fills()).toEqual(['scaleX(0.8)', 'scaleX(0)']);
    expect(t.says()).toEqual(['40', '1 bar, 80 percent of the second']);
    t.update({ hp: 0.001 });
    expect(t.fills()).toEqual(['scaleX(0.001)', 'scaleX(0)']);
    expect(side(3).fills()).toHaveLength(3);
    expect(side(1).says()).toEqual(['100', '1 bar, 100 percent of the first']);
  });

  it('let the pale strip follow a loss, the outer one after the inner one, and snap when health comes back', () => {
    const t = side();
    const strips = () => t.rulers().map((r) => r.find('vb-trail').className);
    t.update({ hp: 700 });
    expect(strips()).toEqual(['vb-trail vb-after', 'vb-trail']);
    t.update({ hp: 900 });
    expect(strips()[0]).toContain('vb-snap');
  });

  it('show nothing while one lies, then fill from the outside in', () => {
    const t = side();
    t.update({ hp: 300 });
    t.update({ hp: 2000, fallen: 60 });
    expect(t.fills()).toEqual(['scaleX(0)', 'scaleX(0)']);
    expect(t.says()).toEqual(['0', 'Down']);
    t.update({ fallen: 1 });
    t.update({ fallen: 0 });
    expect(t.fills()).toEqual(['scaleX(1)', 'scaleX(1)']);
    expect(t.rulers().map((r) => [r.className, r.style['--wait'], r.style['--fill']]))
      .toEqual([['vb-ruler vb-rise', '0s', '0.45s'], ['vb-ruler vb-rise', '0.45s', '0.45s']]);
    // The next blow ends the filling.
    t.update({ hp: 1900 });
    expect(t.rulers().map((r) => r.className)).toEqual(['vb-ruler', 'vb-ruler']);
  });

  it('are written to only when something shown has changed', () => {
    const t = side();
    const writes: unknown[] = [];
    for (const ruler of t.rulers()) {
      for (const part of [ruler.find('vb-hp'), ruler.find('vb-trail')]) {
        Object.defineProperty(part.style, 'transform', { set: (v) => { writes.push(v); }, configurable: true });
      }
    }
    const set = vi.spyOn(t.health, 'setAttribute');
    for (let k = 0; k < 5; k++) t.update({ hp: 2000 - k * 0.01 });
    expect([writes, set.mock.calls]).toEqual([[], []]);
  });
});

describe('the slips', () => {
  it('are a pip each, and say when the next one is slow to come', () => {
    const t = side();
    const slips = t.root.find('vb-slips');
    const most = Number(slips.getAttribute('aria-valuemax'));
    expect([most, slips.children.length]).toEqual([SLIP_MAX, SLIP_MAX]);
    t.update({ slips: 0.5 });
    expect(slips.className.split(' ')).toContain('vb-slow');
    expect(slips.getAttribute('aria-valuetext')).toBe(`0 of ${most} slips ready, the next comes back slowly`);
    t.update({ slips: 1.5 });
    expect(slips.className.split(' ')).not.toContain('vb-slow');
    expect(slips.getAttribute('aria-valuetext')).toBe(`1 of ${most} slips ready`);
  });
});

it('has as many pips as the fighter of the next match can hold', () => {
  const t = side();
  const slips = t.root.find('vb-slips');
  const ready = () => [slips.children.length, slips.getAttribute('aria-valuemax'), slips.getAttribute('aria-valuetext')];
  t.hud.reset();
  t.update({ id: 'nell', slips: 5 });
  expect(ready()).toEqual([5, '5', '5 of 5 slips ready']);
  t.hud.reset();
  t.update({ id: 'tamsin', slips: 4 });
  expect(ready()).toEqual([4, '4', '4 of 4 slips ready']);
});

describe('a match with two bars', () => {
  /** A taught combo of eight, whose last blow is all the foe can take once `hp` is told: what the screen says of it. */
  function played(wins: number, hp?: number) {
    const s = fight({ healthBars: 2 }, 1.6);
    const foe = s.fighters[1];
    if (hp !== undefined) foe.hp = hp;
    s.wins[0] = wins;
    const hud = createHud();
    const root = faked(hud.el);
    const run = newRecipeRun(FIGHTERS.tamsin.combos[1]!);
    const damages: number[] = [];
    const buttons = input();
    let shown: unknown[] = [];
    for (let k = 0; k < 400; k++) {
      stepRecipe(run, s, 0, buttons);
      const events = step(s, buttons);
      hud.onEvents(events, s);
      hud.update(s, 0, { fps: 60 } as never);
      damages.push(...of(events, 'hit').map((e) => e.damage));
      if (events.some((e) => e.type === 'hit')) {
        const counter = root.find('vb-combo');
        shown = [counter.className.split(' ').includes('vb-on'), counter.find('vb-combo-count').textContent,
          counter.find('vb-combo-damage').textContent, root.find('vb-combo-name').textContent];
      }
      if (events.some((e) => e.type === 'roundLost' || e.type === 'ko')) break;
    }
    return { s, hud, root, damages, shown };
  }

  it('shows the whole of a combo that takes a round, as of one that takes the match', () => {
    const { damages, shown: free } = played(0);
    const total = damages.reduce((a, b) => a + b);
    expect(free).toEqual([true, String(damages.length), `${Math.round(total)} damage`, FIGHTERS.tamsin.combos[1]!.name]);
    const last = total - damages.at(-1)! + 1;
    const round = played(0, last);
    const match = played(1, last);
    expect([round.s.phase, match.s.phase]).toEqual(['fight', 'ko']);
    expect(match.shown).toEqual(free);
    expect(round.shown).toEqual(free);
  });

  it('says that the one who lost it is down, and fills both bars again as they rise', () => {
    const { damages } = played(0);
    const { s, hud, root } = played(0, damages.slice(0, -1).reduce((a, b) => a + b) + 1);
    const health = root.querySelectorAll('[aria-valuetext]').filter((el) => el.className === 'vb-health')[1]!;
    const says = () => [health.children.length, health.getAttribute('aria-valuetext')];
    expect(says()).toEqual([2, 'Down']);
    for (let k = 0; k < 3 * FALLEN_TICKS && s.fighters[1].fallen > 0; k++) {
      step(s);
      hud.update(s, 0, { fps: 60 } as never);
    }
    expect(says()).toEqual([2, '2 bars, 100 percent of the first']);
  });
});

describe('the gear of a round', () => {
  it('pops when it is won, and not for a match that has just begun', () => {
    const t = side();
    const gears = t.root.find('vb-wins').children;
    const popped = gears.map((g) => vi.spyOn(g, 'animate'));
    t.update({}, 1);
    expect(popped.map((p) => p.mock.calls.length)).toEqual([1, 0]);
    t.update();
    t.hud.reset();
    t.update({}, 0);
    expect(popped.map((p) => p.mock.calls.length)).toEqual([1, 0]);
  });
});

describe('the dial without a clock', () => {
  it('shows the endless sign, stands still, never turns red and says so', () => {
    const s = newMatch();
    const config = { ...s.config, roundSeconds: 0 };
    const stats = { fps: 60 } as never;
    const hud = createHud();
    const root = faked(hud.el);
    const clock = root.find('vb-clock');
    hud.update({ ...s, config, timer: 0 }, 0, stats);
    expect(clock.getAttribute('aria-label')).toBe('No time limit');
    expect(root.find('vb-seconds').children.map((c) => c.className)).toEqual(['vb-endless']);
    expect(clock.className.split(' ')).not.toContain('vb-low');
    const hand = root.find('vb-hand').style['transform'];
    hud.update({ ...s, config, timer: 0, tick: 600 }, 0, stats);
    expect([hand, root.find('vb-hand').style['transform']]).toEqual(['rotate(0deg)', 'rotate(0deg)']);
    // And a fight with a clock after it has its number back.
    hud.update({ ...s, timer: 300, tick: 601 }, 0, stats);
    expect([root.find('vb-seconds').textContent, clock.getAttribute('aria-label')]).toEqual(['5', null]);
    expect(clock.className.split(' ')).toContain('vb-low');
  });
});
