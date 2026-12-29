/** A fight was lost. The story lets one try again, as often as one likes. */
import { add, button, h } from '../../dom';
import type { Screen } from '../types';
import './story.css';

export function lostScreen(again: () => void, leave: () => void): Screen {
  const el = h('section', 'vb-screen vb-story vb-lost');
  el.setAttribute('aria-label', 'The fog lets you go');
  const plate = add(el, h('div', 'vb-plate vb-story-plate'));
  add(plate, h('h2', '', 'The fog lets you go. This time.'));
  add(plate, button('Try again', again, 'vb-big')).dataset.autofocus = '';
  add(plate, button('Leave the story', leave));
  return { el, back: leave };
}
