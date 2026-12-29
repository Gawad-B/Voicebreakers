import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Seats } from '../../src/input/seats';
import { SLIP_FILL_FAST_TICKS, SLIP_FILL_TICKS, SLIP_MAX, TICKS_PER_SECOND } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { everybodyPage } from '../../src/ui/screens/everybody';
import { movesScreen } from '../../src/ui/screens/moves';
import { pauseScreen } from '../../src/ui/screens/pause';
import { slipCount } from '../../src/ui/slipText';
import { faked, fakePage } from './fakeDom';

const { slips } = FIGHTERS.juno;
const REFILL = `One comes back every ${SLIP_FILL_FAST_TICKS / TICKS_PER_SECOND} seconds, or ${SLIP_FILL_TICKS / TICKS_PER_SECOND} when you have used them all.`;

beforeEach(fakePage);
afterEach(() => {
  vi.unstubAllGlobals();
  if (slips === undefined) delete FIGHTERS.juno.slips;
  else FIGHTERS.juno.slips = slips;
});

describe('what the move list says about slips', () => {
  it('goes by the fighter shown', () => {
    FIGHTERS.juno.slips = SLIP_MAX + 1;
    const screen = movesScreen(() => {});
    const says = (): string => faked(screen.el).find('vb-moves-basics').textContent;
    screen.setFighter('juno');
    screen.enter!();
    expect(says()).toContain(`You have ${slipCount(SLIP_MAX + 1)}. ${REFILL}`);
    screen.setFighter('tamsin');
    screen.enter!();
    expect(says()).toContain(`You have ${slipCount(SLIP_MAX)}. ${REFILL}`);
    expect(says()).toContain('E (left trigger) while being hit');
    // By its tab as well.
    faked(screen.el).find('vb-moves-head').children.find((tab) => tab.textContent.startsWith('Juno'))!.focus();
    expect(says()).toContain(`You have ${slipCount(SLIP_MAX + 1)}`);
    expect(says()).not.toContain(`You have ${slipCount(SLIP_MAX)}`);
  });
});

describe('the other places that tell of slips and guard', () => {
  it.each([
    ['the pause table', () => pauseScreen({} as never, () => {}, () => {}, () => {}, () => {}).el],
    ['the page of what everybody can do', everybodyPage],
  ])('%s names the slip key, how often one comes back, and not guard', (_name, make) => {
    const text = faked(make()).textContent;
    expect(text).toContain(REFILL);
    expect(text).toContain(`Everybody has ${slipCount(SLIP_MAX)}`);
    expect(text).not.toMatch(/[Gg]uard while being hit/);
  });

  it('the pause table gives both keys of guard', () => {
    expect(faked(pauseScreen({} as never, () => {}, () => {}, () => {}, () => {}).el).textContent).toContain('GuardI or Left ShiftRight bumper');
  });
});

describe('the keys and directions of the move list', () => {
  /** What stands on the plates of one row of the page for everybody, upper then lower, and the words for a screen reader. */
  function row(seats: Seats | null, name: string) {
    const li = faked(everybodyPage(seats)).querySelectorAll('.vb-basic').find((r) => r.children[0]!.textContent === name)!;
    const steps = li.find('vb-move-steps');
    return { plates: steps.children.map((cell) => cell.children.map((c) => c.textContent)), label: steps.getAttribute('aria-label'), text: li.find('vb-basic-text').textContent };
  }

  it('are those of the whole keyboard and the gamepad for one person, seen from behind', () => {
    expect(row(null, 'Sidestep')).toMatchObject({ plates: [['I', 'RB'], ['A D', 'Stick left or right']], label: 'guard and left or right, hold guard, then step' });
    expect(row(null, 'Roll')).toEqual({
      plates: [['I', 'RB'], ['W S', 'Stick up or down']], label: 'guard and toward or away, hold guard, then step', text: 'Through or away. Costs guard. Guard is I or Left Shift.',
    });
    expect(row(null, 'Throw').plates).toEqual([['I', 'RB'], ['J', 'X']]);
    expect(row(null, 'Slip').plates).toEqual([['E', 'LT']]);
    const screen = movesScreen(() => {});
    screen.setFighter('tamsin');
    screen.enter!();
    const el = faked(screen.el);
    expect(el.find('vb-moves-whose').hidden).toBe(true);
    expect(el.find('vb-moves-basics').children.map((p) => p.textContent)).toEqual([
      'Press light attack (J) again and again: that is already a whole combo. Switch, in a team fight: Q (right stick press).',
      `E (left trigger) while being hit slips you behind your opponent. You have ${slipCount(SLIP_MAX)}. ${REFILL}`,
    ]);
    expect(el.find('vb-move-keys').children.map((li) => li.children.map((c) => c.textContent).join(' '))).toEqual([
      'J X light attack', 'O Y heavy attack', 'K LB special', 'L B dash', 'I or Left Shift RB guard', 'E LT slip', 'Space A jump',
    ]);
  });

  it('are those of both seats for two, seen from the side: left and right roll, up and down sidestep', () => {
    expect(row(['keysLeft', 'keysRight'], 'Roll')).toEqual({
      plates: [['Left Shift', 'L'], ['A D', 'Arrows left or right']], label: 'guard and left or right, hold guard, then step', text: 'Through or away. Costs guard.',
    });
    expect(row(['keysLeft', 'keysRight'], 'Sidestep')).toMatchObject({
      plates: [['Left Shift', 'L'], ['W S', 'Arrows up or down']], label: 'guard and up or down, hold guard, then step',
    });
    expect(row([1, 'keys'], 'Roll')).toMatchObject({
      plates: [['RB', 'I'], ['Stick left or right', 'A D']], text: 'Through or away. Costs guard. Guard is I or Left Shift.',
    });
    expect(row(['keysLeft', 'keysRight'], 'Break a throw').plates).toEqual([['Left Shift', 'L'], ['F', 'J']]);
  });

  it('change with the seats the page is opened for, and back', () => {
    const screen = movesScreen(() => {});
    const el = faked(screen.el);
    const keys = () => el.find('vb-move-keys').children.map((li) => li.children.slice(0, 2).map((c) => c.textContent).join(' '));
    const combo = () => el.querySelectorAll('.vb-step-light')[1]!.children.map((c) => c.textContent);
    screen.setFighter('tamsin', ['keysRight', 0]);
    screen.enter!();
    expect(keys()).toEqual(['J X', 'K Y', 'U LB', 'I B', 'L RB', 'O LT', 'N A']);
    expect(combo()).toEqual(['J', 'X']);
    expect(el.find('vb-moves-whose').textContent).toBe('Upper and first button: Player 1, keyboard, right half. Lower and second: Player 2, controller 1.');
    const says = el.find('vb-moves-basics').textContent;
    expect(says).toContain('Press light attack (J, Player 2: X)');
    expect(says).toContain('in a team fight: P (Player 2: right stick press).');
    expect(says).toContain('O (Player 2: left trigger) while being hit');
    screen.setFighter('juno', ['keysLeft', 'keysRight']);
    screen.enter!();
    expect(combo()).toEqual(['F', 'J']);
    screen.setFighter('juno');
    screen.enter!();
    expect([combo(), el.find('vb-moves-whose').hidden]).toEqual([['J', 'X'], true]);
    expect(el.find('vb-everybody').textContent).toContain('Guard is I or Left Shift.');
  });
});
