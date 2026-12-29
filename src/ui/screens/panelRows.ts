/** The frame and the rows of a panel that lies over a picture at its right: the battle settings and the practice room's. */
import type { PlaceId } from '../../core/contracts';
import { PLACE_NAMES } from '../../render/arena/places/names';
import { add, button, h, setText } from '../dom';
import { STEP_EVENT } from '../menuNav';
import './battleSettings.css';

export interface PanelFrame {
  /** Covers what is behind: a click on it, beside the panel, is `onBeside`'s. */
  readonly veil: HTMLElement;
  /** Where the rows go, and where the arrows stay. */
  readonly panel: HTMLElement;
}

export function panelFrame(name: string, onBeside: () => void): PanelFrame {
  const veil = h('div', 'vb-battle');
  const panel = add(veil, h('div', 'vb-plate vb-battle-panel'));
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', name);
  add(panel, h('h3', '', name));
  /** A press on the panel that is let go beside it still ends in a click on the veil. */
  let pressedBeside = false;
  veil.addEventListener('pointerdown', (e) => {
    pressedBeside = e.target === veil;
  });
  veil.addEventListener('click', (e) => {
    if (e.target === veil && pressedBeside) onBeside();
  });
  return { veil, panel };
}

/** A named row of the panel, its items side by side. */
export function panelRow(panel: HTMLElement, name: string): HTMLElement {
  const group = add(panel, h('div', 'vb-choice'));
  group.dataset.row = '';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', name);
  add(group, h('span', 'vb-choice-name', name)).setAttribute('aria-hidden', 'true');
  return group;
}

/** A button for each choice, the chosen one pressed. `show` marks it anew; `first`: the panel opens on the chosen one. */
export function choiceRow<T>(
  panel: HTMLElement, name: string, choices: readonly (readonly [T, string])[], chosen: () => T, take: (value: T) => void, first = false,
): { group: HTMLElement; show(): void } {
  const group = panelRow(panel, name);
  const buttons = choices.map(([value, label]) => add(group, button(label, () => take(value), 'vb-toggle')));
  return {
    group,
    show: () => buttons.forEach((b, i) => {
      const on = choices[i]![0] === chosen();
      b.setAttribute('aria-pressed', String(on));
      if (first) b.toggleAttribute('data-autofocus', on);
    }),
  };
}

/** More than fit in a line: one is shown, with an arrow at each side. */
export function pickRow(panel: HTMLElement, name: string, step: (by: number) => void): { item: HTMLElement; show(text: string): void } {
  const group = panelRow(panel, name);
  const item = add(group, button('', () => {}, 'vb-pick'));
  item.dataset.step = '';
  const arrow = (by: '1' | '-1', sign: string): void => {
    const a = add(item, h('span', 'vb-pick-arrow', sign));
    a.setAttribute('aria-hidden', 'true');
    a.dataset.by = by;
  };
  arrow('-1', '‹');
  const value = add(item, h('span', 'vb-pick-value'));
  arrow('1', '›');
  // A click on an arrow goes its way; elsewhere, and the confirm button, go on to the next.
  item.addEventListener('click', (e) => step(Number((e.target as HTMLElement | null)?.dataset?.by ?? 1)));
  item.addEventListener(STEP_EVENT, (e) => step((e as CustomEvent<1 | -1>).detail));
  return {
    item,
    show: (text) => {
      setText(value, text);
      item.setAttribute('aria-label', `${name}: ${text}`);
    },
  };
}

/** The one `by` places further on, round and round. */
export const turn = <T>(all: readonly T[], at: T, by: number): T => all[(all.indexOf(at) + by + all.length) % all.length]!;

export const arenaName = (place: PlaceId | 'any'): string => (place === 'any' ? 'Any' : PLACE_NAMES[place]);

/** The arena, out of `places`. Returns what shows the chosen one anew. */
export function arenaRow<T extends PlaceId | 'any'>(panel: HTMLElement, places: readonly T[], chosen: () => T, take: (place: T) => void): () => void {
  const row = pickRow(panel, 'Arena', (by) => take(turn(places, chosen(), by)));
  return () => row.show(arenaName(chosen()));
}
