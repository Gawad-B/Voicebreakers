/** One side's health: a brass ruler for each bar, end to end. The one next to the clock empties first. */
import { add, h } from '../dom';
import { clampInt, NUM, SCALE_X } from './tables';

/** Seconds in which the bars of one who gets up fill, one after the other from the outside in. */
const RISE_SECONDS = 0.9;
/** A ruler's length in the steps its fill moves in. */
const FULL = 1000;

export interface Health {
  el: HTMLElement;
  /** `down`: this fighter lies on the floor after a lost round, with the health of the next one already given. */
  update(hp: number, maxHp: number, bars: number, down: boolean): void;
  /** Forgets the fight before. */
  reset(): void;
}

interface Ruler { el: HTMLElement; hp: HTMLElement; trail: HTMLElement; shown: number }

export function health(): Health {
  const el = h('div', 'vb-health');
  el.setAttribute('role', 'meter');
  el.setAttribute('aria-label', 'Health');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  /** From the outer end to the clock. */
  let rulers: Ruler[] = [];
  /** For each bar that is emptying, what a screen reader hears at every percent of it. */
  let words: readonly (readonly string[])[] = [];
  /** All that is left, in steps of a ruler. */
  let last = -1;
  /** The numbers last read, which may stand for more than what is shown. */
  let lastHp = -1;
  let lastMax = -1;
  let lastPercent = -1;
  let lastDown = false;
  let filling = false;

  function build(bars: number): void {
    el.replaceChildren();
    rulers = Array.from({ length: bars }, (_, k) => {
      const ruler = add(el, h('div', 'vb-ruler'));
      ruler.style.setProperty('--fill', `${RISE_SECONDS / bars}s`);
      ruler.style.setProperty('--wait', `${(RISE_SECONDS / bars) * k}s`);
      const trail = add(ruler, h('div', 'vb-trail'));
      const hp = add(ruler, h('div', 'vb-hp'));
      add(ruler, h('div', 'vb-engraving'));
      return { el: ruler, hp, trail, shown: -1 };
    });
    const ordinals = ['first', 'second', 'third', 'fourth'];
    words = Array.from({ length: bars }, (_, emptying) => {
      const left = bars - emptying;
      const start = `${left} ${left === 1 ? 'bar' : 'bars'}, `;
      return Array.from({ length: 101 }, (_, percent) => `${start}${percent} percent of the ${ordinals[emptying] ?? 'last'}`);
    });
    last = lastPercent = -1;
  }

  function rise(on: boolean): void {
    if (on === filling) return;
    filling = on;
    for (let k = 0; k < rulers.length; k++) rulers[k]!.el.classList.toggle('vb-rise', on);
  }

  return {
    el,
    update(hp, maxHp, bars, down) {
      if (bars !== rulers.length) build(bars);
      // Rounded up so a sliver of health never reads as none. One who is down shows nothing until they stand.
      const left = down || hp <= 0 ? 0 : clampInt(Math.ceil((hp * bars * FULL) / maxHp - 1e-6), bars * FULL);
      const rose = lastDown && !down;
      const same = down === lastDown;
      if (same && last >= 0 && hp === lastHp && maxHp === lastMax) return;
      // A partner takes over the same share in whole numbers of their own, which may round a step or two aside: the bars stay.
      const swapped = same && last >= 0 && maxHp !== lastMax && Math.abs(left - last) <= Math.ceil((bars * FULL) / maxHp);
      lastHp = hp;
      lastMax = maxHp;
      if (swapped || (same && left === last)) return;
      lastDown = down;
      rise(rose);
      let fell = false;
      for (let k = bars - 1; k >= 0; k--) {
        const ruler = rulers[k]!;
        const value = clampInt(left - k * FULL, FULL);
        if (value === ruler.shown) continue;
        // The pale strip follows through a delayed CSS transition; healing and new matches snap.
        ruler.trail.classList.toggle('vb-snap', value > ruler.shown);
        // A blow through two bars: the strip of the outer one waits for the inner one's.
        ruler.trail.classList.toggle('vb-after', fell);
        fell ||= value < ruler.shown;
        ruler.shown = value;
        ruler.hp.style.transform = SCALE_X[value]!;
        ruler.trail.style.transform = SCALE_X[value]!;
      }
      last = left;
      const percent = clampInt(Math.ceil((left * 100) / (bars * FULL)), 100);
      if (percent !== lastPercent) {
        lastPercent = percent;
        el.setAttribute('aria-valuenow', NUM[percent]!);
      }
      if (down) el.setAttribute('aria-valuetext', 'Down');
      else if (left === 0) el.setAttribute('aria-valuetext', 'No health left');
      else {
        const emptying = bars - Math.ceil(left / FULL);
        const inIt = left - (bars - 1 - emptying) * FULL;
        el.setAttribute('aria-valuetext', words[emptying]![clampInt(Math.ceil((inIt * 100) / FULL), 100)]!);
      }
    },
    reset() {
      last = lastPercent = -1;
      lastDown = false;
      rise(false);
      for (let k = 0; k < rulers.length; k++) rulers[k]!.shown = -1;
    },
  };
}
