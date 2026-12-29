import type { ComboRecipe, ComboStep, FighterId } from '../../core/types';
import type { Seats } from '../../input/seats';
import { SLIP_MAX } from '../../sim/constants';
import { FIGHTERS } from '../../sim/fighters';
import { needsOf } from '../comboNeeds';
import { columnsOf, inWords, plateText, seatName, type Button } from '../controlRows';
import { add, button, h, setText } from '../dom';
import { FIGHTER_IDS, FIGHTER_TABS, MANY_TABS, type FighterTab } from '../fighterInfo';
import { SLIP_REFILL, slipCount } from '../slipText';
import { everybodyPage } from './everybody';
import type { Screen } from './types';
import './moves.css';

/** The words for a screen reader. */
const WORDS: Record<ComboStep, string> = { light: 'light attack', heavy: 'heavy attack', special: 'special', dash: 'dash', jump: 'jump' };

/** Every button a fighter uses, named once above the combos. */
const KEYS: readonly (readonly [Button, string])[] = [
  ['light', WORDS.light], ['heavy', WORDS.heavy], ['special', WORDS.special],
  ['dash', WORDS.dash], ['guard', 'guard'], ['slip', 'slip'], ['jump', WORDS.jump],
];

function keyLine(seats: Seats | null): HTMLUListElement {
  const list = h('ul', 'vb-move-keys');
  list.setAttribute('aria-label', seats ? "Player 1's and Player 2's buttons" : 'Keys and gamepad buttons');
  const [first, second] = columnsOf(seats);
  for (const [kind, word] of KEYS) {
    const item = add(list, h('li', `vb-step-${kind}`));
    add(item, h('kbd', '', plateText(kind, first)));
    add(item, h('span', 'vb-move-pad', plateText(kind, second)));
    add(item, h('span', '', word));
  }
  return list;
}

/** Whose button is which, for two people. */
const whoseLine = ([one, two]: Seats): string =>
  `Upper and first button: Player 1, ${seatName(one).toLowerCase()}. Lower and second: Player 2, ${seatName(two).toLowerCase()}.`;

/** A button with the other way to press it: "E (left trigger)", or of two people "E (Player 2: O)". */
function both(name: Button, seats: Seats | null): string {
  const [first, second] = columnsOf(seats);
  return `${inWords(name, first)} (${seats ? 'Player 2: ' : ''}${inWords(name, second)})`;
}

function firstLine(seats: Seats | null): string {
  const [first, second] = columnsOf(seats);
  const light = seats ? `${plateText('light', first)}, Player 2: ${plateText('light', second)}` : plateText('light', first);
  return `Press light attack (${light}) again and again: that is already a whole combo. Switch, in a team fight: ${both('tag', seats)}.`;
}

function slipLine(id: FighterId, seats: Seats | null): string {
  const count = FIGHTERS[id].slips ?? SLIP_MAX;
  return `${both('slip', seats)} while being hit slips you behind your opponent. You have ${slipCount(count)}. ${SLIP_REFILL}`;
}

function comboRow(combo: ComboRecipe, seats: Seats | null): HTMLLIElement {
  const row = h('li', 'vb-move');
  add(row, h('h3', '', combo.name));
  const steps = add(row, h('div', 'vb-move-steps'));
  steps.setAttribute('role', 'img');
  steps.setAttribute('aria-label', combo.steps.map((s) => WORDS[s]).join(', '));
  const [upper, lower] = columnsOf(seats);
  for (const step of combo.steps) {
    const cell = add(steps, h('span', `vb-step vb-step-${step}`));
    add(cell, h('kbd', '', plateText(step, upper)));
    add(cell, h('span', '', plateText(step, lower)));
  }
  const tags = add(row, h('p', 'vb-move-tags'));
  for (const { text, className } of needsOf(combo)) add(tags, h('span', className, text));
  return row;
}

export interface MovesScreen extends Screen {
  /** Which fighter to show the next time the screen opens. `seats`: over a fight of two people, whose buttons it then names. */
  setFighter(id: FighterId, seats?: Seats | null): void;
}

export function movesScreen(onBack: () => void, fighters: readonly FighterTab[] = FIGHTER_TABS): MovesScreen {
  const el = h('section', 'vb-screen vb-moves');
  el.setAttribute('aria-label', 'Moves');
  const plate = add(el, h('div', 'vb-plate vb-moves-plate'));
  const many = fighters.length > MANY_TABS;
  const head = add(plate, h('div', many ? 'vb-moves-head vb-compact' : 'vb-moves-head'));
  head.dataset.row = '';
  add(head, button('Back', onBack));
  /** The page shown: one fighter's combos, or what everybody can do. */
  let page: FighterId | 'all' = FIGHTER_IDS[0]!;
  let seats: Seats | null = null;
  const pages: readonly { id: FighterId | 'all'; name: string }[] = [{ id: 'all', name: 'Everybody' }, ...fighters];
  const tabs = pages.map(({ id, name }) => {
    const tab = add(head, button(many ? name.split(' ')[0]! : name, () => choose(id), 'vb-toggle'));
    tab.setAttribute('aria-label', name);
    tab.addEventListener('focus', () => choose(id));
    return tab;
  });
  const banner = add(head, h('h2', 'vb-banner'));
  const whose = h('p', 'vb-moves-whose');
  const combos = h('div', 'vb-moves-combos');
  const basics = h('div', 'vb-moves-basics');
  const first = add(basics, h('p'));
  const slips = add(basics, h('p'));
  const list = h('ul', 'vb-move-list');
  let everybody: HTMLElement;

  /** Whatever names buttons and is the same for every fighter. */
  function build(): void {
    whose.hidden = seats === null;
    setText(whose, seats ? whoseLine(seats) : '');
    setText(first, firstLine(seats));
    combos.replaceChildren(basics, keyLine(seats), list);
    everybody = everybodyPage(seats);
    plate.replaceChildren(head, whose, combos, everybody);
  }
  build();

  function show(): void {
    const all = page === 'all';
    banner.textContent = all ? 'Moves' : 'Combos';
    combos.hidden = all;
    everybody.hidden = !all;
    if (page !== 'all') {
      list.replaceChildren(...FIGHTERS[page].combos.map((combo) => comboRow(combo, seats)));
      setText(slips, slipLine(page, seats));
    }
    tabs.forEach((tab, i) => {
      const current = pages[i]!.id === page;
      tab.setAttribute('aria-pressed', String(current));
      tab.toggleAttribute('data-autofocus', current);
    });
  }

  function choose(id: FighterId | 'all'): void {
    if (id === page) return;
    page = id;
    show();
  }

  return {
    el,
    enter: show,
    back: onBack,
    setFighter(id, who = null) {
      page = id;
      if (who === seats) return;
      seats = who;
      build();
    },
  };
}
