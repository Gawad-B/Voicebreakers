import { describe, expect, it } from 'vitest';
import { FIGHT_BPM, toBeat } from '../../src/audio/notes';

describe('the beat of a fight', () => {
  it('is told by how far the nearest one is, still to come or past', () => {
    const beat = 60 / FIGHT_BPM;
    expect(FIGHT_BPM).toBe(156);
    for (const [beats, left] of [[0, 0], [0.25, -0.25], [0.75, 0.25], [1, 0], [7.9, 0.1], [8.1, -0.1], [803.4, -0.4]] as const) {
      expect(toBeat(beats * beat, FIGHT_BPM) / beat, `${beats}`).toBeCloseTo(left, 5);
    }
  });
});
