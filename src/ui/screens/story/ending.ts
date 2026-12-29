/** After an ending's last line: its name, and the way back to the wall. */
import type { Ending } from '../../../story/types';
import { add, button, h, setText } from '../../dom';
import type { Screen } from '../types';
import './story.css';

export interface EndingScreen extends Screen {
  fill(ending: Ending): void;
}

export function endingScreen(done: () => void): EndingScreen {
  const el = h('section', 'vb-screen vb-story vb-ending');
  const plate = add(el, h('div', 'vb-plate vb-story-plate'));
  const title = add(plate, h('h2'));
  add(plate, h('p', 'vb-story-over', 'The end'));
  add(plate, button('Back to the wall', done, 'vb-big')).dataset.autofocus = '';

  return {
    el,
    back: done,
    fill(ending) {
      setText(title, ending.title);
      el.setAttribute('aria-label', `${ending.title}. The end`);
    },
  };
}
