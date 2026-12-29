/** The last choice. It shows the two words and waits: who listens for them is somebody else. */
import { CHOICE, ENDINGS } from '../../../story/story';
import type { Ending } from '../../../story/types';
import { add, button, h, setText } from '../../dom';
import type { Screen } from '../types';
import './story.css';

/** How long the fog waits before saying nothing has been the answer. */
export const FOG_WAITS_MS = 30000;
/** A press that was still meant for the scene before must not decide this. */
const DEAF_MS = 800;

export interface ChoiceScreen extends Screen {
  /** A word has been heard: it is marked, and the fog stops waiting. */
  heard(id: Ending['id']): void;
  stop(): void;
}

export function choiceScreen(choose: (id: Ending['id']) => void, wait = FOG_WAITS_MS): ChoiceScreen {
  const el = h('section', 'vb-screen vb-story vb-choice-story');
  el.setAttribute('aria-label', 'The last choice');
  add(el, h('h2', 'vb-banner', 'Whom shall we give back?'));
  const words = add(el, h('div', 'vb-words'));
  words.dataset.row = '';
  const line = h('div', 'vb-fog-line');
  line.setAttribute('aria-hidden', 'true');

  let open = false;
  let deaf = 0;
  let waiting = 0;
  let drain: Animation | undefined;
  function take(id: Ending['id']): void {
    if (!open) return;
    stop();
    choose(id);
  }
  function still(): void {
    window.clearTimeout(waiting);
    drain?.pause();
  }
  function stop(): void {
    open = false;
    window.clearTimeout(deaf);
    window.clearTimeout(waiting);
    drain?.cancel();
  }

  const buttons = new Map<Ending['id'], HTMLButtonElement>();
  for (const id of ['okaeri', 'sayonara'] as const) {
    const word = add(words, button('', () => take(id), 'vb-word'));
    add(word, h('span', 'vb-word-name', CHOICE[id].word));
    add(word, h('span', 'vb-word-means', CHOICE[id].means));
    buttons.set(id, word);
  }
  add(el, h('p', 'vb-silence-means', CHOICE.silence.means));
  add(el, line);
  const silence = add(el, button('Say nothing', () => take('silence'), 'vb-silence'));
  // Doing nothing is this answer anyway, so a careless confirm does no other.
  silence.dataset.autofocus = '';
  buttons.set('silence', silence);
  const said = add(el, h('p', 'vb-sr'));
  said.setAttribute('role', 'status');

  return {
    el,
    enter() {
      stop();
      for (const b of buttons.values()) b.classList.remove('vb-heard-word');
      setText(said, '');
      deaf = window.setTimeout(() => {
        open = true;
      }, DEAF_MS);
      waiting = window.setTimeout(() => {
        open = true;
        take('silence');
      }, wait);
      // Not by the style sheet: this is time running out, which those who ask for less motion need to see too.
      drain = line.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: wait, fill: 'forwards' });
    },
    heard(id) {
      if (!ENDINGS.some((e) => e.id === id)) return;
      still();
      buttons.get(id)!.classList.toggle('vb-heard-word', true);
      setText(said, `Heard: ${CHOICE[id].word || 'nothing'}`);
    },
    stop,
  };
}
