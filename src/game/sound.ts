/** The effects, woken by the first press. */
import type { GameAudio, SfxId } from '../core/contracts';
import { createAudio } from '../audio/audio';

export function createSound() {
  const audio: GameAudio = createAudio();
  const options: { rate: number } = { rate: 1 };

  const unlock = (): void => void audio.unlock();
  // Captured, so audio is ready before the same key or click acts in the menus.
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  return {
    /** For a press that the page gets no event for: a gamepad's. */
    unlock,
    play(id: SfxId, rate = 1): void {
      options.rate = rate;
      audio.play(id, options);
    },
    /** Silences what the fight has left sounding, not the menus. */
    stopEffects(): void {
      audio.stopEffects();
    },
    setVolume(value: number): void {
      audio.setVolume(value);
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
