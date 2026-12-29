/** The nine frames: the way into a chapter, and what has become of those who stood in them. */
import { framesAt, type StorySave } from '../../../story/flow';
import { CHAPTERS, ENDINGS } from '../../../story/story';
import type { FighterId } from '../../../core/types';
import { FIGHTERS } from '../../../sim/fighters';
import { badgeArt, type Badge } from '../../art';
import { add, button, h, markup, setText } from '../../dom';
import { FIGHTER_INFO } from '../../fighterInfo';
import { focusAgain, focusFirst } from '../../menuNav';
import { panelFrame } from '../panelRows';
import type { Screen } from '../types';
// The badges' own rules.
import '../select.css';
import './story.css';

export interface WallScreen extends Screen {
  fill(save: StorySave): void;
}

export interface WallHandlers {
  /** `chapter` counts from 0. */
  begin(chapter: number, fresh: boolean): void;
  back(): void;
}

/** How many frames hang side by side. */
const ROWS = [5, 4] as const;

/** One who has no badge of their own yet still wears Juno's, which would hang the wrong face in the frame. */
function badge(id: FighterId): Badge {
  const own = FIGHTER_INFO[id].badge;
  if (id === 'juno' || own !== FIGHTER_INFO.juno.badge) return own;
  return { main: '#6d6878', deep: '#35323f', mark: `<text x="50" y="72" text-anchor="middle" font-size="62">${FIGHTERS[id].name[0]}</text>` };
}

export function wallScreen(handlers: WallHandlers): WallScreen {
  const el = h('section', 'vb-screen vb-story vb-wall');
  el.setAttribute('aria-label', 'The wall');
  const hung = add(el, h('div', 'vb-wall-hung'));
  add(hung, h('h2', 'vb-banner', 'The wall'));
  const rows = ROWS.map(() => {
    const row = add(hung, h('div', 'vb-wall-row'));
    row.dataset.row = '';
    return row;
  });
  let save: StorySave = { chapter: 0, at: null, endings: [] };
  const frames = CHAPTERS.map((chapter, i) => {
    const frame = add(rows[i < ROWS[0] ? 0 : 1]!, h('button', 'vb-frame'));
    frame.type = 'button';
    const picture = add(frame, h('span', 'vb-frame-picture'));
    add(frame, h('span', 'vb-frame-number', `Chapter ${i + 1}`));
    add(frame, h('span', 'vb-frame-title', chapter.title));
    frame.addEventListener('click', () => {
      if (frame.disabled) return;
      if (save.at?.chapter === i) ask(i);
      else handlers.begin(i, false);
    });
    return { el: frame, picture };
  });
  add(hung, button('Back', () => handlers.back(), 'vb-story-back'));
  const seen = add(hung, h('p', 'vb-wall-seen'));

  let asked = 0;
  const { veil, panel } = panelFrame('This chapter', () => shut());
  veil.hidden = true;
  add(el, veil);
  const answer = (fresh: boolean): void => {
    shut();
    handlers.begin(asked, fresh);
  };
  const goOn = add(panel, button('Go on', () => answer(false)));
  goOn.dataset.autofocus = '';
  add(panel, button('From the beginning', () => answer(true)));

  function ask(chapter: number): void {
    asked = chapter;
    veil.hidden = false;
    hung.toggleAttribute('inert', true);
    focusFirst(panel);
  }
  function shut(): void {
    if (veil.hidden) return;
    veil.hidden = true;
    hung.toggleAttribute('inert', false);
    focusAgain(hung, frames[asked]!.el);
  }

  function fill(next: StorySave): void {
    save = next;
    veil.hidden = true;
    hung.toggleAttribute('inert', false);
    const states = framesAt(save);
    const goingOn = save.at?.chapter ?? Math.min(save.chapter, CHAPTERS.length - 1);
    frames.forEach(({ el: frame, picture }, i) => {
      const state = states[i]!;
      const { fighter, title } = CHAPTERS[i]!;
      frame.dataset.state = state;
      frame.disabled = state === 'later';
      frame.toggleAttribute('data-autofocus', i === goingOn);
      picture.replaceChildren();
      if (state === 'here') add(picture, markup(badgeArt(badge(fighter)), 'vb-badge-box'));
      // Of an empty frame nothing is said, to a screen reader as little as to the eye.
      const more = state === 'here' ? `, ${FIGHTERS[fighter].name}` : state === 'later' ? ', closed' : '';
      frame.setAttribute('aria-label', `Chapter ${i + 1}, ${title}${more}`);
    });
    const titles = ENDINGS.filter((e) => save.endings.includes(e.id)).map((e) => e.title);
    seen.hidden = titles.length === 0;
    setText(seen, `Endings seen: ${titles.join(', ')}`);
  }

  fill(save);

  return {
    el,
    fill,
    get layer() {
      return veil.hidden ? el : panel;
    },
    back() {
      if (veil.hidden) handlers.back();
      else shut();
    },
  };
}
