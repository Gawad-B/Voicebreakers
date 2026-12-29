import type { UiHandlers } from '../../core/contracts';
import type { Seats } from '../../input/seats';
import { columnOf, CONTROL_ROWS, roomRows, seatName, type Column, type ControlRow } from '../controlRows';
import { add, button, h, setText } from '../dom';
import { everybodysSlips, SLIP_REFILL } from '../slipText';
import type { Screen } from './types';

type Head = readonly [string, Column];
const ALONE: readonly Head[] = [['Keyboard', 'keys'], ['Gamepad', 'pad']];

export interface PauseScreen extends Screen {
  /** `seats`: of the two who play, null against the computer. `missing`: for each of them, whether their controller has been pulled out. */
  /** `room`: over the practice room, where there is nothing to start again and what is left is practising. `combos`: their list is shown there. */
  show(seats: Seats | null, missing: readonly [boolean, boolean], room?: boolean, combos?: boolean): void;
}

function missingText(seats: Seats, missing: readonly [boolean, boolean]): string {
  const whose = seats.map((seat, who) => `Player ${who + 1}: ${seatName(seat).toLowerCase()}`).filter((_, who) => missing[who]);
  return whose.length === 1
    ? `${whose[0]} is missing. Plug it in again, or change controls.`
    : `${whose.join(' and ')} are missing. Plug them in again, or change controls.`;
}

function fill(table: HTMLTableElement, heads: readonly Head[], rows: readonly ControlRow[]): void {
  const head = h('thead');
  const top = add(head, h('tr'));
  for (const label of ['Action', ...heads.map(([name]) => name)]) add(top, h('th', '', label)).scope = 'col';
  const body = h('tbody');
  for (const line of rows) {
    const row = add(body, h('tr'));
    add(row, h('th', '', line.action)).scope = 'row';
    for (const [, column] of heads) {
      const cell = add(row, h('td'));
      if (column === 'pad') cell.textContent = line.pad;
      else add(cell, h('kbd', '', line[column]));
    }
  }
  table.replaceChildren(head, body);
}

export function pauseScreen(
  handlers: UiHandlers, onSettings: () => void, onMoves: () => void, onQuit: () => void, onSeats: () => void,
): PauseScreen {
  const el = h('section', 'vb-screen vb-pause');
  el.setAttribute('aria-label', 'Paused');
  const menu = add(el, h('div', 'vb-plate vb-pause-menu'));
  add(menu, h('h2', '', 'Paused'));
  const missing = add(menu, h('p', 'vb-missing'));
  missing.setAttribute('role', 'alert');
  missing.hidden = true;
  add(menu, button('Resume', () => handlers.onResume(), 'vb-big'));
  const change = add(menu, button('Change controls', onSeats));
  change.hidden = true;
  const rematch = add(menu, button('Restart', () => handlers.onRematch()));
  add(menu, button('Settings', onSettings));
  add(menu, button('Moves', onMoves));
  const quit = add(menu, button('Quit', onQuit));
  const help = add(el, h('div', 'vb-plate vb-pause-help'));
  add(help, h('h2', '', 'Controls'));
  const table = add(help, h('table', 'vb-controls'));
  fill(table, ALONE, CONTROL_ROWS);
  add(help, h('p', 'vb-slip-note', `A slip puts you behind your opponent. ${everybodysSlips()} ${SLIP_REFILL}`));
  let filled: Seats | null = null;
  let listed = CONTROL_ROWS;
  return {
    el,
    back: () => handlers.onResume(),
    show(seats, lost, room = false, combos = false) {
      rematch.hidden = room;
      setText(quit, room ? 'Leave practice' : 'Quit');
      change.hidden = seats === null;
      missing.hidden = seats === null || !(lost[0] || lost[1]);
      if (seats && !missing.hidden) setText(missing, missingText(seats, lost));
      const rows = room ? roomRows(combos) : CONTROL_ROWS;
      if (seats === filled && rows === listed) return;
      filled = seats;
      listed = rows;
      fill(table, seats ? [['Player 1', columnOf(seats[0])], ['Player 2', columnOf(seats[1])]] : ALONE, rows);
    },
  };
}
