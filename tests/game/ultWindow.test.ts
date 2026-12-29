import { describe, expect, it } from 'vitest';
import type { GameUi, ShoutReading, SignReading, UltRecognizer, UltView } from '../../src/core/contracts';
import { createUltWindow } from '../../src/game/ultWindow';
import { ULT_HOLD_TICKS } from '../../src/sim/constants';
import type { InputFrame } from '../../src/core/types';
import { fight, input, step } from '../sim/helpers';

const NO_SIGN: SignReading = { ok: false, progress: 0, hint: '', hands: [] };
const SILENCE: ShoutReading = { ok: false, progress: 0, heard: '', level: 0, power: 0 };

/** The person's window is open. `poll` gives what the test last put in `reading`. */
function openWindow() {
  const reading = { sign: NO_SIGN, shout: SILENCE };
  const shown: UltView[] = [];
  const recognizer = { camera: 'ready', mic: 'ready', video: {}, start: () => {}, stop: () => {}, poll: () => reading };
  const ui = { openUlt: () => {}, closeUlt: () => {}, updateUlt: (view: UltView) => { shown.push(structuredClone(view)); } };
  const ult = createUltWindow(recognizer as unknown as UltRecognizer, ui as unknown as GameUi);
  const s = fight();
  s.fighters[0].meter = 100;
  step(s, input({ ult: true }));
  expect(s.phase).toBe('ultWindow');
  ult.begin(s);
  const frame = (): UltView => {
    ult.frame(s);
    step(s, input(), input(), ult.signal);
    return shown.at(-1)!;
  };
  return { s, ult, reading, frame };
}

describe('the ultimate window', () => {
  it('still shows an accepted sign and shout after a pause has restarted the readers', () => {
    const { s, ult, reading, frame } = openWindow();
    reading.shout = { ok: true, progress: 1, heard: 'the name', level: 0.7, power: 0.7 };
    frame();
    expect(s.ult).toMatchObject({ shoutOk: true, shoutPower: 0.7 });
    ult.pause();
    ult.resume(s);
    reading.shout = { ...SILENCE, level: 0.3 };
    // The level stays live, so the person sees that the mic works.
    expect(frame().shout).toMatchObject({ ok: true, progress: 1, level: 0.3 });
    reading.sign = { ok: true, progress: 1, hint: '', hands: [] };
    // Both are in, so this tick starts the opener, and the window is drawn once more before it closes.
    expect(frame()).toMatchObject({ sign: { ok: true }, shout: { ok: true } });
    expect(s.phase).not.toBe('ultWindow');
    expect(s.ult).toMatchObject({ tier: 'full', shoutPower: 0.7 });
  });

  it('shows what it hears until the shout is accepted', () => {
    const { reading, frame } = openWindow();
    reading.shout = { ok: false, progress: 0.5, heard: 'the', level: 0.4, power: 0 };
    expect(frame().shout).toEqual(reading.shout);
  });
});

describe('the ultimate window in a team fight', () => {
  it('listens for the words and the sign of whoever is on the court when it opens', () => {
    const heard: string[] = [];
    const recognizer = { camera: 'ready', mic: 'ready', video: {}, start: (id: string) => { heard.push(id); }, stop: () => {}, poll: () => ({ sign: NO_SIGN, shout: SILENCE }) };
    const ui = { openUlt: () => {}, closeUlt: () => {}, updateUlt: () => {} };
    const ult = createUltWindow(recognizer as unknown as UltRecognizer, ui as unknown as GameUi);
    const s = fight({ partners: ['ibo', 'quill'] });
    step(s, input({ tag: true }));
    expect(s.fighters[0].id).toBe('ibo');
    for (let k = 0; k < 60; k++) step(s);
    s.fighters[0].meter = 100;
    step(s, input({ ult: true }));
    ult.begin(s);
    expect(heard).toEqual(['ibo']);
  });
});

describe('the ultimate window of two people', () => {
  it.each([0, 1] as const)('is its owner\'s: player %i plus one hears their words and counts their held key', (who) => {
    const heard: string[] = [];
    const reading = { sign: NO_SIGN, shout: SILENCE };
    const shown: UltView[] = [];
    const recognizer = { camera: 'ready', mic: 'ready', video: {}, start: (id: string) => { heard.push(id); }, stop: () => {}, poll: () => reading };
    const ui = { openUlt: () => {}, closeUlt: () => {}, updateUlt: (view: UltView) => { shown.push(structuredClone(view)); } };
    const ult = createUltWindow(recognizer as unknown as UltRecognizer, ui as unknown as GameUi);
    const s = fight();
    s.fighters[who].meter = 100;
    const by = (own: InputFrame, other = input()): [InputFrame, InputFrame] => (who === 0 ? [own, other] : [other, own]);
    step(s, ...by(input({ ult: true })));
    ult.begin(s);
    ult.pause();
    ult.resume(s);
    const id = s.fighters[who].id;
    expect(heard).toEqual([id, id]);
    ult.frame(s);
    expect(shown.at(-1)!.fighter).toBe(id);
    // The other one can hold theirs as long as they like.
    for (let k = 0; k < ULT_HOLD_TICKS * 2; k++) step(s, ...by(input(), input({ ult: true, guard: true })), ult.signal);
    expect(s.phase).toBe('ultWindow');
    for (let k = 0; k <= ULT_HOLD_TICKS; k++) step(s, ...by(input({ ult: true })), ult.signal);
    expect(s.ult).toMatchObject({ owner: who, tier: 'weak' });
  });
});
