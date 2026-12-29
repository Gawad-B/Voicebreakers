/** Plays a taught combo with what a player has: buttons and the stick. */
import type { ComboRecipe, ComboStep, FighterDef, InputFrame, MatchState, MoveSlot, PlayerIndex, Routes } from '../core/types';
import { frames, isAloft, isFree, moveDef } from './actions';
import { CHASE_AIR_FROM, CHASE_TICKS, DASH_TICKS, FIGHTER_RADIUS, HIT_HEIGHT } from './constants';
import { FIGHTERS } from './fighters';
import { distance } from './physics';
import { routeOf } from './routes';
import { other, type SimFighter, type SimMatch } from './state';
import { TRAITS } from './traits';

/** Ticks without a step taken after which the combo cannot be going on. */
const PATIENCE = 120;

export interface RecipeRun {
  recipe: ComboRecipe;
  step: number;
  /** Where the next button leads from. */
  from: keyof Routes;
  /** A button went down last tick, so it must come up before it can be pressed again. */
  down: boolean;
  landed: boolean;
  waited: number;
  /** Off the floor when this tick's buttons were chosen. */
  aloft: boolean;
}

/** Where the blows go: the foe, or whatever is taken for them. */
export interface Target { x: number; y: number; z: number; vy: number }

/** The move the step starts, or null when it starts none: a dash, or going up after the opponent. */
function moveOf(def: FighterDef, from: keyof Routes, step: ComboStep, hot: boolean): MoveSlot | null {
  if (step === 'special') return 'special';
  if (step !== 'light' && step !== 'heavy') return null;
  const next = routeOf(def, from, step, hot);
  if (next !== null) return next;
  // With no route on, the button goes up after the opponent if the move can, and otherwise begins a new string.
  if (from !== 'stand' && from !== 'dashing' && from !== 'jumping' && def.moves[from]!.chase) return null;
  return routeOf(def, 'stand', step, hot);
}

function fromAfter(move: MoveSlot | null, step: ComboStep, aloft: boolean): keyof Routes {
  return move ?? (step === 'dash' && !aloft ? 'dashing' : 'jumping');
}

const inAir = (from: keyof Routes): boolean =>
  from === 'jumping' || from === 'air1' || from === 'air2' || from === 'air3' || from === 'air4';

/** The moves of a recipe that hit, in order: its buttons followed through the fighter's routes. */
export function recipeMoves(def: FighterDef, recipe: ComboRecipe): MoveSlot[] {
  const moves: MoveSlot[] = [];
  let from: keyof Routes = 'stand';
  for (const step of recipe.steps) {
    const move = moveOf(def, from, step, recipe.hot === true);
    if (move !== null) moves.push(move);
    from = fromAfter(move, step, inAir(from) && TRAITS[def.id].air?.dash === true);
  }
  return moves;
}

export function newRecipeRun(recipe: ComboRecipe): RecipeRun {
  return { recipe, step: 0, from: 'stand', down: false, landed: false, waited: 0, aloft: false };
}

/** Starts over with another recipe. Allocates nothing. */
export function startRecipe(run: RecipeRun, recipe: ComboRecipe): void {
  run.recipe = recipe;
  run.step = run.waited = 0;
  run.from = 'stand';
  run.down = run.landed = run.aloft = false;
}

/** Whether the sim has just acted on the step. */
function taken(me: SimFighter, run: RecipeRun, step: ComboStep, move: MoveSlot | null): boolean {
  if (move !== null) return me.action === 'attack' && me.asked === move && me.actionTick === 0;
  if (step === 'dash') return me.action === 'dash' && me.actionTick === 0;
  if (me.action !== 'jump') return false;
  // Up after the foe, or a second jump out of the air.
  return me.chaseLeft === CHASE_TICKS - 1 || (run.aloft && canInAir(me, step) && me.chaseLeft === 0 && me.actionTick === 0);
}

/** Whether this fighter's own rule has the step for when there is nothing underfoot. */
function canInAir(me: SimFighter, step: ComboStep): boolean {
  const air = TRAITS[me.id].air;
  return step === 'jump' ? air?.jump === true : step === 'dash' && air?.dash === true;
}

/** Whether a press made now is acted on as this step, and at a moment when the move can reach. */
function ready(me: SimFighter, at: Target, run: RecipeRun, step: ComboStep, move: MoveSlot | null): boolean {
  if (me.action === 'attack') {
    const def = moveDef(me, me.move!);
    if (me.actionTick + 1 < frames(me, def.cancelFrom)) return false;
    if (move !== null) return true;
    // Going on in the air needs the blow to have landed, as going up does; on the ground a move runs out before a new string.
    if (me.y > 0 && !def.chase && canInAir(me, step)) return me.hitLanded && (step === 'jump' || me.dashCooldown === 0);
    return step === 'dash' || (def.chase === true && me.hitLanded);
  }
  if (me.action === 'dash') {
    if (move === null) return false;
    const def = moveDef(me, move);
    // Held back on the way in until the lunge gets there, but not past the end of the dash.
    return me.actionTick >= DASH_TICKS - 1 || distance(me, at) <= def.reach + def.lunge + FIGHTER_RADIUS;
  }
  if (isAloft(me)) {
    if (move === null) return canInAir(me, step) && (step === 'jump' || me.dashCooldown === 0);
    return run.from === 'jumping' && !me.airUsed && me.chaseLeft <= CHASE_TICKS - CHASE_AIR_FROM;
  }
  if (me.action !== 'idle' && me.action !== 'run' && me.action !== 'land' && me.action !== 'guard') return false;
  if (step === 'dash') return me.dashCooldown === 0;
  if (run.step === 0 || step === 'special') return true;
  if (move === null) return false;
  const def = moveDef(me, move);
  // A new string waits until the foe will be in reach and low enough when it strikes.
  const t = frames(me, def.startup) / 60;
  const height = at.y + at.vy * t - 12 * t * t;
  return height <= HIT_HEIGHT && distance(me, at) <= def.reach + def.lunge + FIGHTER_RADIUS;
}

/**
 * Fills `out` with this tick's buttons and stick, each step pressed as soon as it can count. 'dropped': the foe got free. `at` is
 * whom the blows are for, if that is not the foe.
 */
export function stepRecipe(
  run: RecipeRun, s: MatchState, who: PlayerIndex, out: InputFrame, at: Target = (s as SimMatch).fighters[other(who)],
): 'going' | 'done' | 'dropped' {
  const m = s as SimMatch;
  const me = m.fighters[who];
  out.moveX = out.moveZ = 0;
  out.jump = out.attack = out.heavy = out.special = out.dash = out.guard = out.slip = out.ult = false;
  const def = FIGHTERS[me.id];
  const hot = me.overheat > 0;
  const { steps } = run.recipe;

  if (run.step < steps.length) {
    const step = steps[run.step]!;
    const move = moveOf(def, run.from, step, hot);
    if (taken(me, run, step, move)) {
      // From the move that came of it, whatever was asked for.
      run.from = fromAfter(move && me.move, step, me.y > 0);
      run.step++;
      run.waited = 0;
    }
  }
  run.aloft = me.y > 0;
  if (me.comboHits > 0) run.landed = true;
  if (run.step === steps.length && me.hitLanded) return 'done';
  if ((run.landed && me.comboHits === 0) || (!isFree(me) && me.action !== 'attack')) return 'dropped';
  if (m.hitStop === 0 && ++run.waited > PATIENCE) return 'dropped';
  if (run.step === steps.length) return 'going';

  const step = steps[run.step]!;
  const move = moveOf(def, run.from, step, hot);
  const dist = distance(me, at) || 1;
  const walking = run.step > 0 && me.y === 0 && me.action !== 'attack';
  if (walking || step === 'dash') {
    out.moveX = (at.x - me.x) / dist;
    out.moveZ = (at.z - me.z) / dist;
  }
  // While a blow freezes both nothing can be taken up, so a press would only be made twice.
  const press = !run.down && m.hitStop === 0 && ready(me, at, run, step, move);
  run.down = press;
  if (!press) return 'going';
  if (step === 'light') out.attack = true;
  else if (step === 'heavy') out.heavy = true;
  else if (step === 'jump') out.jump = true;
  else if (step === 'dash') out.dash = true;
  else out.special = true;
  return 'going';
}
