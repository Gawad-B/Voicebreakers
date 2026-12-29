/** The practice room's settings and keys, as the interface wires them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuAction, RoomSetup, StageStats, UiHandlers } from '../../src/core/contracts';
import { createMatch } from '../../src/sim/match';
import { DEFAULT_ROOM } from '../../src/ui/fightOptions';
import { createUi, type Ui } from '../../src/ui/ui';
import { faked, fakePage, FakeElement } from './fakeDom';

const part = vi.hoisted(() => () => ({ el: document.createElement('div'), enter() {}, back() {} }));
vi.mock('../../src/ui/hud/hud', () => ({ createHud: () => ({ ...part(), showFps() {}, update() {}, onEvents() {}, reset() {} }) }));
vi.mock('../../src/ui/hud/callouts', () => ({ createCallouts: () => ({ ...part(), clear() {}, warn() {}, onEvents() {} }) }));
vi.mock('../../src/ui/ult/ultPanel', () => ({ ultPanel: () => ({ ...part(), reset() {}, setPractice() {}, setFighter() {}, setOwner() {}, detach() {} }) }));
vi.mock('../../src/ui/screens/practice', () => ({ practiceScreen: () => part() }));
vi.mock('../../src/ui/screens/results', () => ({ resultsScreen: () => part() }));
vi.mock('../../src/ui/screens/settings', () => ({ settingsScreen: () => ({ ...part(), set() {} }) }));
vi.mock('../../src/ui/screens/moves', () => ({ movesScreen: () => ({ ...part(), setFighter() {} }) }));

beforeEach(() => {
  fakePage();
  vi.stubGlobal('window', { addEventListener() {}, innerWidth: 1280, innerHeight: 720 });
  Object.assign(document, { fonts: { load: () => Promise.resolve() } });
});
afterEach(() => vi.unstubAllGlobals());

function inFight(room = true) {
  const set: RoomSetup[] = [];
  const asked: string[] = [];
  const host = new FakeElement();
  const handlers = {
    onRoomSettings: () => { ui.show('room'); },
    onRoom: (next: RoomSetup) => { set.push(next); },
    onRestart: () => { asked.push('restart'); },
    onShowCombo: () => { asked.push('show'); },
    onResume: () => { ui.show('fight'); },
    onPause: () => { ui.show('pause'); },
    onQuit: () => { asked.push('quit'); },
    onSound: () => {},
  } as unknown as UiHandlers;
  const ui: Ui = createUi(host as unknown as HTMLElement, handlers);
  const s = createMatch({
    fighters: ['tamsin', 'juno'], controllers: ['human', 'cpu'], roundsToWin: 1, roundSeconds: 0, seed: 1,
    ...(room ? { endless: { meter: true, health: true } } : {}),
  });
  ui.updateHud(s, 0, { fps: 60 } as StageStats);
  ui.show('fight');
  const press = (...actions: MenuAction[]) => actions.forEach((a) => ui.handleMenu(a));
  const at = () => faked(document.activeElement!);
  const button = (label: string, within = 'vb-room-settings') => host.find(within).querySelectorAll('button').find((b) => b.textContent === label)!;
  return { ui, host, set, asked, press, at, button };
}

describe('the practice room, with its fight on', () => {
  it('opens its settings on Start or B, and Esc pauses as always', () => {
    for (const way of ['start', 'options'] as const) {
      const { ui, press, at } = inFight();
      press(way);
      expect([ui.screen, at().getAttribute('aria-label')]).toEqual(['room', 'Opponent: Stands still']);
      press(way);
      expect(ui.screen).toBe('fight');
      press('pause');
      expect(ui.screen).toBe('pause');
    }
  });

  it('changes a setting at once and keeps it', () => {
    const { ui, set, press, at } = inFight();
    press('options', 'right');
    expect(set.at(-1)).toEqual({ ...DEFAULT_ROOM, dummy: 'guard' });
    expect(at().getAttribute('aria-label')).toBe('Opponent: Guards');
    press('left', 'left');
    expect(set.at(-1)!.dummy).toBe('hard');
    press('down', 'right', 'confirm');
    expect(set.at(-1)!.meter).toBe(false);
    press('options', 'options');
    expect([ui.screen, at().getAttribute('aria-label')]).toEqual(['room', 'Opponent: Fights back: hard']);
  });

  it('starts again from the panel by Backspace and by Back, while B of a controller only closes it', () => {
    const { ui, asked } = inFight();
    const on = (action: MenuAction, slot: number | null): readonly unknown[] => {
      ui.show('room');
      ui.handleMenu(action, slot);
      return [ui.screen, asked.length];
    };
    expect(on('back', null)).toEqual(['fight', 1]);
    expect(on('restart', 0)).toEqual(['fight', 2]);
    expect(on('back', 0)).toEqual(['fight', 2]);
  });

  it('starts again by its key and by its row', () => {
    const { ui, asked, press, button } = inFight();
    press('restart');
    expect([asked, ui.screen]).toEqual([['restart'], 'fight']);
    press('options');
    button('Start again').click();
    expect([asked, ui.screen]).toEqual([['restart', 'restart'], 'fight']);
  });

  it('shows a combo and goes to the next one', () => {
    const { asked, host, press } = inFight();
    press('nextCombo', 'showCombo');
    expect(asked).toEqual(['show']);
    expect(host.find('vb-room-list').querySelectorAll('.vb-room-combo')[1]!.getAttribute('aria-pressed')).toBe('true');
  });

  it('is left from the panel and from the pause, which has nothing to start again', () => {
    const one = inFight();
    one.press('options');
    one.button('Leave').click();
    expect([one.asked, one.ui.screen]).toEqual([['quit'], 'title']);
    const two = inFight();
    two.press('pause');
    const pause = two.host.find('vb-pause').querySelectorAll('button');
    const table = () => two.host.find('vb-pause').find('vb-controls').children[1]!.children.map((row) => row.children.map((c) => c.textContent).join(' | '));
    expect(table().slice(-5)).toEqual([
      'Pause | Esc | In the settings', 'Practice settings | B | Start', 'Start again | Backspace | Back',
      'Next combo | Tab | Left stick press', 'Show the combo | H | Right stick press',
    ]);
    expect(table().join()).not.toContain('team fight');
    // With the list put away its keys do nothing.
    two.press('pause', 'options');
    two.button('Combos').click();
    two.press('options', 'pause');
    expect([two.ui.screen, table().at(-1)]).toEqual(['pause', 'Start again | Backspace | Back']);
    expect(pause.filter((b) => !b.hidden).map((b) => b.textContent)).toEqual(['Resume', 'Settings', 'Moves', 'Leave practice']);
    pause.at(-1)!.click();
    expect([two.asked, two.ui.screen]).toEqual([['quit'], 'title']);
  });

  it('has none of this in an ordinary fight', () => {
    const { ui, asked, host, press } = inFight(false);
    press('restart', 'nextCombo', 'showCombo', 'options');
    expect([asked, ui.screen, host.find('vb-room').hidden]).toEqual([[], 'fight', true]);
    press('start');
    expect(ui.screen).toBe('pause');
  });
});
