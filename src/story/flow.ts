/** What leads through the story and remembers how far one has come. It knows nothing of screens or of the fight. */
import { CHAPTERS, ENDINGS } from './story';
import type { Chapter, Ending, StoryFight, StoryLine, StoryScene } from './types';

/** `chapter`: how many are finished, 0 to 9. `at`: where the person left off, null at the start of a chapter. */
export interface StorySave {
  readonly chapter: number;
  /** `chapter` counts from 0 here, `step` through the chapter's scenes and fights. */
  readonly at: { readonly chapter: number; readonly step: number; readonly burned: number } | null;
  /** The one seen last stands last. */
  readonly endings: readonly Ending['id'][];
}

export type StoryStep =
  | { kind: 'scene'; scene: StoryScene; lines: readonly StoryLine[] }
  | { kind: 'fight'; fight: StoryFight; number: 1 | 2 | 3 }
  | { kind: 'choice' }
  | { kind: 'ending'; ending: Ending }
  | { kind: 'wall' };

export interface StoryFlow {
  readonly save: StorySave;
  readonly chapter: Chapter;
  /** Of the chapter in hand, from 0. */
  readonly index: number;
  readonly step: StoryStep;
  readonly burned: number;
  /** Goes on where one left off, unless `fresh`. */
  begin(chapter: number, fresh?: boolean): void;
  /** A scene or an ending is over. */
  next(): void;
  fought(won: boolean): void;
  /** An ultimate was shouted: which memory goes, null when none is left. */
  burn(): number | null;
  choose(id: Ending['id']): void;
  leave(): void;
}

const VERSION = 1;
const LAST = CHAPTERS.length - 1;
/** Scene, fight, three times over, and a last scene; in the last chapter the choice and the ending follow. */
const SCENE_END = 6;
const CHOICE_STEP = 7;
const ENDING_STEP = 8;

const NONE: StorySave = { chapter: 0, at: null, endings: [] };

const whole = (n: unknown, from: number, to: number): n is number => Number.isInteger(n) && (n as number) >= from && (n as number) <= to;

/** Whatever cannot be trusted in full counts as no save at all. */
function read(text: string | null): StorySave {
  if (text === null) return NONE;
  const data = JSON.parse(text) as { v?: unknown; chapter?: unknown; at?: unknown; endings?: unknown } | null;
  if (typeof data !== 'object' || data === null || data.v !== VERSION) return NONE;
  const { chapter, endings } = data;
  const known = (id: unknown): boolean => ENDINGS.some((e) => e.id === id);
  if (!whole(chapter, 0, CHAPTERS.length) || !Array.isArray(endings) || !endings.every(known) || new Set(endings).size !== endings.length) return NONE;
  // All nine are only finished once an ending has been seen.
  if (chapter === CHAPTERS.length && endings.length === 0) return NONE;
  const seen = endings as Ending['id'][];
  if (data.at === null) return { chapter, at: null, endings: seen };
  const at = data.at as { chapter?: unknown; step?: unknown; burned?: unknown } | undefined;
  if (typeof at !== 'object' || !whole(at.chapter, 0, Math.min(chapter, LAST)) || !whole(at.burned, 0, 4)) return NONE;
  const last = at.chapter < LAST ? SCENE_END : seen.length > 0 ? ENDING_STEP : CHOICE_STEP;
  if (!whole(at.step, 0, last)) return NONE;
  return { chapter, at: { chapter: at.chapter, step: at.step, burned: at.burned }, endings: seen };
}

export function createFlow(load: () => string | null, store: (text: string) => void): StoryFlow {
  let save = NONE;
  try {
    save = read(load());
  } catch {
    // A storage that is shut or a text that is not JSON: begin without.
  }

  let index = save.at?.chapter ?? Math.min(save.chapter, LAST);
  /** The step in the chapter, null at the wall. */
  let at: number | null = null;
  let step: StoryStep = { kind: 'wall' };
  let burned = 0;
  /** As many as were gone when the step began: a fight that is lost or left takes none. */
  let before = 0;

  function keep(next: StorySave): void {
    save = next;
    try {
      store(JSON.stringify({ v: VERSION, ...save }));
    } catch {
      // Full or forbidden: the story goes on, only the next visit will not know.
    }
  }

  function stepAt(k: number): StoryStep {
    const chapter = CHAPTERS[index]!;
    if (k === CHOICE_STEP) return { kind: 'choice' };
    if (k === ENDING_STEP) return { kind: 'ending', ending: ENDINGS.find((e) => e.id === save.endings.at(-1))! };
    if (k % 2 === 1) return { kind: 'fight', fight: chapter.fights[(k - 1) / 2]!, number: ((k + 1) / 2) as 1 | 2 | 3 };
    const scene = chapter.scenes[k / 2]!;
    const lines = scene.lines.map((line) => (line.burned && burned > line.burned[0] ? { ...line, text: line.burned[1] } : line));
    return { kind: 'scene', scene, lines };
  }

  function show(k: number | null): void {
    at = k;
    before = burned;
    step = k === null ? { kind: 'wall' } : stepAt(k);
  }

  function go(k: number): void {
    keep({ ...save, at: { chapter: index, step: k, burned } });
    show(k);
  }

  function finish(): void {
    keep({ ...save, chapter: Math.max(save.chapter, index + 1), at: null });
    show(null);
  }

  return {
    get save() {
      return save;
    },
    get chapter() {
      return CHAPTERS[index]!;
    },
    get index() {
      return index;
    },
    get step() {
      return step;
    },
    get burned() {
      return burned;
    },
    begin(chapter, fresh = false) {
      if (!whole(chapter, 0, Math.min(save.chapter, LAST))) return;
      index = chapter;
      const left = save.at?.chapter === chapter ? save.at : null;
      if (left && fresh) keep({ ...save, at: null });
      burned = left && !fresh ? left.burned : 0;
      show(left && !fresh ? left.step : 0);
    },
    next() {
      if (at === null || (step.kind !== 'scene' && step.kind !== 'ending')) return;
      if (step.kind === 'ending' || (at === SCENE_END && index < LAST)) finish();
      else go(at + 1);
    },
    fought(won) {
      if (at === null || step.kind !== 'fight') return;
      if (won) go(at + 1);
      else burned = before;
    },
    burn() {
      if (step.kind !== 'fight' || burned >= 4) return null;
      return burned++;
    },
    choose(id) {
      if (step.kind !== 'choice' || !ENDINGS.some((e) => e.id === id)) return;
      keep({ ...save, endings: [...save.endings.filter((e) => e !== id), id] });
      go(ENDING_STEP);
    },
    leave() {
      burned = before;
      show(null);
    },
  };
}

/** The nine frames in the order of the chapters: whoever stands in one, is gone, or whose chapter is still closed. */
export function framesAt(save: StorySave): readonly ('here' | 'gone' | 'later')[] {
  if (save.chapter === CHAPTERS.length) {
    const home = save.endings.at(-1) === 'sayonara';
    return CHAPTERS.map((_, i) => ((i === LAST) !== home ? 'here' : 'gone'));
  }
  // The one played last is taken in the chapter after, so one fewer are gone than are finished.
  return CHAPTERS.map((_, i) => (i > save.chapter ? 'later' : i < save.chapter - 1 ? 'gone' : 'here'));
}
