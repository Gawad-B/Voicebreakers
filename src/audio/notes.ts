/**
 * The fight's beat. No music plays it: each match counts it from its own ticks, the gauge shows it, and whoever fights by
 * it times their blows to it.
 */
export const FIGHT_BPM = 156;

/** Seconds from a moment `at` seconds after a beat to the beat nearest to it: negative once that one has passed. */
export function toBeat(at: number, bpm: number): number {
  const beat = 60 / bpm;
  return Math.round(at / beat) * beat - at;
}
