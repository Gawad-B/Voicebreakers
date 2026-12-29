/** What stands before a fight, and before a chapter: one thing to read and one button. */
import { add, button, h, setText } from '../../dom';
import type { Screen } from '../types';
import './story.css';

export interface CardScreen extends Screen {
  /** `number`: 1 to 3. */
  fight(number: number, called: string): void;
  /** `number`: 1 to 9. */
  chapter(number: number, title: string): void;
}

export function cardScreen(go: () => void, back: () => void): CardScreen {
  const el = h('section', 'vb-screen vb-story vb-card-story');
  const plate = add(el, h('div', 'vb-plate vb-story-plate'));
  const over = add(plate, h('p', 'vb-story-over'));
  const head = add(plate, h('h2'));
  const forward = add(plate, button('', go, 'vb-big'));
  forward.dataset.autofocus = '';

  function show(small: string, large: string, label: string): void {
    el.setAttribute('aria-label', `${small}: ${large}`);
    setText(over, small);
    setText(head, large);
    setText(forward, label);
  }

  return {
    el,
    back,
    fight: (number, called) => show(`Fight ${number} of 3`, called, 'Fight'),
    chapter: (number, title) => show(`Chapter ${number}`, title, 'Begin'),
  };
}
