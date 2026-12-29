/** The four things the chapter's fighter loves, on the HUD only for a while: at the start of a fight and when one burns. */
import type { Chapter } from '../../../story/types';
import { add, h, setText } from '../../dom';
import './story.css';

const AT_START_MS = 6000;
const ON_BURN_MS = 4000;

export interface Memories {
  el: HTMLElement;
  /** A fight begins: `burned` of them are gone already. */
  fight(list: Chapter['memories'], burned: number): void;
  /** This one goes now, 0 to 3. */
  burn(index: number): void;
  clear(): void;
}

export function memories(): Memories {
  const el = h('div', 'vb-story vb-memories');
  const box = add(el, h('div', 'vb-memories-box'));
  box.hidden = true;
  add(box, h('p', 'vb-memories-head', 'What you still have'));
  const list = add(box, h('ul'));
  const items = [0, 1, 2, 3].map(() => {
    const item = add(list, h('li'));
    return { item, text: add(item, h('span')) };
  });
  const said = add(el, h('p', 'vb-sr'));
  said.setAttribute('role', 'status');

  let timer = 0;
  let until = 0;
  const hide = (): void => {
    box.hidden = true;
  };
  function show(ms: number): void {
    // A burn right at the start does not cut the first look short.
    until = Math.max(until, Date.now() + ms);
    box.hidden = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, until - Date.now());
  }
  function clear(): void {
    window.clearTimeout(timer);
    until = 0;
    hide();
    setText(said, '');
  }

  return {
    el,
    fight(all, burned) {
      clear();
      items.forEach(({ item, text }, i) => {
        setText(text, all[i]!);
        item.className = i < burned ? 'vb-gone' : '';
      });
      show(AT_START_MS);
    },
    burn(index) {
      const burnt = items[index];
      if (!burnt) return;
      burnt.item.className = 'vb-gone vb-now';
      setText(said, `Forgotten: ${burnt.text.textContent}`);
      show(ON_BURN_MS);
    },
    clear,
  };
}
