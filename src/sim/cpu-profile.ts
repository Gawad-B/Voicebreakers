import type { Difficulty, FighterId } from '../core/types';
import { byFighter } from './fighters';

export interface CpuProfile {
  /** Ticks into an enemy string before it is noticed. */
  react: number;
  /** Chance to guard out an enemy string. */
  guard: number;
  /** Chances, out of stun within reach, to guard or dash out; otherwise it strikes back. */
  wakeGuard: number;
  wakeDash: number;
  /** The guard chance instead, against a foe who never stops attacking. */
  turtle: number;
  /** Chance to guard after all when it meant to get up striking and the foe is already swinging. */
  rise: number;
  /** Chance each tick near the foe to guard ahead of time. */
  caution: number;
  /** Chance to swing even though the foe's quicker jab would land first. */
  trade: number;
  /** Chances against the ultimate opener; otherwise it is taken. */
  openerDodge: number;
  openerGuard: number;
  /** Chance to answer a recovery it can reach with a string. */
  punish: number;
  /** Chance of the special: thrown or charged from range. */
  special: number;
  /** Chance that a string is a taught combo and not a plain light one. */
  comboShare: number;
  /** How many of the fighter's list it knows, from the top. */
  combos: number;
  /** How strongly it leans to the combo that does most: 0 picks evenly. */
  prefer: number;
  /** Presses in its longest plain light string. */
  maxString: number;
  /** Chance at each further step of a string to stop pressing. */
  drop: number;
  /** Ticks a further step is pressed late, from and to. */
  lateMin: number;
  lateMax: number;
  /** Blows it throws at a raised guard before it gives up, from and to. */
  blockMin: number;
  blockMax: number;
  /** Chance to swing all the same at someone who cannot be touched. */
  blind: number;
  /** Its first blow at someone who can be touched again comes up to so many ticks after it has seen that. */
  scatter: number;
  /** Chance that a combo on it makes it want to slip. */
  slip: number;
  /** The last hit of the combo at which it may first want to. */
  slipBy: number;
  /** Keeps the slip until the combo is worth it: launched, on the wall or at its fourth hit. */
  slipWorth: boolean;
  /** Ticks from the blow it answers to the press, from and to. */
  slipMin: number;
  slipMax: number;
  /** Chances, after its own slip, to strike or to dash away; otherwise it guards. */
  riposte: number;
  riposteDash: number;
  /** Chances, when the foe has blocked, to guard or to dash away; otherwise it fights on. */
  recoverGuard: number;
  recoverDash: number;
  /** The same when the foe has slipped behind it. */
  lostGuard: number;
  lostDash: number;
  /** Chance to answer a jump at it, with a guard and a blow as the foe lands; otherwise it takes no notice of it. */
  meet: number;
  /** Ticks it waits after a string before it starts another, from and to. */
  restMin: number;
  restMax: number;
  /** Ticks without a blow after which it goes for someone who does not attack either, whatever it had in mind. */
  patience: number;
  /** Share of full stick. */
  pace: number;
  /** Factor on the damage of its normal hits. */
  power: number;
  /** Chance to throw someone who has guarded or stood near for a while, and after its own string was blocked. */
  grab: number;
  grabBlocked: number;
  /** Chance to break out of a throw. */
  breakOut: number;
  /** Chance to sidestep a single straight blow it has seen. */
  sidestep: number;
  /** Chance to roll through a long move, or off the wall when cornered. */
  roll: number;
  /** Chance of a short hop into an air blow, over a slow move or at someone guarding. */
  hop: number;
  /** Chance to jump or dash away from a throw it expects. */
  flee: number;
  /** Chance to take the foe's double for the foe. */
  fooled: number;
  /**
   * With a partner: chances to change places each tick it stands free with reason to, once for each blow that has hit, and once
   * for one the partner could make more of. 0: never that way.
   */
  tag: number;
  tagHit: number;
  tagCarry: number;
}

const PROFILES: Record<Difficulty, CpuProfile> = {
  easy: {
    react: 20, guard: 0.5, wakeGuard: 0.35, wakeDash: 0.1, turtle: 0.7, caution: 0.003, openerDodge: 0.1, openerGuard: 0.1,
    punish: 0.1, special: 0.15, comboShare: 0.125, combos: 1, prefer: 0, maxString: 2, drop: 0.35, lateMin: 2, lateMax: 10,
    blockMin: 2, blockMax: 3, blind: 1, slip: 0.03, slipBy: 3, slipWorth: false, slipMin: 16, slipMax: 20, riposte: 0.3,
    riposteDash: 0.2, recoverGuard: 0.2, recoverDash: 0.1, lostGuard: 0.2, lostDash: 0.1, meet: 0, restMin: 55,
    restMax: 105, scatter: 30, patience: 120, pace: 0.65, rise: 0, trade: 1, power: 0.8,
    grab: 0.05, grabBlocked: 0, breakOut: 0.1, sidestep: 0, roll: 0, hop: 0, flee: 0, fooled: 0.7,
    tag: 0.003, tagHit: 0, tagCarry: 0,
  },
  normal: {
    react: 12, guard: 0.55, wakeGuard: 0.05, wakeDash: 0.1, turtle: 0.65, caution: 0.006, openerDodge: 0.4, openerGuard: 0.25,
    punish: 0.6, special: 0.2, comboShare: 0.45, combos: 3, prefer: 0, maxString: 3, drop: 0.02, lateMin: 0, lateMax: 8,
    blockMin: 1, blockMax: 3, blind: 0.1, slip: 0.2, slipBy: 1, slipWorth: true, slipMin: 11, slipMax: 16, riposte: 0.8,
    riposteDash: 0.1, recoverGuard: 0.4, recoverDash: 0.2, lostGuard: 0.6, lostDash: 0.3, meet: 0.55, restMin: 8,
    restMax: 35, scatter: 18, patience: 60, pace: 0.9, rise: 0.7, trade: 0.1, power: 1.15,
    grab: 0.35, grabBlocked: 0.15, breakOut: 0.35, sidestep: 0.15, roll: 0.1, hop: 0.1, flee: 0.1, fooled: 0.4,
    tag: 0.02, tagHit: 0.06, tagCarry: 0,
  },
  hard: {
    react: 11, guard: 0.45, wakeGuard: 0.05, wakeDash: 0.1, turtle: 0.6, caution: 0.002, openerDodge: 0.4, openerGuard: 0.3,
    punish: 0.9, special: 0.35, comboShare: 0.95, combos: 6, prefer: 3, maxString: 4, drop: 0.02, lateMin: 0, lateMax: 3,
    blockMin: 1, blockMax: 2, blind: 0, slip: 0.38, slipBy: 1, slipWorth: true, slipMin: 8, slipMax: 11, riposte: 0.8,
    riposteDash: 0.1, recoverGuard: 0.45, recoverDash: 0.15, lostGuard: 0.6, lostDash: 0.4, meet: 0.9, restMin: 14,
    restMax: 46, scatter: 12, patience: 60, pace: 1, rise: 0.7, trade: 0.1, power: 1.2,
    grab: 0.5, grabBlocked: 0.3, breakOut: 0.6, sidestep: 0.3, roll: 0.3, hop: 0.25, flee: 0.25, fooled: 0.15,
    tag: 0.02, tagHit: 0.06, tagCarry: 0.5,
  },
};

const resolve = (level: Difficulty): Record<FighterId, CpuProfile> => byFighter((entry) => ({ ...PROFILES[level], ...entry.levels[level] }));

/** Merged once, so that reading a profile during a tick allocates nothing. */
const RESOLVED: Record<Difficulty, Record<FighterId, CpuProfile>> = {
  easy: resolve('easy'), normal: resolve('normal'), hard: resolve('hard'),
};

export function profileOf(difficulty: Difficulty, id: FighterId): CpuProfile {
  return RESOLVED[difficulty][id];
}

export function cpuPower(difficulty: Difficulty): number {
  return PROFILES[difficulty].power;
}

export interface CpuStyle {
  /** The distance it likes to work from: it closes in beyond `far` and gives ground inside `close`. */
  far: number;
  close: number;
  /** It starts strings from this distance or closer. */
  poke: number;
  /** Range of the thrown or charging special. */
  specialFrom: number;
  specialTo: number;
  /** Chance each tick to dash in from beyond 4 m. */
  rush: number;
}

export const STYLES: Record<FighterId, CpuStyle> = byFighter((entry) => entry.style);

/** When the throw, the sidestep, the roll and the hop come up, the same on every level. Ticks and metres. */
export const MOVES = {
  /** Someone this near who has done nothing but guard or stand for so long is a chance to throw. */
  grabNear: 2.4,
  grabAfter: 30,
  /** Until the next such chance: after one let pass, and after one taken. */
  grabPassed: 150,
  grabAgain: 420,
  /** How long it walks in for a throw, and from how near it reaches with everybody's arms: a little nearer after a miss. */
  grabWalk: 50,
  grabFrom: 1.15,
  grabCloser: 0.15,
  grabNearest: 0.92,
  /** The tick of being held on which it breaks out, from and to. */
  breakFrom: 4,
  breakTo: 10,
  /** Guarding this long near the foe, it expects a throw. */
  fleeAfter: 30,
  fleeNear: 2.2,
  /** A move lasting this long to the end of its blow is rolled through, one this slow to start is hopped over. */
  longMove: 24,
  slowMove: 14,
  /** It presses the direction when the blow is so many ticks off; nearer than the least it is too late. */
  stepEarly: 6,
  stepLate: 3,
  rollEarly: 10,
  rollLate: 4,
  /** The opener's tick on which it rolls, and for how long the press is still good. */
  openerRollAt: 15,
  openerRollTo: 17,
  /** Cornered: this near the wall with the foe this near on the inner side. */
  wallNear: 2.5,
  wallFoe: 3,
  /** A short hop at someone guarding is weighed from this far, once until they drop the guard or so long has passed. */
  hopNear: 1,
  hopFar: 3,
  hopAgain: 240,
  /** A hop given up after so long; the air blow is pressed from this tick of it. */
  hopLimit: 60,
  hopStrike: 5,
} as const;
