import { describe, expect, it } from 'vitest';
import type { ComboRecipe, FighterId, GameEvent, InputFrame, MoveSlot } from '../../src/core/types';
import { enter, isFree, startAttack } from '../../src/sim/actions';
import {
  ARENA_RADIUS, CHASE_TICKS, COMBO_SCALING, FIGHTER_RADIUS, SLIP_FILL_FAST_TICKS, SLIP_FILL_TICKS, SLIP_MAX, SPLAT_TICKS, TOUCH_DISTANCE,
} from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import { PENDULUM_RANGE } from '../../src/sim/traits/tamsin';
import { copyMatch } from '../../src/sim/match';
import { newRecipeRun, recipeMoves, startRecipe, stepRecipe } from '../../src/sim/recipe';
import type { SimMatch } from '../../src/sim/state';
import { EVERYONE, fight, input, of, place, run, step, until } from './helpers';

const press = input({ attack: true });
const heavy = input({ heavy: true });
const guard = input({ guard: true });
const slip = input({ slip: true });
const gapOf = (s: SimMatch): number => Math.hypot(s.fighters[1].x - s.fighters[0].x, s.fighters[1].z - s.fighters[0].z);
const recipeOf = (id: FighterId, name: string): ComboRecipe => FIGHTERS[id].combos.find((c) => c.name === name)!;

interface Spot { attacker: FighterId; victim: FighterId; gap: number; yaw: number; wall: number }

/** The two facing each other `gap` apart, turned by `yaw`; for a wall recipe the victim is `wall` metres from the wall. */
function stage({ attacker, victim, gap, yaw, wall }: Spot, recipe: ComboRecipe): SimMatch {
  const s = fight({ fighters: [attacker, victim] });
  const [me, foe] = s.fighters;
  const far = recipe.wall ? ARENA_RADIUS - wall : gap / 2;
  foe.x = Math.sin(yaw) * far;
  foe.z = Math.cos(yaw) * far;
  me.x = Math.sin(yaw) * (far - gap);
  me.z = Math.cos(yaw) * (far - gap);
  me.facing = yaw;
  foe.facing = yaw + Math.PI;
  if (recipe.hot) {
    me.heat = 100;
    me.overheat = 600;
  }
  return s;
}

interface Played { result: string; hits: MoveSlot[]; free: number; damage: number; events: GameEvent[] }

/** Plays a recipe against a victim who guards from the first hit on, so that any free tick shows as a block. */
function play(spot: Spot, recipe: ComboRecipe, ticks = 900): Played {
  const s = stage(spot, recipe);
  const [, foe] = s.fighters;
  const combo = newRecipeRun(recipe);
  const out = input();
  const events: GameEvent[] = [];
  const hits: MoveSlot[] = [];
  let result = 'going';
  let free = 0;
  for (let k = 0; k < ticks && result === 'going'; k++) {
    result = stepRecipe(combo, s, 0, out);
    if (result !== 'going') break;
    // Without slips, or the guard press would spend one.
    if (hits.length > 0) foe.slips = 0;
    const now = step(s, out, hits.length > 0 ? guard : input());
    events.push(...now);
    hits.push(...of(now, 'hit').map((e) => e.move));
    free += of(now, 'guarded').length + of(now, 'perfectGuard').length;
    if (hits.length > 0 && ['idle', 'run', 'guard', 'land'].includes(foe.action)) free++;
  }
  return { result, hits, free, damage: foe.maxHp - foe.hp, events };
}

/** The farthest distance from which the first move still hits. A thrown blade counts no farther than it is thrown. */
function farthest(spot: Spot, recipe: ComboRecipe): number {
  const first = recipeMoves(FIGHTERS[spot.attacker], recipe)[0];
  const opening = { ...recipe, steps: recipe.steps.slice(0, 1) };
  let best = 0.95;
  for (let k = 20; k / 20 <= PENDULUM_RANGE; k++) {
    if (play({ ...spot, gap: k / 20 }, opening, 120).hits[0] !== first) break;
    best = k / 20;
  }
  return best;
}

describe('taught combos', () => {
  it('are six a fighter, under the names the move list shows', () => {
    expect(FIGHTERS.tamsin.combos.map((c) => c.name)).toEqual(
      ['Noon Strike', 'Morning Round', 'Falling Weight', 'Winding Up', 'Return Stroke', 'Against the Clock']);
    expect(FIGHTERS.juno.combos.map((c) => c.name)).toEqual(
      ['Door Knocker', 'Full Boil', 'Pile Driver', 'Pressure Cooker', 'Express', 'Boil Over']);
    expect(recipeMoves(FIGHTERS.tamsin, recipeOf('tamsin', 'Morning Round')))
      .toEqual(['light1', 'light2', 'light3', 'light4', 'air1', 'air2', 'air3', 'slam']);
    expect(recipeMoves(FIGHTERS.juno, recipeOf('juno', 'Boil Over')).at(-1)).toBe('blast');
  });

  for (const attacker of EVERYONE) {
    for (const recipe of FIGHTERS[attacker].combos) {
      it(`connects ${attacker} "${recipe.name}" from near and far, in the open and at an angle`, () => {
        const want = recipeMoves(FIGHTERS[attacker], recipe);
        // The first in the list is the short one to begin with.
        const [least, most] = recipe === FIGHTERS[attacker].combos[0] ? [85, 150] : [180, 330];
        const failed: string[] = [];
        for (const victim of EVERYONE) {
          for (const yaw of [0, 2.3]) {
            for (const wall of recipe.wall ? [1, 2, 3] : [0]) {
              const spot: Spot = { attacker, victim, gap: 0.95, yaw, wall };
              for (const gap of [0.95, farthest(spot, recipe)]) {
                const r = play({ ...spot, gap }, recipe);
                // The blade meets the victim again on its way back.
                const seen = r.hits.filter((move, k) => move !== 'special' || r.hits.indexOf(move) === k);
                const sound = r.result === 'done' && r.free === 0 && seen.join() === want.join()
                  && r.damage >= least && r.damage <= most;
                if (!sound) failed.push(`${victim} gap ${gap} yaw ${yaw} wall ${wall}: ${r.result}, free ${r.free}, ${r.damage}, ${r.hits.join()}`);
              }
            }
          }
        }
        expect(failed).toEqual([]);
      });
    }
  }

  it('hits with the blade on its way back while the ground string runs', () => {
    const r = play({ attacker: 'tamsin', victim: 'juno', gap: 2, yaw: 0, wall: 0 }, recipeOf('tamsin', 'Return Stroke'));
    expect(r.hits.lastIndexOf('special')).toBeGreaterThan(1);
  });

  it('ends a run as dropped when the foe gets free, and starts over with another recipe', () => {
    const s = fight();
    const combo = newRecipeRun(recipeOf('tamsin', 'Noon Strike'));
    const out = input();
    let result = 'going';
    for (let k = 0; k < 200 && result === 'going'; k++) {
      result = stepRecipe(combo, s, 0, out);
      // The foe slips out after the first hit.
      step(s, out, input({ slip: s.fighters[0].comboHits > 0 }));
    }
    expect(result).toBe('dropped');
    const next = recipeOf('tamsin', 'Morning Round');
    startRecipe(combo, next);
    expect(combo).toEqual(newRecipeRun(next));
  });

  for (const [id, name] of [['tamsin', 'Morning Round'], ['juno', 'Full Boil']] as const) {
    it(`gives ${id} all of "${name}" for light alone, 8 presses a second or faster`, () => {
      // 7 ticks from press to press is the slowest that still makes 8 a second.
      for (const every of [2, 4, 7]) {
        for (const gap of [0.95, 2]) {
          const s = fight({ fighters: [id, id === 'juno' ? 'tamsin' : 'juno'] }, gap);
          const hits: MoveSlot[] = [];
          for (let k = 0; k < 400 && hits.length < 8; k++) hits.push(...of(step(s, k % every === 0 ? press : input()), 'hit').map((e) => e.move));
          expect(hits, `every ${every}, gap ${gap}`).toEqual(recipeMoves(FIGHTERS[id], recipeOf(id, name)));
        }
      }
    });
  }
});

describe('a late or an early thumb', () => {
  const EARLY = 12;
  const LATE = 5;
  const buttons = ['attack', 'heavy', 'jump', 'dash', 'special'] as const;
  const pressed = (out: InputFrame): boolean => buttons.some((b) => out[b]);

  /** Whether all blows of the recipe land without a free tick for the victim, who guards from the first on. */
  function lands(spot: Spot, recipe: ComboRecipe, press: (s: SimMatch, out: InputFrame, tick: number) => void): boolean {
    const s = stage(spot, recipe);
    const [, foe] = s.fighters;
    const want = recipeMoves(FIGHTERS[spot.attacker], recipe);
    const out = input();
    let hits = 0;
    for (let k = 0; k < 700; k++) {
      press(s, out, k);
      if (hits > 0) foe.slips = 0;
      for (const e of of(step(s, out, hits > 0 ? guard : input()), 'hit')) {
        if (e.move === want[hits]) hits++;
        // The blade meets the victim again on its way back.
        else if (e.move !== 'special') return false;
      }
      if (hits === want.length) return true;
      if (hits > 0 && isFree(foe)) return false;
    }
    return false;
  }

  interface Tape { frames: InputFrame[]; clock: number[]; presses: number[] }

  /** Everything pressed when each press comes on the first tick it can count. */
  function record(spot: Spot, recipe: ComboRecipe): Tape {
    const tape: Tape = { frames: [], clock: [], presses: [] };
    const combo = newRecipeRun(recipe);
    lands(spot, recipe, (s, out, tick) => {
      stepRecipe(combo, s, 0, out);
      tape.frames.push({ ...out });
      tape.clock.push(s.clock);
      if (pressed(out)) tape.presses.push(tick);
    });
    return tape;
  }

  /** The steps whose press fails when it alone comes early or late. */
  function failures(spot: Spot, recipe: ComboRecipe): string[] {
    const failed: string[] = [];
    const tape = record(spot, recipe);
    expect(tape.presses).toHaveLength(recipe.steps.length);
    for (let n = 1; n < recipe.steps.length; n++) {
      const due = tape.presses[n]!;
      const button = buttons.find((b) => tape.frames[due]![b])!;
      // After the press before it, with the button up in between when it is the same.
      const first = tape.presses[n - 1]! + (recipe.steps[n] === recipe.steps[n - 1] ? 2 : 1);
      for (let at = first; at < due; at++) {
        if (tape.clock[due]! - tape.clock[at]! > EARLY) continue;
        const sound = lands(spot, recipe, (_, out, tick) => {
          Object.assign(out, tape.frames[tick] ?? input());
          if (tick === due) out[button] = false;
          if (tick === at) out[button] = true;
        });
        if (!sound) failed.push(`${button} (${n}) ${due - at} early`);
      }
      for (let late = 1; late <= LATE; late++) {
        const combo = newRecipeRun(recipe);
        let left = late;
        const sound = lands(spot, recipe, (s, out) => {
          stepRecipe(combo, s, 0, out);
          if (combo.step !== n || left === 0 || !pressed(out)) return;
          for (const b of buttons) out[b] = false;
          combo.down = false;
          if (s.hitStop === 0) left--;
        });
        if (!sound) failed.push(`${button} (${n}) ${late} late`);
      }
    }
    return failed;
  }

  /** The mixes of these delays over the presses after the first that lose the combo. As a tree: what mixes share is played once. */
  function lostMixes(spot: Spot, recipe: ComboRecipe, lates: readonly number[]): string[] {
    const want = recipeMoves(FIGHTERS[spot.attacker], recipe);
    const levels = recipe.steps.map(() => ({ s: stage(spot, recipe), combo: newRecipeRun(recipe) }));
    const mix: number[] = [];
    const lost: string[] = [];
    /** Goes on from level `n`, whose press `n` is held back for `left` more ticks. */
    const goOn = (n: number, left: number, hits: number): void => {
      const { s, combo } = levels[n]!;
      const [, foe] = s.fighters;
      const out = input();
      for (let k = 0; k < 300 && stepRecipe(combo, s, 0, out) !== 'dropped'; k++) {
        if (combo.step > n && pressed(out)) {
          const next = levels[n + 1]!;
          for (const late of lates) {
            copyMatch(s, next.s);
            Object.assign(next.combo, combo, { down: false });
            mix[n] = late;
            goOn(n + 1, late, hits);
          }
          mix.length = n;
          return;
        }
        if (left > 0 && pressed(out)) {
          for (const b of buttons) out[b] = false;
          combo.down = false;
          if (s.hitStop === 0) left--;
        }
        if (hits > 0) foe.slips = 0;
        for (const e of of(step(s, out, hits > 0 ? guard : input()), 'hit')) {
          if (e.move === want[hits]) hits++;
          // The blade meets the victim again on its way back.
          else if (e.move !== 'special') hits = NaN;
        }
        if (hits === want.length) return;
        if (hits !== 0 && isFree(foe)) break;
      }
      lost.push(mix.join(' '));
    };
    goOn(0, 0, 0);
    return lost;
  }

  for (const attacker of EVERYONE) {
    for (const recipe of FIGHTERS[attacker].combos) {
      it(`may press everything in ${attacker} "${recipe.name}" late at once, by up to 5 ticks`, () => {
        const thrown = recipe.steps[0] === 'special';
        const lates = recipe.steps.length > 6 ? [0, LATE] : [0, 3, LATE];
        const failed: string[] = [];
        for (const victim of EVERYONE) {
          for (const wall of recipe.wall ? [FIGHTER_RADIUS, 0.6, 0.8, 1.5, 3] : [0]) {
            const far = thrown ? farthest({ attacker, victim, gap: 0.95, yaw: 0, wall }, recipe) : 0;
            for (const gap of !thrown ? [0.95, 1.6] : (recipe.wall ? [0.95, 4] : [0.95, 1.5, 2, 3, 5, 7]).filter((g) => g <= far)) {
              const lost = lostMixes({ attacker, victim, gap, yaw: 0, wall }, recipe, lates);
              if (lost.length > 0) failed.push(`${victim} gap ${gap} wall ${wall}: ${lost.length} lost, like ${lost[0]}`);
            }
          }
        }
        expect(failed).toEqual([]);
      });
    }
  }

  for (const attacker of EVERYONE) {
    for (const recipe of FIGHTERS[attacker].combos) {
      it(`may press each button of ${attacker} "${recipe.name}" up to 12 ticks early and 5 late`, () => {
        const failed: string[] = [];
        for (const victim of EVERYONE) {
          for (const wall of recipe.wall ? [FIGHTER_RADIUS, 1, 3] : [0]) {
            for (const gap of recipe.steps[0] === 'special' ? [0.95, 2, 2.5, 4] : [0.95, 1.6]) {
              const spot: Spot = { attacker, victim, gap, yaw: 0, wall };
              for (const what of failures(spot, recipe)) failed.push(`${victim} gap ${gap} wall ${wall}: ${what}`);
            }
          }
        }
        expect(failed).toEqual([]);
      });
    }

    it(`carries the first two combos of ${attacker} on a steady rhythm of 15 to 18 ticks`, () => {
      // One that opens from afar has to wait for its opener to arrive.
      for (const recipe of FIGHTERS[attacker].combos.slice(0, 2).filter((c) => c.steps[0] !== 'special')) {
        const keys = recipe.steps.map((step): typeof buttons[number] => (step === 'light' ? 'attack' : step));
        for (const every of [15, 16, 17, 18]) {
          for (const victim of EVERYONE) {
            const sound = lands({ attacker, victim, gap: 0.95, yaw: 0, wall: 0 }, recipe, (_, out, tick) => {
              for (const b of buttons) out[b] = false;
              const key = keys[Math.floor(tick / every)];
              if (key && tick % every < 4) out[key] = true;
            });
            expect(sound, `${recipe.name} on ${victim}, every ${every}`).toBe(true);
          }
        }
      }
    });
  }
});

describe('routes', () => {
  /** The move under way `ticks` after light1 was started and then these buttons went down together. */
  function after(buttons: InputFrame, then?: InputFrame): MoveSlot | null {
    const s = fight();
    startAttack(s.fighters[0], 'light1');
    step(s, buttons);
    if (then) step(s, then);
    run(s, 16);
    return s.fighters[0].move;
  }

  it('takes the later of two remembered presses, and the other if that leads nowhere', () => {
    expect(after(press, heavy)).toBe('heavy2');
    expect(after(heavy, press)).toBe('light2');
    const s = fight();
    const [me] = s.fighters;
    // Nothing follows the smash, so the press waits for the next string.
    startAttack(me, 'light1');
    step(s, heavy);
    expect(me.move).toBe('light1');
    run(s, 30);
    startAttack(me, 'smash');
    me.actionTick = 30;
    step(s, press);
    expect(me.move).toBe('smash');
  });

  it('takes heavy into Blast only in Overheat, after light3 and light4', () => {
    for (const from of ['light3', 'light4'] as const) {
      for (const overheat of [0, 600]) {
        const s = fight({ fighters: ['juno', 'tamsin'] });
        const [me] = s.fighters;
        me.overheat = overheat;
        startAttack(me, from);
        until(s, 'hit', 30);
        step(s, heavy);
        run(s, 20);
        expect(me.move === 'blast', `${from} ${overheat}`).toBe(overheat > 0);
      }
    }
  });
});

describe('going up', () => {
  /** Lands a light4 and presses `button` on the way to its cancel tick. */
  function launch(button: InputFrame, gap = 1.5): SimMatch {
    const s = fight({}, gap);
    startAttack(s.fighters[0], 'light4');
    until(s, 'hit', 30);
    step(s, button);
    return s;
  }

  it('meets the foe in 12 ticks, level and about 1.05 m away, then moves as they move', () => {
    for (const button of [press, heavy, input({ jump: true })]) {
      const s = launch(button);
      const [me, foe] = s.fighters;
      const events = until(s, 'chase', 40);
      expect(of(events, 'jump')).toHaveLength(0);
      expect(me.action).toBe('jump');
      // The stick does nothing on the way up.
      run(s, CHASE_TICKS - 1, input({ moveX: 1 }));
      expect(me.y).toBeCloseTo(foe.y, 5);
      expect(gapOf(s)).toBeCloseTo(1.05, 1);
      expect([me.vx, me.vy, me.vz]).toEqual([foe.vx, foe.vy, foe.vz]);
    }
  });

  it('allows air moves from tick 6, one air string', () => {
    const s = launch(press);
    const [me] = s.fighters;
    until(s, 'chase', 40);
    for (let k = 1; me.action !== 'attack'; k++) {
      expect(k).toBeLessThan(8);
      step(s, k % 2 === 1 ? press : input());
    }
    expect(me.move).toBe('air1');
    expect(me.chaseLeft).toBeLessThanOrEqual(CHASE_TICKS - 6);
  });

  it('does not go up after a blow that missed or was blocked', () => {
    const s = fight();
    const [me] = s.fighters;
    run(s, 20, input(), guard);
    startAttack(me, 'light4');
    until(s, 'guarded', 30, input(), guard);
    step(s, input({ jump: true }), guard);
    expect(of(run(s, 20, input(), guard), 'chase')).toHaveLength(0);
  });

  it('keeps two in the air level: a hit lifts both alike and gives the attacker the sideways speed', () => {
    const s = launch(press);
    const [me, foe] = s.fighters;
    until(s, 'chase', 40);
    run(s, 6);
    step(s, press);
    until(s, 'hit', 20);
    expect([me.vy, me.vx, me.vz]).toEqual([3.5, foe.vx, foe.vz]);
    expect(foe.vy).toBe(3.5);
  });

  it('drives both down with a slam, and the victim bounces once', () => {
    const s = launch(press);
    const [me, foe] = s.fighters;
    until(s, 'chase', 40);
    run(s, 6);
    step(s, heavy);
    until(s, 'hit', 20);
    expect([foe.vy, me.vy]).toEqual([-14, -8]);
    until(s, 'bounce', 40);
    expect(foe).toMatchObject({ action: 'launched', vy: 7 });
  });

  it('waits for the bounce of a hammered foe before going up', () => {
    const s = fight();
    const [, foe] = s.fighters;
    enter(foe, 'launched');
    foe.y = 1.2;
    startAttack(s.fighters[0], 'hammer');
    until(s, 'hit', 30);
    step(s, press);
    const events = until(s, 'chase', 60);
    const order = events.filter((e) => e.type === 'bounce' || e.type === 'chase').map((e) => e.type);
    expect(order).toEqual(['bounce', 'chase']);
  });

  it('keeps a press made while it waits for the bounce, for the first blow up there', () => {
    const s = fight();
    const [me, foe] = s.fighters;
    enter(foe, 'launched');
    foe.y = 1.2;
    startAttack(me, 'hammer');
    until(s, 'hit', 30);
    step(s, press);
    // The second press comes shortly before the foe is thrown up again.
    while (!me.chaseQueued || foe.y > 0.2) step(s);
    expect(foe.bouncing).toBe(true);
    step(s, press);
    until(s, 'chase', 12);
    const hits = of(run(s, 40), 'hit');
    expect(hits.map((e) => e.move)).toEqual(['air1']);
  });
});

describe('floor bounce and wall splat', () => {
  it('throws a standing foe up at once with the hammer, and only once a combo', () => {
    const s = fight();
    const [me, foe] = s.fighters;
    startAttack(me, 'hammer');
    expect(of(until(s, 'hit', 30), 'bounce')).toHaveLength(1);
    expect(foe).toMatchObject({ action: 'launched', vy: 7 });
    run(s, 12);
    place(s, 1.5);
    startAttack(me, 'slam');
    until(s, 'hit', 30);
    expect(of(until(s, 'land', 80), 'bounce')).toHaveLength(0);
    expect(foe.action).toBe('down');
    run(s, 80);
    place(s, 1.5);
    startAttack(me, 'hammer');
    expect(of(until(s, 'hit', 30), 'bounce')).toHaveLength(1);
  });

  it('forgets a bounce still to come when another blow gives the foe a new flight', () => {
    for (const move of ['light1', 'light4', 'smash'] as const) {
      const s = fight();
      const [me, foe] = s.fighters;
      enter(foe, 'launched');
      foe.y = 1.2;
      startAttack(me, 'hammer');
      until(s, 'hit', 30);
      expect(foe.bouncing).toBe(true);
      place(s, 1.5);
      startAttack(me, move);
      me.actionTick = 7;
      expect(of(until(s, 'hit', 30), 'bounce'), move).toHaveLength(0);
      expect(of(until(s, 'land', 120), 'bounce'), move).toHaveLength(0);
      expect(foe.action, move).toBe('down');
    }
  });

  it('is a heavy hit to a foe standing under a slam', () => {
    const s = fight();
    startAttack(s.fighters[0], 'slam');
    expect(of(until(s, 'hit', 30), 'bounce')).toHaveLength(0);
    expect(s.fighters[1]).toMatchObject({ action: 'hit', stun: 26 });
  });

  /** Smashes a foe standing `room` metres from where they stick to the wall. */
  function smashed(room: number): { s: SimMatch; events: GameEvent[] } {
    const s = fight();
    const [me, foe] = s.fighters;
    foe.z = ARENA_RADIUS - FIGHTER_RADIUS - room;
    me.z = foe.z - 1.5;
    startAttack(me, 'smash');
    const events = until(s, 'hit', 30);
    return { s, events };
  }

  it('sticks a foe to the wall for 34 ticks at their height, facing the middle, then drops them', () => {
    const { s } = smashed(1);
    const [, foe] = s.fighters;
    const events = until(s, 'splat', 40);
    expect(of(events, 'splat')[0]).toMatchObject({ who: 1, x: 0 });
    expect(of(events, 'splat')[0]!.z).toBeCloseTo(ARENA_RADIUS);
    expect(foe).toMatchObject({ action: 'splat', vx: 0, vy: 0, vz: 0 });
    expect(Math.abs(foe.facing)).toBeCloseTo(Math.PI);
    const height = foe.y;
    run(s, SPLAT_TICKS - 1);
    expect([foe.action, foe.y]).toEqual(['splat', height]);
    step(s);
    expect(foe.action).toBe('launched');
    until(s, 'land', 40);
    expect(foe.action).toBe('down');
  });

  it('counts as in the air while stuck, and sticks only once a combo', () => {
    const { s } = smashed(0.5);
    const [me, foe] = s.fighters;
    until(s, 'splat', 40);
    run(s, 8);
    me.z = foe.z - 1.2;
    startAttack(me, 'smash');
    until(s, 'hit', 30);
    expect(foe.action).toBe('launched');
    expect(of(run(s, 60), 'splat')).toHaveLength(0);
  });

  it('lets a foe thrown up against the wall rise a little before they stick, so that they still fall for a while when let go', () => {
    const { s } = smashed(0);
    const [, foe] = s.fighters;
    until(s, 'splat', 20);
    expect(foe.y).toBeGreaterThanOrEqual(0.2);
    expect(foe.y).toBeLessThan(0.3);
    run(s, SPLAT_TICKS);
    expect(foe.action).toBe('launched');
    run(s, 5);
    expect(foe.action).toBe('launched');
    until(s, 'land', 10);
  });

  it('needs more than 4 m/s into the wall', () => {
    const s = fight();
    const [, foe] = s.fighters;
    enter(foe, 'launched');
    foe.splatArmed = true;
    foe.z = ARENA_RADIUS - FIGHTER_RADIUS;
    foe.y = 1;
    foe.vz = 4;
    expect(of(run(s, 5), 'splat')).toHaveLength(0);
    foe.vz = 4.1;
    expect(of(run(s, 1), 'splat')).toHaveLength(1);
  });
});

describe('slip', () => {
  /** A light1 has landed on fighter 1, `gap` metres away. */
  function struck(gap = 1.5): SimMatch {
    const s = fight({}, gap);
    startAttack(s.fighters[0], 'light1');
    until(s, 'hit', 20);
    return s;
  }

  it('vanishes behind the attacker for one slip, untouchable for 18 ticks, free after 12', () => {
    const s = struck();
    const [me, foe] = s.fighters;
    const old = { x: foe.x, y: foe.y, z: foe.z };
    // Pressed in the hit-stop, taken when it ends.
    step(s, input(), slip);
    const events = until(s, 'slip', 10, input(), slip);
    expect(of(events, 'slip')).toEqual([{ type: 'slip', who: 1, ...old }]);
    expect(foe).toMatchObject({ action: 'slip', y: 0, vx: 0, vz: 0, invulnerable: 18 });
    expect(foe.slips).toBeCloseTo(SLIP_MAX - 1, 2);
    expect(foe.z - me.z).toBeCloseTo(-1.5, 1);
    expect(foe.facing).toBeCloseTo(0);
    expect(me.comboHits).toBe(0);
    run(s, 11);
    expect(foe.action).toBe('slip');
    step(s);
    expect(foe.action).toBe('idle');
    expect(foe.invulnerable).toBe(6);
    run(s, 6);
    expect(foe.invulnerable).toBe(0);
  });

  it('keeps its 18 safe ticks through an attack, a dash does not', () => {
    const s = struck();
    const [, foe] = s.fighters;
    step(s, input(), slip);
    until(s, 'slip', 10, input(), slip);
    run(s, 12);
    step(s, input(), press);
    expect(foe).toMatchObject({ move: 'light1', invulnerable: 5 });
    run(s, 5);
    expect(foe).toMatchObject({ action: 'attack', invulnerable: 0 });

    foe.wakeSafe = 0;
    enter(foe, 'dash');
    run(s, 3);
    expect(foe.invulnerable).toBe(7);
    step(s, input(), press);
    expect(foe).toMatchObject({ action: 'attack', invulnerable: 0 });
  });

  it('stands beside the attacker when the wall is behind them, never closer than touching', () => {
    for (const angle of [0, 1, 2.5, 4]) {
      for (const slant of [-0.4, 0, 0.4]) {
        const s = fight();
        const [me, foe] = s.fighters;
        me.x = Math.sin(angle) * (ARENA_RADIUS - FIGHTER_RADIUS);
        me.z = Math.cos(angle) * (ARENA_RADIUS - FIGHTER_RADIUS);
        foe.x = me.x - Math.sin(angle + slant) * 1.5;
        foe.z = me.z - Math.cos(angle + slant) * 1.5;
        enter(foe, 'hit', 30);
        step(s, input(), slip);
        expect(foe.action).toBe('slip');
        expect(Math.hypot(foe.x, foe.z)).toBeLessThanOrEqual(ARENA_RADIUS - FIGHTER_RADIUS + 1e-6);
        expect(gapOf(s)).toBeGreaterThanOrEqual(TOUCH_DISTANCE);
        expect(gapOf(s)).toBeLessThanOrEqual(1.6);
      }
    }
  });

  it('is not spent by a slip held since before the blow', () => {
    const s = fight();
    const [me, foe] = s.fighters;
    run(s, 20, input(), slip);
    enter(foe, 'hit', 30);
    expect(of(run(s, 20, input(), slip), 'slip')).toHaveLength(0);
    expect(me.comboHits).toBe(0);
  });

  it('does nothing on the very tick the stun ends', () => {
    for (const [wait, slips] of [[18, true], [19, false]] as const) {
      const s = struck();
      const [, foe] = s.fighters;
      run(s, 4 + wait - 1);
      expect(foe.action).toBe('hit');
      const events = step(s, input(), slip);
      expect(of(events, 'slip').length > 0, `${wait}`).toBe(slips);
      expect(foe.action).toBe(slips ? 'slip' : 'idle');
    }
  });

  it('gets out of a launch and off the wall', () => {
    for (const action of ['launched', 'splat'] as const) {
      const s = fight();
      const [, foe] = s.fighters;
      enter(foe, action);
      foe.y = 1;
      expect(of(step(s, input(), slip), 'slip')).toHaveLength(1);
    }
  });

  it('is refused in a guard break, on the escape flight, without a slip and during an ultimate', () => {
    const cases: [string, (s: SimMatch) => void][] = [
      ['stagger', (s) => enter(s.fighters[1], 'stagger', 45)],
      ['escape', (s) => { enter(s.fighters[1], 'launched'); s.fighters[1].y = 1; s.fighters[1].escaping = true; }],
      ['empty', (s) => { enter(s.fighters[1], 'hit', 30); s.fighters[1].slips = 0.9; }],
      ['opener', (s) => {
        s.phase = 'ultOpener';
        s.ult = s.ultStore;
        startAttack(s.fighters[0], 'ultOpener');
        enter(s.fighters[1], 'hit', 30);
      }],
    ];
    for (const [name, pose] of cases) {
      const s = fight();
      pose(s);
      expect(of(step(s, input(), slip), 'slip'), name).toHaveLength(0);
    }
  });

  it('starts at four and fills from none as constants say, and again when one is left', () => {
    const s = fight({}, 10);
    const [me, foe] = s.fighters;
    expect([me.slips, foe.slips]).toEqual([SLIP_MAX, SLIP_MAX]);
    foe.slips = 0;
    run(s, SLIP_FILL_TICKS / 2);
    expect(foe.slips).toBeCloseTo(0.5);
    run(s, SLIP_FILL_TICKS / 2 - 1);
    expect(foe.slips).toBeLessThan(1);
    step(s);
    expect(foe.slips).toBe(1);
    run(s, SLIP_FILL_FAST_TICKS * SLIP_MAX);
    expect(foe.slips).toBe(SLIP_MAX);
  });
});

describe('escape and scaling', () => {
  it('keeps the share of the damage its place in the combo gives', () => {
    expect(COMBO_SCALING).toEqual([1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3]);
    for (const [before, damage] of [[0, 23], [2, 23], [3, 21], [4, 18], [8, 10], [11, 7], [13, 7]] as const) {
      const s = fight();
      s.fighters[1].action = 'hit';
      s.fighters[1].stun = 100;
      s.fighters[0].comboHits = before;
      step(s, press);
      expect(of(until(s, 'hit', 20), 'hit')[0]!.damage, `${before}`).toBe(damage);
    }
  });

  it('throws the victim clear with a hit that finds them held for 295 ticks', () => {
    // The jab lands on its eighth tick.
    for (const [held, strength] of [[287, 'light'], [288, 'launch']] as const) {
      const s = fight();
      enter(s.fighters[1], 'hit', 100);
      s.fighters[1].heldTicks = held;
      startAttack(s.fighters[0], 'light1');
      expect(of(until(s, 'hit', 20), 'hit')[0]!.strength).toBe(strength);
    }
  });

  it('throws the victim clear with the 15th hit', () => {
    for (const [taken, strength] of [[13, 'light'], [14, 'launch']] as const) {
      const s = fight();
      s.fighters[1].hitsTaken = taken;
      startAttack(s.fighters[0], 'light1');
      expect(of(until(s, 'hit', 20), 'hit')[0]!.strength).toBe(strength);
    }
  });
});
