import type { ArenaMood } from '../core/contracts';

/** Direction towards the sun, 33 degrees up, shared by the light and by everything painted by hand. */
export const SUN_DIR = { x: -0.644, y: 0.545, z: 0.537 } as const;

/** `sky`: the strength of the light of the sky, from all above. */
export const SUN_LIGHT: Record<ArenaMood, { color: number; strength: number; sky: number }> = {
  dusk: { color: 0xffc890, strength: 3.0, sky: 1.1 },
  midnight: { color: 0xb4ccff, strength: 2.2, sky: 1.1 },
  boiler: { color: 0xffa25a, strength: 2.6, sky: 1.1 },
  orchard: { color: 0xffc876, strength: 3.6, sky: 1.15 },
  festival: { color: 0xbcb4ff, strength: 2.1, sky: 1.05 },
  beacon: { color: 0x9ec0ec, strength: 2.0, sky: 1.0 },
  // Almost off: only the rim of each fighter is left.
  theatre: { color: 0xfff2e0, strength: 0.07, sky: 0.02 },
  storm: { color: 0xc8d8ea, strength: 1.9, sky: 1.35 },
  organ: { color: 0xffb884, strength: 1.8, sky: 0.9 },
  express: { color: 0xfff0c8, strength: 2.6, sky: 1.25 },
};
