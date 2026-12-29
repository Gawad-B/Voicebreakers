import type { ScreenId } from '../../core/contracts';

export interface Screen {
  el: HTMLElement;
  /** `from`: the screen it was opened from. */
  enter?(from?: ScreenId): void;
  /** What the back button does here. */
  back?(): void;
  /** Opens or closes the battle settings, where there are any. */
  options?(): void;
  /** Where the arrows act, `el` without it. */
  readonly layer?: HTMLElement;
}
