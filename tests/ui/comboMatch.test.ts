import { describe, expect, it } from 'vitest';
import type { ComboRecipe, FighterId, GameEvent, MoveSlot } from '../../src/core/types';
import { startAttack } from '../../src/sim/actions';
import { ARENA_RADIUS } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { newRecipeRun, recipeMoves, stepRecipe } from '../../src/sim/recipe';
import { blankProjectile } from '../../src/sim/state';
import { comboName, placeInCombo, type NamedMoves } from '../../src/ui/hud/comboMatch';
import { fight, input, of, step } from '../sim/helpers';

const RECIPES: readonly NamedMoves[] = [
  { name: 'Short', moves: ['light1', 'light2'] },
  { name: 'Long', moves: ['light1', 'light2', 'smash'] },
];
const taught = (id: FighterId): NamedMoves[] => FIGHTERS[id].combos.map((c) => ({ name: c.name, moves: recipeMoves(FIGHTERS[id], c) }));
const named = (landed: readonly MoveSlot[], count = landed.length): string | null => comboName(RECIPES, landed, count);

describe('the name of a running combo', () => {
  it('needs every move of the recipe, in order', () => {
    expect(named(['light1'])).toBeNull();
    expect(named(['light1', 'light2'])).toBe('Short');
    expect(named(['light2', 'light1'])).toBeNull();
    expect(named(['light1', 'light2', 'smash'])).toBe('Long');
    expect(named(['light1', 'light2', 'light3'])).toBeNull();
    expect(named(['heavy1', 'light2', 'smash'])).toBeNull();
  });

  it('says nothing once the combo has gone past the recipe', () => {
    expect(named(['light1', 'light2', 'smash', 'light1'])).toBeNull();
  });

  it('reads only the hits of this combo', () => {
    expect(named(['light1', 'light2', 'smash'], 2)).toBe('Short');
    expect(named(['light1', 'light2'], 0)).toBeNull();
  });

  it('finds every recipe the fighters list', () => {
    for (const def of Object.values(FIGHTERS)) {
      const recipes = def.combos.map((c) => ({ name: c.name, moves: recipeMoves(def, c) }));
      for (const recipe of recipes) {
        const found = comboName(recipes, recipe.moves, recipe.moves.length);
        // Two recipes may be the same hits; then the first listed one names them.
        expect(found, recipe.name).toBe(recipes.find((r) => r.moves.join() === recipe.moves.join())!.name);
      }
    }
  });

  it('lets the thrown blade hit again on its way back, wherever that falls', () => {
    const tamsin = taught('tamsin');
    const name = (...landed: MoveSlot[]): string | null => comboName(tamsin, landed, landed.length);
    expect(name('special', 'dash', 'light2', 'special', 'light3', 'light4')).toBe('Return Stroke');
    expect(name('special', 'dash', 'special', 'light2', 'light3', 'light4')).toBe('Return Stroke');
    expect(name('special', 'dash', 'light2', 'light3', 'light4')).toBe('Return Stroke');
    // Named by its last blow, once, and only for the blade's own second hit.
    expect(name('special', 'dash', 'light2', 'light3', 'light4', 'special')).toBeNull();
    expect(name('special', 'dash', 'special', 'light2', 'special', 'light3', 'light4')).toBeNull();
    expect(name('special', 'special', 'light1', 'light2', 'light3', 'light4')).toBeNull();
    expect(name('light1', 'special', 'light2', 'smash')).toBeNull();
  });
});

describe('two hits in one drawn frame', () => {
  it('are the first and the second of their combo when the blade comes back into a blow', () => {
    const s = fight({}, 1.2);
    const [me, foe] = s.fighters;
    startAttack(me, 'light1');
    let events: GameEvent[] = [];
    // The blade is held just behind the foe until the blow lands, so both strike on that tick.
    for (let k = 0; k < 20 && of(events, 'hit').length === 0; k++) {
      s.projectiles.length = 0;
      if (me.actionTick + 1 === FIGHTERS.tamsin.moves.light1!.startup) {
        s.projectiles.push({ ...blankProjectile(), id: 1, kind: 'pendulum', reach: 0, owner: 0, x: 0, y: 1.1, z: foe.z + 0.5, dirX: 0, dirZ: -1, tick: 40, returning: true, hitOut: true, hitBack: false });
      }
      events = step(s);
    }
    expect(of(events, 'hit').map((e) => e.move)).toEqual(['special', 'light1']);
    expect(me.comboHits).toBe(2);
    const places = events.flatMap((e, i) => (e.type === 'hit' ? [placeInCombo(events, i, me.comboHits)] : []));
    expect(places).toEqual([1, 2]);
  });
});

describe('every taught combo, played in a real fight', () => {
  /** Every name that shows while the recipe is played and the second after it, by the blow that brought it. */
  function shown(id: FighterId, recipe: ComboRecipe, gap: number): string[] {
    const s = fight({ fighters: [id, id === 'tamsin' ? 'juno' : 'tamsin'] }, gap);
    const [me, foe] = s.fighters;
    if (recipe.wall) {
      foe.z = ARENA_RADIUS - 2;
      me.z = foe.z - gap;
    }
    if (recipe.hot) Object.assign(me, { heat: 100, overheat: 600 });
    const run = newRecipeRun(recipe);
    const out = input();
    const landed: MoveSlot[] = [];
    const names: string[] = [];
    let after = 0;
    for (let k = 0; k < 900 && after < 60; k++) {
      if (after > 0 || stepRecipe(run, s, 0, out) !== 'going') after++;
      foe.slips = 0;
      for (const e of of(step(s, after > 0 ? input() : out), 'hit')) {
        if (me.comboHits <= 1) landed.length = 0;
        landed.push(e.move);
        const name = comboName(taught(id), landed, landed.length);
        if (name !== null) names.push(name);
      }
    }
    return names;
  }

  const all = (['tamsin', 'juno'] as const).flatMap((id) => FIGHTERS[id].combos.map((recipe) => [id, recipe.name, recipe] as const));
  it.each(all)('%s "%s" shows its name at the last blow, once', (id, name, recipe) => {
    expect(all).toHaveLength(12);
    for (const gap of [0.95, 1.4]) expect(shown(id, recipe, gap).filter((n) => n === name), `from ${gap} m`).toEqual([name]);
  });
});
