import type { Bone } from 'three';
import { easeInCubic, easeOutBack, easeOutCubic } from '../core/math';
import type { CinematicPose } from '../core/contracts';
import type { FighterAction, MoveDef, MoveSlot } from '../core/types';
import type { Flinch } from './hitReaction';
import { key, LAYOUT, mixPose } from './poseParams';
import type { Key, PoseSpec } from './poseParams';
import type { ThrowLook } from './throwPoses';

export type ClipAction = 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'dash' | 'death';
/**
 * What the sim calls a jump, a stagger or standing, but looks like something else: the leap after someone launched, a
 * guard broken in the air, and the shove apart after a broken throw.
 */
export type Variant = 'chase' | 'dropped' | 'broken';
export type KeyedState = 'chase' | 'dropped' | 'splat' | 'slip' | 'guard' | 'guardHit' | 'stagger' | 'perfectGuard' | 'intro' | 'win' | 'lose';

/** A ball riding a bone: [bone, x, y, z in the standing rest pose, radius]. */
export type Solid = readonly [number, number, number, number, number];

/** How strongly the authored arms and legs replace the library clip. */
export interface Overlay { armL: number; armR: number; legs: number }

/**
 * Moves parts that hang on the body, such as a bag, once the body stands in its pose. `tick` is that of the action on the swing's
 * own clock; in a cinematic `action` is its pose and `tick` runs 0..1. `seconds` runs on through everything.
 */
export type Gear = (action: FighterAction | CinematicPose, move: MoveSlot | null, tick: number, seconds: number) => void;

/** How a fighter stands once they have stood a moment: a living pose of their own, in place of the stance. */
export interface Idle {
  /** A whole pose, as `makePose` gives it. */
  pose: Float32Array;
  /** Radians the head is tilted, turned and rolled on top of the gaze, which would overwrite them in the pose. */
  head?: readonly [pitch: number, yaw: number, roll: number];
  /** Adds small movement to `p`, which already holds the pose. `seconds` runs on while standing. See `idle.ts`. */
  alive?(seconds: number, p: Float32Array): void;
}

export interface FighterStyle {
  stance: Float32Array;
  /** The stance with open, slack hands: what a body thrown about is posed from. */
  loose: Float32Array;
  idle?: Idle;
  /** Library clip and playback rate for each clip-driven action. */
  clips: Record<ClipAction, readonly [string, number]>;
  /** Writes the adjusted arm and leg targets for a clip-driven action into `p` (already the stance). */
  adjust(action: FighterAction, seconds: number, p: Float32Array): Overlay;
  /** Extra hip height, forward lean and body turn added on top of the clip. */
  carriage(action: FighterAction, seconds: number): readonly [number, number, number];
  moves: Partial<Record<MoveSlot, (def: MoveDef) => Key[]>>;
  /** Some fighters also author actions that otherwise come from a clip. */
  states: Record<KeyedState, Key[]> & Partial<Record<'dash' | 'down' | 'getup' | 'grab' | 'throwing' | 'glide' | 'hover', Key[]>>;
  /** Laid over the low body of a sidestep, for one who carries it another way. */
  step?: PoseSpec;
  /** Where the end of a held weapon points while its owner rolls, from the fighter's own place. */
  rollAim?: readonly [number, number, number];
  /** A roll for longer arms: ticks it is blended in over, and the tick from which it comes up into the stance. */
  roll?: { blend?: number; rise?: number };
  /** How this fighter throws. */
  throwing?: ThrowLook;
  /** Head pitch while watching the opponent; negative lifts the chin. */
  gaze: number;
  flinch: Flinch;
  /** Ticks the floor takes to press this fighter flat when they are driven into it, for longer legs: 5 without it. */
  press?: number;
  /** Parts that stick out from the skeleton and must not sink into the floor. */
  solids: readonly Solid[];
  /**
   * Whether the weapon shows its other shape, asked each frame. In the fight `tick` is that of the action on the swing's own
   * clock; in a cinematic `action` is its pose and `tick` runs 0..1.
   */
  open?(action: FighterAction | CinematicPose, move: MoveSlot | null, tick: number): boolean;
  /** Radians the other shape is turned about its shaft, asked with it. */
  spin?(action: FighterAction | CinematicPose, tick: number): number;
  /** Pitch added to the gaze of one who waits, by the seconds waited: down is positive. */
  glance?(seconds: number): number;
  /** Made once for each body, with all its bones, the parts' own among them. */
  gear?(bones: readonly Bone[]): Gear;
  /** What takes both feet off the floor by its own poses, and is not put back down on it. */
  aloft?: readonly (MoveSlot | 'intro')[];
  cine: Record<CinematicPose, Key[]>;
}

export interface Strike {
  wind: Float32Array;
  /** Reached on the first active tick. */
  strike: Float32Array;
  /** Where the arc has travelled to by the last active tick. */
  through?: Float32Array;
  follow: Float32Array;
  /** Optional point of the path between wind-up and strike. */
  via?: Float32Array;
  /** What the move comes to rest in, when that is not where it began: a whole turn further round. */
  rest?: Float32Array;
}

/** Ticks of the snap from the end of the gather to the contact: at most a quarter of the startup. */
export const snapTicks = (def: MoveDef): number => Math.max(1, Math.floor(def.startup / 4));

/** The tick at which the gather ends and the snap begins. */
export const releaseTick = (def: MoveDef): number => def.startup - snapTicks(def);

const accelerate = (x: number): number => x * x;
const glide = (x: number): number => x * (2 - x);
const linear = (x: number): number => x;

/**
 * Lays a strike over a move's ticks: gather, creep, snap, carry on, follow through, sink and settle. The first key is
 * already half way into the gather: a move begun from standing or from another is blended into from there.
 */
export function strikeKeys(def: MoveDef, ready: Float32Array, s: Strike): Key[] {
  const { startup, active, recovery } = def;
  const release = releaseTick(def);
  const rest = s.rest ?? ready;
  const settle = mixPose(s.follow, rest, 0.55);
  settle[LAYOUT.hip[0] + 1] -= 0.05;
  const keys = [
    key(0, mixPose(ready, s.wind, 0.45)),
    key(release * 0.7, s.wind, easeOutCubic),
    key(release, mixPose(ready, s.wind, 1.07), linear),
  ];
  if (s.via) keys.push(key((release + startup) / 2, s.via, accelerate));
  keys.push(
    key(startup, s.strike, s.via ? linear : easeInCubic),
    key(startup + active, s.through ?? s.strike, glide),
    key(startup + active + recovery * 0.45, s.follow, easeOutCubic),
    key(startup + active + recovery * 0.75, settle),
    key(startup + active + recovery, rest, easeOutBack),
  );
  return keys;
}
