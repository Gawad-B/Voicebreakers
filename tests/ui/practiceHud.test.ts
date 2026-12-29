/** The practice room's displays: the taught combos lighting up, the numbers and the person's presses. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComboRecipe, FighterAction, FighterId, GameEvent } from '../../src/core/types';
import { FIGHTERS } from '../../src/sim/fighters';
import { newRecipeRun, stepRecipe } from '../../src/sim/recipe';
import { restart } from '../../src/sim/rounds';
import { createMatch } from '../../src/sim/match';
import type { SimMatch } from '../../src/sim/state';
import { ARENA_RADIUS } from '../../src/sim/constants';
import { DEFAULT_ROOM } from '../../src/ui/fightOptions';
import { FIGHTER_IDS } from '../../src/ui/fighterInfo';
import { comboMarks, followCombo, newFollow } from '../../src/ui/hud/comboMatch';
import { practiceHud } from '../../src/ui/hud/practiceHud';
import { movesScreen } from '../../src/ui/screens/moves';
import { input, step } from '../sim/helpers';
import { faked, fakePage } from './fakeDom';

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

function room(id = FIGHTER_IDS[0]!): SimMatch {
  const s = createMatch({
    fighters: [id, id === 'tamsin' ? 'juno' : 'tamsin'], controllers: ['human', 'cpu'], roundsToWin: 1, roundSeconds: 0, seed: 1,
    endless: { meter: true, health: true },
  }) as SimMatch;
  restart(s);
  return s;
}

/** Stands them as the game does before it shows a combo. */
function near(s: SimMatch, recipe: ComboRecipe, gap = 1.2): SimMatch {
  const [me, foe] = s.fighters;
  restart(s);
  foe.x = me.x = 0;
  foe.z = recipe.wall ? ARENA_RADIUS - 2 : gap / 2;
  me.z = foe.z - gap;
  me.facing = 0;
  foe.facing = Math.PI;
  if (recipe.hot) Object.assign(me, { heat: 100, overheat: 600 });
  return s;
}

describe('a taught combo, followed while it is played', () => {
  const all = FIGHTER_IDS.flatMap((id) => FIGHTERS[id].combos.map((recipe) => [id, recipe.name, recipe] as const));

  it.each(all)('%s "%s" lights step by step to the last', (id, _name, recipe) => {
    const s = near(room(id), recipe);
    const run = newRecipeRun(recipe);
    const follow = newFollow(comboMarks(FIGHTERS[id], recipe));
    expect(follow.marks).toHaveLength(recipe.steps.length);
    const out = input();
    const seen = new Set<number>();
    let after = 0;
    for (let k = 0; k < 900 && after < 60; k++) {
      if (after > 0 || stepRecipe(run, s, 0, out) !== 'going') after++;
      followCombo(follow, step(s, after > 0 ? input() : out), 0, s.fighters[0]);
      seen.add(follow.done);
    }
    expect([follow.done, seen.size > 2]).toEqual([recipe.steps.length, true]);
  });

  it('goes back to its first step when the combo is dropped', () => {
    const recipe = FIGHTERS.tamsin.combos[0]!;
    const s = near(room('tamsin'), recipe);
    const follow = newFollow(comboMarks(FIGHTERS.tamsin, recipe));
    let most = 0;
    for (let k = 0; k < 160; k++) {
      followCombo(follow, step(s, input({ attack: k === 1 })), 0, s.fighters[0]);
      most = Math.max(most, follow.done);
    }
    expect([most, follow.done]).toEqual([1, 0]);
  });
});

function hud(id: FighterId = 'tamsin') {
  const shown: ComboRecipe[] = [];
  let opened = 0;
  const view = practiceHud(() => { opened += 1; }, (combo) => shown.push(combo));
  view.enter();
  view.setup(DEFAULT_ROOM);
  const el = faked(view.el);
  const s = room(id);
  view.update(s);
  const all = (name: string) => el.querySelectorAll(`.${name}`);
  return {
    view, el, s, shown, opened: () => opened,
    numbers: () => all('vb-room-number').map((n) => n.textContent),
    keys: () => all('vb-room-key').filter((k) => !k.hidden).map((k) => k.textContent),
    rows: () => all('vb-room-combo'),
    hints: () => all('vb-room-hint').map((h) => h.textContent),
    /** One tick, after which the foe is in this. */
    tick(foe: FighterAction, ...events: GameEvent[]) {
      s.fighters[1].action = foe;
      s.tick += 1;
      view.tick(events, s);
      view.update(s);
    },
    /** Time passes with the foe left alone. */
    pass(ticks: number) {
      for (let k = 0; k < ticks; k++) {
        s.tick += 1;
        view.update(s);
      }
    },
  };
}

const sprout = { type: 'seedSprout', on: 1, count: 1, damage: 10, x: 0, y: 0, z: 0 } as const;
const hit = (damage: number) => ({ type: 'hit', by: 0, on: 1, move: 'light1', strength: 'light', damage, counter: false, x: 0, y: 0, z: 0 } as const);

describe("the practice room's numbers", () => {
  it('adds up blows, throws, seeds and ultimates while the foe can do nothing, and starts anew once it could', () => {
    const { tick, numbers } = hud();
    tick('hit', hit(30));
    tick('held', { type: 'thrown', by: 0, on: 1, damage: 100, x: 0, y: 0, z: 0 });
    tick('down');
    tick('getup', sprout);
    tick('ultVictim', { type: 'ultDamage', by: 0, on: 1, damage: 300 });
    for (let k = 0; k < 90; k++) tick('ultVictim');
    tick('launched', hit(5));
    expect(numbers()).toEqual(['5', '445', '445']);
    tick('idle');
    expect(numbers()).toEqual(['5', '445', '445']);
    // Free for one tick is enough, though it guards or is hit again at once.
    tick('hit', hit(25));
    expect(numbers()).toEqual(['1', '25', '445']);
  });

  it('begins nothing with a seed that sprouts by itself', () => {
    const { tick, numbers } = hud('ibo');
    tick('hit', hit(30));
    tick('idle');
    tick('idle', sprout);
    expect(numbers()).toEqual(['1', '30', '30']);
  });

  it('stops nowhere', () => {
    const { tick, numbers } = hud();
    for (let k = 0; k < 9; k++) tick('hit', hit(300));
    expect(numbers()).toEqual(['9', '2700', '2700']);
  });

  it('counts nothing that the other one did', () => {
    const { tick, numbers } = hud();
    tick('idle', { type: 'hit', by: 1, on: 0, move: 'light1', strength: 'light', damage: 40, counter: false, x: 0, y: 0, z: 0 });
    expect(numbers()).toEqual(['0', '0', '0']);
  });

  it('keeps the best through a restart, and forgets it for a new visit', () => {
    const { view, s, tick, numbers } = hud();
    tick('hit', hit(50));
    view.restart();
    expect(numbers()).toEqual(['0', '0', '50']);
    view.enter();
    view.update(s);
    expect(numbers()).toEqual(['0', '0', '0']);
  });

  it('takes no best from a combo the game shows, nor from the seeds it leaves', () => {
    const { view, s, tick, numbers, shown } = hud('ibo');
    view.showCombo();
    s.fighters[1].seeds = 2;
    tick('hit', hit(70));
    expect([shown.length, numbers()]).toEqual([1, ['1', '70', '0']]);
    // Pressed too early to be a combo of their own.
    view.press('light');
    tick('hit', hit(20));
    expect(numbers()).toEqual(['2', '90', '0']);
    tick('idle');
    tick('hit', hit(30));
    s.fighters[1].seeds = 1;
    tick('hit', sprout);
    // The other one of the game's and one of their own.
    s.fighters[1].seeds = 0;
    tick('hit', { ...sprout, count: 2, damage: 60 });
    expect(numbers()).toEqual(['2', '60', '60']);
  });
});

describe('the list of combos and the keys', () => {
  it("names the fighter's combos, chooses the next one, and can be put away", () => {
    const { view, el, rows, shown } = hud();
    expect(rows().map((r) => r.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false', 'false', 'false']);
    view.nextCombo();
    view.showCombo();
    expect(shown[0]).toBe(FIGHTERS.tamsin.combos[1]);
    view.setup({ ...DEFAULT_ROOM, combos: false });
    expect(el.find('vb-room-list').hidden).toBe(true);
  });

  it('says what a combo needs in the words of the move list', () => {
    const needs = (id: FighterId) => hud(id).rows().map((r) => [r.find('vb-room-name').textContent, r.querySelectorAll('.vb-room-need').map((n) => n.textContent).join(), r.getAttribute('aria-label')!]);
    const screen = movesScreen(() => {});
    for (const id of FIGHTER_IDS) {
      screen.setFighter(id);
      screen.enter!();
      const page = faked(screen.el).find('vb-moves-combos').find('vb-move-list').children;
      expect(needs(id).map(([name, need]) => [name, need])).toEqual(page.map((row) => [row.children[0]!.textContent, row.find('vb-move-tags').textContent]));
      for (const [, need, label] of needs(id)) expect(label!.split('. ')[1] ?? '').toBe(need);
    }
    expect(needs('tamsin').map(([, need]) => need)).toContain('Near the wall');
    expect(needs('juno').map(([, need]) => need)).toContain('In Overheat');
  });

  it('chooses and shows nothing while it is put away', () => {
    const { view, rows, shown } = hud();
    view.setup({ ...DEFAULT_ROOM, combos: false });
    view.nextCombo();
    view.showCombo();
    expect([rows()[0]!.getAttribute('aria-pressed'), shown, view.combo]).toEqual(['true', [], null]);
    view.setup(DEFAULT_ROOM);
    expect(view.combo).toBe(FIGHTERS.tamsin.combos[0]);
  });

  it('tells someone with a controller to press the sticks', () => {
    const { view, hints } = hud();
    expect(hints()).toEqual(['Tab: next combo. H: show it.', 'Backspace: start again.']);
    view.setDevice('pad');
    expect(hints().join(' ')).toBe('Press left stick: next combo. Press right stick: show it. Back: start again.');
  });

  it('says Done for a second when the chosen one is complete', () => {
    const { view, s, rows, pass } = hud();
    const recipe = FIGHTERS.tamsin.combos[0]!;
    near(s, recipe);
    const run = newRecipeRun(recipe);
    const out = input();
    const done = () => rows()[0]!.find('vb-room-done').hidden;
    for (let k = 0; k < 600 && done(); k++) {
      stepRecipe(run, s, 0, out);
      view.tick(step(s, out), s);
      view.update(s);
    }
    expect(done()).toBe(false);
    pass(61);
    expect(done()).toBe(true);
  });

  it('shows the last eight presses with the signs of the device used last', () => {
    const { view, el, keys } = hud();
    for (const b of ['light', 'light', 'heavy', 'special', 'dash', 'jump', 'guard', 'slip', 'ult'] as const) view.press(b);
    expect(keys()).toHaveLength(8);
    expect(keys()[0]).toMatch(/^J/);
    expect(keys()[7]).toMatch(/^U/);
    view.setDevice('pad');
    expect(keys()[0]).toMatch(/^X/);
    expect(keys()[7]).toMatch(/^LT\+RT/);
    view.setup({ ...DEFAULT_ROOM, keys: false });
    expect(el.find('vb-room-keys').hidden).toBe(true);
  });

  it('opens the settings from its own button', () => {
    const { el, opened } = hud();
    el.find('vb-room-open').click();
    expect(opened()).toBe(1);
  });
});
