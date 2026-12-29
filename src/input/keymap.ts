/** Which key does what, by `event.code`. */
import type { MenuAction } from '../core/contracts';

export type Control = 'forward' | 'back' | 'left' | 'right' | 'attack' | 'heavy' | 'special' | 'dash' | 'jump' | 'guard' | 'slip' | 'ult' | 'tag';

export const GAME_KEYS: Readonly<Record<string, Control>> = {
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right',
  KeyJ: 'attack', KeyO: 'heavy', KeyK: 'special', KeyL: 'dash', Space: 'jump', KeyI: 'guard', ShiftLeft: 'guard', KeyE: 'slip', KeyU: 'ult', KeyQ: 'tag',
};

/** Half the keyboard for one of two: `GAME_KEYS` stays what one person has on all of it. */
export const LEFT_KEYS: Readonly<Record<string, Control>> = {
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right',
  KeyF: 'attack', KeyG: 'heavy', KeyR: 'special', KeyT: 'dash', Space: 'jump', ShiftLeft: 'guard', KeyE: 'slip', KeyC: 'ult', KeyQ: 'tag',
};
export const RIGHT_KEYS: Readonly<Record<string, Control>> = {
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right',
  KeyJ: 'attack', KeyK: 'heavy', KeyU: 'special', KeyI: 'dash', KeyN: 'jump', KeyL: 'guard', KeyO: 'slip', KeyM: 'ult', KeyP: 'tag',
};

export const MENU_KEYS: Readonly<Record<string, MenuAction>> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Backspace: 'back', Escape: 'pause', KeyB: 'options',
};

export function isDirection(action: MenuAction): boolean {
  return action === 'up' || action === 'down' || action === 'left' || action === 'right';
}

/** The practice room's own, in force only there: elsewhere Tab goes from button to button and Backspace goes back. */
export const ROOM_KEYS: Readonly<Record<string, MenuAction>> = { Tab: 'nextCombo', KeyH: 'showCombo', Backspace: 'restart' };
