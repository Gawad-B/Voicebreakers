import type { ArenaMood, Stage } from '../../core/contracts';

/** Blend at which the mood circle has passed the fighters, and their metal may show the new surroundings. */
const PAST_FIGHTERS = 0.3;
export const MOODS: readonly ArenaMood[] = [
  'dusk', 'midnight', 'boiler', 'orchard', 'festival', 'beacon', 'theatre', 'storm', 'organ', 'express',
];

/** Keeps the stage's surroundings in step with the mood the arena shows. */
export function createMoods(
  stage: Pick<Stage, 'captureSurroundings' | 'setSurroundings'>,
  show: (mood: ArenaMood, blend: number) => void,
): { set(mood: ArenaMood, blend: number): void; photograph(): void; again(): void } {
  let mood: ArenaMood = 'dusk';
  let blend = 0;
  let handed: ArenaMood | null = null;
  return {
    set(next, amount) {
      mood = next;
      blend = amount;
      show(next, amount);
      const around = amount > PAST_FIGHTERS ? next : 'dusk';
      if (around === handed) return;
      handed = around;
      stage.setSurroundings(around);
    },
    photograph() {
      for (const each of MOODS) {
        show(each, each === 'dusk' ? 0 : 1);
        stage.captureSurroundings(each);
      }
      show(mood, blend);
    },
    /** What is shown has changed under the mood: shows it, and hands the surroundings and their light over anew. */
    again() {
      show(mood, blend);
      if (handed) stage.setSurroundings(handed);
    },
  };
}
