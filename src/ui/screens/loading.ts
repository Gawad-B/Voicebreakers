import { gear } from '../art';
import { add, button, h, markup } from '../dom';
import type { Screen } from './types';

export function loadingScreen(): Screen & { set(progress: number, label: string): void } {
  const el = h('section', 'vb-screen vb-loading');
  const plate = add(el, h('div', 'vb-plate'));
  add(plate, markup(gear(), 'vb-loading-gear'));
  const label = add(plate, h('p', '', 'Loading'));
  label.setAttribute('role', 'status');
  const track = add(plate, h('div', 'vb-progress'));
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', 'Loading');
  const fill = add(track, h('div', 'vb-progress-fill'));
  const percent = add(plate, h('p', 'vb-percent'));
  const set = (progress: number, text: string): void => {
    const p = Math.min(1, Math.max(0, progress));
    label.textContent = text;
    fill.style.transform = `scaleX(${p})`;
    percent.textContent = `${Math.round(p * 100)}%`;
    track.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  };
  set(0, 'Loading');
  return { el, set };
}

/** Lies over any screen and takes its clicks, while the game waits for something. */
export function noticePlate(): { el: HTMLElement; set(message: string | null): void } {
  const el = h('div', 'vb-screen vb-notice');
  el.hidden = true;
  const text = add(add(el, h('div', 'vb-plate')), h('p'));
  text.setAttribute('role', 'alert');
  return {
    el,
    set(message) {
      el.hidden = message === null;
      text.textContent = message;
    },
  };
}

export function errorScreen(): Screen & { set(message: string): void } {
  const el = h('section', 'vb-screen vb-error');
  const plate = add(el, h('div', 'vb-plate'));
  plate.setAttribute('role', 'alert');
  add(plate, h('h2', '', 'The game cannot run'));
  const text = add(plate, h('p'));
  add(plate, button('Reload', () => location.reload(), 'vb-big'));
  return {
    el,
    set(message) {
      text.textContent = message;
    },
  };
}
