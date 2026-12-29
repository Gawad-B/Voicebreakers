/** The way through the menus as the game wires it, driven by menu actions. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameUi, MatchChoice, MenuAction, UiHandlers } from '../../src/core/contracts';
import { createUi } from '../../src/ui/ui';
import { faked, fakePage, FakeElement } from './fakeDom';

// The fight's own displays and the other screens take no part in this way, and want more of a page than is faked.
const part = vi.hoisted(() => () => ({ el: document.createElement('div'), enter() {}, back() {} }));
vi.mock('../../src/ui/hud/hud', () => ({ createHud: () => ({ ...part(), showFps() {}, update() {}, onEvents() {}, reset() {} }) }));
vi.mock('../../src/ui/hud/practiceHud', () => ({ practiceHud: () => ({ ...part(), enter() {}, restart() {}, setup() {}, nextCombo() {}, showCombo() {} }) }));
vi.mock('../../src/ui/hud/callouts', () => ({ createCallouts: () => ({ ...part(), clear() {}, warn() {}, onEvents() {} }) }));
vi.mock('../../src/ui/ult/ultPanel', () => ({ ultPanel: () => ({ ...part(), reset() {}, setPractice() {}, setFighter() {}, detach() {} }) }));
vi.mock('../../src/ui/screens/practice', () => ({ practiceScreen: () => part() }));
vi.mock('../../src/ui/screens/results', () => ({ resultsScreen: () => part() }));
vi.mock('../../src/ui/screens/settings', () => ({ settingsScreen: () => ({ ...part(), set() {} }) }));
vi.mock('../../src/ui/screens/moves', () => ({ movesScreen: () => ({ ...part(), setFighter() {} }) }));
vi.mock('../../src/ui/screens/pause', () => ({ pauseScreen: () => part() }));

beforeEach(() => {
  fakePage();
  vi.stubGlobal('window', { addEventListener() {}, innerWidth: 1280, innerHeight: 720 });
  Object.assign(document, { fonts: { load: () => Promise.resolve() } });
});
afterEach(() => vi.unstubAllGlobals());

function start() {
  const started: MatchChoice[] = [];
  let paused = 0;
  const sounds: string[] = [];
  const handlers = {
    onStart: (choice: MatchChoice) => { started.push(choice); },
    onHighlight: () => {},
    onPause: () => { paused += 1; },
    onSound: (id: string) => { sounds.push(id); },
  } as unknown as UiHandlers;
  const host = new FakeElement();
  const ui: GameUi = createUi(host as unknown as HTMLElement, handlers);
  ui.show('title');
  const press = (...actions: MenuAction[]) => actions.forEach((a) => ui.handleMenu(a));
  const at = () => faked(document.activeElement!);
  return {
    ui, started, sounds, press, at,
    paused: () => paused,
    veil: () => host.find('vb-battle'),
    banner: () => host.find('vb-select').find('vb-banner').textContent,
  };
}

describe('from the title to the fighters and back', () => {
  it('asks for the kind of fight first, and opens on the one chosen last', () => {
    const { ui, press, at, banner } = start();
    press('confirm');
    expect([ui.screen, at().textContent.startsWith('Single fight')]).toEqual(['mode', true]);
    press('confirm');
    expect([ui.screen, banner()]).toEqual(['select', 'Choose your fighter']);
    press('back');
    expect(ui.screen).toBe('mode');
    press('back');
    expect([ui.screen, at().textContent]).toEqual(['title', 'Fight']);
    press('confirm', 'right');
    expect(at().textContent.startsWith('Team fight')).toBe(true);
    press('confirm', 'pause', 'start');
    expect([ui.screen, at().textContent]).toEqual(['title', 'Fight']);
    press('confirm');
    expect(at().textContent.startsWith('Team fight')).toBe(true);
  });

  it('goes up from Back to the kind of fight it came down from', () => {
    const { press, at } = start();
    press('confirm', 'right', 'down');
    expect(at().textContent).toBe('Back');
    press('up');
    expect(at().textContent.startsWith('Team fight')).toBe(true);
    // Only looked at, so the screen opens on the one chosen last.
    press('back', 'confirm');
    expect(at().textContent.startsWith('Single fight')).toBe(true);
  });

  it('hands a team fight with its partners to the game, and a single fight without', () => {
    for (const team of [false, true]) {
      const { press, at, started } = start();
      press('confirm', ...(team ? ['right' as const] : []), 'confirm');
      // You, then "Surprise me" at each step after you; a partner is taken from the cards.
      press('confirm', ...(team ? ['confirm' as const] : []), 'confirm');
      expect(at().textContent).toBe('Fight');
      press('confirm');
      expect(started).toHaveLength(1);
      expect(started[0]!.partners?.length).toBe(team ? 2 : undefined);
    }
  });
});

describe('Start and B', () => {
  it('open and close the battle settings on the fighter screen, at every step', () => {
    const { press, veil, at } = start();
    press('confirm', 'right', 'confirm');
    for (let step = 0; step < 4; step++) {
      for (const key of ['start', 'options'] as const) {
        const was = at();
        press(key);
        expect([veil().hidden, veil().contains(at())], `${step} ${key}`).toEqual([false, true]);
        press(key);
        expect([veil().hidden, at()]).toEqual([true, was]);
      }
      press('confirm');
    }
  });

  it('leave the panel by Back and Escape without leaving the screen', () => {
    const { ui, press, veil } = start();
    press('confirm', 'confirm');
    for (const key of ['back', 'pause'] as const) {
      press('options', key);
      expect([ui.screen, veil().hidden]).toEqual(['select', true]);
    }
  });

  it('keep the arrows inside the panel and set what reaches the fight', () => {
    const { press, veil, at, started } = start();
    press('confirm', 'confirm', 'options', 'right', 'down', 'down', 'right', 'right', 'up', 'up', 'up', 'up', 'up');
    expect(veil().contains(at())).toBe(true);
    press('options', 'options', 'right', 'confirm', 'down', 'right', 'confirm', 'down', 'right', 'down', 'right', 'right', 'confirm', 'options');
    press('confirm', 'confirm', 'confirm');
    // The arena row lies between the rounds and the computer: left and right step it, three times to the right here.
    expect(started[0]).toMatchObject({ difficulty: 'hard', options: { clock: false, rounds: 1, place: 'grove' } });
  });

  it('B does nothing elsewhere, and Start goes back', () => {
    const { ui, press, sounds } = start();
    press('options');
    expect([ui.screen, sounds]).toEqual(['title', []]);
    press('confirm', 'options');
    expect(ui.screen).toBe('mode');
    press('start');
    expect(ui.screen).toBe('title');
  });

  it('in a fight, Start pauses as Escape does and B does nothing', () => {
    const { ui, press, paused } = start();
    ui.show('fight');
    press('options');
    expect(paused()).toBe(0);
    press('start', 'pause');
    expect(paused()).toBe(2);
  });
});

describe('the practice room', () => {
  const room = () => {
    const at = start();
    at.press('down', 'confirm');
    return at;
  };

  it('leads from the title to the fighter screen, one against one, and back', () => {
    const { ui, press, at, banner, veil } = room();
    expect([ui.screen, banner()]).toEqual(['select', 'Choose who you practise with']);
    press('options');
    expect(veil().hidden).toBe(true);
    press('back');
    expect([ui.screen, at().textContent]).toEqual(['title', 'Practice']);
  });

  it('hands the game a choice for the room', () => {
    const { press, started, banner } = room();
    press('confirm');
    expect(banner()).toBe('Choose who you practise against');
    press('confirm', 'confirm');
    expect([started.length, started[0]!.practice, started[0]!.partners, started[0]!.friend, started[0]!.options]).toEqual([1, true, undefined, undefined, undefined]);
  });

  it('leaves the next fight an ordinary one', () => {
    const { press, started, banner, at } = room();
    press('back');
    press('up', 'confirm', 'confirm');
    expect(banner()).toBe('Choose your fighter');
    press('confirm', 'confirm', 'confirm');
    expect([started[0]!.practice, started[0]!.options?.clock, at() !== null]).toEqual([undefined, true, true]);
  });
});
