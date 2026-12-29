/**
 * A cinematic as data. Positions are [forward, right, up] metres from the attacker's place,
 * forward pointing at the victim's place 6 m away. Yaw 0 faces forward.
 */
import type { Object3D } from 'three';
import type { ArenaMood, CinematicPose, FxKind, SfxId } from '../../core/contracts';

export type Local = readonly [number, number, number];
/** Besides the authored poses, a victim can show the fight's own falling and lying states. */
export type ScenePose = CinematicPose | 'fall' | 'down';

export interface ShotSpan {
  from: number;
  to: number;
  eye: Local;
  eyeEnd?: Local;
  look: Local;
  lookEnd?: Local;
  fov: number;
  fovEnd?: number;
  roll?: number;
  rollEnd?: number;
  /** Circles the look point; `eye` then only gives the height. Angles in radians from forward. */
  orbit?: { radius: number; from: number; to: number };
}

export interface PoseSpan { from: number; to: number; pose: ScenePose; t0: number; t1: number }

/** `cut` jumps here; otherwise the move from the key before is gradual. */
export interface PlaceKey { at: number; f: number; r: number; u: number; yaw: number; cut?: boolean }

export interface ValueKey { at: number; value: number }

export interface Beat {
  at: number;
  sfx?: SfxId;
  rate?: number;
  fx?: FxKind;
  pos?: Local;
  dir?: Local;
  scale?: number;
  color?: number;
  shake?: number;
}

export interface Timeline {
  duration: number;
  cutIn: boolean;
  mood: ArenaMood;
  blend: readonly ValueKey[];
  glow: readonly ValueKey[];
  shots: readonly ShotSpan[];
  attacker: readonly PoseSpan[];
  victim: readonly PoseSpan[];
  attackerPath: readonly PlaceKey[];
  victimPath: readonly PlaceKey[];
  /** In order of `at`. */
  beats: readonly Beat[];
}

/** What stands in the picture only during a full ultimate. It casts no shadow. */
export interface Scenery {
  /** Stands at the attacker's place, +Z toward the victim 6 m away, +X to the attacker's left. Hidden otherwise. */
  root: Object3D;
  /** Every drawn frame. `tick` as in the timeline. No allocation. */
  update(tick: number, dt: number): void;
  /** As before tick 0. */
  reset(): void;
  dispose(): void;
}
