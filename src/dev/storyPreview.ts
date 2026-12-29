/**
 * The story's screens one at a time: `?screen=wall|talk|card|memories|choice|ending|lost&chapter=1..9&line=n&burned=0..4&save=n`.
 * `save`: chapters finished. `line`: of the talk, the chapter's lines counted through (chapter 9: the endings' too);
 * of the card, the fight (0 for the chapter's own card); of the ending, which one.
 */
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/dela-gothic-one/400.css';
import '../ui/base.css';
import '../ui/menus.css';
import type { MenuAction } from '../core/contracts';
import { CHAPTERS, ENDINGS } from '../story/story';
import { add, h } from '../ui/dom';
import { focusFirst, navigate } from '../ui/menuNav';
import { cardScreen } from '../ui/screens/story/card';
import { choiceScreen } from '../ui/screens/story/choice';
import { endingScreen } from '../ui/screens/story/ending';
import { lostScreen } from '../ui/screens/story/lost';
import { memories } from '../ui/screens/story/memories';
import { talkScreen } from '../ui/screens/story/talk';
import { wallScreen } from '../ui/screens/story/wall';
import type { Screen } from '../ui/screens/types';

declare global {
  interface Window {
    __ready?: boolean;
  }
}

const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number, from: number, to: number): number => {
  const n = Number(params.get(name) ?? fallback);
  return Number.isInteger(n) ? Math.min(to, Math.max(from, n)) : fallback;
};
const screen = params.get('screen') ?? 'wall';
const at = number('chapter', 1, 1, 9);
const chapter = CHAPTERS[at - 1]!;
const line = number('line', 1, 0, 99);
const burned = number('burned', 0, 0, 4);
const finished = number('save', 0, 0, 9);

const root = add(document.querySelector<HTMLElement>('#ui')!, h('div', 'vb'));
const stage = add(root, h('div', 'vb-stage'));
const fit = (): void => {
  const k = Math.min(window.innerWidth / 1280, window.innerHeight / 720) || 1;
  stage.style.width = `${window.innerWidth / k}px`;
  stage.style.height = `${window.innerHeight / k}px`;
  stage.style.transform = `scale(${k})`;
};
window.addEventListener('resize', fit);
fit();

const nothing = (): void => {};
let current: Screen | null = null;
function show(next: Screen): void {
  current = next;
  add(stage, next.el);
  next.enter?.();
  focusFirst(next.layer ?? next.el);
}

/** In milliseconds: until the picture holds still. */
let settles = 100;
switch (screen) {
  case 'talk': {
    const lines = [...chapter.scenes.flatMap((s) => s.lines), ...(at === 9 ? ENDINGS.flatMap((e) => e.lines) : [])];
    const talk = talkScreen({ onLine: nothing, onDone: nothing, onLeave: nothing });
    show(talk);
    talk.play(lines.slice(Math.min(line, lines.length) - 1 || 0).map((l) => (l.burned && burned > l.burned[0] ? { ...l, text: l.burned[1] } : l)));
    // All of the first line at once.
    talk.el.querySelector<HTMLElement>('.vb-talk-next')!.click();
    break;
  }
  case 'card': {
    const card = cardScreen(nothing, nothing);
    const fight = chapter.fights[line - 1];
    if (fight) card.fight(line, fight.called);
    else card.chapter(at, chapter.title);
    show(card);
    break;
  }
  case 'memories': {
    const own = memories();
    add(stage, own.el);
    own.fight(chapter.memories, Math.max(0, burned - 1));
    if (burned > 0) own.burn(burned - 1);
    settles = 1600;
    break;
  }
  case 'choice':
    show(choiceScreen(nothing));
    break;
  case 'ending': {
    const ending = endingScreen(nothing);
    ending.fill(ENDINGS[Math.min(Math.max(line, 1), ENDINGS.length) - 1]!);
    show(ending);
    break;
  }
  case 'lost':
    show(lostScreen(nothing, nothing));
    break;
  default: {
    const wall = wallScreen({ begin: nothing, back: nothing });
    wall.fill({ chapter: finished, at: null, endings: finished === 9 ? ['okaeri', 'sayonara'] : [] });
    show(wall);
  }
}

const KEYS: Record<string, MenuAction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm', ' ': 'confirm', Backspace: 'back', Escape: 'pause',
};
window.addEventListener('keydown', (e) => {
  const action = KEYS[e.key];
  if (!action || !current) return;
  // Or the browser presses the focused button a second time.
  e.preventDefault();
  if (action === 'back' || action === 'pause') current.back?.();
  else navigate(current.layer ?? current.el, action);
});

document.fonts.ready.then(() => window.setTimeout(() => {
  window.__ready = true;
}, settles));
