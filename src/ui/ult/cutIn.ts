import type { FighterId } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { add, h } from '../dom';
import { FIGHTER_INFO } from '../fighterInfo';
import './cutIn.css';

export function buildCutIn(fighter: FighterId): HTMLElement {
  const def = FIGHTERS[fighter];
  const el = h('div', 'vb-cutin');
  el.setAttribute('role', 'status');
  const { main, deep } = FIGHTER_INFO[fighter].badge;
  el.style.setProperty('--band', deep);
  el.style.setProperty('--edge', main);
  const band = add(el, h('div', 'vb-cutin-band'));
  const words = add(el, h('div', 'vb-cutin-words'));
  band.setAttribute('aria-hidden', 'true');
  add(words, h('p', 'vb-cutin-kanji', def.ultKanji)).lang = 'ja';
  add(words, h('p', 'vb-cutin-romaji', def.ultRomaji));
  add(words, h('p', 'vb-cutin-meaning', def.ultMeaning));
  return el;
}
