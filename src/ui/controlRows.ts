/** What does what, for every way of playing: the seats screen, the pause screen, the move list and the ultimate's panel read it. */
import type { ComboStep } from '../core/types';
import type { Seat, Seats } from '../input/seats';

export type Column = 'keys' | 'keysLeft' | 'keysRight' | 'pad';
export type ControlRow = Readonly<Record<'action' | Column, string>>;

const row = (action: string, keys: string, keysLeft: string, keysRight: string, pad: string): ControlRow => ({ action, keys, keysLeft, keysRight, pad });

const ROWS = {
  move: row('Move', 'W A S D', 'W A S D', 'Arrows', 'Left stick'),
  light: row('Light attack', 'J', 'F', 'J', 'X'),
  heavy: row('Heavy attack', 'O', 'G', 'K', 'Y'),
  special: row('Special', 'K', 'R', 'U', 'Left bumper'),
  dash: row('Dash', 'L', 'T', 'I', 'B'),
  jump: row('Jump', 'Space', 'Space', 'N', 'A'),
  guard: row('Guard', 'I or Left Shift', 'Left Shift', 'L', 'Right bumper'),
  slip: row('Slip, while being hit', 'E', 'E', 'O', 'Left trigger'),
  ult: row('Ultimate', 'U', 'C', 'M', 'Both triggers'),
  tag: row('Switch, in a team fight', 'Q', 'Q', 'P', 'Right stick press'),
  pause: row('Pause', 'Esc', 'Esc', 'Esc', 'Start'),
};
export const CONTROL_ROWS: readonly ControlRow[] = Object.values(ROWS);

/** The same way for everybody at the keyboard. */
const roomRow = (action: string, key: string, pad: string): ControlRow => row(action, key, key, key, pad);
const { tag: _tag, pause: _pause, ...FIGHTING } = ROWS;
const ROOM: readonly ControlRow[] = [
  ...Object.values(FIGHTING),
  roomRow('Pause', 'Esc', 'In the settings'),
  roomRow('Practice settings', 'B', 'Start'),
  roomRow('Start again', 'Backspace', 'Back'),
];
const ROOM_WITH_COMBOS: readonly ControlRow[] = [...ROOM, roomRow('Next combo', 'Tab', 'Left stick press'), roomRow('Show the combo', 'H', 'Right stick press')];
/** In the practice room, where one person plays and nobody changes places. `combos`: their list is shown, or its keys do nothing. */
export const roomRows = (combos: boolean): readonly ControlRow[] => (combos ? ROOM_WITH_COMBOS : ROOM);

export type Button = ComboStep | 'guard' | 'slip' | 'tag' | 'ult';
/** What is printed on a controller, where the row says it in words. */
const PRINTED: Partial<Record<Button, string>> = { special: 'LB', guard: 'RB', slip: 'LT', ult: 'LT+RT' };
/** A button as the move list shows it on a plate. */
export const plateText = (button: Button, column: Column): string => (column === 'pad' && PRINTED[button]) || ROWS[button][column];
/** A button in the middle of a sentence. */
export const inWords = (button: Button, column: Column): string => (column === 'pad' && ROWS[button].pad.length > 1 ? ROWS[button].pad.toLowerCase() : ROWS[button][column]);

/** The two ways of playing that a list shows beside each other: of the two who play, or the whole keyboard and the gamepad of one person. */
export const columnsOf = (seats: Seats | null): readonly [Column, Column] => (seats ? [columnOf(seats[0]), columnOf(seats[1])] : ['keys', 'pad']);

export const columnOf = (seat: Seat): Column => (typeof seat === 'number' ? 'pad' : seat);

export function seatName(seat: Seat): string {
  if (typeof seat === 'number') return `Controller ${seat + 1}`;
  return seat === 'keys' ? 'Keyboard' : seat === 'keysLeft' ? 'Keyboard, left half' : 'Keyboard, right half';
}

/** What is held for the weaker ultimate, as it reads in the middle of a sentence. */
export const ultKey = (seat: Seat): string => (typeof seat === 'number' ? 'both triggers' : seat === 'keys' ? 'U' : seat === 'keysLeft' ? 'C' : 'M');
