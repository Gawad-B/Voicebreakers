import { describe, expect, it } from 'vitest';
import { defaultSeats, keepSeats, nextSeat, takeIn, type Seats } from '../../src/input/seats';

const NONE = [false, false, false, false];
const ONE = [true, false, false, false];
const TWO = [true, true, false, false];

describe('the seats', () => {
  it('start with a controller each, else the keyboard and one, else a half each', () => {
    expect(defaultSeats(TWO)).toEqual([0, 1]);
    expect(defaultSeats([false, true, false, true])).toEqual([1, 3]);
    expect(defaultSeats(ONE)).toEqual(['keys', 0]);
    expect(defaultSeats(NONE)).toEqual(['keysLeft', 'keysRight']);
  });

  it('step through what is there, and move the other one on when it is taken', () => {
    expect(nextSeat(['keys', 0], 1, 1, ONE)).toEqual([0, 'keys']);
    expect(nextSeat(['keysLeft', 'keysRight'], 0, 1, NONE)).toEqual(['keysRight', 'keysLeft']);
    expect(nextSeat([0, 1], 0, 1, TWO)).toEqual([1, 'keys']);
    // Only what is plugged in is offered.
    expect(nextSeat([0, 'keys'], 0, 1, ONE)).toEqual(['keys', 0]);
  });

  it('never give both the same, nor the whole keyboard and half of it', () => {
    for (const pads of [NONE, ONE, TWO, [true, true, true, true]]) {
      let seats: Seats = defaultSeats(pads);
      for (let k = 0; k < 60; k++) {
        seats = nextSeat(seats, k % 3 === 0 ? 1 : 0, k % 5 < 3 ? 1 : -1, pads);
        const [a, b] = seats;
        expect(a).not.toBe(b);
        if (a === 'keys' || b === 'keys') expect(typeof (a === 'keys' ? b : a)).toBe('number');
        for (const seat of seats) if (typeof seat === 'number') expect(pads[seat]).toBe(true);
      }
    }
  });

  it('keep what is still there when a controller comes or goes', () => {
    expect(keepSeats([0, 1], TWO)).toEqual([0, 1]);
    expect(keepSeats([0, 1], ONE)).toEqual([0, 'keys']);
    expect(keepSeats([1, 'keys'], ONE)).toEqual([0, 'keys']);
    expect(keepSeats(['keys', 0], NONE)).toEqual(['keysLeft', 'keysRight']);
    expect(keepSeats(['keysLeft', 1], ONE)).toEqual(['keysLeft', 0]);
  });

  it('give a controller that turns up to whoever has none', () => {
    expect(takeIn(['keys', 0], 1, TWO)).toEqual([1, 0]);
    expect(takeIn([0, 'keys'], 1, TWO)).toEqual([0, 1]);
    expect(takeIn([0, 1], 2, [true, true, true, false])).toEqual([0, 1]);
    // Nobody has one: as at the start, also when two turn up at once.
    expect(takeIn(['keysLeft', 'keysRight'], 0, ONE)).toEqual(['keys', 0]);
    expect(takeIn(['keysLeft', 'keysRight'], 1, TWO)).toEqual([0, 1]);
  });
});
