/** The story as data: who stands where, who speaks, and whom one fights. The engine plays it. */
import type { PlaceId } from '../core/contracts';
import type { Difficulty, FighterId } from '../core/types';

/** `null` is told, not said. `fog` speaks with the voices of everyone it has taken. */
export type Speaker = FighterId | 'ida' | 'fog' | 'echo' | null;

/** Where the camera is from this line on: both of them, one of them close, the place, or low behind the one who listens. */
export type StoryShot = 'both' | 'left' | 'right' | 'place' | 'behind';

/** How somebody stands from this line on. `gone`: the fog has them. */
export type Stance = 'stand' | 'kneel' | 'lie' | 'turned' | 'gone';

export interface StoryLine {
  readonly who: Speaker;
  readonly text: string;
  /** Said instead once this memory of the chapter's fighter has been burned (0 to 3). */
  readonly burned?: readonly [memory: number, text: string];
  readonly shot?: StoryShot;
  readonly left?: Stance;
  readonly right?: Stance;
  /** How near the fog is from this line on: 0 far out at sea, 1 all around. */
  readonly fog?: number;
}

export interface StoryScene {
  /** The chapter's fighter stands left. `grey`: the other has no face and no colour. */
  readonly right: FighterId | null;
  readonly grey?: boolean;
  readonly lines: readonly StoryLine[];
}

export interface StoryFight {
  readonly foe: FighterId;
  /** Grey, without a face and without a name. */
  readonly grey: boolean;
  /** What the screen before the fight calls the foe. */
  readonly called: string;
  readonly level: Difficulty;
}

export interface Chapter {
  readonly title: string;
  readonly fighter: FighterId;
  readonly place: PlaceId;
  readonly rain?: true;
  /** How many people say there have always been. */
  readonly voices: number;
  /** What the fighter loves, most precious last. Every ultimate burns the next. */
  readonly memories: readonly [string, string, string, string];
  /** One before each fight, and one after the last. */
  readonly scenes: readonly [StoryScene, StoryScene, StoryScene, StoryScene];
  readonly fights: readonly [StoryFight, StoryFight, StoryFight];
}

export interface Ending {
  readonly id: 'okaeri' | 'sayonara' | 'silence';
  readonly title: string;
  readonly lines: readonly StoryLine[];
}
