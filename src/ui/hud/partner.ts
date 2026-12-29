/** One side's partner, small beside the slips: their badge, and a ring that fills while the next switch has to wait. */
import type { FighterId } from '../../core/types';
import { TAG_TICKS } from '../../sim/constants';
import { FIGHTERS } from '../../sim/fighters';
import { badgeArt } from '../art';
import { add, h, markup, pop } from '../dom';
import { FIGHTER_INFO } from '../fighterInfo';
import { clampInt, NUM } from './tables';

/** The ring moves in this many steps, so most ticks write nothing. */
const STEPS = 50;
const SHARES = Array.from({ length: STEPS + 1 }, (_, i) => String(i / STEPS));

export const firstName = (id: FighterId): string => FIGHTERS[id].name.split(' ')[0]!;

export interface Partner {
  el: HTMLElement;
  /** `id` is null in a fight of one against one, where nothing of this shows. */
  update(id: FighterId | null, wait: number): void;
  /** Forgets the wait of the match before. */
  reset(): void;
}

export function partnerBadge(): Partner {
  const el = h('div', 'vb-partner');
  el.setAttribute('role', 'meter');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  el.hidden = true;
  const art = add(el, h('span', 'vb-partner-art'));
  add(el, markup(`<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="vb-partner-track" cx="20" cy="20" r="18"/>
    <circle class="vb-partner-share" cx="20" cy="20" r="18" pathLength="1"/></svg>`, 'vb-partner-ring'));
  let shown: FighterId | null = null;
  let last = -1;

  return {
    el,
    update(id, wait) {
      if (id !== shown) {
        shown = id;
        el.hidden = id === null;
        if (id === null) return;
        art.innerHTML = badgeArt(FIGHTER_INFO[id].badge);
        el.setAttribute('aria-label', `Partner: ${FIGHTERS[id].name}`);
        last = -1;
      }
      if (id === null) return;
      const step = STEPS - clampInt(Math.ceil((wait * STEPS) / TAG_TICKS), STEPS);
      if (step === last) return;
      const ready = step === STEPS;
      // A short pop on coming ready, not for one who was ready all along.
      if (ready && last >= 0) pop(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.35)', offset: 0.4 }, { transform: 'scale(1)' }], 320);
      last = step;
      el.style.setProperty('--share', SHARES[step]!);
      el.classList.toggle('vb-ready', ready);
      el.setAttribute('aria-valuenow', NUM[step * (100 / STEPS)]!);
      el.setAttribute('aria-valuetext', ready ? 'Ready' : 'Waiting');
    },
    reset() {
      last = -1;
    },
  };
}
