/** A scene's words in a box at the bottom, letter by letter. The stage behind follows along line by line. */
import type { Speaker, StoryLine } from '../../../story/types';
import { add, button, h, setText } from '../../dom';
import { firstName } from '../../hud/partner';
import { focusAgain, focusFirst } from '../../menuNav';
import { panelFrame } from '../panelRows';
import type { Screen } from '../types';
import './story.css';

const PER_SECOND = 45;
const LETTER_MS = 1000 / PER_SECOND;

export function speakerName(who: Exclude<Speaker, null>): string {
  if (who === 'ida') return 'Ida';
  if (who === 'fog') return 'The fog';
  return who === 'echo' ? '???' : firstName(who);
}

export interface TalkHandlers {
  /** As each line begins. */
  onLine(line: StoryLine): void;
  /** After the last line, or when the scene is skipped. */
  onDone(): void;
  onLeave(): void;
}

export interface TalkScreen extends Screen {
  /** Show the screen first: a screen reader does not hear what is written into a hidden one. */
  play(lines: readonly StoryLine[]): void;
  /** Nothing more is written or told. */
  stop(): void;
}

export function talkScreen(handlers: TalkHandlers): TalkScreen {
  const el = h('section', 'vb-screen vb-story vb-talk');
  el.setAttribute('aria-label', 'Scene');
  const behind = add(el, h('div', 'vb-talk-behind'));
  // The whole screen is the button, so that a click or a tap anywhere goes on.
  const next = add(behind, button('', () => advance()));
  next.className = 'vb-talk-next';
  next.setAttribute('aria-label', 'Next');
  next.dataset.autofocus = '';
  const box = add(next, h('span', 'vb-talk-box'));
  box.setAttribute('aria-hidden', 'true');
  const name = add(box, h('span', 'vb-talk-name'));
  const words = add(box, h('span', 'vb-talk-text'));
  const written = add(words, h('span'));
  // Laid out all the same, so that no word jumps to the next line while it is being written.
  const coming = add(words, h('span', 'vb-talk-coming'));
  const said = add(behind, h('p', 'vb-sr'));
  said.setAttribute('aria-live', 'polite');
  add(behind, button('Menu', () => open(), 'vb-talk-menu'));

  const { veil, panel } = panelFrame('The story waits', () => shut());
  veil.hidden = true;
  add(el, veil);
  add(panel, button('Go on', () => shut())).dataset.autofocus = '';
  add(panel, button('Skip this scene', () => {
    stop();
    handlers.onDone();
  }));
  add(panel, button('Leave the story', () => {
    stop();
    handlers.onLeave();
  }));

  let lines: readonly StoryLine[] = [];
  /** The line in hand, -1 while there is none. */
  let at = -1;
  let text = '';
  let shown = 0;
  let timer = 0;

  function paint(): void {
    written.textContent = text.slice(0, shown);
    coming.textContent = text.slice(shown);
  }

  function write(): void {
    window.clearTimeout(timer);
    if (shown >= text.length) return;
    timer = window.setTimeout(() => {
      shown++;
      paint();
      write();
    }, LETTER_MS);
  }

  function begin(index: number): void {
    at = index;
    const line = lines[at]!;
    handlers.onLine(line);
    text = line.text;
    const who = line.who === null ? '' : speakerName(line.who);
    el.dataset.voice = line.who === null ? 'told' : line.who === 'fog' ? 'fog' : 'person';
    name.hidden = who === '';
    setText(name, who);
    // A new node each time, so that the same words twice are heard twice.
    said.replaceChildren(h('span', '', who ? `${who}: ${text}` : text));
    shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? text.length : 0;
    paint();
    write();
  }

  function advance(): void {
    if (at < 0) return;
    if (shown < text.length) {
      window.clearTimeout(timer);
      shown = text.length;
      paint();
    } else if (at + 1 < lines.length) begin(at + 1);
    else {
      stop();
      handlers.onDone();
    }
  }

  function open(): void {
    if (at < 0 || !veil.hidden) return;
    window.clearTimeout(timer);
    veil.hidden = false;
    behind.toggleAttribute('inert', true);
    focusFirst(panel);
  }

  function close(): void {
    veil.hidden = true;
    behind.toggleAttribute('inert', false);
  }

  function shut(): void {
    if (veil.hidden) return;
    close();
    write();
    focusAgain(behind, next);
  }

  function stop(): void {
    window.clearTimeout(timer);
    at = -1;
    close();
  }

  return {
    el,
    get layer() {
      return veil.hidden ? el : panel;
    },
    back() {
      if (veil.hidden) open();
      else shut();
    },
    play(list) {
      stop();
      lines = list;
      if (lines.length) begin(0);
      else handlers.onDone();
    },
    stop,
  };
}
