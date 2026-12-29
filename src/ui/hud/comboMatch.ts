/**
 * Names a running combo once its hits are exactly the moves of a listed recipe, and follows one recipe step by step while
 * it is played.
 */
import type { ComboRecipe, FighterDef, FighterState, GameEvent, MoveSlot, PlayerIndex } from '../../core/types';
import { isAloft } from '../../sim/actions';
import { recipeMoves } from '../../sim/recipe';

export interface NamedMoves { name: string; moves: readonly MoveSlot[] }

/**
 * Whether the hits are the recipe's, the last of them its last. A thrown blade may hit once more on its way back,
 * at any point after the throw: nobody pressed anything for that hit, so it counts for nothing.
 */
function matches(moves: readonly MoveSlot[], landed: readonly MoveSlot[], count: number): boolean {
  let next = 0;
  let flying = false;
  for (let i = 0; i < count; i++) {
    if (next < moves.length && landed[i] === moves[next]) {
      flying ||= moves[next] === 'special';
      next++;
    } else if (landed[i] === 'special' && flying && next < moves.length) flying = false;
    else return false;
  }
  return count > 0 && next === moves.length;
}

/** `landed` holds the combo's hits in order; only the first `count` of them belong to it. Makes nothing. */
export function comboName(recipes: readonly NamedMoves[], landed: readonly MoveSlot[], count: number): string | null {
  for (let r = 0; r < recipes.length; r++) {
    if (matches(recipes[r]!.moves, landed, count)) return recipes[r]!.name;
  }
  return null;
}

/** Which hit of its combo the hit at `index` was, from the count after all of these events. A combo's first two may come at once. */
export function placeInCombo(events: readonly GameEvent[], index: number, comboHits: number): number {
  const hit = events[index]!;
  let place = comboHits;
  for (let i = index + 1; i < events.length; i++) {
    const later = events[i]!;
    if (later.type === 'hit' && hit.type === 'hit' && later.by === hit.by) place--;
  }
  return place;
}

/** What shows that a step has been taken: the move that hits, or for a step that hits nothing the dash or the way up. */
export type Mark = MoveSlot | 'dash' | 'jump';

export function comboMarks(def: FighterDef, recipe: ComboRecipe): Mark[] {
  let hits = 0;
  return recipe.steps.map((step, i) => {
    const moves = recipeMoves(def, { ...recipe, steps: recipe.steps.slice(0, i + 1) });
    if (moves.length === hits) return step === 'dash' ? 'dash' : 'jump';
    hits = moves.length;
    return moves[hits - 1]!;
  });
}

export interface Follow {
  marks: readonly Mark[];
  /** How many steps have been taken, from the first on. */
  done: number;
  /** One of them hit, so the combo is running. */
  hit: boolean;
  /** A thrown weapon may still hit once more on its way back. */
  flying: boolean;
  /** The move of the last step that hit: some hit more than once. */
  last: Mark | null;
}

export const newFollow = (marks: readonly Mark[]): Follow => ({ marks, done: 0, hit: false, flying: false, last: null });

export function clearFollow(follow: Follow): void {
  follow.done = 0;
  follow.hit = follow.flying = false;
  follow.last = null;
}

function take(follow: Follow, move: MoveSlot): void {
  if (follow.marks[follow.done] === move) {
    follow.done++;
    follow.hit = true;
    follow.flying ||= move === 'special';
    follow.last = move;
  } else if (move === follow.last) return;
  else if (move === 'special' && follow.flying) follow.flying = false;
  else {
    clearFollow(follow);
    if (follow.marks[0] === move) take(follow, move);
  }
}

/** In the middle of a step, or of what it leads to: once out of a dash or back on the floor no blow comes of it any more. */
const underWay = (f: FighterState): boolean => f.action === 'attack' || f.action === 'dash' || isAloft(f);

/**
 * Takes what happened to `who` on one tick further along the recipe, and back to its first step when the combo is dropped or a
 * step has led to nothing. For every tick, also one without events. `me` is the fighter after it. A recipe that is complete
 * stays so until it is cleared.
 */
export function followCombo(follow: Follow, events: readonly GameEvent[], who: PlayerIndex, me: FighterState): void {
  for (let i = 0; i < events.length && follow.done < follow.marks.length; i++) {
    const e = events[i]!;
    if (e.type === 'hit') {
      if (e.by !== who) continue;
      // The first hit of a new combo: the one before was dropped on the way.
      if (follow.hit && placeInCombo(events, i, me.comboHits) <= 1) clearFollow(follow);
      take(follow, e.move);
    } else if (e.type === 'dash' || e.type === 'jump' || e.type === 'chase' || e.type === 'airJump') {
      // With nothing underfoot a second jump is also how some dash.
      const mark = follow.marks[follow.done];
      const taken = e.type === 'airJump' ? mark === 'jump' || mark === 'dash' : mark === (e.type === 'dash' ? 'dash' : 'jump');
      if (e.who === who && taken) follow.done++;
    }
  }
  if (follow.done === 0 || follow.done === follow.marks.length) return;
  if (follow.hit ? me.comboHits === 0 : !underWay(me)) clearFollow(follow);
}
