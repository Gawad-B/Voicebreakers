/** Keyboard and gamepad, wired to the page: for one person on everything, or for two with a seat each. */
import type { DeviceKind, InputSource, MenuAction } from '../core/contracts';
import type { InputFrame, PlayerIndex } from '../core/types';
import { ControlState, createButtons, DEAD_ZONE, fillFrame, keyDown, type Stick } from './controls';
import { applyPads, held, isStandard, PadInUse, PadMenu, type PadState } from './gamepad';
import { GAME_KEYS, LEFT_KEYS, RIGHT_KEYS, ROOM_KEYS, type Control } from './keymap';
import type { Seat, Seats } from './seats';

export interface GameInput extends InputSource {
  /** Null: one person on everything. */
  setSeats(seats: Seats | null): void;
  /** `who` is 0 while one person plays. */
  read(cameraYaw: number, out: InputFrame, who?: PlayerIndex): void;
  /** Which places in the browser's list hold a controller that the game can read. */
  readonly pads: readonly boolean[];
  /** Which of them has a button down. */
  readonly down: readonly boolean[];
  /** Which was used last: a key, or a controller's button or stick. */
  readonly device: DeviceKind;
  /** In the practice room's fight some keys do something else: see `ROOM_KEYS`. */
  setRoom(on: boolean): void;
  /** `slot`: the place of the controller it came from, null for a key. */
  onMenu(cb: (action: MenuAction, slot: number | null) => void): void;
  /** Two people are at the menus: every controller steers them, each with a repeat of its own, and not only the one in use. */
  shareMenus(on: boolean): void;
  /** Once when the controller of one of the seats has been pulled out. */
  onSeatLost(cb: (who: PlayerIndex) => void): void;
  /** Call when a fight starts or resumes: what is already held counts only after a release. */
  holdBack(): void;
}

const NO_PADS: readonly null[] = [];
/** A controller's seat has no keys of its own, only those that steer the menus. */
const NO_KEYS: Readonly<Record<string, Control>> = {};
const keysOf = (seat: Seat): Readonly<Record<string, Control>> =>
  seat === 'keys' ? GAME_KEYS : seat === 'keysLeft' ? LEFT_KEYS : seat === 'keysRight' ? RIGHT_KEYS : NO_KEYS;

/** `onPadPress` runs before the same press acts in the menus, `onPadLost` once when the pad in use has been pulled out. */
export function createGameInput(onPadPress: () => void = () => {}, onPadLost: () => void = () => {}): GameInput {
  const states = [new ControlState(), new ControlState()] as const;
  const sticks: readonly [Stick, Stick] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const buttons = createButtons();
  const inUse = new PadInUse();
  const padMenu = new PadMenu();
  /** Every controller by itself, for two people. */
  const each: readonly PadState[] = [0, 1, 2, 3].map(() => ({ pad: null, slot: -1, buttons: 0, changed: false }));
  const eachMenu = each.map(() => new PadMenu());
  let shared = false;
  const pads = [false, false, false, false];
  const down = [false, false, false, false];
  let seats: Seats | null = null;
  /** Whose controller was there the last time, and who has to be told that it has gone. */
  const there: [boolean, boolean] = [true, true];
  const gone: [boolean, boolean] = [false, false];
  let padLost = false;
  let device: DeviceKind = 'keys';
  let room = false;
  let listener: (action: MenuAction, slot: number | null) => void = () => {};
  let seatListener: (who: PlayerIndex) => void = () => {};
  const emit = (action: MenuAction, slot: number | null): void => listener(action, slot);
  const ignore = (): void => {};

  const poll = (): void => {
    const list = navigator.getGamepads?.() ?? NO_PADS;
    inUse.update(list);
    if (inUse.pressed) onPadPress();
    if (inUse.pressed || (inUse.pad && Math.hypot(inUse.pad.axes[0] ?? 0, inUse.pad.axes[1] ?? 0) > DEAD_ZONE)) device = 'pad';
    for (let slot = 0; slot < each.length; slot++) {
      const one = each[slot]!;
      const pad = list[slot];
      one.pad = isStandard(pad) ? pad : null;
      one.slot = one.pad ? slot : -1;
      one.buttons = held(one.pad);
      pads[slot] = one.pad !== null;
      down[slot] = one.buttons !== 0;
    }
    if (!seats) {
      padLost ||= inUse.lost;
      applyPads(inUse, states[0], sticks[0]);
      return;
    }
    for (let who = 0; who < 2; who++) {
      const seat = seats[who as PlayerIndex];
      if (typeof seat !== 'number') continue;
      applyPads(each[seat]!, states[who]!, sticks[who]!);
      if (there[who] && !pads[seat]) gone[who] = true;
      there[who] = pads[seat]!;
    }
  };

  const onDown = (e: KeyboardEvent): void => {
    const special = room && !e.ctrlKey && !e.altKey && !e.metaKey ? ROOM_KEYS[e.code] : undefined;
    if (special) {
      e.preventDefault();
      device = 'keys';
      if (!e.repeat) emit(special, null);
      return;
    }
    const first = keyDown(states[0], e, seats ? keysOf(seats[0]) : GAME_KEYS);
    const second = seats && keyDown(states[1], e, keysOf(seats[1]));
    if (!first && !second) return;
    e.preventDefault();
    device = 'keys';
    const menu = first?.menu ?? second?.menu;
    if (menu) emit(menu, null);
  };
  const onUp = (e: KeyboardEvent): void => {
    states[0].release(e.code);
    states[1].release(e.code);
  };
  const onBlur = (): void => {
    states[0].releaseAll();
    states[1].releaseAll();
  };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);

  let request = requestAnimationFrame(function frame(now: number): void {
    request = requestAnimationFrame(frame);
    poll();
    // Told here and not in the middle of a tick of the fight, which either may stop.
    if (padLost) {
      padLost = false;
      onPadLost();
    }
    for (let who = 0; who < 2; who++) {
      if (!gone[who]) continue;
      gone[who] = false;
      seatListener(who as PlayerIndex);
    }
    // Those that are not heard now are read all the same: what they hold is no new press once they are.
    padMenu.update(inUse, now, shared ? ignore : emit);
    for (let slot = 0; slot < each.length; slot++) eachMenu[slot]!.update(each[slot]!, now, shared ? emit : ignore);
  });

  return {
    pads,
    down,
    get device() {
      return device;
    },
    setRoom(on: boolean) {
      room = on;
    },
    setSeats(next: Seats | null) {
      if (next?.[0] === seats?.[0] && next?.[1] === seats?.[1]) return;
      seats = next;
      for (let who = 0; who < 2; who++) {
        states[who]!.releaseAll();
        sticks[who]!.x = sticks[who]!.y = 0;
        // One that is missing from the start counts as pulled out.
        there[who] = true;
        gone[who] = false;
      }
    },
    read(cameraYaw: number, out: InputFrame, who: PlayerIndex = 0) {
      // Once a tick is enough for both.
      if (who === 0) poll();
      states[who].sample(buttons);
      fillFrame(buttons, sticks[who].x, sticks[who].y, cameraYaw, out);
    },
    onMenu(cb) {
      listener = cb;
    },
    shareMenus(on) {
      shared = on;
    },
    onSeatLost(cb) {
      seatListener = cb;
    },
    holdBack() {
      poll();
      states[0].holdBack();
      states[1].holdBack();
    },
    dispose() {
      cancelAnimationFrame(request);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}

export function createInput(): InputSource {
  return createGameInput();
}
