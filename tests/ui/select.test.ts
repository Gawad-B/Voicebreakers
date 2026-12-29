import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchChoice, MenuAction, UiHandlers } from '../../src/core/contracts';
import type { FighterId } from '../../src/core/types';
import { ControlState, keyDown } from '../../src/input/controls';
import { PadInUse, PadMenu } from '../../src/input/gamepad';
import { navigate } from '../../src/ui/menuNav';
import { entries, selectScreen, type Entry } from '../../src/ui/screens/select';
import { faked, fakePage, type FakeElement } from './fakeDom';

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

/** Four to choose from, whoever the game has so far: the screen reads only what stands here. */
const NAMES = ['Ann', 'Bo', 'Cy', 'Di'];
const roster: Entry[] = NAMES.map((name) => ({ ...entries()[0]!, id: name.toLowerCase() as FighterId, name }));

function open() {
  const shown: string[] = [];
  const started: MatchChoice[] = [];
  const own: (string | undefined)[] = [];
  const handlers = {
    onHighlight: (id: FighterId, picked?: FighterId) => { shown.push(id); own.push(picked); },
    onStart: (choice: MatchChoice) => { started.push(choice); },
    onSound: () => {},
  } as unknown as UiHandlers;
  const screen = selectScreen(handlers, () => {}, () => {}, roster);
  const el = faked(screen.el);
  const card = (name: string): FakeElement => el.find(`vb-${name.toLowerCase()}`);
  return {
    screen, shown, started, own, card,
    /** What the plate, the caption and the picture say. */
    says: () => [el.find('vb-detail').children[0]!.textContent, el.find('vb-looking').textContent, shown.at(-1)],
    forward: () => el.find('vb-forward').fire('click'),
  };
}

describe('the highlight on your own card while you choose the opponent', () => {
  it('leaves the plate, the picture and the caption on the one who is chosen', () => {
    const { screen, shown, started, card, says, forward } = open();
    card('Bo').focus();
    card('Bo').fire('click');
    card('Cy').focus();
    expect(says()).toEqual(['Cy', 'Opponent: Cy', 'cy']);
    const before = shown.length;
    card('Bo').focus();
    expect(says()).toEqual(['Cy', 'Opponent: Cy', 'cy']);
    expect(shown).toHaveLength(before);
    expect(screen.fighter).toBe('cy');
    // The card itself says why nothing happens.
    expect(card('Bo').find('vb-card-taken').hidden).toBe(false);
    expect(card('Bo').getAttribute('aria-label')).toContain('taken: that is you');
    // Nor does pressing it change anything.
    card('Bo').fire('click');
    expect(says()).toEqual(['Cy', 'Opponent: Cy', 'cy']);
    forward();
    expect(started).toEqual([{ player: 'bo', cpu: 'cy', difficulty: 'normal', options: { clock: true, rounds: 3, place: 'any' } }]);
  });

  it('leaves "Surprise me" up when nobody is chosen', () => {
    const { card, says } = open();
    card('Bo').focus();
    card('Bo').fire('click');
    expect(says()).toEqual(['Surprise me', 'You: Bo', 'bo']);
    card('Bo').focus();
    expect(says()).toEqual(['Surprise me', 'You: Bo', 'bo']);
  });
});

it('says with every highlight whom the person has picked, so that their fighter is kept while they look at others', () => {
  const { own, shown, card } = open();
  card('Bo').focus();
  card('Bo').fire('click');
  card('Cy').focus();
  card('Di').focus();
  expect(shown.slice(-2)).toEqual(['cy', 'di']);
  expect(own.slice(-2)).toEqual(['bo', 'bo']);
});

/** The panel as the person meets it. */
function battleOf(screen: ReturnType<typeof open>['screen']) {
  const el = faked(screen.el);
  const veil = el.find('vb-battle');
  const panel = el.find('vb-battle-panel');
  // The arena shows one name and has its own tests.
  const groups = (): FakeElement[] => panel.querySelectorAll('.vb-choice').filter((g) => g.getAttribute('aria-label') !== 'Arena');
  const buttons = (group: FakeElement): FakeElement[] => group.querySelectorAll('.vb-toggle');
  return {
    veil,
    panel,
    opener: el.find('vb-opener'),
    groups,
    done: () => panel.find('vb-done'),
    pick: (group: number, at: number) => buttons(groups()[group]!)[at]!.fire('click'),
    pressed: () => groups().map((g) => buttons(g).find((b) => b.getAttribute('aria-pressed') === 'true')!.textContent),
    focused: () => faked(document.activeElement!),
  };
}

describe('the battle settings', () => {
  it('open and close with their key at every step, and give the focus back', () => {
    const { screen, card } = open();
    const battle = battleOf(screen);
    screen.setMode({ team: true, friend: false });
    for (const name of ['Ann', 'Bo', 'Cy', 'Di']) {
      card(name).focus();
      expect([battle.veil.hidden, screen.layer]).toEqual([true, screen.el]);
      screen.options!();
      expect([battle.veil.hidden, faked(screen.layer!)]).toEqual([false, battle.panel]);
      expect(battle.panel.contains(battle.focused())).toBe(true);
      screen.options!();
      expect([battle.veil.hidden, battle.focused()]).toEqual([true, card(name)]);
      card(name).fire('click');
    }
  });

  it('are a named dialog, opened by a button that says so and says what is set', () => {
    const { screen } = open();
    const { panel, opener, groups, pick, pressed } = battleOf(screen);
    expect([panel.getAttribute('role'), panel.getAttribute('aria-modal'), panel.getAttribute('aria-label')]).toEqual(['dialog', 'true', 'Battle settings']);
    expect(opener.getAttribute('aria-haspopup')).toBe('dialog');
    expect(opener.getAttribute('aria-label')).toBe('Battle settings: 90 seconds, best of 3, normal, any arena');
    expect(opener.querySelectorAll('kbd').map((k) => k.textContent)).toEqual(['B', 'Start']);
    expect(groups().map((g) => [g.getAttribute('role'), g.getAttribute('aria-label')])).toEqual([['group', 'Time'], ['group', 'Rounds'], ['group', 'Computer']]);
    expect(pressed()).toEqual(['90 seconds', 'Best of 3', 'Normal']);
    pick(0, 1);
    pick(1, 1);
    pick(2, 2);
    expect(pressed()).toEqual(['No limit', 'Best of 1', 'Hard']);
    expect(opener.getAttribute('aria-label')).toBe('Battle settings: no limit, best of 1, hard, any arena');
  });

  it('close by "Done", by Back and by a click beside them, not by one inside', () => {
    const { screen, card } = open();
    const { veil, panel, opener, done } = battleOf(screen);
    const openFrom = () => {
      opener.focus();
      opener.fire('click');
      expect(veil.hidden).toBe(false);
    };
    const closed = () => expect([veil.hidden, faked(document.activeElement!)]).toEqual([true, opener]);
    card('Bo').focus();
    openFrom();
    done().fire('click');
    closed();
    openFrom();
    screen.back!();
    closed();
    openFrom();
    const press = (down: FakeElement, click: FakeElement) => {
      veil.fire('pointerdown', { target: down });
      veil.fire('click', { target: click });
    };
    press(panel, panel);
    // Pressed on the panel and let go beside it: the browser clicks what holds both.
    press(panel, veil);
    expect(veil.hidden).toBe(false);
    press(veil, veil);
    closed();
  });

  it('shut everything behind them away while they are up, and nothing after', () => {
    const { screen, card } = open();
    const { veil } = battleOf(screen);
    const inert = () => faked(screen.el).children.filter((c) => c.hasAttribute('inert'));
    card('Bo').focus();
    expect(inert()).toEqual([]);
    screen.options!();
    expect(inert()).toEqual(faked(screen.el).children.filter((c) => c !== veil));
    expect(inert().length).toBeGreaterThan(1);
    // The card must take the focus again, which it cannot while it is shut away.
    const back = card('Bo');
    let shut = true;
    back.addEventListener('focus', () => { shut = inert().length > 0; });
    screen.options!();
    expect([inert(), shut]).toEqual([[], false]);
  });

  it('count at once, reach the fight and are kept for the next one', () => {
    const { screen, card, forward, started } = open();
    const { pick } = battleOf(screen);
    screen.options!();
    pick(0, 1);
    pick(1, 1);
    pick(2, 0);
    screen.options!();
    for (let fight = 0; fight < 2; fight++) {
      card('Bo').focus();
      card('Bo').fire('click');
      forward();
      expect(started.at(-1)).toMatchObject({ difficulty: 'easy', options: { clock: false, rounds: 1 } });
    }
  });

  it('keep the arrows inside', () => {
    const { screen } = open();
    const { panel } = battleOf(screen);
    screen.options!();
    for (const way of ['up', 'up', 'left', 'left', 'down', 'down', 'right', 'right', 'right', 'down', 'down', 'down'] as const) {
      navigate(screen.layer!, way);
      expect(panel.contains(faked(document.activeElement!)), way).toBe(true);
    }
  });

  it('are shut when the screen is come back to', () => {
    const { screen } = open();
    const { veil } = battleOf(screen);
    screen.options!();
    screen.enter!();
    expect(veil.hidden).toBe(true);
  });
});

it('keeps your own fighter when the kind of fight changes, and starts again with you', () => {
  const { screen, card, forward, started } = open();
  const banner = () => faked(screen.el).find('vb-banner').textContent;
  card('Bo').focus();
  card('Bo').fire('click');
  screen.setMode({ team: true, friend: false });
  expect([banner(), screen.fighter]).toEqual(['Choose your fighter', 'bo']);
  screen.setMode({ team: false, friend: false });
  card('Bo').focus();
  card('Bo').fire('click');
  forward();
  expect(started.at(-1)).toMatchObject({ player: 'bo' });
  expect(started.at(-1)!.partners).toBeUndefined();
});

describe('choosing two teams', () => {
  function teams() {
    const all = open();
    const { screen, card, forward } = all;
    const el = faked(screen.el);
    screen.setMode({ team: true, friend: false });
    return {
      ...all,
      banner: () => el.find('vb-banner').textContent,
      caption: () => el.find('vb-looking').textContent,
      surprise: () => el.find('vb-surprise').fire('click'),
      /** By a key or the pad: the card has the focus and is pressed. */
      take: (name: string) => {
        card(name).focus();
        card(name).fire('click');
      },
      taken: () => NAMES.filter((n) => card(n).getAttribute('aria-disabled') === 'true'),
      forward,
    };
  }

  it('asks in turn for you, your partner, your opponent and theirs, and nobody can be taken twice', () => {
    const t = teams();
    expect(t.banner()).toBe('Choose your fighter');
    t.take('Bo');
    expect([t.banner(), t.taken()]).toEqual(['Choose your partner', ['Bo']]);
    t.take('Bo');
    expect(t.banner()).toBe('Choose your partner');
    t.take('Di');
    expect([t.banner(), t.taken()]).toEqual(['Choose your opponent', ['Bo', 'Di']]);
    expect(t.card('Di').getAttribute('aria-label')).toContain('taken: that is your partner');
    t.take('Cy');
    expect([t.banner(), t.taken()]).toEqual(['Choose their partner', ['Bo', 'Cy', 'Di']]);
    t.take('Ann');
    expect(t.caption()).toBe('Their partner: Ann');
    t.forward();
    expect(t.started).toEqual([{ player: 'bo', cpu: 'cy', difficulty: 'normal', options: { clock: true, rounds: 3, place: 'any' }, partners: ['di', 'ann'] }]);
  });

  it('lets the mouse look at everybody first, yours and theirs alike: only the second click takes', () => {
    const t = teams();
    const plate = () => t.says()[0];
    /** As the browser does it: the press, the focus it moves, and the click. */
    const click = (name: string): void => {
      const card = t.card(name);
      card.fire('pointerdown');
      if (document.activeElement !== card as never) card.focus();
      card.fire('click', { detail: 1 });
    };
    for (const [name, step, next] of [
      ['Bo', 'Choose your fighter', 'Choose your partner'], ['Cy', 'Choose your partner', 'Choose your opponent'],
      ['Ann', 'Choose your opponent', 'Choose their partner'],
    ] as const) {
      click(name);
      expect([t.banner(), plate()]).toEqual([step, name]);
      click(name);
      expect(t.banner()).toBe(next);
    }
    // Nothing comes after the last step: a click shows them, and Fight is next.
    click('Di');
    expect([t.banner(), plate(), document.activeElement?.textContent]).toEqual(['Choose their partner', 'Di', 'Fight']);
    t.forward();
    expect(t.started.at(-1)).toMatchObject({ player: 'bo', cpu: 'ann', partners: ['cy', 'di'] });
  });

  it('goes on at once with Next from somebody the mouse has only looked at', () => {
    const t = teams();
    t.take('Bo');
    t.take('Cy');
    t.card('Ann').fire('pointerdown');
    t.card('Ann').focus();
    t.card('Ann').fire('click', { detail: 1 });
    t.forward();
    expect([t.banner(), t.taken()]).toEqual(['Choose their partner', ['Ann', 'Bo', 'Cy']]);
  });

  it('tells a screen reader of each new step, politely and once', () => {
    const t = teams();
    const banner = faked(t.screen.el).find('vb-banner');
    expect([banner.tag, banner.getAttribute('aria-live')]).toEqual(['h2', 'polite']);
    const told: string[] = [];
    let text = banner.textContent;
    Object.defineProperty(banner, 'textContent', { get: () => text, set: (to: string) => told.push(text = to) });
    t.card('Cy').focus();
    t.take('Bo');
    t.card('Ann').focus();
    t.take('Cy');
    t.surprise();
    t.screen.back!();
    expect(told).toEqual(['Choose your partner', 'Choose your opponent', 'Choose their partner', 'Choose your opponent']);
  });

  it('draws "Surprise me" from those left, and for the opponent it fills both', () => {
    const t = teams();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    t.take('Ann');
    t.take('Bo');
    t.surprise();
    expect(t.banner()).toBe('Choose their partner');
    t.forward();
    expect(t.started.at(-1)).toMatchObject({ player: 'ann', cpu: 'cy', partners: ['bo', 'di'] });
    vi.restoreAllMocks();
  });

  it('goes back one step at a time, and keeps the choice of a team fight', () => {
    const t = teams();
    t.take('Ann');
    t.take('Bo');
    t.take('Cy');
    for (const banner of ['Choose your opponent', 'Choose your partner', 'Choose your fighter']) {
      t.screen.back!();
      expect(t.banner()).toBe(banner);
    }
    // Whoever was a partner and is now yourself is not one any more.
    t.take('Bo');
    expect(t.taken()).toEqual(['Bo']);
    t.take('Ann');
    t.surprise();
    t.forward();
    const { player, cpu, partners } = t.started.at(-1)!;
    expect(new Set([player, cpu, ...partners!]).size).toBe(4);
  });
});

type Way = 'up' | 'down' | 'left' | 'right';
const ARROWS: Record<Way, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const PAD_BUTTONS: Record<Way, number> = { up: 12, down: 13, left: 14, right: 15 };

const withKeys = (way: Way): MenuAction =>
  keyDown(new ControlState(), { code: ARROWS[way], repeat: false, ctrlKey: false, altKey: false, metaKey: false })!.menu!;

function withPad(way: Way): MenuAction {
  const inUse = new PadInUse();
  const seen: MenuAction[] = [];
  inUse.update([{ mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === PAD_BUTTONS[way], value: 0 })) }]);
  new PadMenu().update(inUse, 0, (action) => void seen.push(action));
  return seen[0]!;
}

describe.each([['the arrows', withKeys], ['the pad', withPad]] as const)('%s on the select screen', (_name, action) => {
  /** Opened on Di as the opponent, with the focus on her card. */
  function chosen() {
    const { screen, card } = open();
    card('Bo').focus();
    card('Bo').fire('click');
    card('Di').focus();
    const at = () => faked(document.activeElement!);
    /** Where the focus is after each of these. */
    const go = (...ways: Way[]) => ways.map((way) => {
      navigate(screen.el, action(way));
      return at().textContent;
    });
    return { screen, at, go };
  }

  it('go from the cards to Fight and back up to whoever is chosen', () => {
    const { go, at } = chosen();
    expect(go('down')).toEqual(['Fight']);
    go('up');
    expect(at().className).toContain('vb-di');
  });

  it('go along the foot to the battle settings and press them open', () => {
    const { screen, go, at } = chosen();
    go('down', 'left');
    expect(at().className).toContain('vb-opener');
    navigate(screen.el, 'confirm');
    expect(faked(screen.el).find('vb-battle').hidden).toBe(false);
  });
});

describe('the arena row', () => {
  it('goes round all of them and Any, with the arrows, the confirm button and a click on either arrow', () => {
    const { screen, started, card, forward } = open();
    const item = faked(screen.el).find('vb-pick');
    const shown = (): string => item.find('vb-pick-value').textContent;
    const step = (by: 1 | -1): void => item.fire('vb-step', { detail: by });
    expect([shown(), item.getAttribute('aria-label')]).toEqual(['Any', 'Arena: Any']);
    const seen: string[] = [];
    for (let k = 0; k < 6; k++) {
      step(1);
      seen.push(shown());
    }
    expect(seen).toEqual(['Clock tower', 'Drowned harbour', 'Dead orchard', 'Empty theatre', 'Last train station', 'Any']);
    step(-1);
    expect(shown()).toBe('Last train station');
    item.fire('click');
    expect(shown()).toBe('Any');
    item.fire('click', { target: item.children[0] });
    expect(shown()).toBe('Last train station');
    item.fire('click', { target: item.children[2] });
    item.fire('click', { target: item.children[2] });
    expect(shown()).toBe('Clock tower');
    card('Bo').fire('click');
    forward();
    expect(started[0]!.options!.place).toBe('tower');
  });
});

describe('against a friend', () => {
  it('asks each player by name, lets the second take "Surprise me", and says whom they play', () => {
    const { screen, card, started, forward } = open();
    screen.setMode({ team: true, friend: true });
    const banner = (): string => faked(screen.el).find('vb-banner').textContent;
    const seen = [banner()];
    for (const name of ['Ann', 'Bo']) {
      card(name).fire('click');
      seen.push(banner());
    }
    expect(seen).toEqual(['Player 1, choose your fighter', 'Player 1, choose your partner', 'Player 2, choose your fighter']);
    expect(card('Ann').getAttribute('aria-label')).toContain('taken: that is Player 1');
    expect(faked(screen.el).find('vb-surprise').getAttribute('aria-label')).toBe('Surprise me: a random team');
    card('Cy').fire('click');
    expect(banner()).toBe('Player 2, choose your partner');
    card('Di').fire('click');
    forward();
    expect(started).toEqual([{ player: 'ann', cpu: 'cy', partners: ['bo', 'di'], friend: true, difficulty: 'normal', options: { clock: true, rounds: 3, place: 'any' } }]);
  });

  it('has no level of a computer to set', () => {
    const { screen } = open();
    const levels = (): FakeElement => faked(screen.el).find('vb-battle-panel').children.find((c) => c.getAttribute('aria-label') === 'Computer')!;
    const says = (): string | null => faked(screen.el).find('vb-opener').getAttribute('aria-label');
    screen.setMode({ team: false, friend: true });
    expect([levels().hidden, says()]).toEqual([true, 'Battle settings: 90 seconds, best of 3, any arena']);
    screen.setMode({ team: false, friend: false });
    expect([levels().hidden, says()]).toEqual([false, 'Battle settings: 90 seconds, best of 3, normal, any arena']);
  });
});
