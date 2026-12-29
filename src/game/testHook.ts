/** `window.__vb` for browser runs. Loaded only with `?test=1`. */
import type { DeviceStatus, MatchChoice, PlaceId, ScreenId, Settings, StageStats } from '../core/contracts';
import type { FighterId, MatchState, PlayerIndex } from '../core/types';
import type { ComboState } from './fight';

export interface TestApi {
  readonly ready: boolean;
  screen(): ScreenId;
  match(): MatchState | null;
  stats(): StageStats;
  counts(): Record<string, number>;
  /** Whose model is visible right now. */
  drawn(): Record<FighterId, boolean>;
  /** Whose models exist. */
  present(): FighterId[];
  /** Only these, three at most, are to exist. */
  keep(ids: readonly FighterId[]): Promise<void>;
  /** What the graphics chip holds. */
  memory(): { geometries: number; textures: number; programs: number };
  devices(): { camera: DeviceStatus; mic: DeviceStatus };
  reading(): { sign: boolean; shout: boolean; heard: string };
  fillMeter(who: PlayerIndex): void;
  autoplay(on: boolean): void;
  holdCpu(on: boolean): void;
  start(choice: MatchChoice): void;
  /** What is in force. */
  settings(): Settings;
  /** The arena that stands. */
  arena(): PlaceId;
  /** Compiled graphics programs so far. */
  programs(): number;
  /** Both fighters stand at these places: the person's first. */
  place(ax: number, az: number, bx: number, bz: number): void;
  overheat(who: PlayerIndex): void;
  /** The person's fighter plays this taught combo once. */
  combo(index: number): void;
  comboState(): ComboState | null;
}

declare global {
  interface Window { __vb?: TestApi }
}

export function installTestHook(api: TestApi): void {
  window.__vb = api;
}
