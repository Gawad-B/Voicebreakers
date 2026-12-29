/** The story's screens: what they show, what they call back, and the way through them by menu actions. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StorySave } from '../../src/story/flow';
import { CHAPTERS, ENDINGS } from '../../src/story/story';
import type { StoryLine } from '../../src/story/types';
import { navigate } from '../../src/ui/menuNav';
import { cardScreen } from '../../src/ui/screens/story/card';
import { choiceScreen } from '../../src/ui/screens/story/choice';
import { endingScreen } from '../../src/ui/screens/story/ending';
import { lostScreen } from '../../src/ui/screens/story/lost';
import { memories } from '../../src/ui/screens/story/memories';
import { talkScreen } from '../../src/ui/screens/story/talk';
import { wallScreen } from '../../src/ui/screens/story/wall';
import type { Screen } from '../../src/ui/screens/types';
import { faked, fakePage, type FakeElement } from './fakeDom';

let still = false;
beforeEach(() => {
  still = false;
  vi.useFakeTimers();
  fakePage();
  vi.stubGlobal('matchMedia', () => ({ matches: still }));
  vi.stubGlobal('window', { setTimeout, clearTimeout });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const root = (screen: { el: HTMLElement }): FakeElement => faked(screen.el);
const all = (screen: { el: HTMLElement }, selector: string): FakeElement[] => faked(screen.el).querySelectorAll(selector);
const buttons = (screen: { el: HTMLElement }): FakeElement[] => all(screen, 'button');
const named = (screen: { el: HTMLElement }, text: string): FakeElement => buttons(screen).find((b) => b.textContent === text)!;
const at = (): FakeElement => faked(document.activeElement!);
const press = (screen: Screen, ...actions: ('up' | 'down' | 'left' | 'right' | 'confirm')[]): void => {
  for (const a of actions) navigate(screen.layer ?? screen.el, a);
};
const save = (over: Partial<StorySave> = {}): StorySave => ({ chapter: 0, at: null, endings: [], ...over });

describe('the wall', () => {
  function wall(over: Partial<StorySave> = {}) {
    const begun: [number, boolean][] = [];
    let left = 0;
    const screen = wallScreen({ begin: (c, fresh) => begun.push([c, fresh]), back: () => { left += 1; } });
    screen.fill(save(over));
    return { screen, begun, left: () => left, frames: () => all(screen, '.vb-frame') };
  }
  const states = (frames: FakeElement[]) => frames.map((f) => f.dataset.state![0]).join('');
  const disabled = (frames: FakeElement[]) => frames.map((f) => (f as unknown as HTMLButtonElement).disabled);

  it('hangs nine frames with number and title, the closed ones shut', () => {
    const { frames } = wall();
    expect(frames()).toHaveLength(9);
    frames().forEach((f, i) => expect(f.textContent).toBe(`Chapter ${i + 1}${CHAPTERS[i]!.title}`));
    expect(states(frames())).toBe('hllllllll');
    expect(disabled(frames())).toEqual([false, true, true, true, true, true, true, true, true]);
    expect(frames()[0]!.find('vb-badge-box').innerHTML).toContain('<svg');
  });

  it('leaves a frame empty where somebody is gone, and says nothing of it', () => {
    const { frames } = wall({ chapter: 5 });
    expect(states(frames())).toBe('gggghhlll');
    expect(frames()[0]!.querySelectorAll('.vb-badge-box')).toHaveLength(0);
    expect(frames()[0]!.getAttribute('aria-label')).toBe(`Chapter 1, ${CHAPTERS[0]!.title}`);
    expect(frames()[4]!.getAttribute('aria-label')).toBe(`Chapter 5, ${CHAPTERS[4]!.title}, Marlo Beck`);
    expect(disabled(frames())[0]).toBe(false);
  });

  it('never hangs a borrowed badge', () => {
    const { frames } = wall({ chapter: 9, endings: ['sayonara'] });
    const marks = frames().slice(0, 8).map((f) => f.find('vb-badge-box').innerHTML);
    expect(new Set(marks).size).toBe(8);
  });

  it('has the focus on the frame to go on with, and begins it', () => {
    for (const [over, chapter] of [[{}, 0], [{ chapter: 5 }, 5], [{ chapter: 9, endings: ['okaeri'] as const }, 8]] as const) {
      const { screen, frames, begun } = wall(over);
      press(screen, 'confirm');
      expect(at()).toBe(frames()[chapter]);
      press(screen, 'confirm');
      expect(begun).toEqual([[chapter, false]]);
    }
  });

  it('asks of one already begun whether to go on or start again', () => {
    const { screen, frames, begun, left } = wall({ chapter: 2, at: { chapter: 2, step: 3, burned: 0 } });
    const veil = () => root(screen).find('vb-battle');
    for (const [down, fresh] of [[0, false], [1, true]] as const) {
      frames()[2]!.click();
      expect([veil().hidden, at().textContent, begun.length]).toEqual([false, 'Go on', down]);
      if (down) press(screen, 'down');
      press(screen, 'confirm');
      expect(begun.at(-1)).toEqual([2, fresh]);
    }
    frames()[2]!.click();
    screen.back!();
    expect([veil().hidden, at() === frames()[2], left()]).toEqual([true, true, 0]);
    screen.back!();
    expect(left()).toBe(1);
  });

  it('names the endings seen at the foot, and none before', () => {
    expect(root(wall().screen).find('vb-wall-seen').hidden).toBe(true);
    const { screen } = wall({ chapter: 9, endings: ['silence', 'okaeri'] });
    expect(root(screen).find('vb-wall-seen').textContent).toBe('Endings seen: Two Chairs, The Names');
  });
});

describe('the talk', () => {
  const LINES: readonly StoryLine[] = [
    { who: null, text: 'It rains.' },
    { who: 'tamsin', text: 'Have you eaten?' },
    { who: 'fog', text: 'One name.' },
    { who: 'echo', text: 'Late.' },
  ];
  function talk() {
    const seen: StoryLine[] = [];
    const calls: string[] = [];
    const screen = talkScreen({ onLine: (l) => seen.push(l), onDone: () => calls.push('done'), onLeave: () => calls.push('leave') });
    const box = () => root(screen).find('vb-talk-box');
    const written = () => root(screen).find('vb-talk-text').children[0]!.textContent;
    const next = () => root(screen).find('vb-talk-next');
    const said = () => root(screen).find('vb-sr').textContent;
    return { screen, seen, calls, box, written, next, said };
  }

  it('writes about 45 letters a second, and tells each line once and whole', () => {
    const { screen, written, said, next, seen } = talk();
    screen.play(LINES);
    expect([written(), said(), seen.length]).toEqual(['', 'It rains.', 1]);
    vi.advanceTimersByTime(100);
    expect(written().length).toBeGreaterThanOrEqual(3);
    expect(written().length).toBeLessThanOrEqual(5);
    expect(said()).toBe('It rains.');
    next().click();
    expect([written(), seen.length]).toEqual(['It rains.', 1]);
    next().click();
    expect([said(), seen[1]]).toEqual(['Tamsin: Have you eaten?', LINES[1]]);
    vi.advanceTimersByTime(1000);
    expect(written()).toBe('Have you eaten?');
  });

  it('names who speaks, and sets the told lines and the fog apart', () => {
    const { screen, next } = talk();
    screen.play(LINES);
    const name = () => root(screen).find('vb-talk-name');
    const looks: [string | undefined, string | null][] = [];
    for (let i = 0; i < 4; i++) {
      looks.push([root(screen).dataset.voice, name().hidden ? null : name().textContent]);
      next().click();
      next().click();
    }
    expect(looks).toEqual([['told', null], ['person', 'Tamsin'], ['fog', 'The fog'], ['person', '???']]);
  });

  it('says when the scene is over, once', () => {
    const { screen, next, calls } = talk();
    screen.play(LINES.slice(0, 1));
    next().click();
    next().click();
    next().click();
    expect(calls).toEqual(['done']);
  });

  it('gives whole lines to who has asked for less motion', () => {
    still = true;
    const { screen, written } = talk();
    screen.play(LINES);
    expect(written()).toBe('It rains.');
  });

  it('waits while the menu is open, and goes on, skips or leaves from there', () => {
    const { screen, written, calls } = talk();
    screen.play(LINES);
    vi.advanceTimersByTime(50);
    screen.back!();
    const stood = written();
    vi.advanceTimersByTime(1000);
    expect([written(), at().textContent]).toEqual([stood, 'Go on']);
    screen.back!();
    vi.advanceTimersByTime(1000);
    expect([written(), at().className]).toEqual(['It rains.', 'vb-talk-next']);
    screen.back!();
    press(screen, 'down', 'confirm');
    expect(calls).toEqual(['done']);
    screen.play(LINES);
    screen.back!();
    press(screen, 'down', 'down', 'confirm');
    expect(calls).toEqual(['done', 'leave']);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the card before a fight and a chapter', () => {
  it('says which fight against whom, with one button', () => {
    const calls: string[] = [];
    const card = cardScreen(() => calls.push('go'), () => calls.push('back'));
    card.fight(2, 'Somebody grey');
    expect(root(card).textContent).toBe('Fight 2 of 3Somebody greyFight');
    expect(buttons(card)).toHaveLength(1);
    buttons(card)[0]!.click();
    card.back!();
    card.chapter(4, 'Blank Tags');
    expect(root(card).textContent).toBe('Chapter 4Blank TagsBegin');
    expect(calls).toEqual(['go', 'back']);
  });
});

describe('the memories on the HUD', () => {
  const four = CHAPTERS[0]!.memories;
  function hud() {
    const own = memories();
    const box = () => root(own).find('vb-memories-box');
    const marks = () => all(own, 'li').map((li) => li.className);
    return { own, box, marks };
  }

  it('shows them for six seconds at the start of a fight', () => {
    const { own, box, marks } = hud();
    expect(box().hidden).toBe(true);
    own.fight(four, 1);
    expect([box().hidden, marks()]).toEqual([false, ['vb-gone', '', '', '']]);
    expect(all(own, 'li').map((li) => li.textContent)).toEqual([...four]);
    vi.advanceTimersByTime(5999);
    expect(box().hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(box().hidden).toBe(true);
  });

  it('comes back for four seconds when one burns, and crosses it out', () => {
    const { own, box, marks } = hud();
    own.fight(four, 0);
    vi.advanceTimersByTime(10000);
    own.burn(0);
    expect([box().hidden, marks()[0], root(own).find('vb-sr').textContent]).toEqual([false, 'vb-gone vb-now', `Forgotten: ${four[0]}`]);
    vi.advanceTimersByTime(4000);
    expect(box().hidden).toBe(true);
    own.burn(1);
    own.clear();
    expect([box().hidden, vi.getTimerCount()]).toEqual([true, 0]);
  });
});

describe('the last choice', () => {
  function choice() {
    const chosen: string[] = [];
    const screen = choiceScreen((id) => chosen.push(id), 5000);
    screen.enter!();
    return { screen, chosen };
  }

  it('shows the two words with what they mean, and that silence answers too', () => {
    const text = root(choice().screen).textContent;
    for (const word of ['Okaeri', 'Welcome home. Call Ida back.', 'Sayonara', 'Goodbye. Give the fog your own name.', 'Or say nothing']) expect(text).toContain(word);
  });

  it('calls back once, by a button for each answer', () => {
    for (const [moves, id] of [[[], 'silence'], [['up'], 'okaeri'], [['up', 'right'], 'sayonara']] as const) {
      const { screen, chosen } = choice();
      vi.advanceTimersByTime(1000);
      press(screen, 'confirm', ...moves, 'confirm', 'confirm');
      expect(chosen).toEqual([id]);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it('does not take a press meant for the scene before', () => {
    const { screen, chosen } = choice();
    buttons(screen)[0]!.click();
    expect(chosen).toEqual([]);
  });

  it('takes silence when the fog has waited, and not after it has been left', () => {
    const { chosen } = choice();
    vi.advanceTimersByTime(5000);
    expect(chosen).toEqual(['silence']);
    const left = choice();
    left.screen.stop();
    vi.advanceTimersByTime(9000);
    expect(left.chosen).toEqual([]);
  });

  it('marks a word that was heard, stops waiting and leaves the answer to the caller', () => {
    const { screen, chosen } = choice();
    screen.heard('sayonara');
    vi.advanceTimersByTime(9000);
    expect(chosen).toEqual([]);
    expect(buttons(screen).map((b) => b.className.includes('vb-heard-word'))).toEqual([false, true, false]);
    screen.enter!();
    expect(buttons(screen).some((b) => b.className.includes('vb-heard-word'))).toBe(false);
  });
});

describe('the ending and a lost fight', () => {
  it('names the ending and leads back to the wall', () => {
    let done = 0;
    const screen = endingScreen(() => { done += 1; });
    screen.fill(ENDINGS[0]!);
    expect(root(screen).textContent).toBe('Two ChairsThe endBack to the wall');
    named(screen, 'Back to the wall').click();
    screen.back!();
    expect(done).toBe(2);
  });

  it('lets one try again or leave', () => {
    const calls: string[] = [];
    const screen = lostScreen(() => calls.push('again'), () => calls.push('leave'));
    expect(root(screen).textContent).toContain('The fog lets you go. This time.');
    press(screen, 'confirm', 'confirm');
    press(screen, 'down', 'confirm');
    screen.back!();
    expect(calls).toEqual(['again', 'leave', 'leave']);
  });
});
