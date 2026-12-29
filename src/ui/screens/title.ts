import { titleArt } from '../art';
import { add, button, h, markup } from '../dom';
import type { Screen } from './types';

export interface TitleScreen extends Screen {
  /** Where the focus goes when the person comes back from the practice room. */
  readonly roomButton: HTMLElement;
}

export function titleScreen(onFight: () => void, onRoom: () => void, onPractice: () => void, onSettings: () => void): TitleScreen {
  const el = h('section', 'vb-screen vb-title');
  el.setAttribute('aria-label', 'Voicebreakers');
  const heading = add(el, h('h1'));
  add(heading, h('span', 'vb-sr', 'Voicebreakers'));
  add(heading, markup(titleArt()));

  const menu = add(el, h('nav', 'vb-title-menu'));
  add(menu, button('Fight', onFight, 'vb-big'));
  const roomButton = add(menu, button('Practice', onRoom, 'vb-big'));
  add(menu, button('Practice your ultimate', onPractice, 'vb-big'));
  add(menu, button('Settings', onSettings, 'vb-big'));
  return { el, roomButton };
}
