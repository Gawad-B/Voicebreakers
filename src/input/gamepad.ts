/** The standard gamepad layout, read from plain snapshots. */
import type { MenuAction } from '../core/contracts';
import { DEAD_ZONE, deadZone, type ControlState, type Stick } from './controls';
import type { Control } from './keymap';

export interface PadSnapshot {
  mapping: string;
  buttons: readonly { pressed: boolean; value: number }[];
  axes: readonly number[];
}

interface Binding { bit: number; control: Control; id: string }

const bind = (button: number, control: Control): Binding => ({ bit: 1 << button, control, id: `pad${button}` });
const BUTTONS: readonly Binding[] = [
  bind(0, 'jump'), bind(1, 'dash'), bind(2, 'attack'), bind(3, 'heavy'), bind(4, 'special'), bind(5, 'guard'),
  // The left trigger. With the right one as well it is the ultimate, and as the first of the two it is a slip too.
  bind(6, 'slip'),
  // A press on the right stick.
  bind(11, 'tag'),
  bind(12, 'forward'), bind(13, 'back'), bind(14, 'left'), bind(15, 'right'),
];
const CONFIRM = 1 << 0;
const BACK = 1 << 1;
const START = 1 << 9;
/** The practice room's: the Back button and the press on each stick. */
const ROOM: readonly (readonly [number, MenuAction])[] = [[1 << 8, 'restart'], [1 << 10, 'nextCombo'], [1 << 11, 'showCombo']];
const UP = 1 << 12;
const DOWN = 1 << 13;
const LEFT = 1 << 14;
const RIGHT = 1 << 15;
const TRIGGERS = (1 << 6) | (1 << 7);
const MENU_STICK = 0.5;
const REPEAT_DELAY_MS = 400;
const REPEAT_EVERY_MS = 120;

/** The buttons down, a bit for each. */
export function held(pad: PadSnapshot | null | undefined): number {
  let bits = 0;
  if (pad) for (let i = 0; i < pad.buttons.length && i < 32; i++) if (pad.buttons[i]!.pressed) bits |= 1 << i;
  return bits;
}

export const isStandard = (pad: PadSnapshot | null | undefined): pad is PadSnapshot => pad?.mapping === 'standard';

/** One person plays, so one pad counts: the one a button went down on last, and before that the first in the browser's list. */
export class PadInUse {
  pad: PadSnapshot | null = null;
  /** Its place in the browser's list, -1 without one. */
  slot = -1;
  /** Its buttons that are down, a bit for each. What was down before it came into use counts only after a release. */
  buttons = 0;
  /** Another pad counts than the last time. */
  changed = false;
  /** A button has just gone down on some pad, even on one the game does not read. */
  pressed = false;
  /** The pad the person was playing on has just been pulled out. */
  lost = false;
  private touched = false;
  /** What was down on each pad the last time. */
  private readonly before: number[] = [];

  update(pads: readonly (PadSnapshot | null)[]): void {
    this.pressed = false;
    this.lost = this.touched && !isStandard(pads[this.slot]);
    if (this.lost) this.touched = false;
    let slot = this.touched ? this.slot : -1;
    let chosen = -1;
    let fresh = 0;
    for (let p = 0; p < pads.length || p < this.before.length; p++) {
      const pad = pads[p];
      const now = held(pad);
      const went = now & ~(this.before[p] ?? 0);
      this.before[p] = now;
      if (went !== 0) this.pressed = true;
      if (!isStandard(pad)) continue;
      if (slot < 0) slot = p;
      // Two at the same moment: the one in use stays.
      if (went !== 0 && (chosen < 0 || p === slot)) {
        chosen = p;
        fresh = went;
      }
    }
    if (chosen >= 0) slot = chosen;
    this.changed = slot !== this.slot;
    this.slot = slot;
    this.pad = pads[slot] ?? null;
    this.buttons = ((this.changed ? 0 : this.buttons) & (this.before[slot] ?? 0)) | fresh;
    // Someone who only steers with it plays on it too.
    if (chosen >= 0 || (this.pad && Math.hypot(this.pad.axes[0] ?? 0, this.pad.axes[1] ?? 0) > DEAD_ZONE)) this.touched = true;
  }
}

/** One controller as the controls and the menus read it: the one in use, or one of several that each count by themselves. */
export type PadState = Pick<PadInUse, 'pad' | 'slot' | 'buttons' | 'changed'>;

/** Presses and releases of this pad, and its stick after the dead zone. */
export function applyPads(from: PadState, state: ControlState, stick: Stick): void {
  const { pad, buttons, changed } = from;
  deadZone(pad?.axes[0] ?? 0, -(pad?.axes[1] ?? 0), stick);
  for (let i = 0; i < BUTTONS.length; i++) {
    const b = BUTTONS[i]!;
    set(state, b.id, b.control, (buttons & b.bit) !== 0, changed);
  }
  set(state, 'padUlt', 'ult', (buttons & TRIGGERS) === TRIGGERS, changed);
}

/** `anew`: what is down is so on another pad than before, which makes it a new press. */
function set(state: ControlState, id: string, control: Control, on: boolean, anew: boolean): void {
  if (!on || anew) state.release(id);
  if (on) state.press(id, control);
}

/** Turns the controls of one pad into menu actions: buttons fire once, directions repeat. */
export class PadMenu {
  private slot = -1;
  private buttons = 0;
  private direction: MenuAction | null = null;
  private next = 0;

  /** `emit` is also told the pad's place in the browser's list. */
  update(from: PadState, now: number, emit: (action: MenuAction, slot: number) => void): void {
    const { slot } = from;
    if (slot !== this.slot) {
      this.slot = slot;
      this.buttons = 0;
      this.direction = null;
    }
    const went = from.buttons & ~this.buttons;
    this.buttons = from.buttons;
    if (went & CONFIRM) emit('confirm', slot);
    if (went & BACK) emit('back', slot);
    if (went & START) emit('start', slot);
    for (let i = 0; i < ROOM.length; i++) if (went & ROOM[i]![0]) emit(ROOM[i]![1], slot);

    const direction = directionOf(from);
    if (direction !== this.direction) {
      this.direction = direction;
      this.next = now + REPEAT_DELAY_MS;
      if (direction) emit(direction, slot);
    } else if (direction && now >= this.next) {
      this.next = now + REPEAT_EVERY_MS;
      emit(direction, slot);
    }
  }
}

function directionOf({ pad, buttons }: PadState): MenuAction | null {
  const x = pad?.axes[0] ?? 0;
  const y = pad?.axes[1] ?? 0;
  if (buttons & UP || y < -MENU_STICK) return 'up';
  if (buttons & DOWN || y > MENU_STICK) return 'down';
  if (buttons & LEFT || x < -MENU_STICK) return 'left';
  if (buttons & RIGHT || x > MENU_STICK) return 'right';
  return null;
}
