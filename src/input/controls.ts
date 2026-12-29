/** What is held, without the DOM: short taps, focus loss, the held-key rule and camera-relative movement. */
import type { MenuAction } from '../core/contracts';
import type { InputFrame } from '../core/types';
import { GAME_KEYS, isDirection, MENU_KEYS, type Control } from './keymap';

export const DEAD_ZONE = 0.2;

export type Buttons = Record<Control, boolean>;

export function createButtons(): Buttons {
  return { forward: false, back: false, left: false, right: false, attack: false, heavy: false, special: false, dash: false, jump: false, guard: false, slip: false, ult: false, tag: false };
}

interface Source {
  control: Control;
  down: boolean;
  tapped: boolean;
  stale: boolean;
  /** It was down on the last tick, and has been let go and pressed again since: the next tick has to show it up. */
  shown: boolean;
  again: boolean;
}

export class ControlState {
  private readonly byId = new Map<string, Source>();
  private readonly list: Source[] = [];

  press(id: string, control: Control): void {
    let s = this.byId.get(id);
    if (!s) {
      s = { control, down: false, tapped: false, stale: false, shown: false, again: false };
      this.byId.set(id, s);
      this.list.push(s);
    }
    if (s.down) return;
    // The same key can mean something else than the last time: the seats may have changed since.
    s.control = control;
    s.down = true;
    s.tapped = true;
    s.stale = false;
    s.again = s.shown;
  }

  release(id: string): void {
    const s = this.byId.get(id);
    if (!s) return;
    s.down = false;
    s.stale = false;
  }

  releaseAll(): void {
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i]!;
      s.down = s.tapped = s.stale = s.shown = s.again = false;
    }
  }

  /** Whatever is down now counts again only after it has been let go. */
  holdBack(): void {
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i]!;
      s.tapped = false;
      s.stale = s.down;
    }
  }

  /** Fills `out` for one tick. A tap shorter than the tick shows up exactly once. */
  sample(out: Buttons): void {
    out.forward = out.back = out.left = out.right = out.attack = out.heavy = out.special = out.dash = out.jump = out.guard = out.slip = out.ult = out.tag = false;
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i]!;
      s.shown = !s.again && !s.stale && (s.down || s.tapped);
      if (s.shown) out[s.control] = true;
      if (!s.again) s.tapped = false;
      s.again = false;
    }
  }
}

export interface Stick { x: number; y: number }

/** Radial dead zone, rescaled so movement starts from zero at its edge. */
export function deadZone(x: number, y: number, out: Stick): void {
  const length = Math.hypot(x, y);
  const k = length <= DEAD_ZONE ? 0 : (Math.min(1, length) - DEAD_ZONE) / (1 - DEAD_ZONE) / length;
  out.x = x * k;
  out.y = y * k;
}

/** Writes a frame. `stickX` is right and `stickY` is forward, both on screen. */
export function fillFrame(buttons: Buttons, stickX: number, stickY: number, cameraYaw: number, out: InputFrame): void {
  const x = (buttons.right ? 1 : 0) - (buttons.left ? 1 : 0) + stickX;
  const y = (buttons.forward ? 1 : 0) - (buttons.back ? 1 : 0) + stickY;
  const length = Math.hypot(x, y);
  const k = length > 1 ? 1 / length : 1;
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  // Forward is (sin, cos) and screen right is (-cos, sin).
  out.moveX = (sin * y - cos * x) * k;
  out.moveZ = (cos * y + sin * x) * k;
  out.jump = buttons.jump;
  out.attack = buttons.attack;
  out.heavy = buttons.heavy;
  out.special = buttons.special;
  out.dash = buttons.dash;
  out.guard = buttons.guard;
  out.slip = buttons.slip;
  out.ult = buttons.ult;
  out.tag = buttons.tag;
}

export interface KeyPress { code: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; repeat: boolean }

/**
 * Applies a key press, to the controls that `keys` gives it. Returns null when the key is not ours and the browser should
 * keep it.
 */
export function keyDown(state: ControlState, e: KeyPress, keys: Readonly<Record<string, Control>> = GAME_KEYS): { menu: MenuAction | null } | null {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  const control = keys[e.code];
  const action = MENU_KEYS[e.code];
  if (!control && !action) return null;
  if (control && !e.repeat) state.press(e.code, control);
  return { menu: action && (!e.repeat || isDirection(action)) ? action : null };
}
