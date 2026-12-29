/** Tavi's own rules, and the computer that plays them. The numbers of the design and the brief are written out here. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, InputFrame, PlayerIndex } from '../../../src/core/types';
import { nextRandom } from '../../../src/core/math';
import { enter, evades, frames, isFree, moveDef, startAttack } from '../../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, METER_MAX } from '../../../src/sim/constants';
import { createCpu, cpuInput, type CpuBrain } from '../../../src/sim/cpu';
import { FIGHTERS } from '../../../src/sim/fighters';
import { stepMatch } from '../../../src/sim/match';
import { newRecipeRun, recipeMoves, stepRecipe } from '../../../src/sim/recipe';
import type { SimMatch } from '../../../src/sim/state';
import { plan } from '../../../src/sim/traits/tavi';
import { EVERYONE, fight, input, of, run, step } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;
const attack = input({ attack: true });
const special = input({ special: true });
const guard = input({ guard: true });
const slip = input({ slip: true });
const jump = input({ jump: true });
const both = input({ attack: true, guard: true });

interface Pair { s: SimMatch; me: SimMatch['fighters'][number]; foe: SimMatch['fighters'][number]; seat: PlayerIndex }

/** Tavi in `seat`, facing Juno (or another) `gap` metres away, after the first tick of the fight. */
function match(gap = 3, seat: PlayerIndex = 0, other: FighterId = 'juno'): Pair {
  const s = fight({ fighters: seat === 0 ? ['tavi', other] : [other, 'tavi'] }, gap);
  step(s);
  return { s, me: s.fighters[seat], foe: s.fighters[seat === 0 ? 1 : 0], seat };
}

function act({ s, seat }: Pair, mine = input(), theirs = input()): GameEvent[] {
  return seat === 0 ? step(s, mine, theirs) : step(s, theirs, mine);
}

function hold(p: Pair, ticks: number, mine = input(), theirs = input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) events.push(...act(p, mine, theirs));
  return events;
}

/** Steps until `done`, and says after how many ticks. */
function until(p: Pair, done: () => boolean, mine = input(), theirs = input()): number {
  for (let k = 1; k <= 300; k++) {
    act(p, mine, theirs);
    if (done()) return k;
  }
  throw new Error('never');
}

const flat = (p: Pair): number => Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z);
const paceEvents = (events: GameEvent[]): string[] => events.filter((e) => e.type === 'ownFull' || e.type === 'ownSpent').map((e) => e.type);

/** Above 70, and seen to be. */
function hot(p: Pair): void {
  p.me.own = 100;
  act(p);
}

/** The stick from side to side, which is running on the spot. */
function bob(p: Pair, ticks: number, theirs = input()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) events.push(...act(p, input({ moveX: k % 20 < 10 ? 1 : -1 }), theirs));
  return events;
}

describe('the courier', () => {
  it('has 850 health, runs at 8.2, reaches 1.9 and fills the pace on a perfect guard', () => {
    const def = FIGHTERS.tavi;
    expect([def.maxHp, def.runSpeed, def.moves.light1!.reach, def.gauge, def.parry, def.throwsWeapon, def.name])
      .toEqual([850, 8.2, 1.9, 'pace', 'pace', false, 'Tavi Fenn']);
    for (const other of Object.values(FIGHTERS)) {
      if (other.id === 'tavi') continue;
      expect(other.runSpeed, other.id).toBeLessThan(8.2);
      expect(other.maxHp, other.id).toBeGreaterThan(850);
      expect(other.moves.light1!.reach, other.id).toBeGreaterThanOrEqual(1.9);
    }
  });

  it('has six combos under the names of the design, one at the wall, two with the train', () => {
    const { combos } = FIGHTERS.tavi;
    expect(combos.map((c) => c.name)).toEqual(['Same Day', 'Return to Sender', 'Signed For', 'Second Attempt', 'Fragile', 'Doorstep']);
    expect(combos.filter((c) => c.wall).map((c) => c.name)).toEqual(['Doorstep']);
    expect(combos.filter((c) => c.steps.includes('special')).length).toBe(2);
    expect(new Set(combos.map((c) => c.steps.join())).size).toBe(6);
  });
});

describe('pace', () => {
  it('starts a match at 0 and keeps it through a lost round', () => {
    const p = match();
    expect(p.me.own).toBe(0);
    p.me.own = 40;
    p.me.hp = 0;
    act(p);
    expect([p.s.round, p.me.own]).toEqual([2, 40]);
  });

  it('gains 18 a second running, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      bob(p, 60);
      expect(p.me.own).toBeCloseTo(18, 5);
    }
  });

  it('gains 12 for a roll and 4 for a hop, short or full', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      act(p, guard);
      act(p, input({ guard: true, moveZ: seat === 0 ? 1 : -1 }));
      expect(p.me.action).toBe('roll');
      hold(p, 30);
      expect(p.me.own).toBe(12);
      for (const ticks of [1, 30]) {
        p.me.own = 0;
        hold(p, ticks, jump);
        hold(p, 45 - ticks);
        expect(p.me.own, `${ticks}`).toBe(4);
      }
    }
  });

  it('gains nothing by going up after someone', () => {
    const p = match(1.2);
    startAttack(p.me, 'light4');
    until(p, () => p.foe.action === 'launched');
    const before = p.me.own;
    until(p, () => p.me.action === 'jump', input({ jump: true }));
    expect(p.me.own).toBeLessThanOrEqual(before);
  });

  it('gains 5 for a blow that lands and 2 for a guarded one, from either seat', () => {
    for (const seat of SEATS) {
      for (const [theirs, gain] of [[input(), 5], [guard, 2]] as const) {
        const p = match(1.2, seat);
        hold(p, 10, input(), theirs);
        startAttack(p.me, 'light1');
        hold(p, 30, input(), theirs);
        expect(p.me.own, `${gain}`).toBe(gain);
      }
    }
  });

  it('drains at 60 a second once 60 ticks have gone by without any of these', () => {
    const p = match(8);
    p.me.own = 50;
    p.me.memA = 0;
    hold(p, 60);
    expect(p.me.own).toBe(50);
    act(p);
    expect(p.me.own).toBeCloseTo(49, 5);
    hold(p, 30);
    expect(p.me.own).toBeCloseTo(19, 5);
    hold(p, 30);
    expect(p.me.own).toBe(0);
    // Any of them starts the 60 ticks anew.
    p.me.own = 50;
    bob(p, 1);
    hold(p, 60);
    expect(p.me.own).toBeGreaterThanOrEqual(50);
  });

  it('loses 15 to a blow and 30 to a throw, and nothing to a guarded blow', () => {
    for (const seat of SEATS) {
      for (const [mine, theirs, left] of [[input(), attack, 35], [guard, attack, 50], [input(), both, 20]] as const) {
        const p = match(1.2, seat);
        hold(p, 10, mine);
        Object.assign(p.me, { own: 50, memA: 0 });
        act(p, mine, theirs);
        hold(p, 40, mine);
        expect(p.me.own, `${left}`).toBe(left);
      }
    }
  });

  it('comes to the same from either seat when a blow is given and taken on one tick', () => {
    for (const start of [0, 50, 98]) {
      const left = SEATS.map((seat) => {
        const p = match(1.2, seat);
        Object.assign(p.me, { own: start, memA: 0 });
        startAttack(p.me, 'light1');
        startAttack(p.foe, 'light1');
        p.foe.actionTick = 1;
        const events = hold(p, 6);
        expect(of(events, 'hit').length).toBe(2);
        return p.me.own;
      });
      expect(left[0]).toBe(left[1]);
      expect(left[0]).toBe(Math.max(0, Math.min(100, start + 5 - 15)));
    }
  });

  it('says it is full above 70 and spent only once down to 65', () => {
    const p = match(8);
    Object.assign(p.me, { own: 70, memA: 0 });
    expect(paceEvents(act(p))).toEqual([]);
    p.me.own = 70.3;
    expect(paceEvents(act(p))).toEqual(['ownFull']);
    p.me.own = 66;
    expect(paceEvents(act(p))).toEqual([]);
    p.me.own = 69;
    expect(paceEvents(act(p))).toEqual([]);
    p.me.own = 65;
    expect(paceEvents(act(p))).toEqual(['ownSpent']);
    p.me.own = 70;
    expect(paceEvents(act(p))).toEqual([]);
  });

  it('fills by bobbing on the spot, but not while the foe is down or the opener is out', () => {
    const p = match(8);
    const z = p.me.z;
    bob(p, 40);
    expect(Math.abs(p.me.z - z)).toBeLessThan(0.5);
    expect(p.me.own).toBeCloseTo(12, 5);
    for (const action of ['down', 'getup'] as const) {
      enter(p.foe, action);
      bob(p, 20);
      expect(p.me.own, action).toBeCloseTo(12, 5);
    }
    const q = match(8);
    q.foe.meter = METER_MAX;
    q.foe.controller = 'cpu';
    act(q, input(), input({ ult: true }));
    expect(q.s.phase).toBe('ultOpener');
    bob(q, 15);
    expect(q.me.own).toBe(0);
  });

  it('is full after a perfect guard, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(1.2, seat);
      startAttack(p.foe, 'heavy1');
      p.foe.actionTick = frames(p.foe, moveDef(p.foe, 'heavy1').startup) - 3;
      const events = [...act(p, guard), ...hold(p, 6, guard)];
      expect(of(events, 'perfectGuard').length).toBe(1);
      expect(p.me.own).toBe(100);
      expect(paceEvents(events)).toEqual(['ownFull']);
      // And stays that way long enough to be used.
      hold(p, 40);
      expect(p.me.own).toBe(100);
    }
  });
});

describe('above 70', () => {
  it('makes every swing 8% quicker and leaves recovery and the run alone', () => {
    for (const seat of SEATS) {
      const cold = match(8, seat);
      const quick = match(8, seat);
      hot(quick);
      startAttack(cold.me, 'heavy1');
      startAttack(quick.me, 'heavy1');
      expect([cold.me.haste, quick.me.haste]).toEqual([1, 1.08]);
      const left = (p: Pair): number => until(p, () => p.me.action !== 'attack');
      // Startup 10 is 9, the 4 active and 22 of recovery stay.
      expect([left(cold), left(quick)]).toEqual([36, 35]);
      for (const p of [cold, quick]) {
        const z = p.me.z;
        const dir = seat === 0 ? -1 : 1;
        hold(p, 30, input({ moveZ: dir }));
        const half = p.me.z;
        hold(p, 30, input({ moveZ: dir }));
        expect(Math.abs(p.me.z - half), `${z}`).toBeCloseTo(8.2 / 2, 5);
      }
    }
  });

  it('keeps a move at the speed it began with', () => {
    const p = match(8);
    hot(p);
    startAttack(p.me, 'heavy1');
    p.me.own = 0;
    act(p);
    expect(p.me.haste).toBe(1.08);
    expect(until(p, () => p.me.action !== 'attack')).toBe(34);
  });

  for (const pace of [0, 100]) {
    it(`connects every combo at pace ${pace}, from either seat`, () => {
      for (const recipe of FIGHTERS.tavi.combos) {
        for (const seat of SEATS) {
          const p = match(0.95, seat);
          if (recipe.wall) {
            p.foe.z = (seat === 0 ? 1 : -1) * (ARENA_RADIUS - 2);
            p.me.z = p.foe.z - (seat === 0 ? 0.95 : -0.95);
          }
          if (pace > 0) hot(p);
          const combo = newRecipeRun(recipe);
          const out = input();
          const hits: string[] = [];
          let free = 0;
          let result = 'going';
          for (let k = 0; k < 600 && result === 'going'; k++) {
            result = stepRecipe(combo, p.s, seat, out);
            if (result !== 'going') break;
            if (hits.length > 0) p.foe.slips = 0;
            const events = act(p, out, hits.length > 0 ? guard : input());
            hits.push(...of(events, 'hit').map((e) => e.move));
            free += of(events, 'guarded').length;
          }
          expect([recipe.name, result, free, hits]).toEqual([recipe.name, 'done', 0, recipeMoves(FIGHTERS.tavi, recipe)]);
          expect(p.foe.maxHp - p.foe.hp).toBeLessThanOrEqual(330);
        }
      }
    });
  }

  it('gives no string without end at the wall', () => {
    const choices = ['attack', 'attack', 'attack', 'attack', 'heavy', 'heavy', 'jump', 'dash', 'dash', 'special'] as const;
    let most = 0;
    let longest = 0;
    for (let seed = 1; seed <= 1200; seed++) {
      const s = fight({ fighters: ['tavi', 'juno'] });
      for (const f of s.fighters) f.z += LIMIT - 0.75;
      const [me, foe] = s.fighters;
      const holder = { rng: seed };
      const plan = new Map<string, (typeof choices)[number]>();
      const inputs: [InputFrame, InputFrame] = [input(), input({ guard: seed % 2 === 0 })];
      let now: (typeof choices)[number] = 'attack';
      let at = '';
      let last = -1;
      let down = false;
      let held = 0;
      for (let k = 0; k < 900; k++) {
        foe.hp = foe.maxHp;
        foe.slips = 0;
        s.timer = 5000;
        Object.assign(me, { own: 100, memA: 0, heat: 0 });
        const where = me.action === 'attack' ? me.move! : me.action === 'dash' ? 'dashing' : me.y > 0 ? 'jumping' : 'free';
        if (where !== at || me.actionTick < last) {
          now = plan.get(where) ?? choices[Math.floor(nextRandom(holder) * choices.length)]!;
          if (seed % 3 !== 0) plan.set(where, now);
          at = where;
        }
        last = where === 'free' ? -1 : me.actionTick;
        const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
        down = !down && s.hitStop === 0;
        Object.assign(inputs[0], input({ moveX: (foe.x - me.x) / d, moveZ: (foe.z - me.z) / d, [now]: down }));
        stepMatch(s, inputs, null);
        most = Math.max(most, me.comboHits);
        held = isFree(foe) ? 0 : held + 1;
        longest = Math.max(longest, held);
        if (held > 0) inputs[1].guard = true;
      }
    }
    expect(most).toBeGreaterThanOrEqual(8);
    expect(most).toBeLessThanOrEqual(15);
    expect(longest).toBeLessThanOrEqual(470);
  });
});

/** Guard down, and the stick from rest toward the foe (or away): a roll. */
function rollNow(p: Pair, way = 1): void {
  act(p, guard);
  act(p, input({ guard: true, moveZ: way * (p.seat === 0 ? 1 : -1) }));
}

/** Holds guard and presses the direction on every other tick, as fast as anyone can ask for a roll. */
function mashRoll(p: Pair, k: number): InputFrame {
  const toward = Math.sign(p.foe.z - p.me.z) || 1;
  const along = Math.sign(p.foe.x - p.me.x);
  const d = Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z) || 1;
  return k % 2 === 0 ? guard
    : input({ guard: true, moveX: along === 0 ? 0 : (p.foe.x - p.me.x) / d, moveZ: along === 0 ? toward : (p.foe.z - p.me.z) / d });
}

describe('the short roll', () => {
  it('costs no guard stamina and takes 22 ticks, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      p.me.guardStamina = 0;
      p.me.guardBroken = true;
      rollNow(p);
      expect(p.me.action).toBe('roll');
      expect(p.me.guardStamina).toBeLessThan(5);
      expect(until(p, () => p.me.action !== 'roll')).toBe(22);
    }
  });

  it('ends in any attack from tick 18 and no sooner', () => {
    for (const mine of [attack, input({ heavy: true }), special]) {
      const p = match(8);
      rollNow(p);
      hold(p, 4);
      // Pressed early it is remembered; it is taken up on tick 18.
      hold(p, 8);
      act(p, mine);
      hold(p, 4);
      expect([p.me.action, p.me.actionTick]).toEqual(['roll', 17]);
      act(p);
      expect(p.me.action).toBe('attack');
    }
  });

  it('is safe on ticks 3 to 19, as everybody is', () => {
    const p = match(8);
    rollNow(p);
    const safe: number[] = [];
    do {
      if (evades(p.me, FIGHTERS.juno.moves.light1!)) safe.push(p.me.actionTick);
      act(p);
    } while (p.me.action === 'roll');
    expect(safe).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });

  it('cannot follow another at once: 6 ticks between them can be hit, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      let open = 0;
      const gaps: number[] = [];
      let rolls = 0;
      let was = false;
      for (let k = 0; k < 600; k++) {
        act(p, mashRoll(p, k));
        const safe = evades(p.me, FIGHTERS.juno.moves.light1!);
        if (!safe) open++;
        if (safe && !was && rolls++ > 0) gaps.push(open);
        if (safe) open = 0;
        was = safe;
      }
      expect(rolls).toBeGreaterThan(10);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(6);
    }
  });

  it('keeps a press made just after one and rolls when 10 ticks are over', () => {
    const p = match(8);
    rollNow(p);
    until(p, () => p.me.action !== 'roll', guard);
    hold(p, 2, guard);
    act(p, input({ guard: true, moveZ: -1 }));
    expect(p.me.action).not.toBe('roll');
    expect(3 + until(p, () => p.me.action === 'roll', guard)).toBe(10);
  });

  it('forgets that press once a blow has hold of them', () => {
    const p = match(8);
    rollNow(p);
    until(p, () => p.me.action !== 'roll', guard);
    act(p, input({ guard: true, moveZ: -1 }));
    enter(p.me, 'hit');
    p.me.stun = 12;
    hold(p, 11, guard);
    expect(p.me.action).toBe('hit');
    for (let k = 0; k < 30; k++) {
      act(p, guard);
      expect(p.me.action).not.toBe('roll');
    }
  });

  const wayOf = (p: Pair): number => (p.seat === 0 ? 1 : -1);
  const ask = (p: Pair): InputFrame => input({ guard: true, moveZ: wayOf(p) });

  /** A roll, and the next one asked for `later` ticks after its end: too soon, so the press is kept. */
  function askEarly(p: Pair, later: number): void {
    rollNow(p);
    until(p, () => p.me.action !== 'roll', guard);
    hold(p, later - 1, guard);
    act(p, ask(p));
    expect(p.me.action).toBe('guard');
  }

  it('forgets that press for a heavy, a throw that misses or lands, and a guarded blow that come after it', () => {
    const near = (p: Pair, gap: number) => { p.foe.z = p.me.z + wayOf(p) * gap; };
    const since: readonly [string, string, (p: Pair) => void][] = [
      ['a heavy', 'attack', (p) => { act(p, input({ heavy: true, guard: true })); }],
      ['a throw that misses', 'grab', (p) => { act(p, both); }],
      ['a throw that lands', 'throwing', (p) => {
        near(p, 0.95);
        act(p, both);
        until(p, () => p.me.action === 'throwing', guard);
      }],
      ['a guarded blow', 'guardHit', (p) => {
        near(p, 1.2);
        startAttack(p.foe, 'light1');
        p.foe.actionTick = moveDef(p.foe, 'light1').startup - 1;
        act(p, guard);
      }],
    ];
    const rolled: string[] = [];
    for (const seat of SEATS) {
      for (const later of [1, 4, 8]) {
        for (const [name, state, then] of since) {
          const p = match(9, seat);
          askEarly(p, later);
          then(p);
          expect(p.me.action, name).toBe(state);
          if (of(hold(p, 90, guard), 'roll').length > 0) rolled.push(`${name}, ${later} ticks after a roll, seat ${seat}`);
        }
      }
    }
    expect(rolled).toEqual([]);
  });

  it('keeps one made after a guarded blow, as everybody does', () => {
    const p = match(9);
    rollNow(p);
    until(p, () => p.me.action !== 'roll', guard);
    p.foe.z = p.me.z + 1.2;
    startAttack(p.foe, 'light1');
    p.foe.actionTick = moveDef(p.foe, 'light1').startup - 1;
    act(p, guard);
    expect(p.me.action).toBe('guardHit');
    while (p.s.hitStop > 0) act(p, guard);
    act(p, ask(p));
    expect(p.me.action).toBe('guardHit');
    expect(of(hold(p, 20, guard), 'roll')).toHaveLength(1);
  });

  it('takes a newer press over an older one: one roll, on the first tick the gap allows', () => {
    for (const seat of SEATS) {
      // The first alone is too old by then.
      for (const again of [[], [2], [4], [6], [2, 4, 6]]) {
        const p = match(9, seat);
        rollNow(p);
        until(p, () => p.me.actionTick === 16, guard);
        act(p, ask(p));
        expect([p.me.action, p.me.actionTick]).toEqual(['roll', 17]);
        until(p, () => p.me.action !== 'roll', guard);
        const rolls: number[] = [];
        for (let k = 1; k <= 80; k++) if (of(act(p, again.includes(k) ? ask(p) : guard), 'roll').length > 0) rolls.push(k);
        expect(rolls, `${again.join()} seat ${seat}`).toEqual(again.length > 0 ? [10] : []);
      }
    }
  });

  it('is caught by a throw in the safe ticks of a roll', () => {
    for (const seat of SEATS) {
      let caught = 0;
      for (let at = 0; at < 14; at++) {
        const p = match(1, seat);
        const way = seat === 0 ? 1 : -1;
        // Backed into the wall, so that rolling away goes nowhere.
        p.me.z = -way * LIMIT;
        p.foe.z = p.me.z + way;
        let safe = false;
        for (let k = 0; k < 40; k++) {
          const was = p.me.action === 'roll' && p.me.actionTick >= 3 && p.me.actionTick < 19;
          act(p, k === 1 ? input({ guard: true, moveZ: -way }) : guard, k === at ? both : input());
          if (was && p.me.action === 'held') safe = true;
        }
        if (safe) caught++;
      }
      expect(caught).toBeGreaterThan(0);
    }
  });

  it('does not keep the computer off: someone who only rolls loses the round', () => {
    for (const seat of SEATS) {
      for (const seed of [1, 2, 3]) {
        const p = match(5, seat);
        p.s.config.roundsToWin = 1;
        const brain = createCpu('normal', seed);
        const out = input();
        for (let k = 0; k < 90 * 60 + 2000 && p.s.wins[0] + p.s.wins[1] === 0; k++) {
          cpuInput(brain, p.s, seat === 0 ? 1 : 0, out);
          act(p, mashRoll(p, k), out);
        }
        expect(p.s.wins, `seat ${seat} seed ${seed}`).toEqual(seat === 0 ? [0, 1] : [1, 0]);
        expect(p.me.hp).toBeLessThan(p.me.maxHp);
      }
    }
  });
});

interface Ride { events: GameEvent[]; ticks: number; path: { x: number; z: number }[] }

/** Presses special and follows the train until it strikes or the move is over. */
function ride(p: Pair, theirs = input(), limit = 100): Ride {
  const events = act(p, special, theirs);
  const path = [{ x: p.me.x, z: p.me.z }];
  let ticks = 0;
  while (ticks < limit && p.me.action === 'attack' && of(events, 'hit').length + of(events, 'guarded').length === 0) {
    events.push(...act(p, input(), theirs));
    path.push({ x: p.me.x, z: p.me.z });
    ticks++;
  }
  return { events, ticks, path };
}

describe('Through Train', () => {
  it('runs through the foe and strikes from 1.1 m behind for 55, holding 6 ticks longer than a heavy blow, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(3, seat);
      const way = seat === 0 ? 1 : -1;
      const foeZ = p.foe.z;
      const { events } = ride(p);
      const [hit] = of(events, 'hit');
      expect([hit!.damage, hit!.accent, hit!.move]).toEqual([55, 'behind', 'special']);
      expect((p.me.z - foeZ) * way).toBeCloseTo(1.1, 5);
      expect(Math.cos(p.me.facing) * way).toBeCloseTo(-1, 5);
      expect(p.foe.stun).toBe(FIGHTERS.tavi.moves.heavy1!.hitstun + 6);
      expect(p.foe.stun).toBe(32);
    }
  });

  it('starts after 12 ticks, 11 above 70, and covers 26 m a second', () => {
    for (const [pace, startup] of [[0, 12], [100, 11]] as const) {
      const p = match(5);
      if (pace > 0) hot(p);
      const z = p.me.z;
      act(p, special);
      expect(until(p, () => p.me.z !== z)).toBe(startup);
      const before = p.me.z;
      act(p);
      expect(p.me.z - before).toBeCloseTo(26 / 60, 5);
    }
  });

  it('leaves time for a light string', () => {
    const p = match(3);
    ride(p);
    const hits: string[] = [];
    for (let k = 0; k < 60 && hits.length < 3; k++) {
      p.foe.slips = 0;
      const events = act(p, k % 4 === 0 ? attack : input(), guard);
      expect(of(events, 'guarded').length).toBe(0);
      hits.push(...of(events, 'hit').map((e) => e.move));
    }
    expect(hits).toEqual(['light1', 'light2', 'light3']);
  });

  it('runs all 6 m when nobody is there, and stops with 16 ticks of recovery', () => {
    for (const seat of SEATS) {
      const p = match(9, seat);
      const way = seat === 0 ? 1 : -1;
      const z = p.me.z;
      act(p, special);
      until(p, () => (p.me.z - z) * way >= 6 - 1e-6);
      expect((p.me.z - z) * way).toBeCloseTo(6, 5);
      expect(until(p, () => p.me.action !== 'attack')).toBe(16);
      expect((p.me.z - z) * way).toBeCloseTo(6, 5);
    }
  });

  it('is stopped in front by a guard raised toward Tavi, which leaves them open for 24 ticks and more', () => {
    for (const seat of SEATS) {
      const p = match(4, seat);
      hold(p, 20, input(), guard);
      const foeZ = p.foe.z;
      const hp = p.foe.hp;
      const { events } = ride(p, guard);
      expect(of(events, 'hit').length).toBe(0);
      expect(of(events, 'guarded').length).toBe(1);
      expect(hp - p.foe.hp).toBe(Math.round(55 * 0.08));
      expect((foeZ - p.me.z) * (seat === 0 ? 1 : -1)).toBeCloseTo(1, 5);
      expect(until(p, () => p.me.action !== 'attack', input(), guard)).toBeGreaterThanOrEqual(24);
    }
  });

  it('gives whoever guards a full string', () => {
    for (const seat of SEATS) {
      const p = match(4, seat);
      hold(p, 20, input(), guard);
      ride(p, guard);
      const hits: string[] = [];
      for (let k = 0; k < 80 && hits.length < 3; k++) {
        p.me.slips = 0;
        hits.push(...of(act(p, input(), k % 4 === 0 ? attack : input()), 'hit').map((e) => e.move));
      }
      expect(hits).toEqual(['light1', 'light2', 'light3']);
      expect(p.me.hp).toBeLessThan(p.me.maxHp);
    }
  });

  it('is staggered by a perfect guard like any blow', () => {
    for (const seat of SEATS) {
      const p = match(4, seat);
      act(p, special);
      // Raised as the run arrives.
      until(p, () => flat(p) < 1.9);
      const events = [...act(p, input(), guard), ...hold(p, 3, input(), guard)];
      expect(of(events, 'perfectGuard').length).toBe(1);
      expect([p.me.action, p.me.stun]).toEqual(['stagger', 45]);
    }
  });

  it('does not push either apart on the way through', () => {
    const p = match(3);
    const foeZ = p.foe.z;
    ride(p);
    expect(p.foe.x).toBe(0);
    expect(p.me.x).toBe(0);
    expect(foeZ).toBeGreaterThan(0);
  });

  it('runs under someone in the air', () => {
    for (const action of ['jump', 'launched', 'splat'] as const) {
      const p = match(3);
      act(p, special);
      hold(p, 11);
      enter(p.foe, action);
      Object.assign(p.foe, { y: 1.5, vy: 3 });
      const events = hold(p, 20);
      expect(of(events, 'hit').length, action).toBe(0);
      expect(p.me.z).toBeCloseTo(-1.5 + 6, 5);
    }
  });

  it('misses whoever sidesteps or rolls at the right moment', () => {
    for (const [name, way] of [['sidestep', input({ guard: true, moveX: 1 })], ['roll', input({ guard: true, moveZ: -1 })]] as const) {
      let missed = 0;
      for (let at = 0; at < 24; at++) {
        const p = match(4);
        act(p, special);
        const events: GameEvent[] = [];
        for (let k = 1; k < 60; k++) events.push(...act(p, input(), k < at ? input() : k === at ? guard : k === at + 1 ? way : input()));
        if (of(events, 'hit').length + of(events, 'guarded').length === 0) missed++;
      }
      expect(missed, name).toBeGreaterThanOrEqual(3);
    }
  });

  it('runs past someone who is safe in a sidestep or a roll as it gets there', () => {
    for (const action of ['sidestep', 'roll'] as const) {
      const p = match(4);
      act(p, special);
      until(p, () => flat(p) < 1.6);
      enter(p.foe, action);
      p.foe.actionTick = 4;
      expect(evades(p.foe, FIGHTERS.tavi.moves.special!), action).toBe(true);
      const events = hold(p, 30);
      expect(of(events, 'hit').length + of(events, 'guarded').length, action).toBe(0);
    }
  });

  it('is held by the cardboard it runs into, as a blow of the hand is', () => {
    for (const seat of SEATS) {
      const p = match(6, seat, 'nell');
      const way = seat === 0 ? 1 : -1;
      Object.assign(p.foe, { doubleX: 0, doubleZ: p.me.z + way * 2.5, doubleTicks: 300, memC: 1 });
      const events = [...act(p, special), ...hold(p, 16)];
      expect(of(events, 'doubleGone').map((e) => e.struck)).toEqual([true]);
      expect(p.me.caught).toBeGreaterThan(0);
      expect((p.me.z - p.foe.doubleZ) * way).toBeLessThan(0);
      expect(of(events, 'hit').length).toBe(0);
    }
  });

  it('can be had again 120 ticks after it began, and not before', () => {
    const p = match(9);
    act(p, special);
    hold(p, 107);
    // Remembered for 12 ticks, so it is taken up on the first that it can be.
    act(p, special);
    hold(p, 11);
    expect(p.me.action).not.toBe('attack');
    act(p);
    expect([p.me.action, p.me.move, p.me.actionTick]).toEqual(['attack', 'special', 0]);
  });

  it('is for the floor: a press in the air is not saved for the landing', () => {
    const p = match(8);
    hold(p, 20, jump);
    hold(p, 18);
    expect(p.me.y).toBeGreaterThan(0);
    act(p, special);
    hold(p, 40);
    expect(p.me.move).toBeNull();
    expect(p.me.z).toBeCloseTo(-4, 5);
  });

  it('strikes from behind also when it starts closer than 1.1 m', () => {
    for (const gap of [0.9, 1, 1.05]) {
      const p = match(gap);
      const foeZ = p.foe.z;
      const [hit] = of(ride(p).events, 'hit');
      expect(hit!.accent, `${gap}`).toBe('behind');
      expect(p.me.z - foeZ).toBeCloseTo(1.1, 5);
    }
  });

  it('ends at the wall, never inside the foe and never outside the court', () => {
    for (const seat of SEATS) {
      for (const room of [0, 0.3, 0.6, 0.9, 1.1, 2]) {
        for (const gap of [0.9, 2, 4]) {
          const p = match(gap, seat);
          const way = seat === 0 ? 1 : -1;
          p.foe.z = way * (LIMIT - room);
          p.me.z = p.foe.z - way * gap;
          const { events } = ride(p);
          const what = `room ${room} gap ${gap}`;
          expect(of(events, 'hit').length, what).toBe(1);
          expect(Math.hypot(p.me.x, p.me.z), what).toBeLessThanOrEqual(LIMIT + 1e-6);
          expect(flat(p), what).toBeGreaterThanOrEqual(0.9 - 1e-6);
          // Behind them where there is room for two bodies, in front where there is not.
          expect(of(events, 'hit')[0]!.accent, what).toBe(room >= 0.9 ? 'behind' : undefined);
        }
      }
    }
  });

  /** The longest honest run: 6 m and the 1.1 m past someone met at the end of them, at 26 m/s. */
  const LONGEST = Math.ceil((6 + 1.1) / (26 / 60));

  interface Chase { events: GameEvent[]; ran: number; out: number; near: number }

  /**
   * The train against a foe who holds the stick this way: for how many ticks it ran, how far out anyone came, and how near the two
   * were as the blow landed.
   */
  function chaseDown(p: Pair, theirs: InputFrame): Chase {
    const c: Chase = { events: act(p, special, theirs), ran: 0, out: 0, near: Infinity };
    for (let k = 1; k < 900 && p.me.action === 'attack'; k++) {
      const frozen = p.s.hitStop > 0;
      const now = act(p, input(), theirs);
      c.events.push(...now);
      if (of(now, 'hit').length > 0) c.near = flat(p);
      // The count of the move stands while the run lasts.
      if (!frozen && p.me.move === 'special' && p.me.actionTick === 12) c.ran++;
      c.out = Math.max(c.out, Math.hypot(p.me.x, p.me.z), Math.hypot(p.foe.x, p.foe.z));
    }
    return c;
  }

  it('stops in front of someone it has caught who gets to the wall, and strikes from there', () => {
    expect(LONGEST).toBe(17);
    for (const seat of SEATS) {
      const way = seat === 0 ? 1 : -1;
      const p = match(3, seat);
      p.foe.z = way * (LIMIT - 2.6);
      p.me.z = p.foe.z - way * 1.2;
      const events = act(p, special, input({ moveZ: way }));
      for (let k = 1; k < 60 && of(events, 'hit').length === 0; k++) events.push(...act(p, input(), input({ moveZ: k < 40 ? way : 0 })));
      const [hit] = of(events, 'hit');
      expect([hit?.move, hit?.damage, hit?.accent], `seat ${seat}`).toEqual(['special', 55, undefined]);
      // In front of them, not in them, on the very tick of the blow.
      expect((p.foe.z - p.me.z) * way).toBeGreaterThanOrEqual(0.9 - 1e-6);
      expect(Math.hypot(p.me.x, p.me.z)).toBeLessThanOrEqual(LIMIT + 1e-6);
      expect(until(p, () => p.me.action !== 'attack')).toBeLessThan(30);
    }
  });

  it('is over in time wherever the foe runs at the wall, with both in the court and apart', () => {
    const wrong: string[] = [];
    for (const id of EVERYONE) {
      for (const seat of SEATS) {
        const way = seat === 0 ? 1 : -1;
        for (const [name, stick] of [['to the wall', { moveZ: way }], ['sideways', { moveX: 1 }], ['at Tavi', { moveZ: -way }]] as const) {
          for (const room of [0, 0.5, 1, 1.5, 2, 2.6, 3.2]) {
            for (const gap of [0.9, 1.2, 2.2, 3.5]) {
              const p = match(gap, seat, id);
              p.foe.z = way * (LIMIT - room);
              p.me.z = p.foe.z - way * gap;
              const { events, ran, out, near } = chaseDown(p, input(stick));
              const what = `${id} ${name}, room ${room} gap ${gap} seat ${seat}`;
              if (p.me.action === 'attack' || ran > LONGEST) wrong.push(`${what}: ran ${ran}`);
              if (out > LIMIT + 1e-6) wrong.push(`${what}: ${out} out`);
              if (Math.min(near, flat(p)) < 0.9 - 2e-3) wrong.push(`${what}: ${near} and ${flat(p)} apart`);
              // Someone it can get to, in its 6 m, does not get out of the blow by running straight on.
              if (name !== 'sideways' && gap + room < 6 && of(events, 'hit').length !== 1) wrong.push(`${what}: no blow`);
            }
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('stops 1 m short of someone it does not get to or who lies at the end of it, and pushes nobody', () => {
    const cases = [
      ...[6.02, 6.2, 6.4, 6.6, 6.9].map((gap) => [gap, 'idle'] as const),
      ...[5.3, 5.7, 6.2, 6.6].map((gap) => [gap, 'down'] as const),
    ];
    for (const seat of SEATS) {
      for (const [gap, action] of cases) {
        const p = match(gap, seat);
        const what = `${action} ${gap} seat ${seat}`;
        const events = act(p, special);
        if (action === 'down') enter(p.foe, 'down');
        const from = p.foe.z;
        let still = 0;
        let last = p.me.z;
        while (p.me.action === 'attack') {
          events.push(...act(p));
          still = p.me.z === last ? still + 1 : 0;
          last = p.me.z;
          expect(Math.abs(p.foe.z - from), what).toBeLessThan(1e-9);
        }
        expect(of(events, 'hit').length + of(events, 'guarded').length, what).toBe(0);
        expect(flat(p), what).toBeCloseTo(1, 5);
        expect(still, what).toBe(16);
      }
    }
  });

  it('stops where it is when the round is over, on time or by its own blow', () => {
    for (const seat of SEATS) {
      const p = match(9, seat);
      p.s.config.roundsToWin = 1;
      // Behind on health, so the clock decides it.
      p.me.hp -= 1;
      act(p, special);
      until(p, () => p.me.actionTick === 12);
      hold(p, 3);
      p.s.timer = 1;
      expect(of(act(p), 'timeUp')).toHaveLength(1);
      const at = p.me.z;
      hold(p, 30);
      expect(Math.abs(p.me.z - at), `time, seat ${seat}`).toBeLessThan(1e-9);
      const q = match(3, seat);
      q.s.config.roundsToWin = 1;
      q.foe.hp = 1;
      expect(of(ride(q).events, 'ko')).toHaveLength(1);
      const there = q.me.z;
      hold(q, 30);
      expect(Math.abs(q.me.z - there), `knockout, seat ${seat}`).toBeLessThan(1e-9);
    }
  });

  it('stops at the wall with nobody there', () => {
    const p = match(3);
    p.me.z = LIMIT - 2;
    p.foe.z = -10;
    p.me.facing = 0;
    startAttack(p.me, 'special');
    p.foe.x = 0;
    p.foe.z = LIMIT - 5;
    p.me.facing = 0;
    p.me.actionTick = 12;
    p.me.memC = 4;
    hold(p, 12);
    expect(p.me.z).toBeCloseTo(LIMIT, 5);
  });

  it('runs on past a foe who slips away behind it', () => {
    const p = match(4);
    act(p, special);
    enter(p.foe, 'hit', 60);
    hold(p, 12);
    const events = act(p, input(), slip);
    events.push(...hold(p, 30));
    expect(of(events, 'slip').length).toBe(1);
    expect(of(events, 'hit').length).toBe(0);
    expect(p.me.z).toBeCloseTo(-2 + 6, 5);
  });

  it('keeps two who run at each other apart and in the court, alike from either seat', () => {
    for (const gap of [0.9, 2, 4, 7]) {
      const s = fight({ fighters: ['tavi', 'tavi'] }, gap);
      step(s);
      step(s, special, special);
      run(s, 60);
      const [a, b] = s.fighters;
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${gap}`).toBeGreaterThanOrEqual(0.9 - 1e-6);
      for (const f of s.fighters) expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(LIMIT + 1e-6);
      expect(a.z, `${gap}`).toBeCloseTo(-b.z, 5);
      expect(a.hp).toBe(b.hp);
    }
  });

  it('is stopped by a blow that meets it', () => {
    const p = match(5);
    act(p, special);
    hold(p, 14);
    startAttack(p.foe, 'light1');
    p.foe.actionTick = 5;
    const events = hold(p, 10);
    expect(of(events, 'hit').map((e) => e.by)).toEqual([p.seat === 0 ? 1 : 0]);
    expect(p.me.action).not.toBe('attack');
  });
});

/** A match of Tavi against `other`, both played by the computer: also while one of them lies and gets up after a lost round. */
function playOut(level: Difficulty, seed: number, seat: PlayerIndex, other: FighterId, watch: (p: Pair, events: GameEvent[]) => void): Pair {
  const p = match(7, seat, other);
  p.me.controller = p.foe.controller = 'cpu';
  const brains: [CpuBrain, CpuBrain] = [createCpu(level, seed), createCpu(level, seed + 100)];
  const out: [InputFrame, InputFrame] = [input(), input()];
  for (let k = 0; k < 40000 && p.s.phase !== 'matchEnd'; k++) {
    cpuInput(brains[0], p.s, 0, out[0]);
    cpuInput(brains[1], p.s, 1, out[1]);
    watch(p, step(p.s, out[0], out[1]));
  }
  return p;
}

interface Habits { full: number; still: number; looks: number; gap: number; hops: number; rolls: number; trains: number; fighting: number; timeUps: number }

function habits(level: Difficulty): Habits {
  const h: Habits = { full: 0, still: 0, looks: 0, gap: 0, hops: 0, rolls: 0, trains: 0, fighting: 0, timeUps: 0 };
  let attacks = 0;
  for (const [n, other] of (['juno', 'tamsin', 'ibo', 'sable', 'quill', 'marlo'] as const).entries()) {
    const seat = SEATS[n % 2]!;
    let still = 0;
    playOut(level, n + 1, seat, other, ({ s, me }, events) => {
      // A blow that lands stops the clock on the tick it swings, so what happened is counted first.
      for (const e of events) {
        if ('who' in e && e.who === seat) {
          if (e.type === 'jump') h.hops++;
          if (e.type === 'roll') h.rolls++;
          if (e.type === 'swing' && e.move === 'special') h.trains++;
          if (e.type === 'swing') attacks++;
        }
        if (e.type === 'timeUp') h.timeUps++;
        if (e.type === 'ownFull' && e.who === seat) h.full++;
      }
      if (s.phase !== 'fight' || s.hitStop > 0) return;
      h.fighting++;
      const standing = (me.action === 'idle' || me.action === 'guard') && Math.hypot(me.vx, me.vz) < 0.5;
      still = standing ? still + 1 : 0;
      h.still = Math.max(h.still, still);
      if (still === 31) h.looks++;
    });
  }
  h.gap = h.fighting / 60 / attacks;
  return h;
}

describe('the computer as Tavi', () => {
  const normal = habits('normal');
  const hard = habits('hard');
  const easy = habits('easy');

  it('never stands still for longer than one guard is held on normal and hard', () => {
    // A guard it has decided on is up to 40 ticks long (cpu-defend), and standing in it counts here.
    expect(normal.still).toBeLessThanOrEqual(40);
    expect(hard.still).toBeLessThanOrEqual(40);
  });

  it('stops often on easy and looks around', () => {
    expect(easy.looks).toBeGreaterThan(20);
  });

  it('comes by hop and by roll, sends the train, and attacks at least every 4 s', () => {
    for (const h of [normal, hard]) {
      expect(h.hops).toBeGreaterThan(10);
      expect(h.rolls).toBeGreaterThan(6);
      expect(h.trains).toBeGreaterThan(1);
      expect(h.gap).toBeLessThan(4);
      expect(h.timeUps).toBe(0);
    }
    expect(easy.gap).toBeLessThan(4);
  });

  it('keeps its pace up: it gets above 70 again and again', () => {
    expect(normal.full).toBeGreaterThanOrEqual(8);
    expect(hard.full).toBeGreaterThanOrEqual(8);
  });

  /** On which tick after a missed blow of the foe's began the computer presses special, or never. */
  function sends(level: Difficulty, seed: number, seat: PlayerIndex): number {
    const p = match(5, seat);
    const brain = createCpu(level, seed);
    const out = input();
    // It has had time to look about.
    for (let k = 0; k < 40; k++) cpuInput(brain, p.s, seat, out);
    startAttack(p.foe, 'smash');
    for (let k = 1; k < 60; k++) {
      cpuInput(brain, p.s, seat, out);
      if (out.special) return p.foe.actionTick;
      act(p);
    }
    return -1;
  }

  it('uses the train at someone who has missed, no sooner than it sees it', () => {
    for (const seat of SEATS) {
      const seen: number[] = [];
      for (let seed = 1; seed <= 40; seed++) {
        const at = sends('hard', seed, seat);
        if (at >= 0) seen.push(at);
      }
      expect(seen.length).toBeGreaterThan(25);
      // Smash is out on ticks 13 to 17: it has missed by tick 18.
      expect(Math.min(...seen)).toBeGreaterThanOrEqual(18);
    }
  });

  it('does not run into what has been sent, and uses the train once it has gone by', () => {
    const seen: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const p = match(5, 0, 'ibo');
      const brain = createCpu('hard', seed);
      const out = input();
      for (let k = 0; k < 40; k++) cpuInput(brain, p.s, 0, out);
      startAttack(p.foe, 'special');
      for (let k = 1; k < 60; k++) {
        cpuInput(brain, p.s, 0, out);
        if (out.special) {
          seen.push(p.foe.actionTick);
          break;
        }
        // Sent wide.
        for (const shot of p.s.projectiles) Object.assign(shot, { dirX: 1, dirZ: 0 });
        act(p);
      }
    }
    expect(seen.length).toBeGreaterThan(25);
    // Sent on tick 16, and 5 m at 15 m a second are 20 more.
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(36);
  });

  it('uses it at such openings on easy now and then only', () => {
    let count = 0;
    for (let seed = 1; seed <= 40; seed++) if (sends('easy', seed, 0) >= 0) count++;
    expect(count).toBeLessThan(20);
  });

  /** After so many ticks it sees what the foe does. */
  const REACT = { easy: 20, normal: 12, hard: 11 } as const;
  type Begin = (p: Pair) => void;
  /** What the foe can have begun a moment ago. */
  const BEGUN: readonly [string, Begin][] = [
    ...(['light1', 'light3', 'heavy1', 'heavy3', 'special', 'dash'] as const).map((move): [string, Begin] => [move, (p) => startAttack(p.foe, move)]),
    ...(['guard', 'dash', 'down', 'run', 'grab'] as const).map((action): [string, Begin] => [`a ${action}`, (p) => enter(p.foe, action)]),
    ['jumping', (p) => { enter(p.foe, 'jump'); p.foe.y = 1.5; }],
  ];

  /** What a hundred computers do at this distance, the foe having begun this so many ticks ago. */
  function answers(level: Difficulty, gap: number, begun: Begin | null, age: number): string {
    const all: unknown[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const p = match(gap, SEATS[seed % 2], 'ibo');
      if (begun) {
        begun(p);
        p.foe.actionTick = age;
        if (p.foe.y > 0) p.foe.upLately = 2 ** (age + 1) - 1;
      }
      const brain = createCpu(level, seed * 977);
      const out = input();
      all.push([plan(brain, p.s, p.seat, gap, out), out, brain.rng, brain.planA, brain.planB]);
    }
    return JSON.stringify(all);
  }

  it('does what it would have done had nothing begun, until it has seen what the foe does', () => {
    const early: string[] = [];
    for (const level of ['easy', 'normal', 'hard'] as const) {
      for (const gap of [1.2, 2.5, 3.5, 5]) {
        const nothing = answers(level, gap, null, 0);
        for (const [name, begun] of BEGUN) {
          for (const age of [0, 1, 5, REACT[level] - 1]) {
            if (answers(level, gap, begun, age) !== nothing) early.push(`${level}, ${gap} m, ${name} for ${age}`);
          }
        }
      }
    }
    expect(early).toEqual([]);
  });

  it('rolls in at someone who jumps or has landed until it sees that', () => {
    for (const level of ['normal', 'hard'] as const) {
      const rollsIn = (set: Begin): boolean => {
        let count = 0;
        for (let seed = 1; seed <= 300; seed++) {
          const p = match(3);
          set(p);
          const brain = createCpu(level, seed * 977);
          plan(brain, p.s, 0, 3, input());
          if (brain.planB === 1) count++;
        }
        return count > 0;
      };
      for (let age = 0; age < 20; age++) {
        const jumped = rollsIn((p) => Object.assign(p.foe, { action: 'jump', actionTick: age, y: 1, upLately: 2 ** (age + 1) - 1 }));
        expect(jumped, `${level} jumped ${age}`).toBe(age < REACT[level]);
        const landed = rollsIn((p) => Object.assign(p.foe, { actionTick: age, upLately: -(2 ** (age + 1)) | 0 }));
        expect(landed, `${level} landed ${age}`).toBe(age >= REACT[level]);
      }
    }
  });

  it('does not back off from a string of the round before', () => {
    let left = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const p = match(1.4, SEATS[seed % 2]);
      // Out in the middle of the first string.
      p.foe.hp = 150;
      const brain = createCpu('hard', seed);
      const out = input();
      for (let k = 0; k < 2000 && !(p.s.round === 2 && p.s.phase === 'fight'); k++) {
        cpuInput(brain, p.s, p.seat, out);
        act(p, out);
        p.s.timer = 5000;
      }
      expect(p.s.round).toBe(2);
      if (brain.run.step > 1) left++;
      cpuInput(brain, p.s, p.seat, out);
      expect(brain.planA, `${seed}`).toBe(0);
    }
    expect(left).toBeGreaterThan(5);
  });

  it('plays the same match from the same seed', () => {
    const tell = (): string => {
      const all: string[] = [];
      const p = playOut('hard', 9, 0, 'juno', (_, events) => { for (const e of events) all.push(e.type); });
      return `${all.join()} ${p.me.x} ${p.me.z} ${p.me.own} ${p.me.hp}`;
    };
    expect(tell()).toBe(tell());
  });
});

