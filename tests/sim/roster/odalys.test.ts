/** Odalys's own rules, and the computer that plays them. The numbers of the design and the brief are written out here. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, InputFrame, MoveSlot, PlayerIndex } from '../../../src/core/types';
import { enter, isFree, startAttack } from '../../../src/sim/actions';
import { METER_MAX, NO_BEAT, PERFECT_METER } from '../../../src/sim/constants';
import { createCpu, cpuInput } from '../../../src/sim/cpu';
import { profileOf } from '../../../src/sim/cpu-profile';
import { FIGHTERS } from '../../../src/sim/fighters';
import { stepMatch } from '../../../src/sim/match';
import { startRecipe, stepRecipe } from '../../../src/sim/recipe';
import type { SimFighter, SimMatch } from '../../../src/sim/state';
import { plan, ready } from '../../../src/sim/traits/odalys';
import { EVERYONE, fight, input, newMatch, of, until } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const special = input({ special: true });
const guard = input({ guard: true });
const grab = input({ guard: true, attack: true });

/** 156 beats a minute. */
const PERIOD = 3600 / 156;
/** Ticks from tick `t` to the nearest beat, as the game counts them. */
const beatAt = (t: number): number => Math.round(Math.round(t / PERIOD) * PERIOD - t);

interface Pair { s: SimMatch; me: SimFighter; foe: SimFighter; seat: PlayerIndex }

/** Odalys in `seat`, facing Juno (or another) `gap` metres away. */
function match(gap = 1.5, seat: PlayerIndex = 0, other: FighterId = 'juno'): Pair {
  const s = fight({ fighters: seat === 0 ? ['odalys', other] : [other, 'odalys'] }, gap);
  return { s, me: s.fighters[seat], foe: s.fighters[seat === 0 ? 1 : 0], seat };
}

/** One tick with this beat, Odalys's buttons first whichever seat they sit in. */
function act({ s, seat }: Pair, mine = input(), theirs = input(), beat = NO_BEAT): GameEvent[] {
  return [...stepMatch(s, seat === 0 ? [mine, theirs] : [theirs, mine], null, beat)];
}

function hold(p: Pair, ticks: number, mine = input(), theirs = input(), beat = NO_BEAT): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) events.push(...act(p, mine, theirs, beat));
  return events;
}

/** Starts `slot` and plays it out with the beat held at `beat`; the foe stands where the pair was made. */
function blow(p: Pair, slot: MoveSlot = 'light1', beat = 0, theirs = input(), ticks = 40): GameEvent[] {
  enter(p.me, 'idle');
  startAttack(p.me, slot);
  return hold(p, ticks, input(), theirs, beat);
}

/** Both back where they were and free, with nothing left of the last exchange. */
function again(p: Pair, gap = 1.5): void {
  hold(p, 60);
  for (const f of p.s.fighters) {
    enter(f, 'idle');
    f.vx = f.vy = f.vz = 0;
    f.y = 0;
    f.x = 0;
    f.comboHits = 0;
    f.hp = f.maxHp;
    f.meter = 0;
  }
  p.me.z = 0;
  p.foe.z = gap;
  p.me.facing = 0;
  p.foe.facing = Math.PI;
}

const flat = (p: Pair): number => Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z);

describe('the street organist', () => {
  it('has 1050 health, runs at 6.3, reaches about 2.1 and counts pipes', () => {
    const def = FIGHTERS.odalys;
    expect([def.maxHp, def.runSpeed, def.moves.light1!.reach, def.gauge, def.parry, def.strikes, def.throwsWeapon])
      .toEqual([1050, 6.3, 2.1, 'pipes', 'pipes', 'fist', false]);
  });

  it('has six combos under the names of the design, the short one first, one at the wall, two with the chord', () => {
    const { combos } = FIGHTERS.odalys;
    expect(combos.map((c) => c.name)).toEqual(['Prelude', 'Two-Step', 'Rising Scale', 'Off-Beat', 'Encore', 'Wall of Sound']);
    expect(combos.filter((c) => c.wall).map((c) => c.name)).toEqual(['Wall of Sound']);
    expect(combos.filter((c) => c.steps.includes('special')).map((c) => c.name)).toEqual(['Two-Step', 'Wall of Sound']);
    expect(new Set(combos.map((c) => c.steps.join())).size).toBe(6);
  });

  it('keeps its pipes through a lost round', () => {
    const p = match(1.5);
    expect(p.me.own).toBe(0);
    p.me.own = 5;
    p.me.hp = 0;
    act(p);
    expect([p.s.round, p.me.own]).toEqual([2, 5]);
  });
});

describe('a blow on the beat', () => {
  it('does 20% more, says so and lights a pipe within 4 ticks either side, from either seat', () => {
    for (const seat of SEATS) {
      for (const [beat, on] of [[0, true], [4, true], [-4, true], [5, false], [-5, false], [11, false], [NO_BEAT, false]] as const) {
        const p = match(1.5, seat);
        const [hit] = of(blow(p, 'light1', beat), 'hit');
        expect([hit!.damage, hit!.accent, p.me.own], `seat ${seat} beat ${beat}`).toEqual(on ? [28, 'beat', 1] : [23, undefined, 0]);
      }
    }
  });

  it('takes the beat of the tick the blow lands, not of the press or of the hit-stop after it', () => {
    for (const [landing, lit] of [[true, 1], [false, 0]] as const) {
      const p = match();
      startAttack(p.me, 'light1');
      // Ten ticks to the blow: on it the beat is given or withheld, and on all others the opposite.
      hold(p, 9, input(), input(), landing ? NO_BEAT : 0);
      act(p, input(), input(), landing ? 0 : NO_BEAT);
      expect(p.s.hitStop).toBeGreaterThan(0);
      hold(p, 20, input(), input(), landing ? NO_BEAT : 0);
      expect([p.me.own, p.foe.maxHp - p.foe.hp]).toEqual([lit, lit ? 28 : 23]);
    }
  });

  it('gives nothing to a blocked blow, and nothing to one a guard raised in time takes', () => {
    for (const seat of SEATS) {
      const blocked = match(1.5, seat);
      hold(blocked, 20, input(), guard);
      const events = blow(blocked, 'heavy2', 0, guard);
      expect(of(events, 'guarded')[0]!.damage).toBe(Math.round(44 * 0.08));
      expect(blocked.me.own).toBe(0);
      expect(blocked.foe.guardStamina).toBeCloseTo(100 - 44 * 0.35, 0);

      const parried = match(1.5, seat);
      startAttack(parried.me, 'light1');
      hold(parried, 5, input(), input(), 0);
      expect(of(hold(parried, 20, input(), guard, 0), 'perfectGuard')).toHaveLength(1);
      expect(parried.me.own).toBe(0);
    }
  });

  it('lights one pipe a beat: a blow within half a beat of the last one that lit is the same beat', () => {
    for (const [apart, pipes] of [[0, 1], [3, 1], [-3, 1], [11, 1], [-11, 1], [12, 2], [23, 2], [46, 2]] as const) {
      const p = match();
      p.me.own = 1;
      startAttack(p.me, 'light1');
      hold(p, 9);
      // The blow lands on the next tick, on the beat: that moment is `apart` after the one that lit the last pipe.
      p.me.memA = p.s.tick + 1 - apart;
      expect(of(act(p, input(), input(), 0), 'hit')).toHaveLength(1);
      expect(p.me.own, `${apart}`).toBe(pipes);
    }
  });

  it('holds seven at most and says so once, with the seventh', () => {
    for (const seat of SEATS) {
      const p = match(1.5, seat);
      const events: GameEvent[] = [];
      for (let n = 1; n <= 9; n++) {
        events.push(...blow(p, 'light1', 0));
        expect(p.me.own, `${n}`).toBe(Math.min(7, n));
        expect(of(events, 'ownFull').length).toBe(n < 7 ? 0 : 1);
        again(p);
      }
      expect(of(events, 'ownFull')).toEqual([{ type: 'ownFull', who: seat }]);
    }
  });

  it('costs nothing to be hit and two pipes to be thrown, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(1, seat);
      p.me.own = 3;
      enter(p.foe, 'idle');
      startAttack(p.foe, 'heavy1');
      expect(of(hold(p, 40), 'hit')).toHaveLength(1);
      expect(p.me.own).toBe(3);
      const events: GameEvent[] = [];
      for (const left of [1, 0]) {
        again(p, 1);
        events.push(...act(p, input(), grab, 0), ...hold(p, 60, input(), input(), 0));
        expect(p.me.own).toBe(left);
      }
      expect(of(events, 'thrown')).toHaveLength(2);
      expect(of(events, 'ownSpent')).toEqual([{ type: 'ownSpent', who: seat }]);
      again(p, 1);
      expect(of([...act(p, input(), grab), ...hold(p, 60)], 'ownSpent')).toHaveLength(0);
    }
  });

  it('counts nothing for their own throw', () => {
    const p = match(1);
    const events = [...act(p, grab, input(), 0), ...hold(p, 60, input(), input(), 0)];
    expect(of(events, 'thrown')[0]!.damage).toBe(90);
    expect(p.me.own).toBe(0);
  });

  it('counts for both when two blows meet on one tick', () => {
    const p = match(1.5);
    startAttack(p.me, 'light1');
    startAttack(p.foe, 'heavy1');
    p.foe.actionTick = FIGHTERS.juno.moves.heavy1!.startup - FIGHTERS.odalys.moves.light1!.startup;
    const hits = of(hold(p, 20, input(), input(), 0), 'hit');
    expect(hits.map((h) => h.by).sort()).toEqual([0, 1]);
    expect(p.me.own).toBe(1);
  });
});

describe('the perfect guard', () => {
  function parry(p: Pair): GameEvent[] {
    enter(p.me, 'idle');
    enter(p.foe, 'idle');
    startAttack(p.foe, 'heavy1');
    hold(p, 6);
    return hold(p, 20, guard);
  }

  it('lights two pipes, with no beat needed, and says when that fills them', () => {
    for (const seat of SEATS) {
      const p = match(1.5, seat);
      expect(of(parry(p), 'perfectGuard')).toHaveLength(1);
      expect([p.me.own, p.me.meter >= PERFECT_METER]).toEqual([2, true]);
      for (const [from, to, said] of [[4, 6, 0], [5, 7, 1], [6, 7, 1], [7, 7, 0]] as const) {
        again(p);
        p.me.own = from;
        const events = parry(p);
        expect([p.me.own, of(events, 'ownFull').length], `${from}`).toEqual([to, said]);
      }
    }
  });
});

describe('the Chord', () => {
  /** Plays the special and returns everything, the foe placed `dx`, `dz` from Odalys. */
  function chord(p: Pair, dx: number, dz: number, beat = NO_BEAT, theirs = input()): GameEvent[] {
    p.foe.x = p.me.x + dx;
    p.foe.z = p.me.z + dz;
    return [...act(p, special, theirs, beat), ...hold(p, 60, input(), theirs, beat)];
  }

  it('strikes all round to 2.6 m after 18 ticks for 45, pushes away and can be guarded', () => {
    const { startup, halfArc, reach, damage } = FIGHTERS.odalys.moves.special!;
    expect([startup, halfArc, reach, damage]).toEqual([18, Math.PI, 2.6, 45]);
    for (const [dx, dz] of [[0, 2], [0, -2], [2, 0], [-2, 0]] as const) {
      const p = match(6);
      const before = Math.hypot(dx, dz);
      const [hit] = of(chord(p, dx, dz), 'hit');
      expect([hit!.move, hit!.damage], `${dx} ${dz}`).toEqual(['special', 45]);
      expect(flat(p)).toBeGreaterThan(before + 0.5);
    }
    // 2.6 m and the foe's own 0.45.
    expect([3, 3.1].map((gap) => of(chord(match(6), 0, gap), 'hit').length)).toEqual([1, 0]);
    const guarded = match(2);
    hold(guarded, 20, input(), guard);
    expect(of(chord(guarded, 0, 2, NO_BEAT, guard), 'guarded')).toHaveLength(1);
  });

  it('waits 180 ticks, hit or miss, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      act(p, special);
      let waited = 1;
      while (!ready(p.s, seat) && waited < 400) {
        act(p);
        waited++;
      }
      expect(waited).toBe(180);
    }
  });

  it('is for the floor, and a press in the air is not saved for the landing', () => {
    const p = match(8);
    act(p, input({ jump: true }));
    hold(p, 10, input({ jump: true }));
    // Just before the landing, so that a saved press would still be good on the floor.
    for (let k = 0; k < 80 && !(p.me.vy < 0 && p.me.y < 0.5); k++) act(p);
    expect(p.me.y).toBeGreaterThan(0);
    act(p, special);
    expect(p.me.action).not.toBe('attack');
    const events = hold(p, 80);
    expect(of(events, 'swing')).toHaveLength(0);
  });

  it('gets no beat bonus and lights nothing, nor does what follows it in the same combo', () => {
    for (const seat of SEATS) {
      const p = match(1.2, seat);
      const [hit] = of(chord(p, 0, 1.2, 0), 'hit');
      expect([hit!.damage, hit!.accent, p.me.own]).toEqual([45, undefined, 0]);

      again(p, 1.2);
      p.me.specialCooldown = 0;
      startAttack(p.me, 'special');
      until(p.s, 'hit', 30);
      enter(p.me, 'idle');
      p.foe.x = p.me.x;
      p.foe.z = p.me.z + 1.2;
      p.foe.vx = p.foe.vz = 0;
      startAttack(p.me, 'light1');
      const [follow] = of(hold(p, 20, input(), input(), 0), 'hit');
      // Still the same combo: it has its bonus, but no pipe.
      expect([p.me.comboHits, follow!.accent, p.me.own]).toEqual([2, 'beat', 0]);

      again(p);
      blow(p, 'light1', 0);
      expect(p.me.own).toBe(1);
    }
  });

  it('is the full chord at seven pipes: 4.5 m, a launch, 95, and the pipes go out as it sounds', () => {
    const { startup, halfArc, reach, damage, strength } = FIGHTERS.odalys.moves.blast!;
    expect([startup, halfArc, reach, damage, strength]).toEqual([18, Math.PI, 4.5, 95, 'launch']);
    for (const seat of SEATS) {
      const p = match(6, seat);
      p.me.own = 7;
      p.foe.x = p.me.x;
      p.foe.z = p.me.z - 4.8;
      act(p, special, input(), 0);
      expect([p.me.move, p.me.specialCooldown > 170, p.me.own]).toEqual(['blast', true, 7]);
      hold(p, startup - 1, input(), input(), 0);
      expect(p.me.own).toBe(7);
      const events = hold(p, 10, input(), input(), 0);
      expect(of(events, 'ownSpent')).toEqual([{ type: 'ownSpent', who: seat }]);
      const [hit] = of(events, 'hit');
      expect([hit!.move, hit!.damage, hit!.accent, p.foe.action, p.me.own]).toEqual(['blast', 95, undefined, 'launched', 0]);
    }
    const whiff = match(12);
    whiff.me.own = 7;
    const events = chord(whiff, 0, 12);
    expect([of(events, 'hit').length, of(events, 'ownSpent').length, whiff.me.own]).toEqual([0, 1, 0]);
  });

  it('is the plain chord at six', () => {
    const p = match(2);
    p.me.own = 6;
    act(p, special);
    expect(p.me.move).toBe('special');
    hold(p, 40);
    expect(p.me.own).toBe(6);
  });

  it('keeps the pipes lit when the full chord is broken off before it sounds', () => {
    const p = match(1.5);
    p.me.own = 7;
    act(p, special);
    hold(p, 3);
    startAttack(p.foe, 'light1');
    const events = hold(p, 40);
    expect(of(events, 'hit')[0]!.by).toBe(1);
    expect([p.me.own, of(events, 'ownSpent').length]).toEqual([7, 0]);
  });

  it('keeps them lit through a throw-proof cinematic of the foe\'s that cuts it off', () => {
    const p = match(1.5);
    p.me.own = 7;
    act(p, special);
    p.s.ult = p.s.ultStore;
    Object.assign(p.s.ultStore, { owner: 1, tier: 'weak', duration: 150 });
    p.s.phase = 'ultCinematic';
    p.s.phaseTick = 0;
    enter(p.me, 'ultVictim');
    enter(p.foe, 'ultCast');
    hold(p, 160, input(), input(), 0);
    expect(p.me.own).toBe(7);
  });

  it('leaves seven lit while either ultimate window is open', () => {
    for (const whose of [0, 1] as const) {
      const p = match(5);
      p.me.own = 7;
      p.s.fighters[whose].meter = METER_MAX;
      const press = input({ ult: true });
      act(p, whose === 0 ? press : input(), whose === 1 ? press : input(), 0);
      expect(p.s.phase).toBe('ultWindow');
      hold(p, 30, input(), input(), 0);
      expect(p.me.own).toBe(7);
    }
  });
});

describe('the strings keep time', () => {
  /** Presses every `every` ticks, with the beat running so that the first blow lands on one. */
  function played(keys: readonly ('attack' | 'heavy')[], every: number, seat: PlayerIndex = 0): { at: number[]; accents: number; hits: number; own: number } {
    const p = match(0.95, seat);
    const at: number[] = [];
    let accents = 0;
    // The first blow takes ten or eleven ticks from its press, and its beat is set there.
    const start = p.s.tick + 1;
    const beatNow = (): number => beatAt(p.s.tick + 1 - start - FIGHTERS.odalys.moves[keys[0] === 'attack' ? 'light1' : 'heavy1']!.startup);
    for (let t = 0; t < 140; t++) {
      const frame = input();
      const key = keys[Math.floor(t / every)];
      if (key && t % every < 3) frame[key] = true;
      for (const e of of(act(p, frame, input(), beatNow()), 'hit')) {
        at.push(p.s.tick);
        if (e.accent === 'beat') accents++;
      }
    }
    return { at, accents, hits: at.length, own: p.me.own };
  }

  const STRINGS: readonly (readonly ('attack' | 'heavy')[])[] = [
    ['attack', 'attack', 'attack', 'attack'],
    ['attack', 'attack', 'heavy'],
    ['attack', 'attack', 'attack', 'heavy'],
    ['attack', 'heavy', 'heavy'],
    ['heavy', 'heavy', 'heavy'],
    ['heavy', 'attack', 'attack', 'heavy'],
  ];

  it('lands every blow of a string on a beat for a player who presses with the beat', () => {
    for (const keys of STRINGS) {
      for (const seat of SEATS) {
        const r = played(keys, 23, seat);
        expect([r.hits, r.accents, r.own], keys.join()).toEqual([keys.length, keys.length, keys.length]);
        const gaps = r.at.slice(1).map((t, k) => t - r.at[k]!);
        for (const gap of gaps) expect(Math.abs(gap - 23), `${keys.join()}: ${gaps.join()}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('runs ahead of the beat for a hand that hammers: the second blow comes early, after a jab too early for the beat', () => {
    for (const keys of STRINGS) {
      const r = played(keys, 2 * 3);
      expect(r.at[1]! - r.at[0]!, keys.join()).toBeLessThanOrEqual(20);
      // Behind a heavy blow the second still falls inside the window.
      if (keys[0] === 'attack') expect(r.accents, keys.join()).toBeLessThan(r.hits);
    }
  });

  it('does no more than 330 with any combo and every blow of it on the beat, and the first one 85 to 150', () => {
    for (const recipe of FIGHTERS.odalys.combos) {
      for (const v of EVERYONE) {
        const p = match(0.95, 0, v);
        if (recipe.wall) {
          p.me.z = 8;
          p.foe.z = 8.95;
        }
        const run = createCpu('hard', 1).run;
        startRecipe(run, recipe);
        let hits = 0;
        let damage = 0;
        for (let t = 0; t < 500; t++) {
          const out = input();
          const going = stepRecipe(run, p.s, 0, out) === 'going';
          if (hits > 0) p.foe.slips = 0;
          for (const e of of(act(p, out, hits > 0 ? guard : input(), 0), 'hit')) {
            hits++;
            damage += e.damage;
          }
          if (!going || (hits > 0 && isFree(p.foe))) break;
        }
        expect(hits, `${recipe.name} on ${v}`).toBeGreaterThanOrEqual(recipe.name === 'Prelude' ? 3 : 4);
        expect(damage, `${recipe.name} on ${v}`).toBeLessThanOrEqual(330);
        if (recipe.name === 'Prelude') {
          expect(damage).toBeGreaterThanOrEqual(85);
          expect(damage).toBeLessThanOrEqual(150);
        }
      }
    }
  });
});

describe('the computer that plays them', () => {
  const LEVELS: readonly Difficulty[] = ['easy', 'normal', 'hard'];

  /**
   * Rounds against each of the others: enough of them that the limits lie about two standard errors from what they measure, on normal
   * a little less.
   */
  const ROUNDS: Readonly<Record<Difficulty, number>> = { easy: 2, normal: 12, hard: 3 };

  /** The share of its blows of the hand that land on a beat, and the chords it sends. */
  function record(level: Difficulty): { share: number; special: number; blast: number } {
    let on = 0;
    let all = 0;
    const sent = { special: 0, blast: 0 };
    for (const v of EVERYONE) {
      for (let seed = 1; seed <= ROUNDS[level]; seed++) {
        const s = newMatch({ fighters: ['odalys', v], controllers: ['cpu', 'cpu'], roundsToWin: 1, seed });
        const brains = [createCpu(level, seed), createCpu('normal', seed + 9)] as const;
        const inputs: [InputFrame, InputFrame] = [input(), input()];
        for (let t = 0; t < 20000 && s.phase !== 'matchEnd'; t++) {
          cpuInput(brains[0], s, 0, inputs[0]);
          cpuInput(brains[1], s, 1, inputs[1]);
          for (const e of stepMatch(s, inputs, null, beatAt(s.tick + 1))) {
            if (e.type === 'hit' && e.by === 0 && e.move !== 'special' && e.move !== 'blast') {
              all++;
              if (e.accent === 'beat') on++;
            }
            if (e.type === 'swing' && e.who === 0 && (e.move === 'special' || e.move === 'blast')) sent[e.move]++;
          }
        }
      }
    }
    return { share: on / all, ...sent };
  }

  it('hits the beat by luck on easy, more often on normal and most on hard, and sends both chords', () => {
    const [easy, normal, hard] = LEVELS.map(record) as [ReturnType<typeof record>, ReturnType<typeof record>, ReturnType<typeof record>];
    // By luck it is 9 ticks in 23.
    expect(easy.share).toBeGreaterThan(0.25);
    expect(easy.share).toBeLessThan(0.45);
    expect(normal.share).toBeGreaterThan(0.4);
    expect(normal.share).toBeLessThan(0.55);
    expect(hard.share).toBeGreaterThan(0.62);
    for (const r of [normal, hard]) {
      expect(r.special).toBeGreaterThan(3);
      expect(r.blast).toBeGreaterThan(3);
    }
  });

  function think(level: Difficulty, p: Pair, seed = 1) {
    const brain = createCpu(level, seed);
    brain.rest = 0;
    const out = input();
    const used = plan(brain, p.s, p.seat, flat(p), out);
    return { brain, out, used };
  }

  it('never holds a blow back for more than 12 ticks, and not at all without a beat', () => {
    for (const level of ['normal', 'easy'] as const) {
      let longest = 0;
      let waits = 0;
      for (let beat = -11; beat <= 11; beat++) {
        for (let seed = 1; seed <= 40; seed++) {
          const p = match(1.5);
          p.s.beat = beat;
          const { brain } = think(level, p, seed);
          longest = Math.max(longest, brain.rest);
          if (brain.rest > 0) waits++;
        }
      }
      expect(longest).toBeLessThanOrEqual(12);
      expect(waits > 0).toBe(level === 'normal');
    }
    for (let seed = 1; seed <= 40; seed++) {
      const p = match(1.5);
      p.s.beat = NO_BEAT;
      expect(think('normal', p, seed).brain.rest).toBe(0);
    }
  });

  /** Whether any of forty computers sends the chord at this. */
  function chords(level: Difficulty, set: (p: Pair) => void, gap = 2): boolean {
    for (let seed = 1; seed <= 40; seed++) {
      const p = match(gap);
      set(p);
      if (think(level, p, seed).out.special) return true;
    }
    return false;
  }

  it('answers a step round it, a recovery, a rising and a jump only once it has seen them for long enough', () => {
    for (const level of LEVELS) {
      const { react } = profileOf(level, 'odalys');
      const step = (age: number) => (p: Pair): void => {
        enter(p.foe, 'sidestep');
        p.foe.actionTick = age;
      };
      expect([chords(level, step(react - 1)), chords(level, step(react))], level).toEqual([false, true]);

      // A heavy blow that has passed after 16 ticks and has 24 of recovery: the full chord is sent if it is seen and there is time.
      const whiff = (age: number) => (p: Pair): void => {
        p.me.own = 7;
        startAttack(p.foe, 'heavy2');
        p.foe.actionTick = age;
      };
      const def = FIGHTERS.juno.moves.heavy2!;
      const passed = def.startup + def.active;
      const seen = Math.max(passed, react);
      expect([chords(level, whiff(Math.max(passed, react) - 1)), chords(level, whiff(seen))], level).toEqual([false, passed + def.recovery - seen > 18]);

      const jump = (ago: number) => (p: Pair): void => {
        p.me.own = 7;
        p.foe.y = 1;
        p.foe.upLately = (1 << ago) - 1;
      };
      expect([chords(level, jump(react)), chords(level, jump(react + 4))], level).toEqual([false, true]);

      const rise = (age: number) => (p: Pair): void => {
        p.me.own = 7;
        enter(p.foe, 'getup');
        p.foe.actionTick = age;
      };
      // Begun 18 ticks before it sounds: no sooner than the fourteenth tick of getting up, and not before it has been seen.
      const from = Math.max(react, 14);
      expect([chords(level, rise(from - 1)), chords(level, rise(from))], level).toEqual([false, from <= 20]);
    }
  });

  it('keeps the full chord for a sure hit and leaves a foe who only stands near alone with it', () => {
    for (const level of LEVELS) {
      expect(chords(level, (p) => { p.me.own = 7; })).toBe(false);
      expect(chords(level, (p) => {
        p.me.own = 7;
        enter(p.foe, 'sidestep');
        p.foe.actionTick = 30;
      })).toBe(false);
    }
  });

  it('sends the plain chord at a foe still near when a string of its own is over', () => {
    for (const level of LEVELS) {
      let after = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const p = match(2);
        const brain = createCpu(level, seed);
        // It was in a blow of its own when it last looked, and is free now.
        brain.planA = 1;
        const out = input();
        plan(brain, p.s, 0, 2, out);
        if (out.special) after++;
      }
      expect(after, level).toBeGreaterThan(0);
      expect(chords(level, () => {}), level).toBe(false);
    }
  });

  it('plays the same match from either side of the same seed', () => {
    const run = (): string => {
      const s = newMatch({ fighters: ['odalys', 'odalys'], controllers: ['cpu', 'cpu'], seed: 5 });
      const brains = [createCpu('hard', 3), createCpu('hard', 4)] as const;
      const inputs: [InputFrame, InputFrame] = [input(), input()];
      for (let t = 0; t < 1500; t++) {
        cpuInput(brains[0], s, 0, inputs[0]);
        cpuInput(brains[1], s, 1, inputs[1]);
        stepMatch(s, inputs, null, beatAt(s.tick + 1));
      }
      return JSON.stringify(s.fighters.map((f) => [f.hp, f.own, f.x, f.z]));
    };
    expect(run()).toBe(run());
  });
});
