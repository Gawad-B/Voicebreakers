/** How a fight is set up, and what it is when nothing is said. */
import type { FightOptions, RoomSetup } from '../core/contracts';

/** How long a round with a clock lasts. */
export const ROUND_SECONDS = 90;
export const DEFAULT_OPTIONS: FightOptions = { clock: true, rounds: 3, place: 'any' };
export const DEFAULT_ROOM: RoomSetup = { dummy: 'still', meter: true, health: true, keys: true, combos: true, place: null };
