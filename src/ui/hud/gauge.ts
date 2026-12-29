import type { GaugeKind } from '../../core/types';
import { arc, ticks } from '../art';
import { add, h, markup, setText } from '../dom';
import { clampInt, NUM, ROTATE, SCALE_Y } from './tables';

const SEGMENTS = 24;

/** Heat is a thermometer of its own; a gauge that fills is a bar; things counted are dots. */
export interface GaugeShape {
  form: 'none' | 'heat' | 'bar' | 'dots';
  dots: number;
  /** Shows the beat of the fight. */
  beats?: true;
}

const NONE: GaugeShape = { form: 'none', dots: 0 };
const BAR: GaugeShape = { form: 'bar', dots: 0 };
const SHAPES: Record<GaugeKind, GaugeShape> = {
  heat: { form: 'heat', dots: 0 }, oil: BAR, pace: BAR, double: BAR,
  kites: { form: 'dots', dots: 2 }, wave: { form: 'dots', dots: 1 }, pipes: { form: 'dots', dots: 7, beats: true },
  // Seeds are counted on the one who carries them, not on the one who plants them.
  seeds: NONE,
};
export const gaugeShape = (kind: GaugeKind | null): GaugeShape => (kind === null ? NONE : SHAPES[kind]);
export const SEEDS = 3;

export interface Gauge {
  el: HTMLElement;
  /** `special` and `meter` run 0..1 and 0..100. */
  set(meter: number, special: number): void;
  /** What this fighter's own gauge is, and what it is called. */
  setKind(shape: GaugeShape, name: string): void;
  /** 0..100 for heat and a bar, the number lit for dots. */
  setOwn(value: number, overheat: boolean): void;
  /** Whether a blow that lands now is on the beat. */
  setBeat(on: boolean): void;
  setPrompt(text: string): void;
}

export function gauge(side: 'left' | 'right'): Gauge {
  const el = h('div', `vb-gauge vb-${side}`);
  const prompt = add(el, h('p', 'vb-prompt', 'Press U: ultimate'));
  const dial = add(el, h('div', 'vb-dial'));
  dial.setAttribute('role', 'img');
  dial.setAttribute('aria-label', 'Ultimate meter');
  const face = add(dial, markup(`<svg viewBox="0 0 100 100" aria-hidden="true">
    <g class="vb-ring">${ticks(0, 360 - 360 / SEGMENTS, SEGMENTS, 45, 49.5, 'vb-seg')}</g>
    <circle class="vb-face" cx="50" cy="50" r="42"/>
    <path class="vb-zone" d="${arc(34, 96, 122)}"/>
    <path class="vb-scale" d="${arc(38, -120, 120)}"/>
    ${ticks(-120, 120, 11, 31, 38, 'vb-mark')}
  </svg>`));
  const segments = Array.from(face.querySelectorAll('.vb-seg'));
  const needle = add(dial, h('span', 'vb-needle'));
  add(dial, h('span', 'vb-pin'));
  const value = add(dial, h('span', 'vb-dial-value'));
  const special = add(el, h('p', 'vb-special-label', 'Special'));

  const thermo = add(el, h('div', 'vb-thermo'));
  const tube = add(thermo, h('div', 'vb-tube'));
  const mercury = add(tube, h('div', 'vb-mercury'));
  const dots = add(thermo, h('div', 'vb-dots'));
  const label = add(thermo, h('span'));
  thermo.hidden = true;

  let lastMeter = -1;
  let lastLit = -1;
  let lastOwn = -1;
  let lastOver = false;
  let lastBeat = false;
  let form: GaugeShape['form'] = 'none';
  let title = '';

  return {
    el,
    setPrompt(text) {
      setText(prompt, text);
    },
    setKind(shape, name) {
      form = shape.form;
      title = name;
      lastOwn = -1;
      lastOver = lastBeat = false;
      thermo.hidden = form === 'none';
      thermo.classList.remove('vb-over', 'vb-beat');
      thermo.classList.toggle('vb-oil', form === 'bar');
      tube.hidden = form === 'dots';
      dots.hidden = form !== 'dots';
      dots.replaceChildren();
      // The first lit stands at the bottom.
      for (let i = 0; i < shape.dots; i++) add(dots, h('i'));
      label.textContent = name;
    },
    set(meter, ready) {
      const m = clampInt(Math.floor(meter), 100);
      if (m !== lastMeter) {
        lastMeter = m;
        needle.style.transform = ROTATE[clampInt(m * 2.4 + 60, 540)]!;
        value.textContent = NUM[m]!;
        el.classList.toggle('vb-full', m >= 100);
      }
      const lit = ready >= 1 ? SEGMENTS : clampInt(Math.floor(ready * SEGMENTS), SEGMENTS);
      if (lit !== lastLit) {
        lastLit = lit;
        for (let i = 0; i < SEGMENTS; i++) segments[i]!.classList.toggle('vb-on', i < lit);
        special.classList.toggle('vb-on', lit === SEGMENTS);
      }
    },
    setBeat(on) {
      if (on === lastBeat) return;
      lastBeat = on;
      thermo.classList.toggle('vb-beat', on);
    },
    setOwn(own, overheat) {
      if (form === 'none') return;
      const shown = form === 'dots' ? clampInt(own, dots.children.length) : overheat ? 1000 : clampInt(own * 10, 1000);
      if (shown !== lastOwn) {
        lastOwn = shown;
        if (form === 'dots') for (let i = 0; i < dots.children.length; i++) dots.children[i]!.classList.toggle('vb-on', i < shown);
        else mercury.style.transform = SCALE_Y[shown]!;
      }
      if (overheat !== lastOver) {
        lastOver = overheat;
        thermo.classList.toggle('vb-over', overheat);
        label.textContent = overheat ? 'Overheat' : title;
      }
    },
  };
}
