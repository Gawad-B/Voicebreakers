import type { ComboRecipe, Difficulty, FighterId, MoveSlot } from '../core/types';
import { nextRandom } from '../core/math';
import { newRecipeRun, type RecipeRun } from './recipe';
import { NEVER } from './state';

export type Escape = 'guard' | 'dash' | 'strike';
export type OpenerAnswer = 'dodge' | 'guard' | 'take' | 'roll';
export type Evade = 'sidestep' | 'roll';

export interface CpuBrain {
  difficulty: Difficulty;
  rng: number;
  /** Ticks since the current enemy string was first seen, 0 when there is none. */
  threatTicks: number;
  /** Ticks for which that string could have gone on and has not. */
  quiet: number;
  willGuard: boolean;
  /** Ticks left of a guard chosen ahead of time or on getting free. */
  guardTicks: number;
  /** What to do on leaving stun, chosen as the stun begins. */
  escape: Escape | null;
  /** The chance to drop a strike while getting up has been rolled. */
  riseRolled: boolean;
  punishSeen: boolean;
  /** Recent share of the time the foe, close by and able to act, has spent attacking. */
  pressure: number;
  /** Ticks since the foe last attacked. */
  calm: number;
  /** Ticks since the foe left the ground close by, 0 while they stand. */
  airTicks: number;
  /** Recent share of the foe's strings that began in the air. */
  hopping: number;
  foeSwings: boolean;
  /** It means to meet the jump under way or expected. */
  meets: boolean;
  opener: OpenerAnswer | null;
  rest: number;
  /** Ticks without a blow by it while nothing held either of them, and whether that is enough: it goes for the foe now. */
  waited: number;
  bored: boolean;
  strafe: number;
  retreat: number;
  /** Beside someone who lies after a lost round: the ticks it still stands there before it goes round them, -1 while nobody does. */
  lull: number;
  /** Ticks until the ultimate is used, -1 while the meter is not full. */
  ultWait: number;

  /** The string under way, played while `striking`. */
  run: RecipeRun;
  striking: boolean;
  /** The last taught combo picked, so that it is not picked twice running. */
  last: ComboRecipe | null;
  /** Of the step the hands have come to: the ticks its press is still late, and the move it has to cancel. */
  handsStep: number;
  late: number;
  lateMove: MoveSlot | null;
  /** The string has run into a guard, and the blows it gives that before stopping. */
  blocked: boolean;
  blockAfter: number;
  /** Ticks it has stood free in the middle of a string. */
  idle: number;

  /** What it has decided to do once it has reacted and is free: after a slip by either side, or a block. */
  answer: Escape | null;
  answerIn: number;
  /** Hits of the combo on it that it has noticed. */
  hitsSeen: number;
  /** The hit of that combo from which it wants to slip: 0 not at all, -1 not decided. */
  slipHit: number;
  /** The tick on which it presses slip, -1 for none. */
  slipAt: number;
  slipped: boolean;
  foeSlipped: boolean;
  /** Ticks until it sees that the foe has slipped, 0 when there is nothing to see. */
  slipSeenIn: number;
  /** As far as it has seen, the foe is out of reach of any blow, and it swings all the same. For how long that has been out of date. */
  untouchable: boolean;
  blind: boolean;
  unseen: number;

  heldJump: boolean;
  heldAttack: boolean;
  heldHeavy: boolean;
  heldSpecial: boolean;
  heldDash: boolean;
  heldGuard: boolean;
  heldSlip: boolean;
  heldUlt: boolean;
  heldTag: boolean;

  /**
   * In a team fight: who it was last, and whom it takes the foe for, with the ticks another has stood there unnoticed. The ticks
   * before it may change again, whether the blow that has hit is weighed, and what is left of taking a string up after a change.
   */
  selfId: FighterId | null;
  foeId: FighterId | null;
  foeNew: number;
  tagRest: number;
  tagWeighed: boolean;
  carry: number;

  /** For the fighter's own `plan` to keep count in. Nothing else reads them. */
  planA: number;
  planB: number;
  /** It takes the foe's double for the foe; how long the double had left when it last looked, and whether it had struck one by then. */
  decoy: boolean;
  doubleLeft: number;
  metDouble: boolean;

  /** Ticks left before the next chance to throw, ticks the foe has been passive near, and ticks left of walking in. */
  grabWait: number;
  passive: number;
  grabWalk: number;
  /** How near it gets before it reaches when that is nearer than the reach allows, how far off it last reached, and whether that reach is still out. */
  grabFrom: number;
  grabAt: number;
  grabbing: boolean;
  /** Its string was blocked, and the throw after that has not been weighed. */
  wasBlocked: boolean;
  /** The tick of being held on which it breaks out, -1 for none. */
  breakAt: number;
  held: boolean;
  /** Ticks left in which someone it has thrown is left alone. */
  leave: number;
  /** Ticks it has guarded near the foe. */
  guarding: number;
  /** Ticks since a single blow of the foe's began, and what it means to do about it. */
  blowAge: number;
  evade: Evade | null;
  /** It is in a sidestep or a roll. */
  evading: boolean;
  /** Ticks it has been cornered. */
  cornered: number;
  /** Ticks left of a short hop, for how long the foe's guard has been up, and whether the hop at it has been weighed. */
  hop: number;
  guardAge: number;
  hopWait: number;
  /** This tick's buttons are meant as a throw, or as a sidestep or a roll. Anything else that would become one is held back. */
  meansGrab: boolean;
  meansStep: boolean;
  /** When it last pressed guard and light: close together they are a throw. */
  guardPressAt: number;
  lightPressAt: number;
}

export const between = (brain: CpuBrain, from: number, to: number): number => from + Math.floor(nextRandom(brain) * (to - from + 1));

export function createCpu(difficulty: Difficulty, seed: number): CpuBrain {
  return {
    difficulty, rng: seed >>> 0, threatTicks: 0, quiet: 0, willGuard: false, guardTicks: 0, escape: null, punishSeen: false,
    riseRolled: false, pressure: 0, calm: 0, airTicks: 0, hopping: 0, foeSwings: false, meets: false, opener: null, rest: 30, waited: 0, bored: false,
    strafe: 1, retreat: 0, lull: -1, ultWait: -1,
    // Overwritten by the first string it starts.
    run: newRecipeRun({ name: '', steps: [] }), striking: false, last: null, handsStep: 0, late: 0, lateMove: null,
    blocked: false, blockAfter: 0, idle: 0, answer: null, answerIn: 0, hitsSeen: 0, slipHit: -1, slipAt: -1, slipped: false,
    foeSlipped: false, slipSeenIn: 0, untouchable: false, blind: false, unseen: 0, heldJump: false, heldAttack: false, heldHeavy: false,
    heldSpecial: false, heldDash: false, heldGuard: false, heldSlip: false, heldUlt: false, heldTag: false, selfId: null, foeId: null, foeNew: 0, tagRest: 0, tagWeighed: false, carry: 0, planA: 0, planB: 0, decoy: false, doubleLeft: 0, metDouble: false,
    grabWait: 0, passive: 0, grabWalk: 0, grabFrom: Infinity, grabAt: 0, grabbing: false, wasBlocked: false, breakAt: -1, held: false,
    leave: 0, guarding: 0, blowAge: 0, evade: null, evading: false, cornered: 0, hop: 0, guardAge: 0, hopWait: 0, meansGrab: false, meansStep: false,
    guardPressAt: NEVER, lightPressAt: NEVER,
  };
}
