/** Two people in the menus, with the real screens and the real input joined as the app joins them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchChoice, StageStats, UiHandlers } from '../../src/core/contracts';
import type { MatchState } from '../../src/core/types';
import type { PadSnapshot } from '../../src/input/gamepad';
import { createGameInput } from '../../src/input/input';
import type { Seats } from '../../src/input/seats';
import { createUi } from '../../src/ui/ui';
import { faked, fakePage, FakeElement } from './fakeDom';

// The fight's own displays take no part in this, and want more of a page than is faked.
const part = vi.hoisted(() => () => ({ el: document.createElement('div'), enter() {}, back() {} }));
vi.mock('../../src/ui/hud/hud', () => ({ createHud: () => ({ ...part(), showFps() {}, update() {}, onEvents() {} }) }));
vi.mock('../../src/ui/hud/callouts', () => ({ createCallouts: () => ({ ...part(), clear() {}, warn() {}, onEvents() {} }) }));
vi.mock('../../src/ui/ult/ultPanel', () => ({ ultPanel: () => ({ ...part(), reset() {}, setPractice() {}, setFighter() {}, setOwner() {}, detach() {} }) }));
vi.mock('../../src/ui/screens/practice', () => ({ practiceScreen: () => part() }));
vi.mock('../../src/ui/screens/settings', () => ({ settingsScreen: () => ({ ...part(), set() {} }) }));

const [A, B, X, START] = [0, 1, 2, 9];
const pad = (pressed: readonly number[] = [], axes: readonly number[] = [0, 0]): PadSnapshot =>
  ({ mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: 0 })) });

let next: (now: number) => void = () => {};
let page: EventTarget;
let pads: (PadSnapshot | null)[] = [];
let now = 0;

beforeEach(() => {
  fakePage();
  page = Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720 });
  pads = [];
  now = 0;
  vi.stubGlobal('window', page);
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
    next = cb;
    return 1;
  });
  Object.assign(document, { fonts: { load: () => Promise.resolve() } });
});
afterEach(() => vi.unstubAllGlobals());

function game() {
  let choice: MatchChoice | null = null;
  const fight = (): MatchState => ({
    config: { controllers: ['human', choice!.friend ? 'human' : 'cpu'], roundsToWin: 2 },
    fighters: [{ id: choice!.player, partner: null, hp: 1, maxHp: 1 }, { id: choice!.cpu, partner: null, hp: 1, maxHp: 1 }],
    phase: 'fight', ult: null, wins: [2, 0],
  }) as unknown as MatchState;
  const play = (): void => {
    ui.updateHud(fight(), 0, {} as StageStats);
    ui.show('fight');
  };
  const handlers = {
    onStart: (picked: MatchChoice) => {
      choice = picked;
      play();
    },
    onRematch: play,
    onPause: () => ui.show('pause'),
    onResume: () => ui.show('fight'),
    onQuit: () => {},
    onHighlight: () => {},
    onSound: () => {},
  } as unknown as UiHandlers;
  const input = createGameInput();
  const host = new FakeElement();
  const ui = createUi(host as unknown as HTMLElement, handlers);
  input.onMenu((action, slot) => ui.handleMenu(action, slot));
  const frames = (count = 2): void => {
    for (let k = 0; k < count; k++) {
      next((now += 16));
      ui.setPads(input.pads, input.down);
      input.shareMenus(ui.two);
    }
  };
  const visible = (el: FakeElement): boolean => el.closest('[hidden]') === null;
  const g = {
    ui, frames,
    key(...codes: string[]): void {
      for (const code of codes) {
        for (const type of ['keydown', 'keyup']) page.dispatchEvent(Object.assign(new Event(type), { code, ctrlKey: false, altKey: false, metaKey: false, repeat: false }));
        frames();
      }
    },
    /** Down and up again, on one controller. */
    press(slot: number, button: number): void {
      pads = pads.map((p, i) => (i === slot ? pad([button]) : p));
      frames();
      pads = pads.map((p, i) => (i === slot ? pad() : p));
      frames();
    },
    steer(slot: number, x: number, y: number): void {
      pads = pads.map((p, i) => (i === slot ? pad([], [x, y]) : p));
      frames();
      pads = pads.map((p, i) => (i === slot ? pad() : p));
      frames();
    },
    click(label: string): void {
      const found = host.querySelectorAll('button').find((b) => visible(b) && b.textContent.startsWith(label));
      if (!found) throw new Error(`no ${label} on ${ui.screen}`);
      found.focus();
      found.click();
      frames();
    },
    /** To the seats, against a friend. */
    toSeats(): void {
      ui.show('title');
      frames();
      g.click('Fight');
      g.click('a friend');
      g.click('Single fight');
      expect(ui.screen).toBe('seats');
    },
    /** From the seats into a fight of the first two. */
    toFight(): void {
      g.click('Next');
      g.click('Tamsin');
      g.click('Juno');
      if (ui.screen === 'select') g.click('Fight');
      expect(ui.screen).toBe('fight');
    },
    results(): void {
      ui.showResults(fight(), 0);
      frames();
    },
    at: () => faked(document.activeElement!),
    names: () => host.find('vb-seats').querySelectorAll('.vb-seat-name').map((e) => e.textContent),
    lit: () => host.find('vb-seat-row').children.map((p) => p.className.includes('vb-live')),
    banner: () => host.find('vb-select').find('vb-banner').textContent,
    moves: () => host.find('vb-moves'),
  };
  return g;
}

describe('the way out of the seats', () => {
  it.each(['Next', 'Back'])('by %s leads back to the pause after "Change controls", and only then', (way) => {
    const g = game();
    g.toSeats();
    g.toFight();
    g.key('Escape');
    g.click('Change controls');
    expect(g.ui.screen).toBe('seats');
    g.click(way);
    expect([g.ui.screen, g.at().textContent]).toEqual(['pause', 'Change controls']);
    g.click('Resume');
    g.results();
    g.click('Change fighter');
    g.key('Escape');
    expect(g.ui.screen).toBe('seats');
    g.click(way);
    expect(g.ui.screen).toBe(way === 'Next' ? 'select' : 'mode');
  });

  it('after a fight that was left from the pause leads to the fighters too', () => {
    const g = game();
    g.toSeats();
    g.toFight();
    g.key('Escape');
    g.click('Change controls');
    g.click('Next');
    g.click('Quit');
    expect(g.ui.screen).toBe('title');
    g.toSeats();
    g.click('Next');
    expect(g.ui.screen).toBe('select');
  });

  it('from the settings and the moves still leads to where they were opened', () => {
    const g = game();
    g.toSeats();
    g.toFight();
    g.key('Escape');
    g.click('Moves');
    g.key('Escape');
    expect([g.ui.screen, g.at().textContent]).toEqual(['pause', 'Moves']);
    g.click('Quit');
    g.click('Fight');
    g.click('the computer');
    g.click('Single fight');
    g.click('Combos');
    g.key('Escape');
    expect([g.ui.screen, g.at().textContent]).toEqual(['select', 'Combos']);
  });
});

describe('a controller that wakes on the fighter screen', () => {
  /** Until the fighters, with a controller that wakes there, and back. */
  const wakeLater = (byHand: boolean) => {
    const g = game();
    g.toSeats();
    if (byHand) g.key('ArrowUp', 'ArrowRight');
    const before = g.names();
    g.click('Next');
    pads = [pad([3])];
    g.frames(3);
    pads = [pad()];
    g.frames();
    g.click('Back');
    expect(g.ui.screen).toBe('seats');
    return { before, after: g.names() };
  };

  it('has its seat when they go back to the seats', () => {
    expect(wakeLater(false).after).toEqual(['Keyboard', 'Controller 1']);
  });

  it('leaves alone what they chose by hand', () => {
    const { before, after } = wakeLater(true);
    expect(before).not.toEqual(['Keyboard, left half', 'Keyboard, right half']);
    expect(after).toEqual(before);
  });
});

describe('a controller that wakes on the seats', () => {
  it.each([['A', A], ['B', B], ['Start', START], ['X', X]])('by %s is only made known: it gets its seat and its plate lights up', (_name, button) => {
    const g = game();
    g.toSeats();
    expect(g.names()).toEqual(['Keyboard, left half', 'Keyboard, right half']);
    pads = [pad([button])];
    g.frames(60);
    expect([g.ui.screen, g.names(), g.lit()]).toEqual(['seats', ['Keyboard', 'Controller 1'], [false, true]]);
    pads = [pad()];
    g.frames();
    expect(g.lit()).toEqual([false, false]);
    // From now on it is as good as any.
    g.press(0, B);
    expect(g.ui.screen).toBe('mode');
  });

  it('by the d-pad moves nothing, however long it is held', () => {
    const g = game();
    g.toSeats();
    pads = [pad([12])];
    g.frames(80);
    expect(g.at().textContent).toBe('Next');
  });

  it('as the second one makes each have one, and then both can go on', () => {
    const g = game();
    pads = [pad(), null];
    g.toSeats();
    expect(g.names()).toEqual(['Keyboard', 'Controller 1']);
    pads = [pad(), pad([A])];
    g.frames();
    expect([g.ui.screen, g.names(), g.lit()]).toEqual(['seats', ['Controller 1', 'Controller 2'], [false, true]]);
    pads = [pad(), pad()];
    g.frames();
    g.press(1, A);
    expect(g.ui.screen).toBe('select');
  });

  it('over a paused fight does the same', () => {
    const g = game();
    g.toSeats();
    g.toFight();
    g.key('Escape');
    g.click('Change controls');
    pads = [pad([A])];
    g.frames();
    expect([g.ui.screen, g.names(), g.lit()]).toEqual(['seats', ['Keyboard', 'Controller 1'], [false, true]]);
  });

  it('elsewhere still acts at once', () => {
    const g = game();
    g.ui.show('title');
    pads = [pad([A])];
    g.frames();
    expect(g.ui.screen).toBe('mode');
  });
});

describe('both controllers', () => {
  it('steer at the second player\'s step too, without a button first', () => {
    const g = game();
    pads = [pad(), pad()];
    g.toSeats();
    g.press(0, A);
    g.press(0, A);
    expect([g.banner(), g.at().textContent.startsWith('Surprise me')]).toEqual(['Player 2, choose your fighter', true]);
    g.steer(1, 0, 1);
    const below = g.at().textContent;
    expect(below.startsWith('Surprise me')).toBe(false);
    g.steer(1, 1, 0);
    expect(g.at().textContent).not.toBe(below);
    g.steer(0, -1, 0);
    expect(g.at().textContent).toBe(below);
  });

  it('are one person\'s again on the title and against the computer', () => {
    const g = game();
    pads = [pad(), pad()];
    g.toSeats();
    expect(g.ui.two).toBe(true);
    g.key('Escape', 'Escape');
    expect([g.ui.screen, g.ui.two]).toEqual(['title', false]);
    g.click('Fight');
    g.click('the computer');
    g.click('Single fight');
    expect([g.ui.screen, g.ui.two]).toEqual(['select', false]);
    const was = g.at();
    g.steer(1, 1, 0);
    expect(g.at()).toBe(was);
  });
});

describe('the moves from the pause of two people', () => {
  const tab = (g: ReturnType<typeof game>) => g.moves().find('vb-moves-head').children.find((c) => c.getAttribute('aria-pressed') === 'true')!.textContent;

  it('start with the fighter of whoever paused, and the other one is a tab away', () => {
    const g = game();
    pads = [pad(), pad()];
    g.toSeats();
    g.toFight();
    g.press(1, START);
    g.click('Moves');
    expect(tab(g)).toBe('Juno');
    g.click('Tamsin');
    expect(tab(g)).toBe('Tamsin');
    g.key('Escape');
    g.click('Resume');
    g.press(0, START);
    g.click('Moves');
    expect(tab(g)).toBe('Tamsin');
  });

  it.each<[string, Seats, string]>([
    ['the one on the keyboard', [0, 'keys'], 'Juno'],
    ['Player 1 where both are on it', ['keysLeft', 'keysRight'], 'Tamsin'],
  ])('take Esc for %s', (_name, seats, fighter) => {
    const g = game();
    pads = [pad()];
    g.toSeats();
    g.ui.setSeats(seats);
    g.toFight();
    g.key('Escape');
    g.click('Moves');
    expect(tab(g)).toBe(fighter);
  });

  it('start with Player 1\'s when nobody asked for the pause', () => {
    const g = game();
    pads = [pad(), pad()];
    g.toSeats();
    g.toFight();
    g.press(1, START);
    g.click('Resume');
    // As when a controller is pulled out.
    g.ui.show('pause');
    g.click('Moves');
    expect(tab(g)).toBe('Tamsin');
  });

  it('name the keys of both and the directions as they are seen, from the pause and from the fighter screen', () => {
    const g = game();
    g.toSeats();
    g.toFight();
    g.key('Escape');
    g.click('Moves');
    expect(g.moves().find('vb-moves-whose').hidden).toBe(false);
    expect(g.moves().find('vb-everybody').textContent).toContain('Arrows left or right');
    g.key('Escape');
    g.click('Quit');
    g.toSeats();
    g.click('Next');
    g.click('Combos');
    expect(g.moves().find('vb-moves-whose').hidden).toBe(false);
    expect(g.moves().find('vb-everybody').textContent).toContain('Arrows left or right');
  });
});

it('the pause of two names both controllers when both are gone, and then only the one still missing', () => {
  const g = game();
  pads = [pad(), pad()];
  g.toSeats();
  g.toFight();
  pads = [null, null];
  g.ui.show('pause');
  g.frames();
  const said = () => faked(document.activeElement!).parent!.find('vb-missing');
  expect(said().textContent).toContain('Player 1: controller 1 and Player 2: controller 2 are missing');
  pads = [pad(), null];
  g.frames();
  expect(said().textContent).toMatch(/^Player 2: controller 2 is missing/);
  pads = [pad(), pad()];
  g.frames();
  expect(said().hidden).toBe(true);
});
