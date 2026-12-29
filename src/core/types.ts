/** Shared fight contracts for Voicebreakers. Types only: no logic lives here. Ticks are 1/60 s, distances are metres. */

export type FighterId = 'tamsin' | 'juno' | 'ibo' | 'quill' | 'marlo' | 'nell' | 'sable' | 'odalys' | 'tavi';
export type PlayerIndex = 0 | 1;
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Controller = 'human' | 'cpu';
/** Whom the practice room sets against the player: one that does a single thing, or the computer. */
export type Dummy = 'still' | 'guard' | 'guardAfter' | 'jump' | Difficulty;

/** One tick of input. Buttons mean "is held"; the sim detects presses. moveX/moveZ are world axes, length <= 1. */
export interface InputFrame {
  moveX: number;
  moveZ: number;
  jump: boolean;
  /** The light attack. */
  attack: boolean;
  heavy: boolean;
  special: boolean;
  dash: boolean;
  guard: boolean;
  /** Gets out of a combo: vanishes and stands behind the attacker. */
  slip: boolean;
  ult: boolean;
  /** Changes places with the partner, in a team fight. */
  tag: boolean;
}

/**
 * `light4` launches. `smash` ends light, light, heavy and `hammer` ends light, light, light, heavy. `slam` is the heavy attack in
 * the air. `blast` is only for a fighter who has heat, in Overheat.
 */
export type MoveSlot =
  | 'light1' | 'light2' | 'light3' | 'light4'
  | 'heavy1' | 'heavy2' | 'heavy3' | 'smash' | 'hammer' | 'blast'
  | 'air1' | 'air2' | 'air3' | 'air4' | 'slam'
  | 'dash' | 'dashHeavy' | 'special' | 'ultOpener';
export type HitStrength = 'light' | 'heavy' | 'launch';

export type AttackButton = 'light' | 'heavy';
/** Where each button leads. */
export interface Route { light?: MoveSlot; heavy?: MoveSlot }
/** From standing, dashing or jumping, where a string begins, or from a move that can be carried on. */
export type Routes = Partial<Record<'stand' | 'dashing' | 'jumping' | MoveSlot, Route>>;

export type ComboStep = 'light' | 'heavy' | 'special' | 'dash' | 'jump';
/** A combo the move list teaches and the computer plays. Each step is pressed as soon as it can count. */
export interface ComboRecipe {
  name: string;
  steps: readonly ComboStep[];
  /** Only with the wall close behind the opponent. */
  wall?: true;
  /** Only in Overheat. */
  hot?: true;
}

export interface MoveDef {
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  guardstun: number;
  /** Metres from the attacker's centre. */
  reach: number;
  /** Half-angle in radians around facing. Math.PI hits all round. */
  halfArc: number;
  /** Metres the attacker closes toward the target during startup, never past touching distance. */
  lunge: number;
  knockback: number;
  /** Upward launch speed in m/s. Negative slams an airborne target down. */
  lift: number;
  strength: HitStrength;
  meterGain: number;
  /** First tick at which the next combo step may start. */
  cancelFrom: number;
  /** Once it has launched someone, an attack button or jump goes up after them. */
  chase?: true;
  /** The victim bounces off the floor once instead of staying down. */
  bounce?: true;
  /** Thrown into the wall hard enough, the victim sticks to it. */
  splat?: true;
  /** While it can hit, blows from someone in the air miss the one who makes it. */
  antiAir?: true;
}

/** Heat; seeds in the opponent; kites at hand; oil; time left of the double; the wave at hand; pipes lit; pace. */
export type GaugeKind = 'heat' | 'seeds' | 'kites' | 'oil' | 'double' | 'wave' | 'pipes' | 'pace';
/** Health back; pushed off with heat; a seed; both kites back; dazzled; behind them; a quick wave; two pipes; full pace. */
export type ParryKind = 'rewind' | 'vent' | 'seed' | 'recall' | 'dazzle' | 'swap' | 'flood' | 'pipes' | 'pace';

export interface FighterDef {
  id: FighterId;
  name: string;
  title: string;
  maxHp: number;
  runSpeed: number;
  routes: Routes;
  /** Replaces single routes while in Overheat. */
  hotRoutes?: Routes;
  combos: readonly ComboRecipe[];
  moves: Partial<Record<MoveSlot, MoveDef>>;
  /** The gauge only this kind of fighter has. All but heat are kept in `FighterState.own`. */
  gauge: GaugeKind | null;
  /** What a perfect guard gives on top of the stagger. */
  parry: ParryKind;
  /** Slips this fighter can hold, `SLIP_MAX` when absent. */
  slips?: number;
  /** What this fighter's throw does better than everybody's. */
  grab?: { reach: number; damage: number };
  /** The special throws the weapon instead of striking with it. */
  throwsWeapon: boolean;
  /** What the blows sound like. */
  strikes: 'blade' | 'fist';
  ultRomaji: string;
  ultKanji: string;
  ultMeaning: string;
}

export type FighterAction =
  | 'intro' | 'idle' | 'run' | 'dash' | 'jump' | 'fall' | 'land'
  | 'attack' | 'guard' | 'guardHit' | 'stagger' | 'perfectGuard'
  /** `grab` reaches for a throw. Once it has someone, one is `throwing` and the other `held`. */
  | 'sidestep' | 'roll' | 'grab' | 'throwing' | 'held'
  /** Slowed in the air under kites; carried by the lamp. A dash in the air is a `dash` with `y` above 0. */
  | 'glide' | 'hover'
  | 'hit' | 'launched' | 'splat' | 'down' | 'getup' | 'slip'
  | 'ultPose' | 'ultCast' | 'ultVictim' | 'win' | 'lose';

export interface FighterState {
  id: FighterId;
  controller: Controller;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Yaw in radians. 0 looks along +Z, positive turns toward +X. */
  facing: number;
  hp: number;
  maxHp: number;
  /** 0..100. The ultimate needs 100. */
  meter: number;
  /** 0..100. At 0 the guard breaks. */
  guardStamina: number;
  /** 0..100, for a fighter whose gauge is heat. */
  heat: number;
  /** Ticks of Overheat left. */
  overheat: number;
  /** Ticks this fighter still lies on the floor after losing a round in a fight that goes on, 0 for everyone else. */
  fallen: number;
  /** Who waits off the court on this side, null in a fight of one against one. */
  partner: FighterId | null;
  /** Ticks until this side may change places again, 0: it may. */
  tagWait: number;
  /** Slips ready. The fraction is the next one filling up. */
  slips: number;
  action: FighterAction;
  /** Ticks since `action` began. */
  actionTick: number;
  /** Set while action is 'attack'. */
  move: MoveSlot | null;
  /** Hits landed in the current unbroken combo. */
  comboHits: number;
  specialCooldown: number;
  dashCooldown: number;
  invulnerable: number;
  /** Which way the last sidestep or roll goes. Sidestep: 1 is to the fighter's own left (+X when looking along +Z). Roll: 1 is toward the opponent. */
  stepSide: 1 | -1;
  /** This fighter's own gauge, in its own unit: 0..100, or things counted. 0 for one who has none or has heat. */
  own: number;
  /** Seeds planted in this fighter, 0 to 3, and ticks for which roots hold the feet. */
  seeds: number;
  rooted: number;
  /** Where this fighter's cardboard double stands, and for how many ticks more. 0: there is none. */
  doubleX: number; doubleZ: number;
  doubleFacing: number;
  doubleTicks: number;
}

/** `beam` stays where it is and reaches `reach` metres along its direction; the others fly. */
export type ShotKind = 'pendulum' | 'root' | 'kite' | 'beam' | 'wave';

export interface ProjectileState {
  id: number;
  kind: ShotKind;
  owner: PlayerIndex;
  x: number; y: number; z: number;
  /** Which way it goes, one long all told; `dirY` is 0 for all that keep their height. */
  dirX: number; dirY: number; dirZ: number;
  /** Metres it has gone, or how far a beam reaches now. */
  reach: number;
  tick: number;
  returning: boolean;
}

export type MatchPhase = 'intro' | 'fight' | 'ultWindow' | 'ultOpener' | 'ultCinematic' | 'ko' | 'roundEnd' | 'matchEnd';
export type UltTier = 'full' | 'weak';

export interface UltState {
  owner: PlayerIndex;
  tier: UltTier;
  signOk: boolean;
  shoutOk: boolean;
  /** 0..1, how loud the shout was. */
  shoutPower: number;
  /** Ticks the ult button has been held in the window. */
  holdTicks: number;
  /** Cinematic length in ticks once it starts. */
  duration: number;
}

/** What the recognisers report for the window's owner on this tick. */
export interface UltSignal {
  sign: boolean;
  shout: boolean;
  shoutPower: number;
}

export interface MatchConfig {
  fighters: readonly [FighterId, FighterId];
  /** Who waits off the court for each side. Absent: a fight of one against one. All four are different. */
  partners?: readonly [FighterId, FighterId];
  controllers: readonly [Controller, Controller];
  roundsToWin: number;
  /** 0: no clock. */
  roundSeconds: number;
  /** Health bars each fighter has, `HEALTH_BARS` when absent. Each is worth the fighter's own `maxHp` in the rules. */
  healthBars?: number;
  seed: number;
  /** How hard each player's normal hits land, 1 when absent. Does not touch chip damage, guard stamina or ultimates. */
  power?: readonly [number, number];
  /**
   * The practice room's fight without an end: no clock, no rounds, nobody below 1 health, health and slips that come back.
   * `meter`: the first player's meter is kept full. `health`: the first player loses none. Both may change between two steps.
   */
  endless?: { meter: boolean; health: boolean };
}

export interface MatchState {
  config: MatchConfig;
  tick: number;
  phase: MatchPhase;
  phaseTick: number;
  round: number;
  wins: [number, number];
  /** Ticks left in the round. */
  timer: number;
  fighters: [FighterState, FighterState];
  projectiles: ProjectileState[];
  ult: UltState | null;
  /** Ticks both fighters stay frozen after a hit lands. */
  hitStop: number;
  winner: PlayerIndex | null;
  rng: number;
}

export type GameEvent =
  | { type: 'roundStart'; round: number }
  | { type: 'fightStart' }
  | { type: 'swing'; who: PlayerIndex; move: MoveSlot }
  | { type: 'hit'; by: PlayerIndex; on: PlayerIndex; move: MoveSlot; strength: HitStrength; damage: number;
      /** The one who was hit was in the middle of an attack that had not come out or was still dangerous. */
      counter: boolean;
      /** What made this blow better than most: the tip of the weapon, the beat of the fight, or that it came from behind. */
      accent?: 'tip' | 'beat' | 'behind';
      x: number; y: number; z: number }
  | { type: 'guarded'; by: PlayerIndex; on: PlayerIndex; move: MoveSlot; damage: number; x: number; y: number; z: number }
  | { type: 'perfectGuard'; who: PlayerIndex; against: PlayerIndex; healed: number; x: number; y: number; z: number }
  | { type: 'guardBreak'; who: PlayerIndex }
  | { type: 'dash'; who: PlayerIndex }
  | { type: 'jump'; who: PlayerIndex }
  | { type: 'land'; who: PlayerIndex; hard: boolean }
  /** Goes up after a launched opponent. */
  | { type: 'chase'; who: PlayerIndex }
  | { type: 'bounce'; who: PlayerIndex }
  /** Stuck to the wall. The place is where the back meets it. */
  | { type: 'splat'; who: PlayerIndex; x: number; y: number; z: number }
  /** Got out of a combo. The place is where the fighter was. */
  | { type: 'slip'; who: PlayerIndex; x: number; y: number; z: number }
  | { type: 'sidestep'; who: PlayerIndex; side: 1 | -1 }
  | { type: 'roll'; who: PlayerIndex; side: 1 | -1 }
  /** Reaches for a throw, whether or not it gets anyone. */
  | { type: 'grab'; who: PlayerIndex }
  /** Got hold of someone. The place is between the two. */
  | { type: 'grabbed'; by: PlayerIndex; on: PlayerIndex; x: number; y: number; z: number }
  | { type: 'thrown'; by: PlayerIndex; on: PlayerIndex; damage: number; x: number; y: number; z: number }
  /** The one held got out, or both reached at once. */
  | { type: 'throwBreak'; x: number; y: number; z: number }
  /** Something was sent out. */
  | { type: 'shot'; who: PlayerIndex; kind: ShotKind }
  /** Two beams, or a beam and something thrown, have met. `winner` once one of two beams has pushed the other back. */
  | { type: 'shotClash'; winner: PlayerIndex | null; x: number; y: number; z: number }
  /** A jump or a dash with nothing underfoot. */
  | { type: 'airJump'; who: PlayerIndex }
  | { type: 'seedPlanted'; on: PlayerIndex; count: number }
  | { type: 'seedSprout'; on: PlayerIndex; count: number; damage: number; x: number; y: number; z: number }
  /** A double was set up where the fighter stood. */
  | { type: 'double'; who: PlayerIndex; x: number; y: number; z: number }
  /** Changed places with the double. The place is where the fighter was. */
  | { type: 'swap'; who: PlayerIndex; x: number; y: number; z: number }
  /** The double is gone: struck by the opponent, or its time was up. */
  | { type: 'doubleGone'; who: PlayerIndex; struck: boolean; x: number; y: number; z: number }
  /** A pipe was lit or all were spent; pace or anything else like it reached its best or was lost. */
  | { type: 'ownFull'; who: PlayerIndex }
  | { type: 'ownSpent'; who: PlayerIndex }
  | { type: 'overheatStart'; who: PlayerIndex }
  | { type: 'overheatEnd'; who: PlayerIndex }
  | { type: 'meterFull'; who: PlayerIndex }
  | { type: 'ultWindowOpen'; who: PlayerIndex }
  | { type: 'ultSign'; who: PlayerIndex }
  | { type: 'ultShout'; who: PlayerIndex; power: number }
  | { type: 'ultFizzle'; who: PlayerIndex; reason: 'timeout' | 'cancel' | 'whiff' | 'guarded' }
  | { type: 'ultCinematic'; who: PlayerIndex; tier: UltTier; duration: number }
  | { type: 'ultDamage'; by: PlayerIndex; on: PlayerIndex; damage: number }
  /** A round is lost and the fight goes on: by `who`, null for both at once. `round` is the one that begins now. */
  | { type: 'roundLost'; who: PlayerIndex | null; round: number; onTime: boolean }
  /** `from` leaves the court at that place, `to` drops in there. */
  | { type: 'tag'; who: PlayerIndex; from: FighterId; to: FighterId; x: number; z: number }
  | { type: 'ko'; winner: PlayerIndex }
  | { type: 'timeUp'; winner: PlayerIndex | null }
  | { type: 'roundEnd'; winner: PlayerIndex }
  | { type: 'matchEnd'; winner: PlayerIndex };
