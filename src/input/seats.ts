/** Who plays with what, when two share the laptop. */
import type { PlayerIndex } from '../core/types';

/** The whole keyboard, a half of it, or the controller at this place in the browser's list. */
export type Seat = 'keys' | 'keysLeft' | 'keysRight' | 0 | 1 | 2 | 3;
export type Seats = readonly [Seat, Seat];

const KEYBOARDS = ['keys', 'keysLeft', 'keysRight'] as const;
/** The places in the browser's list that count. */
export const SLOTS = [0, 1, 2, 3] as const;

const plugged = (pads: readonly boolean[]): Seat[] => SLOTS.filter((slot) => pads[slot]);
/** What can be chosen now, in the order in which left and right go through it. */
const choices = (pads: readonly boolean[]): Seat[] => [...KEYBOARDS, ...plugged(pads)];

const isThere = (seat: Seat, pads: readonly boolean[]): boolean => typeof seat !== 'number' || pads[seat] === true;

/** Not the same, and nobody on half of a keyboard that the other one has whole. */
function together(a: Seat, b: Seat): boolean {
  if (a === b) return false;
  if (a === 'keys') return typeof b === 'number';
  return b !== 'keys' || typeof a === 'number';
}

export function defaultSeats(pads: readonly boolean[]): Seats {
  const [first, second] = plugged(pads);
  if (first === undefined) return ['keysLeft', 'keysRight'];
  return second === undefined ? ['keys', first] : [first, second];
}

/** `who` goes `step` places on. The other one moves on by itself if that was theirs, or shut theirs out. */
export function nextSeat(seats: Seats, who: PlayerIndex, step: number, pads: readonly boolean[]): Seats {
  const all = choices(pads);
  const n = all.length;
  const by = step < 0 ? -1 : 1;
  const theirs = seats[who === 0 ? 1 : 0];
  let at = all.indexOf(seats[who]);
  for (let tried = 0; tried < n; tried++) {
    at = (at + by + n) % n;
    const mine = all[at]!;
    // Whoever takes something that leaves the other with nothing is passed over it.
    const from = all.indexOf(theirs);
    let other: Seat | undefined = isThere(theirs, pads) && together(mine, theirs) ? theirs : undefined;
    for (let k = 1; k <= n && other === undefined; k++) {
      const next = all[(from + k + n) % n]!;
      if (together(mine, next)) other = next;
    }
    if (other !== undefined) return who === 0 ? [mine, other] : [other, mine];
  }
  return seats;
}

/** As near to `seats` as what is plugged in allows. */
export function keepSeats(seats: Seats, pads: readonly boolean[]): Seats {
  const there = [isThere(seats[0], pads), isThere(seats[1], pads)];
  if (there[0] && there[1] && together(seats[0], seats[1])) return seats;
  const keep = there[0] ? 0 : there[1] ? 1 : null;
  if (keep !== null) {
    const stays = seats[keep];
    // A free controller first: whoever lost one had their hands on one.
    const moved = [...plugged(pads), ...KEYBOARDS].find((seat) => together(stays, seat));
    if (moved !== undefined) return keep === 0 ? [stays, moved] : [moved, stays];
  }
  return defaultSeats(pads);
}

/** For the controller at `slot`, which has just turned up: whoever has one keeps it, and the other one gets this. */
export function takeIn(seats: Seats, slot: Seat, pads: readonly boolean[]): Seats {
  const [one, two] = seats;
  if (typeof one === 'number') return typeof two === 'number' ? seats : [one, slot];
  return typeof two === 'number' ? [slot, two] : defaultSeats(pads);
}
