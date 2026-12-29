import { describe, expect, it } from 'vitest';
import { createAudio, pickTake } from '../../src/audio/audio';

describe('takes', () => {
  it('never play the same one twice running', () => {
    let last = -1;
    const heard = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const next = pickTake(3, last, (i * 0.618034) % 1);
      expect(next).not.toBe(last);
      heard.add(next);
      last = next;
    }
    expect([...heard].sort()).toEqual([0, 1, 2]);
    expect(pickTake(1, 0, 0.99)).toBe(0);
    // While only some takes have arrived, the last one may be past the end.
    expect(pickTake(2, 2, 0.99)).toBe(1);
  });
});

describe('before unlock', () => {
  it('does nothing and never throws', () => {
    const audio = createAudio();
    expect(() => {
      audio.play('hitLight');
      audio.setVolume(0.5);
      audio.stopEffects();
    }).not.toThrow();
  });
});
