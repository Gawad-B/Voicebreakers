/** Who plays with what, when two share the laptop. */
import type { UiHandlers } from '../../core/contracts';
import type { PlayerIndex } from '../../core/types';
import { defaultSeats, keepSeats, nextSeat, SLOTS, takeIn, type Seat, type Seats } from '../../input/seats';
import { columnOf, CONTROL_ROWS, seatName } from '../controlRows';
import { add, button, h, setText } from '../dom';
import { STEP_EVENT } from '../menuNav';
import type { Screen } from './types';
import './seats.css';

export interface SeatsScreen extends Screen {
  /** What was chosen last, null before the first time. */
  readonly seats: Seats | null;
  set(seats: Seats): void;
  /** Every frame: which controllers are there, and which have a button down. */
  setPads(pads: readonly boolean[], down: readonly boolean[]): void;
  /** Whether what the controller at `slot` does counts here. The press by which it turns up only makes it known. */
  hears(slot: number): boolean;
}

export function seatsScreen(handlers: UiHandlers, onNext: () => void, onBack: () => void): SeatsScreen {
  const el = h('section', 'vb-screen vb-seats');
  el.setAttribute('aria-label', 'Who plays with what?');
  add(el, h('h2', 'vb-banner', 'Who plays with what?'));
  const row = add(el, h('div', 'vb-seat-row'));
  let seats: Seats | null = null;
  const pads = [false, false, false, false];
  /** The controllers that have turned up with a button down which has not been let go since. */
  const waking = [false, false, false, false];
  /** The seats have been changed by hand. Until then a controller that turns up gets its seat at once. */
  let byHand = false;
  /** It lies over a paused fight: nobody who still has theirs is moved. */
  let over = false;

  const hint = h('p', 'vb-hint', 'Left and right on a player change what they play with.');
  hint.id = 'vb-seat-hint';
  const plates = ([0, 1] as const).map((who) => {
    const plate = add(row, h('div', 'vb-plate vb-seat'));
    plate.dataset.who = String(who);
    const player = `Player ${who + 1}`;
    add(plate, h('h3', '', player));
    const chooser = add(plate, button('', () => step(who, 1), 'vb-seat-device'));
    chooser.dataset.step = '';
    chooser.setAttribute('aria-describedby', hint.id);
    chooser.addEventListener(STEP_EVENT, (event) => {
      step(who, (event as CustomEvent<number>).detail);
      handlers.onSound('uiMove');
    });
    add(chooser, h('span', '', '‹')).setAttribute('aria-hidden', 'true');
    const name = add(chooser, h('span', 'vb-seat-name'));
    add(chooser, h('span', '', '›')).setAttribute('aria-hidden', 'true');
    const table = add(plate, h('table', 'vb-controls'));
    table.setAttribute('aria-label', `${player}'s controls`);
    const body = add(table, h('tbody'));
    const keys = CONTROL_ROWS.map(({ action }) => {
      const line = add(body, h('tr'));
      add(line, h('th', '', action)).scope = 'row';
      return add(add(line, h('td')), h('kbd'));
    });
    return { plate, chooser, name, keys, player, live: false };
  });

  add(el, hint);
  /** What has changed without the person's own doing, for a screen reader. */
  const news = add(el, h('p', 'vb-sr'));
  news.setAttribute('aria-live', 'polite');
  const foot = add(el, h('div', 'vb-seat-foot'));
  foot.dataset.row = '';
  add(foot, button('Back', onBack));
  add(foot, button('Next', onNext, 'vb-big')).dataset.autofocus = '';

  const nameOf = (who: number, next: Seats): string => `${plates[who]!.player}: ${seatName(next[who as PlayerIndex])}`;

  function show(next: Seats): void {
    seats = next;
    plates.forEach(({ chooser, name, keys }, who) => {
      const seat = next[who as PlayerIndex];
      const column = columnOf(seat);
      setText(name, seatName(seat));
      chooser.setAttribute('aria-label', nameOf(who, next));
      CONTROL_ROWS.forEach((line, i) => setText(keys[i]!, line[column]));
    });
    setText(news, '');
  }

  /** `mover` changed their own and has it read from the plate. */
  function change(next: Seats, mover: PlayerIndex | null): void {
    const was = seats;
    show(next);
    setText(news, plates.map((_, who) => who).filter((who) => who !== mover && was?.[who as PlayerIndex] !== next[who as PlayerIndex])
      .map((who) => nameOf(who, next)).join('. '));
  }

  function step(who: PlayerIndex, by: number): void {
    byHand = true;
    change(nextSeat(seats!, who, by, pads), who);
  }

  /** After controllers have come or gone. `came`: one of those that have come. */
  function seatAgain(was: Seats, came: Seat | null): Seats {
    if (!byHand && !over) return defaultSeats(pads);
    const kept = keepSeats(was, pads);
    return byHand || came === null ? kept : takeIn(kept, came, pads);
  }

  return {
    el,
    get seats() {
      return seats;
    },
    set: show,
    setPads(there, down) {
      let changed = false;
      let came: Seat | null = null;
      for (let slot = 0; slot < pads.length; slot++) {
        const now = there[slot] === true;
        if (now !== pads[slot]) {
          pads[slot] = waking[slot] = now;
          changed = true;
          if (now) came = SLOTS[slot]!;
        }
        if (down[slot] !== true) waking[slot] = false;
      }
      if (changed && seats && !el.hidden) change(seatAgain(seats, came), null);
      for (let who = 0; who < 2; who++) {
        const plate = plates[who]!;
        const seat = seats?.[who as PlayerIndex];
        const live = typeof seat === 'number' && down[seat] === true;
        if (live === plate.live) continue;
        plate.live = live;
        plate.plate.classList.toggle('vb-live', live);
      }
    },
    hears: (slot) => pads[slot] === true && waking[slot] !== true,
    enter(from) {
      over = from === 'pause';
      const kept = seats && keepSeats(seats, pads);
      // Both chosen by hand stay if they are still there. Else a controller that woke on a later screen gets its seat now.
      if (kept && (over || (byHand && kept === seats))) return show(kept);
      byHand = false;
      show(defaultSeats(pads));
    },
    back: onBack,
  };
}
