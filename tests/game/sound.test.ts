import { afterEach, expect, it, vi } from 'vitest';
import { createSound } from '../../src/game/sound';

const audio = vi.hoisted(() => ({ unlock: vi.fn(async () => {}), play: vi.fn(), setVolume: vi.fn(), stopEffects: vi.fn() }));
vi.mock('../../src/audio/audio', () => ({ createAudio: () => audio }));

afterEach(() => vi.unstubAllGlobals());

it('wakes the sound on a press, and a pad press counts', () => {
  vi.stubGlobal('window', new EventTarget());
  const sound = createSound();
  sound.unlock();
  // A later press only wakes a context that the browser has put to sleep.
  window.dispatchEvent(new Event('keydown'));
  window.dispatchEvent(new Event('pointerdown'));
  expect(audio.unlock).toHaveBeenCalledTimes(3);
});

it('stops what is sounding once, and stays ready for the next sound', () => {
  vi.stubGlobal('window', new EventTarget());
  const sound = createSound();
  sound.stopEffects();
  sound.play('uiConfirm');
  expect(audio.stopEffects).toHaveBeenCalledTimes(1);
  expect(audio.play.mock.calls).toEqual([['uiConfirm', { rate: 1 }]]);
  expect(audio.setVolume).not.toHaveBeenCalled();
});
