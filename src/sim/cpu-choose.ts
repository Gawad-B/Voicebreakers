/** Which string the computer starts from where it stands. */
import type { ComboRecipe, FighterId, MatchState, MoveSlot, PlayerIndex } from '../core/types';
import { nextRandom } from '../core/math';
import { between, type CpuBrain } from './cpu-brain';
import { profileOf, STYLES } from './cpu-profile';
import { ARENA_RADIUS, COMBO_SCALING, FIGHTER_RADIUS } from './constants';
import { specialReady } from './actions';
import { FIGHTERS } from './fighters';
import { targetOf } from './cpu-decoy';
import { recipeMoves, type Target } from './recipe';
import { other, type SimFighter, type SimMatch } from './state';

/** A wall combo wants the wall this close behind the foe. */
const WALL_ROOM = 3;
/** Overheat has to last long enough for the whole combo. */
const HOT_LEFT = 240;
/** Closer than this, there is no point in opening with the special. */
const SPECIAL_NEAR = 2;

const PLAIN: readonly ComboRecipe[] = [1, 2, 3, 4].map((n) => ({ name: '', steps: new Array<'light'>(n).fill('light') }));

interface Known { first: MoveSlot; worth: number }

const KNOWN = new Map<ComboRecipe, Known>();

/** What a taught combo opens with and does, worked out the first time it is asked for: by then every fighter's rule is there. */
function known(id: FighterId, recipe: ComboRecipe): Known {
  let entry = KNOWN.get(recipe);
  if (!entry) {
    const def = FIGHTERS[id];
    const moves = recipeMoves(def, recipe);
    const worth = moves.reduce((sum, m, k) => sum + def.moves[m]!.damage * COMBO_SCALING[Math.min(k, COMBO_SCALING.length - 1)]!, 0);
    entry = { first: moves[0]!, worth: worth / 100 };
    KNOWN.set(recipe, entry);
  }
  return entry;
}

/** Metres from the one struck at to the wall on the line the attacker's blows push along. */
function wallBehind(me: SimFighter, at: Target): number {
  const d = Math.hypot(at.x - me.x, at.z - me.z) || 1;
  const along = (at.x * (at.x - me.x) + at.z * (at.z - me.z)) / d;
  return Math.sqrt(Math.max(0, along * along + ARENA_RADIUS * ARENA_RADIUS - at.x * at.x - at.z * at.z)) - along;
}

/** Whether the combo can work from here. `at` is whom it is for, if that is not the foe. */
export function canStart(
  s: MatchState, self: PlayerIndex, recipe: ComboRecipe, at: Target = (s as SimMatch).fighters[other(self)],
): boolean {
  const me = (s as SimMatch).fighters[self];
  const foe = s.fighters[other(self)];
  const dist = Math.hypot(at.x - me.x, at.z - me.z);
  const guarded = foe.action === 'guard' || foe.action === 'guardHit';
  const { first } = known(me.id, recipe);
  if (recipe.hot && me.overheat < HOT_LEFT) return false;
  if (recipe.wall && (guarded || wallBehind(me, at) > WALL_ROOM)) return false;
  if (me.dashCooldown > 0 && recipe.steps.includes('dash')) return false;
  if (first === 'special') {
    return !guarded && specialReady(s, self) && dist >= SPECIAL_NEAR && dist <= STYLES[me.id].specialTo;
  }
  const move = FIGHTERS[me.id].moves[first]!;
  return dist <= move.reach + move.lunge + FIGHTER_RADIUS;
}

/** A taught combo that can start here, leaning to the ones that do most. Null when there is none. */
export function pickCombo(brain: CpuBrain, s: MatchState, self: PlayerIndex, opening?: MoveSlot): ComboRecipe | null {
  const me = s.fighters[self];
  const p = profileOf(brain.difficulty, me.id);
  const { combos } = FIGHTERS[me.id];
  const at = targetOf(brain, (s as SimMatch).fighters[other(self)]);
  const count = Math.min(p.combos, combos.length);
  let avoid = brain.last;
  let total = 0;
  for (let pass = 0; pass < 2 && total === 0; pass++) {
    // The second pass allows the last one again, when there is no other.
    if (pass === 1) avoid = null;
    for (let k = 0; k < count; k++) {
      const recipe = combos[k]!;
      if (recipe !== avoid && (!opening || known(me.id, recipe).first === opening) && canStart(s, self, recipe, at)) {
        total += known(me.id, recipe).worth ** p.prefer;
      }
    }
  }
  let roll = nextRandom(brain) * total;
  for (let k = 0; k < count && total > 0; k++) {
    const recipe = combos[k]!;
    if (recipe === avoid || (opening && known(me.id, recipe).first !== opening) || !canStart(s, self, recipe, at)) continue;
    roll -= known(me.id, recipe).worth ** p.prefer;
    if (roll <= 0) {
      brain.last = recipe;
      return recipe;
    }
  }
  return null;
}

/** A taught combo as often as the level has it, otherwise a few light presses. */
export function chooseString(brain: CpuBrain, s: MatchState, self: PlayerIndex): ComboRecipe {
  const p = profileOf(brain.difficulty, s.fighters[self].id);
  const taught = nextRandom(brain) < p.comboShare ? pickCombo(brain, s, self) : null;
  return taught ?? PLAIN[between(brain, 0, p.maxString - 1)]!;
}
