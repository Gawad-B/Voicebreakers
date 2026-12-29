/** What the menus say about slips, with the numbers of the rules. */
import { SLIP_FILL_FAST_TICKS, SLIP_FILL_TICKS, SLIP_MAX, TICKS_PER_SECOND } from '../sim/constants';
import { FIGHTERS } from '../sim/fighters';

const COUNTS: readonly string[] = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

export const slipCount = (count: number): string => `${COUNTS[count] ?? count} slips`;

export const SLIP_REFILL = `One comes back every ${SLIP_FILL_FAST_TICKS / TICKS_PER_SECOND} seconds, `
  + `or ${SLIP_FILL_TICKS / TICKS_PER_SECOND} when you have used them all.`;

/** How many there are for a page that is about no fighter in particular, with whoever keeps another number. */
export function everybodysSlips(): string {
  const others = Object.values(FIGHTERS)
    .filter((f) => f.slips !== undefined && f.slips !== SLIP_MAX)
    .map((f) => `, ${f.name.split(' ')[0]} ${COUNTS[f.slips!] ?? f.slips}`);
  return `Everybody has ${slipCount(SLIP_MAX)}${others.join('')}.`;
}
