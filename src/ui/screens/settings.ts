import type { Graphics, Settings, UiHandlers } from '../../core/contracts';
import { add, button, h, setText } from '../dom';
import { STEP_EVENT } from '../menuNav';
import { SETTINGS_ROWS, type Row } from './settingsRows';
import type { Screen } from './types';
import './settings.css';

export interface SettingsScreen extends Screen {
  /** Shows these settings without telling anyone. */
  set(next: Settings): void;
}

export function settingsScreen(
  handlers: UiHandlers, initial: Settings, onChanged: (next: Settings) => void, onBack: () => void,
): SettingsScreen {
  const el = h('section', 'vb-screen vb-settings');
  el.setAttribute('aria-label', 'Settings');
  const panel = add(el, h('div', 'vb-plate vb-set-panel'));
  add(panel, h('h2', '', 'Settings'));
  const list = add(panel, h('div', 'vb-set-rows'));
  const about = h('p', 'vb-set-about');
  about.id = 'vb-set-about';
  let current = initial;
  let shown: keyof Graphics | null = null;

  /** The preview follows the explanation. */
  function point(to: keyof Graphics | null): void {
    if (to === shown) return;
    shown = to;
    handlers.onSettingShown(to);
  }

  function describe(row: Row): void {
    setText(about, row.about);
    point(row.shows);
  }

  const leave = (): void => {
    point(null);
    onBack();
  };

  const rows = SETTINGS_ROWS.map((row) => {
    const item = add(list, h('div', 'vb-set-row'));
    item.tabIndex = 0;
    item.dataset.step = '';
    item.setAttribute('role', row.toggle ? 'switch' : 'spinbutton');
    item.setAttribute('aria-label', row.label);
    item.setAttribute('aria-describedby', about.id);
    add(item, h('span', '', row.label));
    const control = add(item, h('span', 'vb-set-control'));
    const arrow = (by: 1 | -1, sign: string): HTMLElement => {
      const a = add(control, h('span', 'vb-set-arrow', sign));
      a.setAttribute('aria-hidden', 'true');
      a.dataset.by = String(by);
      return a;
    };
    const left = arrow(-1, '‹');
    const value = add(control, h('span', 'vb-set-value'));
    const right = arrow(1, '›');

    item.addEventListener('focus', () => describe(row));
    item.addEventListener('pointerenter', () => describe(row));
    item.addEventListener('click', (e) => {
      item.focus({ preventScroll: true });
      const by = e.target instanceof HTMLElement ? e.target.dataset.by : undefined;
      change(row, by === undefined ? row.wrap(current) : row.step(current, by === '1' ? 1 : -1), 'uiConfirm');
    });
    item.addEventListener(STEP_EVENT, (e) => change(row, row.step(current, (e as CustomEvent<1 | -1>).detail), 'uiMove'));
    return { row, item, value, left, right };
  });
  add(panel, about);
  add(panel, button('Back', leave));

  function show(): void {
    for (const { row, item, value, left, right } of rows) {
      const { now, min, max, text } = row.read(current);
      setText(value, text);
      if (row.toggle) item.setAttribute('aria-checked', String(now === 1));
      else {
        item.setAttribute('aria-valuemin', String(min));
        item.setAttribute('aria-valuemax', String(max));
        item.setAttribute('aria-valuenow', String(now));
        item.setAttribute('aria-valuetext', text);
      }
      left.classList.toggle('vb-end', row.step(current, -1) === current);
      right.classList.toggle('vb-end', row.step(current, 1) === current);
    }
  }

  function change(row: Row, next: Settings, sound: 'uiMove' | 'uiConfirm'): void {
    if (next === current) return;
    current = next;
    show();
    describe(row);
    handlers.onSound(sound);
    handlers.onSettings(next);
    onChanged(next);
  }

  show();
  return {
    el,
    back: leave,
    set(next) {
      current = next;
      show();
    },
  };
}
