/** One side's slips: a pip for each, the next one filling up. */
import { add, h } from '../dom';
import { clampInt, NUM, SCALE_X } from './tables';

/** A filling pip moves in this many steps, so a tick rarely writes to the page. */
const PIP_STEPS = 50;

export interface Slips {
  el: HTMLElement;
  /** How many this fighter can hold. */
  setCount(count: number): void;
  update(slips: number): void;
  spent(): void;
}

export function slipPips(): Slips {
  const el = h('div', 'vb-slips');
  el.setAttribute('role', 'meter');
  el.setAttribute('aria-label', 'Slips ready');
  el.setAttribute('aria-valuemin', '0');
  let pips: { pip: HTMLElement; fill: HTMLElement; shown: number }[] = [];
  let words: readonly string[] = [];
  let lastReady = -1;

  return {
    el,
    setCount(count) {
      el.setAttribute('aria-valuemax', String(count));
      el.replaceChildren();
      pips = Array.from({ length: count }, () => {
        const pip = add(el, h('span', 'vb-pip'));
        return { pip, fill: add(pip, h('span')), shown: -1 };
      });
      // With none ready the next one is a long time coming, and the pip that fills says so.
      words = Array.from({ length: count + 1 }, (_, i) => `${i} of ${count} slips ready${i === 0 ? ', the next comes back slowly' : ''}`);
      lastReady = -1;
    },
    update(slips) {
      for (let i = 0; i < pips.length; i++) {
        const p = pips[i]!;
        const step = clampInt(Math.floor((slips - i) * PIP_STEPS), PIP_STEPS);
        if (step === p.shown) continue;
        p.shown = step;
        p.fill.style.transform = SCALE_X[step * (1000 / PIP_STEPS)]!;
        p.pip.classList.toggle('vb-on', step === PIP_STEPS);
      }
      const ready = clampInt(Math.floor(slips), pips.length);
      if (ready === lastReady) return;
      lastReady = ready;
      el.classList.toggle('vb-slow', ready === 0);
      el.setAttribute('aria-valuenow', NUM[ready]!);
      el.setAttribute('aria-valuetext', words[ready]!);
    },
    spent() {
      el.animate([{ boxShadow: '0 0 0 3px #f6ebd3, 0 0 0 8px #f59a5b' }, { boxShadow: '0 0 0 0 transparent' }], 450);
    },
  };
}
