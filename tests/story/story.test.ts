import { describe, expect, it } from 'vitest';
import type { FighterId } from '../../src/core/types';
import { CHAPTERS, ENDINGS } from '../../src/story/story';
import type { StoryLine } from '../../src/story/types';

const lines = (list: readonly StoryLine[]): string[] => list.flatMap((l) => [l.text, ...(l.burned ? [l.burned[1]] : [])]);
const ORDER: FighterId[] = ['tavi', 'quill', 'juno', 'ibo', 'marlo', 'odalys', 'nell', 'sable', 'tamsin'];

describe('the story', () => {
  it('is told by all nine, each once, in the arenas agreed on', () => {
    expect(CHAPTERS.map((c) => c.fighter)).toEqual(ORDER);
    expect(CHAPTERS.map((c) => c.place)).toEqual(['station', 'tower', 'station', 'grove', 'harbour', 'harbour', 'playhouse', 'grove', 'tower']);
    expect(CHAPTERS.filter((c) => c.rain).map((c) => c.fighter)).toEqual(['sable']);
  });

  it('ends every chapter from the second on against the one played before, who is then gone', () => {
    CHAPTERS.forEach((c, i) => {
      const last = c.fights[2];
      expect(last.foe, c.title).toBe(i === 0 ? 'tavi' : ORDER[i - 1]);
      expect(last.grey, c.title).toBe(i === 0);
      expect(c.scenes[3].right).toBe(last.foe);
      expect(c.scenes[3].lines.some((l) => l.right === 'gone'), c.title).toBe(true);
      // In the first two nobody has been taken before the chapter begins.
      expect(c.voices, c.title).toBe(i === 0 ? 9 : 10 - i);
    });
  });

  it('brings back nobody the fog has taken, but grey and without a name', () => {
    CHAPTERS.forEach((c, i) => {
      const taken = ORDER.slice(0, Math.max(0, i - 1));
      const names = taken.map((id) => id[0]!.toUpperCase() + id.slice(1));
      for (const f of c.fights) if (taken.includes(f.foe)) expect(f.grey, `${c.title}: ${f.foe}`).toBe(true);
      for (const f of c.fights) if (f.grey) for (const n of names) expect(f.called).not.toContain(n);
      for (const s of c.scenes) {
        if (s.right && taken.includes(s.right)) expect(s.grey, c.title).toBe(true);
        for (const l of s.lines) if (l.who && taken.includes(l.who as FighterId)) expect(l.who, c.title).toBe('nobody');
        for (const text of lines(s.lines)) for (const n of names) expect(text, c.title).not.toMatch(new RegExp(`\\b${n}\\b`));
      }
    });
  });

  it('looks at two only where two stand, and fits on the screen', () => {
    for (const c of CHAPTERS) {
      for (const s of c.scenes) {
        expect(s.lines.length, c.title).toBeLessThanOrEqual(8);
        for (const l of s.lines) {
          if (l.shot === 'both' || l.shot === 'right' || l.right) expect(s.right, l.text).not.toBeNull();
          if (l.burned) expect([0, 1, 2, 3]).toContain(l.burned[0]);
        }
        for (const text of lines(s.lines)) expect(text.length, text).toBeLessThanOrEqual(130);
      }
      expect(new Set(c.memories).size).toBe(4);
      // Every memory that is worth most is missed later on, or its loss would mean nothing.
      expect(c.scenes.some((s) => s.lines.some((l) => l.burned)), c.title).toBe(true);
    }
    for (const e of ENDINGS) for (const text of lines(e.lines)) expect(text.length, text).toBeLessThanOrEqual(150);
  });

  it('has the three endings', () => {
    expect(ENDINGS.map((e) => e.id)).toEqual(['okaeri', 'sayonara', 'silence']);
  });
});
