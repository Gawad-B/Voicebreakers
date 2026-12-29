/** Against the computer or a friend, and one against one or two against two, asked before the fighters. */
import { badgeArt } from '../art';
import { add, button, h, markup } from '../dom';
import type { Screen } from './types';
import './mode.css';

/** A head and shoulders, standing on the plate. */
const figure = (x: number, y: number): string =>
  `<circle cx="${x}" cy="${y}" r="8"/><path d="M${x - 12} ${y + 40}V${y + 22}Q${x - 12} ${y + 11} ${x} ${y + 11}Q${x + 12} ${y + 11} ${x + 12} ${y + 22}V${y + 40}Z"/>`;
/** The other side in its own colour, and the stroke between the two sides. */
const sides = (ours: string, theirs: string): string => `${ours}<g fill="#f59a5b">${theirs}</g><path d="M55 14L60 14L45 86L40 86Z"/>`;

const MODES: readonly (readonly [string, string, string])[] = [
  ['Single fight', 'One against one.', sides(figure(24, 36), figure(76, 36))],
  ['Team fight', 'Two against two. Switch in the middle of the fight.', sides(figure(18, 27) + figure(31, 44), figure(82, 27) + figure(69, 44))],
];

const AGAINST: readonly string[] = ['the computer', 'a friend'];

export function modeScreen(onPick: (choice: { team: boolean; friend: boolean }) => void, onBack: () => void): Screen {
  const el = h('section', 'vb-screen vb-mode');
  el.setAttribute('aria-label', 'Choose your fight');
  add(el, h('h2', 'vb-banner', 'Choose your fight'));
  let friend = false;
  const against = add(el, h('div', 'vb-against'));
  against.dataset.row = '';
  against.setAttribute('role', 'group');
  against.setAttribute('aria-label', 'Against');
  add(against, h('span', 'vb-against-name', 'Against:')).setAttribute('aria-hidden', 'true');
  const others = AGAINST.map((label, i) => add(against, button(label, () => {
    friend = i === 1;
    mark();
  }, 'vb-toggle')));
  function mark(): void {
    others.forEach((other, i) => other.setAttribute('aria-pressed', String((i === 1) === friend)));
  }
  mark();
  const row = add(el, h('div', 'vb-modes'));
  row.dataset.row = '';
  let chosen = 0;
  const plates = MODES.map(([name, about, mark], i) => {
    const plate = add(row, button('', () => {
      chosen = i;
      onPick({ team: i === 1, friend });
    }, 'vb-mode-plate'));
    plate.addEventListener('focus', () => aim(i));
    add(plate, markup(badgeArt({ main: '#8c3f6e', deep: '#2b2350', mark }), 'vb-badge-box'));
    add(plate, h('span', 'vb-mode-name', name));
    add(plate, h('span', 'vb-mode-about', about));
    return plate;
  });
  /** Where the focus goes when the screen opens, and on the way up from Back or from the plates. */
  function aim(at: number): void {
    plates.forEach((plate, i) => plate.toggleAttribute('data-autofocus', i === at));
    // Only from a plate, or the screen would open on the row.
    others.forEach((other, i) => other.toggleAttribute('data-autofocus', (i === 1) === friend));
  }
  add(el, button('Back', onBack, 'vb-mode-back'));
  return {
    el,
    back: onBack,
    enter: () => {
      aim(chosen);
      for (const other of others) other.toggleAttribute('data-autofocus', false);
    },
  };
}
