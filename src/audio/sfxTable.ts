/** Every effect: how many recordings it has and how it sits in the mix. The files are made by scripts/make-sounds.py. */
import type { SfxId } from '../core/contracts';

export interface SfxEntry {
  /** Recordings of it, so that the same one is never heard twice running. */
  takes: number;
  /** Largest random change of playback rate, as a share. */
  jitter: number;
  /** Which sounds go first when too many play at once. Higher stays. */
  rank: 0 | 1 | 2;
}

const small = (takes: number, jitter: number): SfxEntry => ({ takes, jitter, rank: 0 });
const blow = (takes: number): SfxEntry => ({ takes, jitter: 0.03, rank: 1 });
const big = (takes = 1): SfxEntry => ({ takes, jitter: 0.01, rank: 2 });

export const SFX: Record<SfxId, SfxEntry> = {
  swingLight: small(4, 0.06), swingHeavy: small(4, 0.05), dash: small(2, 0.05), jump: small(2, 0.05), land: small(2, 0.05), chase: small(1, 0.03),
  tick: small(1, 0.02), uiMove: small(1, 0.02), uiConfirm: small(1, 0), uiBack: small(1, 0), signOk: small(1, 0), pendulum: small(1, 0.03),
  hitLight: blow(4), hitHeavy: blow(4), hitLaunch: blow(3), cutLight: blow(4), cutHeavy: blow(4), clash: blow(4),
  guard: blow(4), fall: blow(2), bounce: blow(2), slip: blow(1), blast: blow(1), steamCharge: blow(1), bell: blow(1),
  whistle: blow(1), meterFull: blow(1), announce: blow(1), fight: blow(1),
  counter: big(), perfectGuard: big(), guardBreak: big(), splat: big(2), overheat: big(), ultOpen: big(), shoutOk: big(),
  ultRise: big(), ultBoom: big(), ko: big(),
  sidestep: small(2, 0.05), roll: small(2, 0.05), grab: small(2, 0.04), hold: blow(2), throwHit: big(2), throwBreak: big(),
  seed: small(2, 0.04), sprout: blow(2), root: blow(1), airJump: small(2, 0.05), kite: blow(1), kiteBack: small(1, 0.03),
  hover: small(1, 0.04), rush: blow(1), lens: small(1, 0), beam: big(), beamClash: big(), double: blow(1), swap: blow(1), doubleHit: blow(1),
  tip: blow(2), wave: blow(1), onBeat: blow(1), pipe: small(1, 0), chord: blow(1), fullChord: big(), fullPace: blow(1),
  train: blow(1),
};

export const SFX_IDS = Object.keys(SFX) as SfxId[];
export const sfxFile = (id: SfxId, take: number): string => `/sounds/${id}-${take + 1}.flac`;
