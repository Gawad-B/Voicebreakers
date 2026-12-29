/** What the game needs about one fighter beside the rules and the model. */
import type { Object3D } from 'three';
import type { FighterModel, FxKind, SfxId } from '../../core/contracts';
import type { MatchState, PlayerIndex } from '../../core/types';
import type { Scenery, Timeline } from '../director/types';

/** Things in the picture that only this fighter has. */
export interface Props {
  objects: readonly Object3D[];
  /** Once a drawn frame in a fight. `i` is the side this fighter is on. */
  update(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number, dt: number): void;
  /** For what is part of the body and moves in an ultimate too: once a drawn frame of it, `t` 0..1 through `pose`. */
  cinematic?(pose: string, t: number, dt: number): void;
  /** Hides them all. */
  reset(): void;
  dispose(): void;
}

/** The events of a fighter's own rule, and the accents, actions and the slip that are told the same way. */
export type OwnEvent =
  | 'shot' | 'shotClash' | 'airJump' | 'seedPlanted' | 'seedSprout' | 'double' | 'swap' | 'doubleGone' | 'doubleStruck'
  | 'ownFull' | 'ownSpent' | 'tip' | 'beat' | 'behind' | 'hover' | 'glide' | 'slip';

/** What one of them looks and sounds like. */
export interface Cue {
  sfx?: SfxId;
  rate?: number;
  /** Each is thrown at the event's place, or at the fighter's middle when it has none. */
  fx?: readonly { kind: FxKind; scale?: number; color?: number }[];
  shake?: number;
}

export interface FighterStage {
  /** Of the trail, the rings and the flash of a slip. */
  colour: number;
  /** For the camera, metres. */
  eye: number;
  /** While the model is built. */
  loading: string;
  ult: Timeline;
  weakUlt: Timeline;
  /** The special's own sound, null for one that sounds like any other swing. */
  specialSfx: SfxId | null;
  /** False for one whose special is no swing: no trail is drawn after it. */
  specialTrail?: false;
  perfect: { fx: FxKind; sfx: SfxId; color?: number };
  /** The great blow all round, for those whose is not of steam. */
  blast?: { fx: FxKind; sfx: SfxId; color?: number };
  /** `fx` comes on top of what the floor throws up. */
  dash: { fx: FxKind | null; sfx: SfxId };
  props?: (model: FighterModel) => Props;
  /** An event without a cue is silent. */
  cues?: Partial<Record<OwnEvent, Cue>>;
  /** What stands in the picture during the full ultimate only. */
  scenery?: () => Scenery;
}
