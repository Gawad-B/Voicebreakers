/** What a fighter's own rule can keep in mind, and what it can do to moves, combos and the computer. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, MoveSlot } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, SPECIAL_COOLDOWN, TOUCH_DISTANCE } from '../../src/sim/constants';
import { airDash, airJump } from '../../src/sim/control';
import { cpuInput, createCpu, type CpuBrain } from '../../src/sim/cpu';
import { profileOf } from '../../src/sim/cpu-profile';
import { FIGHTERS } from '../../src/sim/fighters';
import { copyMatch } from '../../src/sim/match';
import { distance } from '../../src/sim/physics';
import { newRecipeRun, recipeMoves, stepRecipe } from '../../src/sim/recipe';
import { combo, move, ROUTES } from '../../src/sim/roster/make';
import { other, resetFighter, type SimMatch, wasUp } from '../../src/sim/state';
import type { Trait } from '../../src/sim/traits/trait';
import { fight, input, newMatch, of, place, run, step, until } from './helpers';
import { before, def, made, MADE } from './made';

const special = input({ special: true });

describe('a memory of its own', () => {
  it('is empty at the start of a round but for what the rule sets, and copied', () => {
    made({ reset: (f) => { f.memB = 7; } });
    const s = fight(MADE);
    const [f] = s.fighters;
    expect([f.memA, f.memB, f.memC]).toEqual([0, 7, 0]);
    Object.assign(f, { memA: 1, memB: 2, memC: 3 });
    const to = newMatch(MADE);
    copyMatch(s, to);
    expect(to.fighters[0]).toMatchObject({ memA: 1, memB: 2, memC: 3 });
    resetFighter(f, 0);
    expect([f.memA, f.memB, f.memC]).toEqual([0, 7, 0]);
  });

  it('forgets at a new round that somebody was off the floor', () => {
    const s = fight(MADE);
    const [f] = s.fighters;
    run(s, 12, input({ jump: true }));
    expect(wasUp(f, 0)).toBe(true);
    resetFighter(f, 0);
    for (let ago = 0; ago < 32; ago++) expect(wasUp(f, ago), `${ago}`).toBe(false);
  });

  it('is had by the computer too, until the fight stops', () => {
    const brain = createCpu('hard', 1);
    expect([brain.planA, brain.planB]).toEqual([0, 0]);
    brain.planA = brain.planB = 3;
    cpuInput(brain, fight(MADE), 1, input());
    expect([brain.planA, brain.planB]).toEqual([3, 3]);
    cpuInput(brain, newMatch(MADE), 1, input());
    expect([brain.planA, brain.planB]).toEqual([0, 0]);
  });
});

describe('what a tick sets on the other', () => {
  it('lasts equally long whichever seat it comes from', () => {
    const stood = ([0, 1] as const).map((seat) => {
      let at = -1;
      made({ tick: (s, i) => { if (s.clock === at) s.fighters[other(i)].rooted = 5; } });
      const s = fight({ fighters: seat === 0 ? ['juno', 'tamsin'] : ['tamsin', 'juno'] }, 6);
      const foe = s.fighters[other(seat)];
      at = s.clock + 1;
      step(s);
      expect(foe.rooted).toBe(5);
      const walk = input({ moveX: 1 });
      let ticks = 0;
      while (foe.x === 0) {
        step(s, seat === 0 ? input() : walk, seat === 0 ? walk : input());
        ticks++;
      }
      return ticks;
    });
    expect(stood).toEqual([6, 6]);
  });
});

describe('during a move', () => {
  it('is asked on every tick of it, on the ground and in the air, before the blow', () => {
    const seen: string[] = [];
    made({ during: (s, i, slot) => { seen.push(`${slot} ${s.fighters[i].actionTick} ${of(s.events, 'hit').length}`); } });
    for (const [slot, y] of [['light1', 0], ['air1', 3]] as const) {
      seen.length = 0;
      const s = fight(MADE, 1.2);
      const [me, foe] = s.fighters;
      foe.y = me.y = y;
      if (y > 0) for (const f of s.fighters) enter(f, 'fall');
      const events = step(s, input({ attack: true }));
      while (me.action === 'attack') events.push(...step(s));
      const m = def.moves[slot]!;
      expect(of(events, 'hit')).toHaveLength(1);
      expect(seen).toEqual(Array.from({ length: m.startup + m.active + m.recovery }, (_, t) => `${slot} ${t} 0`));
    }
  });

  it('waits while the swing is held', () => {
    const seen: number[] = [];
    made({ during: (s, i) => { seen.push(s.fighters[i].actionTick); } });
    const s = fight(MADE, 8);
    step(s, input({ attack: true }));
    s.fighters[0].caught = 14;
    run(s, 14);
    expect(seen).toEqual([0]);
    step(s);
    expect(seen).toEqual([0, 1]);
  });
});

describe('a move in place of another', () => {
  const lit: Trait = { instead: (s, i, slot) => (slot === 'special' && s.fighters[i].own === 7 ? 'blast' : slot) };

  it('is what the press becomes, for the rules and for all who watch', () => {
    const asked: MoveSlot[] = [];
    made({ instead: (s, i, slot) => { asked.push(slot); return lit.instead!(s, i, slot); } });
    for (const [own, slot] of [[7, 'blast'], [6, 'special']] as const) {
      asked.length = 0;
      const s = fight(MADE, 3);
      const [me] = s.fighters;
      me.own = own;
      const events = step(s, special);
      expect(me).toMatchObject({ action: 'attack', move: slot, specialCooldown: SPECIAL_COOLDOWN - 1 });
      events.push(...run(s, 30));
      expect(of(events, 'swing')).toMatchObject([{ move: slot }]);
      expect(of(events, 'hit')).toMatchObject([{ move: slot }]);
      expect(asked).toEqual(['special']);
    }
  });

  it('carries a combo on from where it leads', () => {
    made(lit, { routes: { ...ROUTES, blast: { light: 'light3' } }, moves: { ...before.moves, blast: { ...before.moves.blast!, strength: 'heavy', knockback: 1, splat: undefined, hitstun: 60, cancelFrom: 20 } } });
    const s = fight(MADE, 2.5);
    s.fighters[0].own = 7;
    const recipe = newRecipeRun(combo('', 'special light'));
    const out = input();
    const hits: MoveSlot[] = [];
    let state = 'going';
    for (let t = 0; t < 200 && state === 'going'; t++) {
      state = stepRecipe(recipe, s, 0, out);
      hits.push(...of(step(s, out), 'hit').map((e) => e.move));
    }
    expect([state, ...hits]).toEqual(['done', 'blast', 'light3']);
  });
});

describe('going through the other', () => {
  /** Runs 0.4 m a tick straight ahead for 15 ticks of the special. */
  const train = (passing: number): Trait => ({
    release: (s, i, slot) => {
      if (slot === 'special') s.fighters[i].passing = passing;
      return slot === 'special';
    },
    during: (s, i, slot) => {
      const f = s.fighters[i];
      const t = f.actionTick - def.moves.special!.startup;
      if (slot === 'special' && t >= 0 && t < 15) f.z += 0.4;
    },
  });

  it('works for as many ticks as it says, and not without', () => {
    for (const [passing, through] of [[15, true], [0, false]] as const) {
      made(train(passing));
      const s = fight(MADE, 3);
      const [me, foe] = s.fighters;
      const { z } = foe;
      step(s, special);
      // Turned to the foe as ever, but without the lunge of the special in Juno's hands.
      me.vz = 0;
      const start = def.moves.special!.startup;
      run(s, start - 1);
      expect(me.passing).toBe(0);
      step(s);
      expect(me.passing).toBe(Math.max(0, passing - 1));
      run(s, 14);
      expect(me.z > foe.z).toBe(through);
      if (through) expect(foe.z).toBe(z);
      expect(me.passing).toBe(0);
      run(s, 3);
      expect(distance(me, foe)).toBeGreaterThanOrEqual(TOUCH_DISTANCE);
    }
  });

  it('does not go through the wall, and ends with the round and in a hold', () => {
    made(train(15));
    const s = fight(MADE, 3);
    const [me, foe] = s.fighters;
    me.z = ARENA_RADIUS - 3;
    foe.z = ARENA_RADIUS - 1.5;
    step(s, special);
    for (let t = 0; t < 40; t++) {
      step(s);
      expect(Math.hypot(me.x, me.z)).toBeLessThanOrEqual(ARENA_RADIUS - FIGHTER_RADIUS + 1e-9);
    }
    for (const end of ['ko', 'grab'] as const) {
      const m = fight({ ...MADE, roundsToWin: 1 }, 1.2);
      m.fighters[0].passing = 200;
      if (end === 'ko') m.fighters[1].hp = 0;
      run(m, 1, input(), input({ attack: end === 'grab', guard: end === 'grab' }));
      run(m, 8);
      expect(m.fighters[0].passing, end).toBe(0);
    }
    me.passing = 9;
    resetFighter(me, 0);
    expect(me.passing).toBe(0);
  });
});

describe('what a move sends out', () => {
  it('is asked for with the one who makes it', () => {
    const seen: string[] = [];
    made({ flight: (slot, f) => { seen.push(`${slot} ${f.own}`); return null; } });
    const s = fight(MADE, 3);
    s.fighters[0].own = 5;
    startAttack(s.fighters[0], 'special');
    const brain = createCpu('hard', 1);
    brain.evade = 'sidestep';
    cpuInput(brain, s, 1, input());
    expect(seen).toContain('special 5');
    expect(seen.every((line) => line === 'special 5')).toBe(true);
  });
});

describe('the computer and what runs along the floor', () => {
  const SEEDS = 80;

  /** In how many of the tries it presses the special at a foe who left the floor `ago` ticks ago, or never did. */
  function sent(level: Difficulty, seat: 0 | 1, ago: number | null, low: boolean, gap: number, begin: (brain: CpuBrain) => void): number {
    made({ flight: (slot) => (slot === 'special' ? { speed: 15, radius: 0.3, ...(low ? { low: true as const } : {}) } : null) });
    let count = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = fight({ fighters: seat === 0 ? ['juno', 'tamsin'] : ['tamsin', 'juno'] }, gap);
      const jump = input({ jump: true });
      for (let k = 0; k < (ago ?? 0) + 1; k++) {
        const theirs = ago === null ? input() : jump;
        step(s, seat === 0 ? input() : theirs, seat === 0 ? theirs : input());
      }
      expect(s.fighters[other(seat)].y > 0).toBe(ago !== null);
      const brain = createCpu(level, seed * 7919);
      brain.rest = 0;
      begin(brain);
      const out = input();
      cpuInput(brain, s, seat, out);
      if (out.special) count++;
      else if (low && ago !== null && ago >= profileOf(level, 'juno').react) expect(brain.run.recipe.steps[0] === 'special' && brain.striking).toBe(false);
    }
    return count;
  }

  const ways: [string, number, (brain: CpuBrain) => void][] = [
    ['from its own distance', 5, () => {}],
    ['as the start of a string', 3.2, (brain) => { brain.answer = 'strike'; }],
  ];

  it.each(ways)('is not sent %s at someone it has seen leave the floor, and it sees that no earlier than anything', (_, gap, begin) => {
    // A combo that opens with it, for the strings.
    const combos = [combo('', 'special light light')];
    Object.assign(def, { combos });
    for (const level of ['normal', 'hard'] as const) {
      const { react } = profileOf(level, 'juno');
      for (const seat of [0, 1] as const) {
        const standing = sent(level, seat, null, true, gap, begin);
        expect(standing).toBeGreaterThan(5);
        for (const ago of [1, react - 1]) expect(sent(level, seat, ago, true, gap, begin), `${ago} ticks`).toBe(standing);
        for (const ago of [react, react + 6, 38]) expect(sent(level, seat, ago, true, gap, begin), `${ago} ticks`).toBe(0);
        // What flies higher is sent all the same.
        expect(sent(level, seat, react + 6, false, gap, begin)).toBeGreaterThan(5);
      }
    }
  });

  it('waits as long to see them back on the floor', () => {
    made({ flight: () => ({ speed: 15, radius: 0.3, low: true }) });
    const { react } = profileOf('hard', 'juno');
    const after = (ticks: number): number => {
      let count = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const s = fight(MADE, 5);
        step(s, input(), input({ jump: true }));
        until(s, 'land', 60);
        run(s, ticks);
        const brain = createCpu('hard', seed * 7919);
        brain.rest = 0;
        const out = input();
        cpuInput(brain, s, 0, out);
        if (out.special) count++;
      }
      return count;
    };
    expect([after(0), after(react - 1)]).toEqual([0, 0]);
    expect(after(react)).toBeGreaterThan(5);
  });
});

/** Jumps and dashes in the air as often as the test lets it, each out of an air blow as well. */
const flier: Trait = {
  air: { jump: true, dash: true },
  control(s, i, _input, x, z) {
    const f = s.fighters[i];
    if (f.y === 0) {
      f.memA = 0;
      return false;
    }
    if (f.memA === 0 && s.clock - f.jumpAt <= 12) {
      f.memA = 1;
      airJump(s, i);
      return true;
    }
    if (f.action !== 'dash' && f.dashCooldown === 0 && s.clock - f.dashAt <= 12) {
      airDash(s, i, x, z);
      return true;
    }
    return false;
  },
};

/** Plays a recipe at a foe who does nothing, and says how it went. */
function play(steps: string, change: Partial<typeof def> = {}, own: Trait = flier): { end: string; hits: MoveSlot[]; s: SimMatch; airJumps: number } {
  made(own, change);
  const s = fight(MADE, 1.5);
  s.fighters[1].slips = 0;
  const recipe = newRecipeRun(combo('', steps));
  const out = input();
  const hits: MoveSlot[] = [];
  let end = 'going';
  let airJumps = 0;
  for (let t = 0; t < 600 && end === 'going'; t++) {
    end = stepRecipe(recipe, s, 0, out);
    const events = step(s, out);
    hits.push(...of(events, 'hit').map((e) => e.move));
    airJumps += of(events, 'airJump').length;
  }
  return { end, hits, s, airJumps };
}

const UP: MoveSlot[] = ['light1', 'light2', 'light3', 'light4'];

describe('a combo with a jump or a dash in the air', () => {
  it.each(['jump', 'dash'])('goes on from a second %s with the air string, for one who can', (what) => {
    const steps = `light light light light jump light light ${what} light light`;
    made(flier);
    expect(recipeMoves(def, combo('', steps))).toEqual([...UP, 'air1', 'air2', 'air1', 'air2']);
    const { end, hits, airJumps } = play(steps);
    expect([end, airJumps]).toEqual(['done', 1]);
    expect(hits).toEqual([...UP, 'air1', 'air2', 'air1', 'air2']);
  });

  it.each(['jump', 'dash'])('is dropped by one who has no %s up there', (what) => {
    const { end, hits, airJumps } = play(`light light light light jump light light ${what} light light`, {}, {});
    expect([end, airJumps]).toEqual(['dropped', 0]);
    expect(hits).toEqual([...UP, 'air1', 'air2']);
  });

  it('still goes up after a launched foe with the first jump', () => {
    const { end, airJumps } = play('light light light light jump light light light heavy');
    expect([end, airJumps]).toEqual(['done', 0]);
  });
});

describe('a fourth blow in the air', () => {
  const longer = { routes: { ...ROUTES, air3: { light: 'air4', heavy: 'slam' } as const }, moves: { ...before.moves, air4: before.moves.air3! } };

  it('follows the third where the third leads to it, and leads into the slam', () => {
    const { end, hits } = play('light light light light jump light light light light heavy', longer);
    expect(end).toBe('done');
    expect(hits).toEqual([...UP, 'air1', 'air2', 'air3', 'air4', 'slam']);
  });

  it('counts as being in the air for what follows', () => {
    const { end, hits } = play('light light light light jump light light light light jump light', longer);
    expect(end).toBe('done');
    expect(hits.slice(-2)).toEqual(['air4', 'air1']);
  });
});

describe('the computer\'s throw', () => {
  /** How far off it stands when it reaches for someone who does nothing, and again after that reach has met nothing. */
  function reachedFrom(fighters: readonly [FighterId, FighterId]): number[] {
    const s = fight({ fighters }, 2.3);
    const brain = createCpu('hard', 1);
    const out = input();
    const from: number[] = [];
    for (let go = 0; go < 2; go++) {
      place(s, 2.3);
      brain.grabWalk = 50;
      for (let t = 0; t < 40 && from.length === go; t++) {
        brain.rest = 10_000;
        cpuInput(brain, s, 1, out);
        if (of(step(s, input(), out), 'grab').length) from.push(brain.grabAt);
      }
      // Out of the way of it.
      s.fighters[0].z = -8;
      for (let t = 0; t < 40; t++) {
        brain.rest = 10_000;
        cpuInput(brain, s, 1, out);
        step(s, input(), out);
      }
    }
    return from;
  }

  it('comes from as far as its fighter reaches', () => {
    made({}, { grab: { reach: 1.8, damage: 120 } });
    const [far, nearer] = reachedFrom(['tamsin', 'juno']);
    expect(far).toBeGreaterThan(1.5);
    expect(far).toBeLessThanOrEqual(1.65 + 1e-9);
    expect(nearer).toBeGreaterThan(1.3);
    expect(nearer).toBeLessThanOrEqual(far! - 0.15 + 1e-9);
  });

  it('comes from 1.15 m without a reach of their own', () => {
    expect(FIGHTERS.tamsin.grab).toBeUndefined();
    for (const from of reachedFrom(['juno', 'tamsin'])) {
      expect(from).toBeGreaterThan(1);
      expect(from).toBeLessThanOrEqual(1.15);
    }
  });
});

describe('what a move is written with', () => {
  it('takes a stand against the air', () => {
    expect(move(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'heavy', 1, 1, { antiAir: true }).antiAir).toBe(true);
  });
});
