import { describe, expect, it } from 'vitest';
import { createFlow, framesAt, type StoryFlow, type StorySave, type StoryStep } from '../../src/story/flow';
import { CHAPTERS, ENDINGS } from '../../src/story/story';
import type { Ending } from '../../src/story/types';

/** A place to save to, as the browser's storage is one. */
function shelf(first: string | null = null) {
  const at = { text: first, writes: 0 };
  const open = (): StoryFlow => createFlow(() => at.text, (text) => {
    at.text = text;
    at.writes += 1;
  });
  return { at, open };
}

const saved = (save: Partial<StorySave> = {}, v = 1): string => JSON.stringify({ v, chapter: 0, at: null, endings: [], ...save });
const fresh: StorySave = { chapter: 0, at: null, endings: [] };

/** One step on, winning. */
function step(flow: StoryFlow): void {
  if (flow.step.kind === 'fight') flow.fought(true);
  else flow.next();
}
function until(flow: StoryFlow, kind: StoryStep['kind']): void {
  for (let i = 0; i < 20 && flow.step.kind !== kind; i++) step(flow);
  expect(flow.step.kind).toBe(kind);
}
const texts = (flow: StoryFlow): string[] => (flow.step.kind === 'scene' ? flow.step.lines.map((l) => l.text) : []);
/** Scene, fight, scene, fight, scene, fight, scene. */
const ROUTE = ['scene', 'fight', 'scene', 'fight', 'scene', 'fight', 'scene'];

describe('the way through the story', () => {
  it('leads through all nine chapters in order, to the choice, the ending and the wall', () => {
    const flow = shelf().open();
    expect([flow.step.kind, flow.index, flow.burned]).toEqual(['wall', 0, 0]);
    CHAPTERS.forEach((chapter, i) => {
      flow.begin(i);
      expect([flow.chapter, flow.index]).toEqual([chapter, i]);
      const seen: string[] = [];
      for (let k = 0; k < ROUTE.length; k++) {
        const now = flow.step;
        seen.push(now.kind);
        if (now.kind === 'scene') expect(now.scene).toBe(chapter.scenes[k / 2]);
        if (now.kind === 'fight') {
          expect(now.number).toBe((k + 1) / 2);
          expect(now.fight).toBe(chapter.fights[(k - 1) / 2]);
        }
        step(flow);
      }
      expect(seen).toEqual(ROUTE);
      if (i < 8) expect([flow.step.kind, flow.save.chapter, flow.save.at]).toEqual(['wall', i + 1, null]);
    });
    expect([flow.step.kind, flow.save.chapter]).toEqual(['choice', 8]);
    flow.choose('sayonara');
    expect(flow.step).toEqual({ kind: 'ending', ending: ENDINGS[1] });
    expect(flow.save.endings).toEqual(['sayonara']);
    flow.next();
    expect([flow.step.kind, flow.save]).toEqual(['wall', { chapter: 9, at: null, endings: ['sayonara'] }]);
  });

  it('plays each ending, and keeps the one seen last at the end of the list', () => {
    const { open } = shelf(saved({ chapter: 8 }));
    const flow = open();
    const order: Ending['id'][] = ['silence', 'okaeri', 'sayonara', 'silence'];
    for (const id of order) {
      flow.begin(8);
      until(flow, 'choice');
      flow.choose(id);
      expect(flow.step).toEqual({ kind: 'ending', ending: ENDINGS.find((e) => e.id === id) });
      expect(flow.save.endings.at(-1)).toBe(id);
      flow.next();
      expect(flow.step.kind).toBe('wall');
    }
    expect(open().save).toEqual({ chapter: 9, at: null, endings: ['okaeri', 'sayonara', 'silence'] });
  });

  it('takes only what the step in hand can use', () => {
    const { at, open } = shelf(saved({ chapter: 8 }));
    const flow = open();
    flow.next();
    flow.fought(true);
    flow.choose('okaeri');
    expect([flow.step.kind, flow.burn(), at.writes]).toEqual(['wall', null, 0]);
    flow.begin(8);
    flow.fought(true);
    flow.choose('okaeri');
    expect([flow.step.kind, flow.burn(), flow.save.endings]).toEqual(['scene', null, []]);
    flow.next();
    flow.next();
    expect(flow.step.kind).toBe('fight');
    until(flow, 'choice');
    flow.next();
    flow.choose('nothing' as Ending['id']);
    expect(flow.step.kind).toBe('choice');
  });
});

describe('the memories', () => {
  it('burn four at most, the first first, and none again until the next chapter', () => {
    const flow = shelf().open();
    flow.begin(0);
    flow.next();
    expect([flow.burn(), flow.burn(), flow.burn(), flow.burn(), flow.burn(), flow.burned]).toEqual([0, 1, 2, 3, null, 4]);
    until(flow, 'wall');
    flow.begin(1);
    expect([flow.burned, flow.save.at]).toEqual([0, null]);
  });

  it('change the lines that told of them, and only those', () => {
    const scene = CHAPTERS[0]!.scenes[0];
    const line = scene.lines.findIndex((l) => l.burned);
    const [memory, other] = scene.lines[line]!.burned!;
    for (let burned = 0; burned <= 4; burned++) {
      const flow = shelf(saved({ at: { chapter: 0, step: 0, burned } })).open();
      flow.begin(0);
      expect(texts(flow)).toEqual(scene.lines.map((l, i) => (i === line && burned > memory ? other : l.text)));
    }
  });

  it('are as before the fight after a lost one, and on leaving it', () => {
    const { open } = shelf();
    const flow = open();
    flow.begin(0);
    flow.next();
    flow.burn();
    flow.fought(true);
    until(flow, 'fight');
    const fight = flow.step;
    flow.burn();
    flow.burn();
    flow.fought(false);
    expect([flow.step, flow.burned]).toEqual([fight, 1]);
    expect(flow.burn()).toBe(1);
    flow.leave();
    expect([flow.step.kind, flow.save.at]).toEqual(['wall', { chapter: 0, step: 3, burned: 1 }]);
    const again = open();
    again.begin(0);
    expect([again.step.kind, again.burned]).toEqual(['fight', 1]);
  });
});

describe('the saving', () => {
  it('goes on where one left off, after every step, unless one starts afresh', () => {
    const { open } = shelf();
    let flow = open();
    flow.begin(0);
    for (let k = 1; k < ROUTE.length; k++) {
      step(flow);
      flow = open();
      expect(flow.save.at).toEqual({ chapter: 0, step: k, burned: 0 });
      flow.begin(0);
      expect(flow.step.kind).toBe(ROUTE[k]);
    }
    flow.begin(0, true);
    expect([flow.step.kind, flow.save.at, open().save.at]).toEqual(['scene', null, null]);
  });

  it('goes back to the choice and to the ending chosen', () => {
    const { open } = shelf(saved({ chapter: 8 }));
    const flow = open();
    flow.begin(8);
    until(flow, 'choice');
    const at = open();
    at.begin(8);
    expect(at.step.kind).toBe('choice');
    at.choose('okaeri');
    const after = open();
    after.begin(8);
    expect(after.step).toEqual({ kind: 'ending', ending: ENDINGS[0] });
  });

  it('keeps the place in one chapter while another is only looked at', () => {
    const at = { chapter: 2, step: 3, burned: 2 };
    const { open } = shelf(saved({ chapter: 2, at }));
    const flow = open();
    flow.begin(0);
    flow.leave();
    expect(open().save.at).toEqual(at);
    flow.begin(0);
    flow.next();
    // Never fewer finished than before.
    expect(open().save).toEqual({ chapter: 2, at: { chapter: 0, step: 1, burned: 0 }, endings: [] });
    until(flow, 'wall');
    expect(flow.save.chapter).toBe(2);
  });

  it('begins only finished chapters and the next one', () => {
    const flow = shelf(saved({ chapter: 3 })).open();
    for (const chapter of [4, 8, 9, -1, 1.5, Number.NaN]) {
      flow.begin(chapter);
      expect(flow.step.kind, String(chapter)).toBe('wall');
    }
    flow.begin(3);
    expect([flow.step.kind, flow.index]).toEqual(['scene', 3]);
    const done = shelf(saved({ chapter: 9, endings: ['okaeri'] })).open();
    done.begin(8);
    expect(done.index).toBe(8);
  });

  it('counts a save that is broken, of another version or out of range as none', () => {
    const at = (over: object) => saved({ chapter: 2, at: { chapter: 1, step: 1, burned: 1, ...over } as StorySave['at'] });
    const bad = [
      null, '', 'not this', '{', 'null', '7', '[]', saved({}, 2), JSON.stringify(fresh),
      saved({ chapter: 10 }), saved({ chapter: -1 }), saved({ chapter: 1.5 }), saved({ chapter: '2' as unknown as number }),
      saved({ endings: ['other' as Ending['id']] }), saved({ endings: ['okaeri', 'okaeri'] }), saved({ endings: 'okaeri' as unknown as [] }),
      saved({ chapter: 9 }),
      at({ chapter: 3 }), at({ chapter: -1 }), at({ step: 7 }), at({ step: -1 }), at({ step: 1.5 }), at({ burned: 5 }), at({ burned: -1 }),
      saved({ chapter: 8, at: { chapter: 8, step: 8, burned: 0 } }),
      saved({ chapter: 8, at: { chapter: 8, step: 9, burned: 0 } }),
    ];
    for (const text of bad) expect(shelf(text).open().save, String(text)).toEqual(fresh);
    expect(shelf(at({})).open().save.chapter).toBe(2);
  });

  it('goes on unchanged when the store or the load throws', () => {
    const broken = (): never => {
      throw new Error('full');
    };
    const flow = createFlow(broken, broken);
    expect(flow.save).toEqual(fresh);
    flow.begin(0);
    until(flow, 'wall');
    expect(flow.save.chapter).toBe(1);
  });
});

describe('the frames on the wall', () => {
  const at = (chapter: number, endings: Ending['id'][] = []) => framesAt({ chapter, at: null, endings });
  const marks = (chapter: number, endings?: Ending['id'][]) => at(chapter, endings).map((f) => f[0]).join('');

  it('empties them one by one and opens them one by one', () => {
    expect([0, 1, 2, 3, 8].map((n) => marks(n))).toEqual(['hllllllll', 'hhlllllll', 'ghhllllll', 'gghhlllll', 'ggggggghh']);
  });

  it('after the end shows who is left by the ending seen last', () => {
    expect(marks(9, ['okaeri', 'sayonara'])).toBe('hhhhhhhhg');
    expect(marks(9, ['sayonara', 'okaeri'])).toBe('ggggggggh');
    expect(marks(9, ['silence'])).toBe('ggggggggh');
  });
});
