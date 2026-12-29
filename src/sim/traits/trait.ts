/** What a fighter's own rule can have a say in. Every member is optional: a fighter writes only what is its own. */
import type { InputFrame, MatchState, MoveDef, MoveSlot, PlayerIndex, ShotKind } from '../../core/types';
import type { CpuBrain } from '../cpu-brain';
import type { SimFighter, SimMatch, SimProjectile } from '../state';

export interface Weight {
  factor: number;
  /** Extra ticks of hitstun. */
  hold: number;
  accent: 'tip' | 'beat' | 'behind' | null;
}

/** A roll of one's own: how long it takes, the guard stamina it costs, and the tick from which it can end in an attack. */
export interface Roll {
  ticks: number;
  cost: number;
  attackFrom: number;
}

/** How fast a thing sent out goes, in metres a second, and how near its middle has to come. */
export interface Flight {
  speed: number;
  radius: number;
  /** It runs along the floor and passes under whoever is off it: the computer does not send it at them. */
  low?: true;
}

export interface Trait {
  /** What a match starts with. */
  reset?(f: SimFighter): void;
  /** Before the buttons are read as usual, on every tick this fighter could act or is in the air. True: it has dealt with this tick. */
  control?(s: SimMatch, i: PlayerIndex, input: InputFrame, x: number, z: number): boolean;
  /** Whether the special may start now. Without it: when its cooldown is over. */
  ready?(s: SimMatch, i: PlayerIndex): boolean;
  /** Asked once as a move begins. What it answers is the move from then on; the press it came from is used up all the same. */
  instead?(s: SimMatch, i: PlayerIndex, slot: MoveSlot): MoveSlot;
  /** Every tick of this fighter's attack, on the ground and in the air, before the blows of that tick are tested. */
  during?(s: SimMatch, i: PlayerIndex, slot: MoveSlot): void;
  /** What this fighter's `control` can do with nothing underfoot, for the combos that need it. */
  air?: { jump?: true; dash?: true };
  /** The first active tick of a move. True: the blow is not struck in the usual way (thrown, sent out, a jump to another place). */
  release?(s: SimMatch, i: PlayerIndex, slot: MoveSlot): boolean;
  /** Factor on a blow about to land, and why it is better than most. */
  weigh?(s: SimMatch, by: PlayerIndex, slot: MoveSlot, def: MoveDef, out: Weight): void;
  /** After a blow of this fighter's has landed unguarded, or been blocked. */
  landed?(s: SimMatch, by: PlayerIndex, slot: MoveSlot, def: MoveDef): void;
  blocked?(s: SimMatch, by: PlayerIndex, slot: MoveSlot, def: MoveDef): void;
  /** After this fighter's throw has done its damage: a throw is no move, so `landed` does not hear of it. */
  threw?(s: SimMatch, by: PlayerIndex): void;
  /** After this fighter was hit unguarded, or thrown. */
  struck?(s: SimMatch, on: PlayerIndex): void;
  /** After this fighter's perfect guard. Returns the health it gave back. */
  parried?(s: SimMatch, who: PlayerIndex, against: PlayerIndex): number;
  /** The opponent's swing has met this fighter's double first. The swing is spent; what else follows is said here. */
  met?(s: SimMatch, owner: PlayerIndex, by: PlayerIndex, slot: MoveSlot): void;
  /** This fighter has lost a round and the fight goes on. What is everybody's is already put right. */
  fallen?(s: SimMatch, i: PlayerIndex): void;
  /** The opponent has, or has left the court: what this fighter had fixed to them is gone. */
  foeFell?(s: SimMatch, i: PlayerIndex): void;
  /** This fighter is leaving the court to their partner: what they had out, beside shots and a double, goes with them. */
  left?(s: SimMatch, i: PlayerIndex): void;
  /** Once a tick, with the other resources. */
  tick?(s: SimMatch, i: PlayerIndex): void;
  /** The kind of thing this fighter sends out. Each kind is one fighter's, so the kind says who moves it. */
  shot?: ShotKind;
  /** Moves one of this fighter's shots by a tick and lets it hit. False: it is gone. */
  fly?(s: SimMatch, shot: SimProjectile): boolean;
  /** For a move of `f` that sends something out, how that flies: the computer times it and does not count the move as missed. */
  flight?(slot: MoveSlot, f: SimFighter): Flight | null;
  /** A roll that is not everybody's. */
  roll?: Roll;
  /** Speed of run and swing, 1 without it. */
  haste?(f: SimFighter): number;
  /**
   * The computer using what only this fighter has. True: the buttons of this tick are decided. `dist` is to the one it takes for
   * the foe, who may be a double: `targetOf` says where that is.
   */
  plan?(brain: CpuBrain, s: MatchState, self: PlayerIndex, dist: number, out: InputFrame): boolean;
}
