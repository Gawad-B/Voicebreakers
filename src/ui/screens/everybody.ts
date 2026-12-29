/** The move list's page of what every fighter can do, and what beats what. */
import type { Seats } from '../../input/seats';
import { columnsOf, plateText, type Button, type Column } from '../controlRows';
import { add, h } from '../dom';
import { everybodysSlips, SLIP_REFILL } from '../slipText';

/** What a plate says for each way of playing, and the words for a screen reader. */
interface Press { plate(column: Column): string; word: string }

interface Move { name: string; presses: readonly Press[]; how: string; text: string }

const button = (name: Button, word: string): Press => ({ plate: (column) => plateText(name, column), word });
const JUMP = button('jump', 'jump');
const LIGHT = button('light', 'light attack');
const SLIP = button('slip', 'slip');
/** The shorter of its two keys, since it always stands beside another button. */
const GUARD: Press = { plate: (column) => (column === 'keys' ? 'I' : plateText('guard', column)), word: 'guard' };

/** Both ways along a line of the picture. */
const steer = (keys: string, way: string) => (column: Column): string =>
  (column === 'pad' ? `Stick ${way}` : column === 'keysRight' ? `Arrows ${way}` : keys);
const SIDEWAYS = steer('A D', 'left or right');
const UPRIGHT = steer('W S', 'up or down');

/**
 * What counts is the way to the opponent. One person looks at them over the fighter's shoulder, so that way is up; two
 * people see both from the side, and there it is left or right.
 */
function moves(seats: Seats | null): readonly Move[] {
  const round: Press = seats ? { plate: UPRIGHT, word: 'up or down' } : { plate: SIDEWAYS, word: 'left or right' };
  const across: Press = seats ? { plate: SIDEWAYS, word: 'left or right' } : { plate: UPRIGHT, word: 'toward or away' };
  const twoKeys = columnsOf(seats).includes('keys') ? ' Guard is I or Left Shift.' : '';
  return [
    { name: 'Short hop', presses: [JUMP], how: 'tap and let go', text: 'Half as high and quicker down. Holding jumps fully.' },
    { name: 'Sidestep', presses: [GUARD, round], how: 'hold guard, then step', text: 'Out of the line, round your opponent. Not safe from blows that hit all round.' },
    { name: 'Roll', presses: [GUARD, across], how: 'hold guard, then step', text: `Through or away. Costs guard.${twoKeys}` },
    { name: 'Throw', presses: [GUARD, LIGHT], how: 'together', text: 'Takes a foe who guards, sidesteps or rolls.' },
    { name: 'Break a throw', presses: [GUARD, LIGHT], how: 'as soon as you are taken', text: 'Pushes you both apart, unhurt.' },
    { name: 'Slip', presses: [SLIP], how: 'while being hit', text: `Puts you behind your opponent. ${everybodysSlips()} ${SLIP_REFILL}` },
  ];
}

export const BEATS: readonly string[] = [
  'Throw beats guard, roll and sidestep.',
  'Attacks, jump and dash beat throw.',
  'A roll beats single attacks and loses to waiting.',
];

/** `seats`: of two who play, for a fight of theirs. */
export function everybodyPage(seats: Seats | null = null): HTMLElement {
  const page = h('div', 'vb-everybody');
  const list = add(page, h('ul', 'vb-move-list'));
  const [upper, lower] = columnsOf(seats);
  for (const move of moves(seats)) {
    const row = add(list, h('li', 'vb-move vb-basic'));
    add(row, h('h3', '', move.name));
    const steps = add(row, h('div', 'vb-basic-press'));
    const buttons = add(steps, h('div', 'vb-move-steps'));
    buttons.setAttribute('role', 'img');
    buttons.setAttribute('aria-label', `${move.presses.map((p) => p.word).join(' and ')}, ${move.how}`);
    for (const { plate, word } of move.presses) {
      const cell = add(buttons, h('span', `vb-step vb-step-${word.split(' ')[0]}`));
      add(cell, h('kbd', '', plate(upper)));
      add(cell, h('span', '', plate(lower)));
    }
    add(steps, h('span', 'vb-basic-how', move.how));
    add(row, h('p', 'vb-basic-text', move.text));
  }
  const beats = add(page, h('div', 'vb-beats'));
  add(beats, h('h3', '', 'What beats what'));
  for (const line of BEATS) add(beats, h('p', '', line));
  return page;
}
