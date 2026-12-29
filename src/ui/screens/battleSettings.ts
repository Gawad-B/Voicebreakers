/** Time, rounds, the arena and the computer's level, on a panel that lies over the fighter screen. */
import type { FightOptions } from '../../core/contracts';
import { PLACE_IDS } from '../../render/arena/places/names';
import type { Difficulty } from '../../core/types';
import { add, button, h, setText } from '../dom';
import { DEFAULT_OPTIONS, ROUND_SECONDS } from '../fightOptions';
import { focusAgain, focusFirst } from '../menuNav';
import { arenaName, arenaRow, choiceRow, panelFrame } from './panelRows';

export interface BattleSettings {
  /** The button for the foot of the screen, which opens the panel and says what is set. */
  readonly opener: HTMLElement;
  /** Covers the screen while the panel is up: a click on it, beside the panel, closes. */
  readonly el: HTMLElement;
  /** Where the arrows stay while it is open. */
  readonly panel: HTMLElement;
  readonly isOpen: boolean;
  readonly difficulty: Difficulty;
  readonly options: FightOptions;
  toggle(): void;
  /** Against a friend there is no computer whose level could be set. */
  setFriend(on: boolean): void;
  /** `refocus`: back to where the focus was before it opened. */
  close(refocus?: boolean): void;
}

const LEVELS: readonly (readonly [Difficulty, string])[] = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];

const ARENAS: readonly FightOptions['place'][] = [...PLACE_IDS, 'any'];

/** `onBeside` is told when a click beside the panel closes it, which no button's sound covers. */
export function battleSettings(screen: HTMLElement, onBeside: () => void): BattleSettings {
  let difficulty: Difficulty = 'normal';
  /** Kept for the next fight as long as the page is open. */
  const options: FightOptions = { ...DEFAULT_OPTIONS };
  let friend = false;
  /** Where the focus was when it opened. */
  let from: Element | null = null;

  const { veil, panel } = panelFrame('Battle settings', () => {
    onBeside();
    close();
  });
  veil.hidden = true;

  const shows: (() => void)[] = [];
  function choice<T>(name: string, choices: readonly (readonly [T, string])[], chosen: () => T, take: (value: T) => void, first = false): HTMLElement {
    const row = choiceRow(panel, name, choices, chosen, (value) => {
      take(value);
      mark();
    }, first);
    shows.push(row.show);
    return row.group;
  }
  choice('Time', [[true, `${ROUND_SECONDS} seconds`], [false, 'No limit']], () => options.clock, (clock) => {
    options.clock = clock;
  }, true);
  choice<FightOptions['rounds']>('Rounds', [[3, 'Best of 3'], [1, 'Best of 1']], () => options.rounds, (rounds) => {
    options.rounds = rounds;
  });
  shows.push(arenaRow(panel, ARENAS, () => options.place, (place) => {
    options.place = place;
    mark();
  }));
  const levels = choice('Computer', LEVELS, () => difficulty, (level) => {
    difficulty = level;
  });
  add(panel, button('Done', () => close(), 'vb-big vb-done'));

  const opener = button('', () => toggle(), 'vb-opener');
  opener.setAttribute('aria-haspopup', 'dialog');
  opener.setAttribute('aria-keyshortcuts', 'B');
  const says = add(opener, h('span'));
  // The key and the pad's button: which of the two is in the person's hands is not known here.
  for (const [key, look] of [['B', ''], ['Start', 'vb-on-pad']] as const) add(opener, h('kbd', look, key)).setAttribute('aria-hidden', 'true');

  function mark(): void {
    for (const show of shows) show();
    const time = options.clock ? `${ROUND_SECONDS} seconds` : 'no limit';
    const arena = options.place === 'any' ? 'any arena' : arenaName(options.place);
    const text = `Battle settings: ${time}, best of ${options.rounds}${friend ? '' : `, ${difficulty}`}, ${arena}`;
    setText(says, text);
    opener.setAttribute('aria-label', text);
  }

  /** Everything behind the panel: Tab and a screen reader stay out of it while the panel is up. */
  function shut(on: boolean): void {
    for (const other of screen.children) if (other !== veil) other.toggleAttribute('inert', on);
  }

  function close(refocus = true): void {
    if (veil.hidden) return;
    veil.hidden = true;
    screen.toggleAttribute('data-battle', false);
    // Before the focus goes back: nothing inert takes it.
    shut(false);
    if (refocus) focusAgain(screen, from);
  }

  function toggle(): void {
    if (!veil.hidden) return close();
    from = document.activeElement;
    veil.hidden = false;
    screen.toggleAttribute('data-battle', true);
    focusFirst(panel);
    shut(true);
  }

  mark();

  return {
    opener,
    el: veil,
    panel,
    get isOpen() {
      return !veil.hidden;
    },
    get difficulty() {
      return difficulty;
    },
    options,
    toggle,
    setFriend(on) {
      friend = on;
      levels.hidden = on;
      mark();
    },
    close,
  };
}
