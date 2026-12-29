import { describe, expect, it } from 'vitest';
import { LevelMeter, loudness, rmsOf, ShoutLatch, SignHold, type Heard } from '../../src/ultimate/rules';

const partial = (text: string): Heard => ({ final: false, text });
const final = (text: string, conf = 1): Heard => ({ final: true, text, words: text.split(' ').map((word) => ({ word, conf })) });

function hold(steps: readonly [number, boolean][]): SignHold {
  const sign = new SignHold();
  for (const [at, match] of steps) sign.update(match, at);
  return sign;
}

describe('SignHold', () => {
  it('counts after 0.35 s of matching', () => {
    expect(hold([[0, true], [0.17, true], [0.34, true]]).ok).toBe(false);
    expect(hold([[0, true], [0.17, true], [0.35, true]]).ok).toBe(true);
    expect(hold([[0, true], [0.175, true]]).progress).toBeCloseTo(0.5);
  });

  it('survives a short miss', () => {
    expect(hold([[0, true], [0.1, false], [0.2, false], [0.3, true], [0.36, true]]).ok).toBe(true);
  });

  it('starts over after a longer miss', () => {
    const sign = hold([[0, true], [0.1, false], [0.2, false], [0.31, false]]);
    expect(sign.progress).toBe(0);
    sign.update(true, 0.4);
    sign.update(true, 0.7);
    expect(sign.ok).toBe(false);
  });

  it('does not bridge a long silence from the tracker', () => {
    expect(hold([[0, true], [2, true]]).ok).toBe(false);
  });

  it('stays accepted until reset', () => {
    const sign = hold([[0, true], [0.2, true], [0.4, true], [1, false], [2, false]]);
    expect(sign.ok).toBe(true);
    sign.reset();
    expect([sign.ok, sign.progress]).toEqual([false, 0]);
  });
});

function latch(target: 'tamsin' | 'juno', ...results: Heard[]): ShoutLatch {
  const shout = new ShoutLatch();
  shout.reset(target);
  for (const result of results) shout.hear(result, 0);
  return shout;
}

describe('ShoutLatch', () => {
  it('takes the word from a final result, among fillers too', () => {
    for (const [target, text] of [['tamsin', '真夜中'], ['juno', 'マグマ'], ['tamsin', 'はい 真夜中 です'], ['juno', 'お前 マグマ']] as const) {
      const shout = latch(target, final(text));
      expect([shout.ok, shout.progress, shout.heard]).toEqual([true, 1, text]);
    }
  });

  it('wants a confidence of 0.4 for the word, whatever the rest reads', () => {
    expect(latch('juno', final('マグマ', 0.4)).ok).toBe(true);
    expect(latch('juno', final('マグマ', 0.39)).ok).toBe(false);
    const words = [{ word: 'はい', conf: 1 }, { word: '真夜中', conf: 0.3 }];
    expect(latch('tamsin', { final: true, text: 'はい 真夜中', words }).ok).toBe(false);
  });

  it('never accepts a partial, which only shows progress', () => {
    const shout = latch('tamsin', partial('真夜中'), partial('はい 真夜中'));
    expect([shout.ok, shout.progress]).toEqual([false, 0.5]);
  });

  it('goes back to nothing on a final result without the word', () => {
    for (const result of [final('はい'), final('マグマ'), final('真夜中', 0.2), { final: true, text: '', words: [] } as const]) {
      expect(latch('tamsin', partial('真夜中'), result).progress).toBe(0);
    }
  });

  it('does not pass the other fighter\'s word or a filler', () => {
    for (const text of ['マグマ', 'はい', 'お前 本当']) expect(latch('tamsin', partial(text), final(text)).progress).toBe(0);
    expect(latch('juno', partial('真夜中'), final('真夜中')).ok).toBe(false);
  });

  it('latches until reset and reports only the accepting result', () => {
    const shout = new ShoutLatch();
    shout.reset('juno');
    expect(shout.hear(partial('マグマ'), 0)).toBe(false);
    expect(shout.hear(final('マグマ'), 0.1)).toBe(true);
    expect(shout.hear(final('はい'), 0.2)).toBe(false);
    expect([shout.ok, shout.progress, shout.heard]).toEqual([true, 1, 'マグマ']);
    shout.reset('juno');
    expect([shout.ok, shout.progress, shout.heard]).toEqual([false, 0, '']);
  });
});

describe('flushing a settled partial', () => {
  it('flushes once, 0.25 s after the text stops changing', () => {
    const shout = latch('tamsin');
    shout.hear(partial('真夜中'), 1);
    shout.hear(partial('真夜中'), 1.2);
    expect(shout.flushDue(1.2)).toBe(false);
    expect(shout.flushDue(1.25)).toBe(true);
    expect(shout.flushDue(1.35)).toBe(false);
    shout.hear(partial('真夜中'), 1.4);
    expect(shout.flushDue(3)).toBe(false);
  });

  it('re-arms on a different partial', () => {
    const shout = latch('tamsin');
    shout.hear(partial('真夜中'), 0);
    expect(shout.flushDue(0.3)).toBe(true);
    shout.hear(partial('真夜中 はい'), 0.4);
    expect(shout.flushDue(0.6)).toBe(false);
    expect(shout.flushDue(0.65)).toBe(true);
  });

  it('re-arms for the same words after a final result', () => {
    const shout = latch('juno');
    shout.hear(partial('マグマ'), 0);
    shout.hear(final('マグマ', 0.2), 0.1);
    expect(shout.flushDue(1)).toBe(false);
    shout.hear(partial('マグマ'), 2);
    expect(shout.flushDue(2.25)).toBe(true);
  });

  it('waits for the word of its own target', () => {
    for (const text of ['はい これ', 'マグマ', '']) {
      const shout = latch('tamsin');
      shout.hear(partial(text), 0);
      expect(shout.flushDue(5)).toBe(false);
    }
  });
});

const amplitude = (db: number) => 10 ** (db / 20);

describe('loudness', () => {
  it('puts a normal voice near 0.4 and a shout near 1', () => {
    expect(loudness(0)).toBe(0);
    expect(loudness(amplitude(-60))).toBe(0);
    expect(loudness(amplitude(-28))).toBeCloseTo(0.4, 1);
    expect(loudness(amplitude(-12))).toBeCloseTo(1);
    expect(loudness(1)).toBe(1);
  });

  it('measures root mean square', () => {
    expect(rmsOf(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(rmsOf(new Float32Array(0))).toBe(0);
  });

  it('smooths the live level and remembers 2.5 s of peaks', () => {
    const meter = new LevelMeter();
    meter.add(amplitude(-12), 0);
    meter.add(0, 0.1);
    expect(meter.level).toBeGreaterThan(0.5);
    expect(meter.level).toBeLessThan(1);
    expect(meter.peak(2)).toBeCloseTo(1);
    expect(meter.peak(2.55)).toBe(0);
  });

  it('keeps only the pre-roll when a new session starts', () => {
    const meter = new LevelMeter();
    meter.add(amplitude(-12), 0);
    meter.add(amplitude(-28), 0.8);
    meter.restart(1);
    expect(meter.peak(1)).toBeCloseTo(0.4, 1);
  });
});
