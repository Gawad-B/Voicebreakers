import type { MenuAction } from '../core/contracts';

/** Sent to an item that holds a value when left or right is pressed on it. `detail` is 1 or -1. */
export const STEP_EVENT = 'vb-step';

function usable(el: HTMLElement): boolean {
  return el.closest('[hidden]') === null && !(el as HTMLButtonElement).disabled;
}

function items(layer: HTMLElement): HTMLElement[] {
  return Array.from(layer.querySelectorAll<HTMLElement>('button, [data-step]')).filter(usable);
}

/**
 * Items inside one `data-row` element sit side by side; any other item is a row of its own. Rows inside one `data-grid`
 * element are one field: coming into it from outside lands on the item that was chosen there, whichever row that is in.
 */
function rows(list: HTMLElement[]): HTMLElement[][] {
  const out: HTMLElement[][] = [];
  let group: Element | null = null;
  for (const el of list) {
    const row = el.closest('[data-row]');
    if (row !== null && row === group) out[out.length - 1]!.push(el);
    else out.push([el]);
    group = row;
  }
  return out;
}

export function focusFirst(layer: HTMLElement): void {
  const list = items(layer);
  const target = list.find((el) => el.hasAttribute('data-autofocus')) ?? list[0];
  target?.focus({ preventScroll: true });
}

/** Back to where the focus was, or to the first item if that is gone. */
export function focusAgain(layer: HTMLElement, was: Element | null): void {
  if (was instanceof HTMLElement && layer.contains(was) && usable(was)) was.focus({ preventScroll: true });
  else focusFirst(layer);
}

export function hasFocus(layer: HTMLElement): boolean {
  const active = document.activeElement;
  return active instanceof HTMLElement && layer.contains(active) && usable(active);
}

/** Handles a direction or confirm inside one screen. Returns true if the focus moved. */
export function navigate(layer: HTMLElement, action: MenuAction): boolean {
  if (!hasFocus(layer)) {
    focusFirst(layer);
    return true;
  }
  const active = document.activeElement as HTMLElement;
  if (action === 'confirm') {
    active.click();
    return false;
  }
  const sideways = action === 'left' || action === 'right';
  const step = action === 'left' || action === 'up' ? -1 : 1;
  if (sideways && active.dataset.step !== undefined) {
    active.dispatchEvent(new CustomEvent(STEP_EVENT, { detail: step }));
    return false;
  }
  const grid = rows(items(layer));
  const r = grid.findIndex((row) => row.includes(active));
  const row = grid[r];
  if (!row) return false;
  const c = row.indexOf(active);
  let next: HTMLElement | undefined;
  if (sideways) next = row[c + step];
  else {
    const to = grid[(r + step + grid.length) % grid.length]!;
    const field = to[0]!.closest('[data-grid]');
    const among = field !== null && active.closest('[data-grid]') !== field ? grid.flat().filter((el) => el.closest('[data-grid]') === field) : to;
    next = among.find((el) => el.hasAttribute('data-autofocus')) ?? to[Math.min(c, to.length - 1)];
  }
  if (!next || next === active) return false;
  next.focus({ preventScroll: true });
  return true;
}
