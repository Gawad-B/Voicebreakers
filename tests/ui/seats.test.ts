import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchChoice, UiHandlers } from '../../src/core/contracts';
import { focusFirst, navigate } from '../../src/ui/menuNav';
import { modeScreen } from '../../src/ui/screens/mode';
import { pauseScreen } from '../../src/ui/screens/pause';
import { seatsScreen } from '../../src/ui/screens/seats';
import { faked, fakePage, type FakeElement } from './fakeDom';

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

const NONE = [false, false, false, false];
const ONE = [true, false, false, false];
const TWO = [true, true, false, false];
const handlers = { onSound: () => {} } as unknown as UiHandlers;

describe('the choice of who to play against', () => {
  it('hands on the friend with the kind of fight, and keeps it', () => {
    const picked: Pick<MatchChoice, never>[] = [];
    const screen = modeScreen((choice) => picked.push(choice), () => {});
    const el = faked(screen.el);
    const [computer, friend] = el.find('vb-against').children.filter((c) => c.tag === 'button') as [FakeElement, FakeElement];
    const team = el.find('vb-modes').children[1]!;
    screen.enter!();
    expect(computer.getAttribute('aria-pressed')).toBe('true');
    team.fire('click');
    friend.fire('click');
    team.fire('click');
    screen.enter!();
    team.fire('click');
    expect(picked).toEqual([{ team: true, friend: false }, { team: true, friend: true }, { team: true, friend: true }]);
    expect(friend.getAttribute('aria-pressed')).toBe('true');
  });
});

/** The screen as the app and the menu keys meet it. */
function open(pads: boolean[]) {
  const screen = seatsScreen(handlers, () => {}, () => {});
  const el = faked(screen.el);
  const down = [false, false, false, false];
  screen.setPads(pads, down);
  screen.enter!();
  const plates = el.find('vb-seat-row').children;
  return {
    screen, plates, down,
    names: () => plates.map((p) => p.find('vb-seat-name').textContent),
    chooser: (who: number) => plates[who]!.find('vb-seat-device'),
    keys: (who: number) => plates[who]!.find('vb-controls').querySelectorAll('kbd').map((k) => k.textContent),
  };
}

describe('the seats screen', () => {
  it.each([
    [TWO, ['Controller 1', 'Controller 2']],
    [ONE, ['Keyboard', 'Controller 1']],
    [NONE, ['Keyboard, left half', 'Keyboard, right half']],
  ])('opens with %o', (pads, names) => {
    expect(open(pads).names()).toEqual(names);
  });

  it('shows each their own keys, and changes them with left and right', () => {
    const { names, keys, chooser, screen } = open(NONE);
    expect(keys(0).slice(0, 3)).toEqual(['W A S D', 'F', 'G']);
    expect(keys(1).slice(0, 3)).toEqual(['Arrows', 'J', 'K']);
    focusFirst(screen.el);
    navigate(screen.el, 'up');
    navigate(screen.el, 'up');
    expect(document.activeElement).toBe(chooser(0));
    navigate(screen.el, 'right');
    expect(names()).toEqual(['Keyboard, right half', 'Keyboard, left half']);
    expect(screen.seats).toEqual(['keysRight', 'keysLeft']);
  });

  it('sees a controller come and go while it is up', () => {
    const { screen, names, down, plates } = open(NONE);
    screen.setPads(ONE, down);
    expect(names()).toEqual(['Keyboard', 'Controller 1']);
    screen.setPads(TWO, down);
    expect(names()).toEqual(['Controller 1', 'Controller 2']);
    screen.setPads(ONE, down);
    expect(names()).toEqual(['Keyboard', 'Controller 1']);
    down[0] = true;
    screen.setPads(ONE, down);
    expect(plates.map((p) => p.className.includes('vb-live'))).toEqual([false, true]);
  });

  it('keeps what was chosen last while both are there', () => {
    const { screen, names, chooser } = open(NONE);
    chooser(0).fire('click');
    screen.setPads(TWO, NONE);
    screen.enter!();
    expect(names()).toEqual(['Keyboard, right half', 'Keyboard, left half']);
    // Left to the fight: one of the two is gone when the screen is next opened.
    screen.el.hidden = true;
    screen.set([0, 1]);
    screen.setPads(ONE, NONE);
    screen.enter!();
    expect(names()).toEqual(['Keyboard', 'Controller 1']);
  });

  it('moves nobody who still has theirs when it lies over a fight', () => {
    const { screen, names, down } = open(TWO);
    screen.el.hidden = true;
    screen.setPads(ONE, NONE);
    screen.enter!('pause');
    screen.el.hidden = false;
    expect(names()).toEqual(['Controller 1', 'Keyboard']);
    screen.setPads(TWO, down);
    expect(names()).toEqual(['Controller 1', 'Controller 2']);
  });

  it('gives one that turns up over a fight to whoever has none, unless they were changed by hand', () => {
    const { screen, names, chooser, down } = open(ONE);
    screen.enter!('pause');
    screen.setPads(TWO, down);
    expect(names()).toEqual(['Controller 2', 'Controller 1']);
    screen.setPads(ONE, down);
    expect(names()).toEqual(['Keyboard', 'Controller 1']);
    // Player 1 to the left half and back again: the same as before, but by hand.
    chooser(0).fire('click');
    chooser(0).fire('click');
    const chosen = names();
    screen.setPads(TWO, down);
    expect(names()).toEqual(chosen);
  });

  it('hears a controller that turns up with a button down only from its next press on, and lights its plate', () => {
    const { screen, names, down, plates } = open(NONE);
    expect(screen.hears(0)).toBe(false);
    down[0] = true;
    screen.setPads(ONE, down);
    expect(names()).toEqual(['Keyboard', 'Controller 1']);
    expect(plates.map((p) => p.className.includes('vb-live'))).toEqual([false, true]);
    expect(screen.hears(0)).toBe(false);
    screen.setPads(ONE, down);
    expect(screen.hears(0)).toBe(false);
    down[0] = false;
    screen.setPads(ONE, down);
    expect(screen.hears(0)).toBe(true);
    down[0] = true;
    screen.setPads(ONE, down);
    expect(screen.hears(0)).toBe(true);
  });

  it('seats both anew for a controller that turns up on a later visit too, unless they were changed by hand', () => {
    const { screen, names, chooser, down } = open(NONE);
    screen.enter!('select');
    screen.setPads(ONE, down);
    expect(names()).toEqual(['Keyboard', 'Controller 1']);
    screen.setPads(NONE, down);
    expect(names()).toEqual(['Keyboard, left half', 'Keyboard, right half']);
    chooser(0).fire('click');
    screen.enter!('select');
    screen.setPads(ONE, down);
    expect(names()).toEqual(['Keyboard, right half', 'Keyboard, left half']);
  });

  it('reads the hint with each plate, and says politely what changed by itself', () => {
    const { screen, chooser, down } = open(NONE);
    const el = faked(screen.el);
    const hint = el.find('vb-hint') as FakeElement & { id: string };
    for (const who of [0, 1]) expect(chooser(who).getAttribute('aria-describedby')).toBe(hint.id);
    const said = el.find('vb-sr');
    expect([said.getAttribute('aria-live'), said.textContent]).toEqual(['polite', '']);
    chooser(1).fire('click');
    // Player 2 went through what is free, so what they took was the other's.
    expect(said.textContent).toBe('Player 1: Keyboard, right half');
    screen.setPads(ONE, down);
    chooser(0).fire('click');
    expect(said.textContent).toBe('');
    screen.enter!('mode');
    expect(said.textContent).toBe('');
  });

  it('says what a controller that comes or goes has changed', () => {
    const { screen, down } = open(ONE);
    const said = faked(screen.el).find('vb-sr');
    screen.setPads(NONE, down);
    expect(said.textContent).toBe('Player 1: Keyboard, left half. Player 2: Keyboard, right half');
    screen.setPads(ONE, down);
    expect(said.textContent).toBe('Player 1: Keyboard. Player 2: Controller 1');
  });
});

describe('the pause of two people', () => {
  it('shows the keys of both, and whose controller is missing', () => {
    const screen = pauseScreen(handlers, () => {}, () => {}, () => {}, () => {});
    const el = faked(screen.el);
    const head = () => el.find('vb-controls').children[0]!.children[0]!.children.map((c) => c.textContent);
    screen.show(['keysLeft', 1], [false, true]);
    expect(head()).toEqual(['Action', 'Player 1', 'Player 2']);
    expect(el.find('vb-missing').textContent).toBe('Player 2: controller 2 is missing. Plug it in again, or change controls.');
    expect(el.find('vb-missing').hidden).toBe(false);
    screen.show(['keysLeft', 1], [false, false]);
    expect(el.find('vb-missing').hidden).toBe(true);
    screen.show(null, [false, false]);
    expect(head()).toEqual(['Action', 'Keyboard', 'Gamepad']);
  });

  it("forgets the practice room's own keys outside it", () => {
    const screen = pauseScreen(handlers, () => {}, () => {}, () => {}, () => {});
    const text = () => faked(screen.el).find('vb-controls').textContent;
    const before = text();
    screen.show(null, [false, false], true, true);
    expect(text()).toContain('Practice settings');
    screen.show(null, [false, false]);
    expect(text()).toBe(before);
  });

  it('names both when both controllers are missing, and then the one that still is', () => {
    const screen = pauseScreen(handlers, () => {}, () => {}, () => {}, () => {});
    const said = faked(screen.el).find('vb-missing');
    screen.show([0, 1], [true, true]);
    expect(said.textContent).toBe('Player 1: controller 1 and Player 2: controller 2 are missing. Plug them in again, or change controls.');
    screen.show([0, 1], [false, true]);
    expect(said.textContent).toBe('Player 2: controller 2 is missing. Plug it in again, or change controls.');
  });
});
