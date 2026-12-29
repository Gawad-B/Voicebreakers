/** Ibo's own rules, and the computer that plays him. */
import { describe, expect, it } from 'vitest';
import type { FighterAction, FighterId, GameEvent, MoveSlot, PlayerIndex } from '../../../src/core/types';
import { enter, startAttack } from '../../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS } from '../../../src/sim/constants';
import { createCpu, cpuInput } from '../../../src/sim/cpu';
import { profileOf } from '../../../src/sim/cpu-profile';
import { FIGHTERS } from '../../../src/sim/fighters';
import type { SimMatch } from '../../../src/sim/state';
import { tick } from '../../../src/sim/traits/ibo';
import { fight, input, of, place, run, step, until } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const PLANTERS: readonly MoveSlot[] = ['heavy2', 'smash', 'hammer'];
const press = input({ attack: true });
const special = input({ special: true });
const guard = input({ guard: true });

interface Pair { s: SimMatch; me: SimMatch['fighters'][number]; foe: SimMatch['fighters'][number] }

/** Ibo in `seat`, facing Tamsin (or another) `gap` metres away. */
function match(gap = 1.5, seat: PlayerIndex = 0, other: FighterId = 'tamsin'): Pair {
  const s = fight({ fighters: seat === 0 ? ['ibo', other] : [other, 'ibo'] }, gap);
  return { s, me: s.fighters[seat], foe: s.fighters[seat === 0 ? 1 : 0] };
}

/** Steps with Ibo's buttons and the foe's, whatever the seat. */
function act(s: SimMatch, seat: PlayerIndex, mine = input(), theirs = input()): GameEvent[] {
  return seat === 0 ? step(s, mine, theirs) : step(s, theirs, mine);
}

/** Lands `slot` on the foe and lets both get free, so that only what it left behind remains. */
function plant({ s, me, foe }: Pair, slot: MoveSlot = 'heavy2'): GameEvent[] {
  for (const f of [me, foe]) {
    enter(f, 'idle');
    f.y = f.vy = 0;
    f.invulnerable = 0;
  }
  place(s, 1.5);
  startAttack(me, slot);
  const events = until(s, 'hit', 40);
  for (const f of [me, foe]) {
    enter(f, 'idle');
    f.y = f.vy = f.vx = f.vz = 0;
    f.pushTicks = 0;
  }
  s.hitStop = 0;
  place(s, 8);
  return events;
}

describe('seeds', () => {
  it('are planted by heavy2, smash and hammer, and by nothing else', () => {
    for (const seat of SEATS) {
      for (const slot of PLANTERS) {
        const p = match(1.5, seat);
        const events = plant(p, slot);
        expect(of(events, 'seedPlanted'), slot).toEqual([{ type: 'seedPlanted', on: seat === 0 ? 1 : 0, count: 1 }]);
        expect([p.foe.seeds, p.me.own], slot).toEqual([1, 1]);
      }
    }
    for (const slot of ['light1', 'light3', 'heavy1', 'heavy3', 'dashHeavy', 'slam'] as const) {
      const p = match();
      plant(p, slot);
      expect(p.foe.seeds, slot).toBe(0);
    }
  });

  it('are not planted by a blocked blow', () => {
    const p = match();
    run(p.s, 20, input(), guard);
    startAttack(p.me, 'smash');
    until(p.s, 'guarded', 40, input(), guard);
    expect(p.foe.seeds).toBe(0);
  });

  it('are planted in the attacker by a perfect guard', () => {
    for (const seat of SEATS) {
      const { s, me, foe } = match(1.5, seat);
      startAttack(foe, 'light1');
      for (let k = 0; k < 4; k++) step(s);
      const events: GameEvent[] = [];
      for (let k = 0; k < 8 && of(events, 'perfectGuard').length === 0; k++) events.push(...act(s, seat, guard));
      expect(of(events, 'perfectGuard')).toHaveLength(1);
      expect([foe.seeds, me.own, me.seeds]).toEqual([1, 1, 0]);
    }
  });

  it('sprout exactly 300 fight ticks after they were planted, by a blow or a perfect guard, for 30', () => {
    for (const seat of SEATS) {
      for (const by of ['blow', 'guard'] as const) {
        const p = match(1.5, seat);
        startAttack(by === 'blow' ? p.me : p.foe, by === 'blow' ? 'heavy2' : 'light1');
        let planted = -1;
        let hp = 0;
        for (let k = 0; k < 40 && planted < 0; k++) {
          const events = act(p.s, seat, by === 'guard' && k >= 4 ? guard : input());
          if (of(events, 'seedPlanted').length > 0) [planted, hp] = [p.s.clock, p.foe.hp];
        }
        expect(planted).toBeGreaterThan(0);
        let events: GameEvent[] = [];
        while (of(events, 'seedSprout').length === 0 && p.s.clock < planted + 400) {
          expect(p.foe.hp).toBe(hp);
          events = act(p.s, seat);
        }
        expect(p.s.clock - planted, by).toBe(300);
        expect(of(events, 'seedSprout')).toMatchObject([{ on: seat === 0 ? 1 : 0, count: 1, damage: 30 }]);
        expect(of(events, 'hit')).toHaveLength(0);
        expect([p.foe.hp, p.foe.seeds, p.me.own]).toEqual([hp - 30, 0, 0]);
      }
    }
  });

  it('are no blow when they sprout: no hit in the combo, no stun, none counted, no meter for either', () => {
    for (const seat of SEATS) {
      // Two alike in the middle of a combo, one with a seed about to sprout.
      const [sown, bare] = [1, 0].map((left) => {
        const p = match(1.5, seat);
        enter(p.foe, 'hit', 200);
        p.foe.actionTick = 20;
        p.foe.hitsTaken = 3;
        p.me.comboHits = 3;
        p.me.memA = left;
        p.foe.seeds = p.me.own = left;
        const events = act(p.s, seat);
        expect(of(events, 'seedSprout')).toHaveLength(left);
        return p;
      }) as [Pair, Pair];
      expect(sown.foe.hp).toBe(bare.foe.hp - 30);
      expect(sown.s.hitStop).toBe(0);
      for (const who of ['me', 'foe'] as const) {
        const seen = ({ comboHits, hitsTaken, meter, action, actionTick, stun, guardStamina, heldTicks }: Pair['me']) =>
          ({ comboHits, hitsTaken, meter, action, actionTick, stun, guardStamina, heldTicks });
        expect(seen(sown[who]), who).toEqual(seen(bare[who]));
      }
      expect([sown.me.comboHits, sown.foe.hitsTaken, sown.foe.action, sown.foe.actionTick]).toEqual([3, 3, 'hit', 21]);
    }
  });

  it('never take the last health and never give any back', () => {
    for (const [hp, left] of [[1, 1], [12, 1], [30, 1], [31, 1], [32, 2]] as const) {
      const p = match();
      p.foe.hp = hp;
      p.me.memA = 1;
      expect(of(step(p.s), 'seedSprout')).toMatchObject([{ damage: hp - left }]);
      expect([p.foe.hp, p.s.phase]).toEqual([left, 'fight']);
    }
  });

  it('give nobody back the health his throw has just taken', () => {
    for (const seat of SEATS) {
      for (const [hp, left, taken] of [[100, 0, 0], [120, 0, 0], [121, 1, 0], [140, 1, 19], [200, 20, 60]] as const) {
        const p = match(1.5, seat);
        p.s.config.roundsToWin = 1;
        p.foe.hp = hp;
        p.me.memA = p.me.memC = 200;
        const events: GameEvent[] = [];
        for (let k = 0; k < 40 && of(events, 'thrown').length === 0; k++) events.push(...act(p.s, seat, k === 0 ? input({ guard: true, attack: true }) : input()));
        expect(of(events, 'thrown')).toMatchObject([{ damage: 120 }]);
        expect(of(events, 'seedSprout'), `${hp}`).toMatchObject([{ count: 2, damage: taken }]);
        expect(p.foe.hp, `${hp}`).toBe(left);
        expect(of(events, 'ko'), `${hp}`).toHaveLength(left === 0 ? 1 : 0);
      }
    }
  });

  it('hold the feet for exactly 12 ticks, in which a blow is still possible', () => {
    const walk = input({ moveX: 1 });
    for (const seat of SEATS) {
      const p = match(6, seat);
      for (let k = 0; k < 20; k++) act(p.s, seat, input(), walk);
      p.me.memB = 1;
      act(p.s, seat, input(), walk);
      expect(p.foe.rooted).toBe(12);
      const { x } = p.foe;
      let held = 0;
      while (p.foe.x === x && held < 40) {
        act(p.s, seat, input(), walk);
        if (p.foe.x === x) held++;
      }
      expect(held).toBe(12);
    }
    const p = match();
    p.me.memA = 1;
    step(p.s);
    for (let k = 0; k < 11; k++) step(p.s, input(), input({ moveX: 1, jump: k % 2 === 0, dash: k % 2 === 1 }));
    expect([p.foe.x, p.foe.y]).toEqual([0, 0]);
    const q = match();
    q.me.memA = 1;
    step(q.s);
    step(q.s, input(), press);
    expect(q.foe.action).toBe('attack');
    expect(q.foe.rooted).toBeGreaterThan(0);
  });

  it('hold the feet of one who stands, runs, lands or guards on the floor, and of nobody else', () => {
    const roots: Record<FighterAction, boolean> = {
      idle: true, run: true, land: true, guard: true, guardHit: true, perfectGuard: true,
      intro: false, dash: false, jump: false, fall: false, attack: false, stagger: false, sidestep: false, roll: false, grab: false,
      throwing: false, held: false, glide: false, hover: false, hit: false, launched: false, splat: false, down: false, getup: false,
      slip: false, ultPose: false, ultCast: false, ultVictim: false, win: false, lose: false,
    };
    for (const [action, held] of Object.entries(roots) as [FighterAction, boolean][]) {
      for (const y of [0, 0.2]) {
        const p = match();
        enter(p.foe, action, 60);
        p.foe.y = y;
        p.me.memA = 1;
        tick(p.s, 0);
        expect(p.foe.hp, action).toBe(p.foe.maxHp - 30);
        expect(p.foe.rooted, `${action} ${y}`).toBe(held && y === 0 ? 12 : 0);
      }
    }
  });

  it('keep their own clocks, three at most, and a fourth sprouts the one with the least time left, wherever that is kept', () => {
    for (const seat of SEATS) {
      for (const [a, b, c] of [[60, 130, 210], [60, 210, 130], [130, 60, 210], [210, 60, 130], [130, 210, 60], [210, 130, 60]] as const) {
        const p = match(1.5, seat);
        Object.assign(p.me, { memA: a, memB: b, memC: c });
        const from = p.s.clock;
        startAttack(p.me, 'heavy2');
        const log: [string, number, number][] = [];
        for (let k = 0; k < 420; k++) {
          for (const e of act(p.s, seat)) {
            if (e.type === 'seedSprout' || e.type === 'seedPlanted') log.push([e.type, e.count, p.s.clock - from]);
          }
        }
        const at = log[0]![2];
        expect(at).toBeLessThan(30);
        expect(log, `${a} ${b} ${c}`).toEqual([
          ['seedSprout', 1, at], ['seedPlanted', 3, at], ['seedSprout', 1, 130], ['seedSprout', 1, 210], ['seedSprout', 1, at + 300],
        ]);
      }
    }
  });

  it('all sprout together once his throw has landed', () => {
    for (const seat of SEATS) {
      const p = match(1.5, seat);
      plant(p);
      plant(p, 'smash');
      place(p.s, 1.5);
      startAttack(p.me, 'light1');
      enter(p.me, 'idle');
      const events: GameEvent[] = [];
      for (let k = 0; k < 60; k++) events.push(...act(p.s, seat, k === 0 ? input({ guard: true, attack: true }) : input()));
      expect(of(events, 'thrown')[0]!.damage).toBe(120);
      expect(of(events, 'seedSprout')).toMatchObject([{ count: 2, damage: 60 }]);
      expect([p.foe.seeds, p.me.own, p.foe.rooted]).toEqual([0, 0, 0]);
    }
  });

  it('stand still while the match does, and a lost round leaves none', () => {
    const p = match();
    plant(p);
    p.s.hitStop = 500;
    expect(of(run(p.s, 500), 'seedSprout')).toHaveLength(0);
    p.foe.hp = 0;
    run(p.s, 1);
    expect([p.foe.seeds, p.me.own, p.me.memA, p.me.memB, p.me.memC]).toEqual([0, 0, 0, 0, 0]);
    run(p.s, 200);
    expect(of(run(p.s, 400), 'seedSprout')).toHaveLength(0);
  });
});

describe('long root', () => {
  it('comes out after 16 ticks and runs 5.5 m along the floor', () => {
    expect(FIGHTERS.ibo.moves.special!.startup).toBe(16);
    const { s } = match(12);
    const events = [...step(s, special), ...run(s, 15)];
    expect(of(events, 'shot')).toHaveLength(0);
    expect(of(step(s), 'shot')).toMatchObject([{ who: 0, kind: 'root' }]);
    let far = 0;
    for (let k = 0; k < 80 && s.projectiles.length > 0; k++) {
      step(s);
      const root = s.projectiles[0];
      if (root) {
        expect(root.y).toBeLessThan(0.5);
        far = Math.max(far, root.reach);
      }
    }
    expect(far).toBe(5.5);
    expect(s.projectiles).toHaveLength(0);
  });

  it('goes out at 15 m a second', () => {
    for (const seat of SEATS) {
      const { s, me } = match(12, seat);
      act(s, seat, special);
      until(s, 'shot', 20);
      const from = me.z;
      const tip: number[] = [];
      for (let k = 0; k < 20; k++) {
        tip.push(Math.abs(s.projectiles[0]!.z - from));
        act(s, seat);
      }
      // A quarter of a metre a tick.
      tip.forEach((far, k) => expect(far).toBeCloseTo(0.25 * (k + 1), 9));
    }
  });

  /** Whether it meets a foe `gap` metres off who, once it is out, stands `side` metres beside its way and `height` above the floor. */
  const hits = (gap: number, height = 0, side = 0): boolean => {
    const { s, foe } = match(gap);
    step(s, special);
    until(s, 'shot', 20);
    foe.x = side;
    const events: GameEvent[] = [];
    for (let k = 0; k < 60; k++) {
      if (height > 0) {
        foe.y = height;
        foe.vy = 0;
        foe.action = 'jump';
        foe.actionTick = 0;
      }
      events.push(...step(s));
    }
    return of(events, 'hit').length > 0;
  };

  it('is 0.3 m to either side of its middle, at its end as well, and misses whoever is half a metre up', () => {
    // A body is 0.45 m from its middle to its edge.
    expect([hits(3, 0, 0.74), hits(3, 0, 0.76)]).toEqual([true, false]);
    expect([hits(5.5 + 0.74), hits(5.5 + 0.76)]).toEqual([true, false]);
    expect([hits(3, 0.49), hits(3, 0.51)]).toEqual([true, false]);
  });

  it('draws the foe to 1.2 m in 10 ticks and leaves time for light1', () => {
    for (const seat of SEATS) {
      for (const gap of [1, 2.5, 4, 5.5]) {
        const { s, me, foe } = match(gap, seat);
        const events = [...act(s, seat, special)];
        for (let k = 0; k < 60 && of(events, 'hit').length === 0; k++) events.push(...act(s, seat));
        s.hitStop = 0;
        const away: number[] = [];
        for (let k = 0; k < 11; k++) {
          act(s, seat);
          away.push(Math.abs(foe.z - me.z));
        }
        // Evenly over the ten, and no further.
        expect(away[8]!, `${gap}`).toBeCloseTo(1.2 + (gap - 1.2) / 10, 6);
        expect(away[9]!, `${gap}`).toBeCloseTo(1.2, 6);
        expect(away[10]!, `${gap}`).toBeCloseTo(1.2, 6);
        let after: GameEvent[] = [];
        for (let k = 0; k < 40; k++) after.push(...act(s, seat, k % 2 === 0 ? press : input()));
        const next = of(after, 'hit')[0]!;
        expect(next.move, `${gap}`).toBe('light1');
        expect(me.comboHits, `${gap}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('draws one who is launched as well, but not one whom the hit throws clear', () => {
    for (const seat of SEATS) {
      const [drawn, clear] = [0, 14].map((taken) => {
        const { s, me, foe } = match(4, seat);
        act(s, seat, special);
        until(s, 'shot', 20);
        const events: GameEvent[] = [];
        for (let k = 0; k < 40 && of(events, 'hit').length === 0; k++) {
          enter(foe, 'launched');
          foe.slips = 0;
          foe.y = 0.3;
          foe.vx = foe.vy = foe.vz = 0;
          foe.hitsTaken = taken;
          events.push(...act(s, seat));
        }
        expect([foe.action, foe.escaping]).toEqual(['launched', taken === 14]);
        s.hitStop = 0;
        for (let k = 0; k < 10; k++) act(s, seat);
        return Math.abs(foe.z - me.z);
      });
      expect(drawn).toBeCloseTo(1.2, 6);
      expect(clear).toBeGreaterThan(5);
    }
  });

  it('draws no further than the wall lets them', () => {
    const { s, me, foe } = match(3);
    me.z = ARENA_RADIUS - FIGHTER_RADIUS;
    me.x = 0;
    foe.z = me.z - 3;
    me.facing = Math.PI;
    foe.facing = 0;
    step(s, special);
    until(s, 'hit', 60);
    run(s, 30);
    expect(Math.hypot(foe.x, foe.z)).toBeLessThanOrEqual(ARENA_RADIUS - FIGHTER_RADIUS + 1e-6);
    expect(Math.abs(foe.z - me.z)).toBeCloseTo(1.2, 1);
  });

  it('draws nobody who guards it', () => {
    const { s, foe } = match(4);
    run(s, 20, input(), guard);
    const events = [...step(s, special, guard), ...run(s, 60, input(), guard)];
    expect(of(events, 'guarded')).toHaveLength(1);
    expect(foe.z).toBeGreaterThanOrEqual(2);
  });

  it('is lost when he is hit', () => {
    const { s, me, foe } = match(5);
    step(s, special);
    run(s, 19);
    expect(s.projectiles).toHaveLength(1);
    // From behind him, out of the root's way.
    foe.x = me.x;
    foe.z = me.z - 1.5;
    foe.facing = 0;
    startAttack(foe, 'light1');
    until(s, 'hit', 20);
    step(s);
    s.hitStop = 0;
    step(s);
    expect(me.action).toBe('hit');
    expect(s.projectiles).toHaveLength(0);
  });

  it('keeps him where he stands until it is back, one at a time, within 20 ticks', () => {
    const { s, me } = match(12);
    step(s, special);
    until(s, 'shot', 20);
    let back = 0;
    const z = me.z;
    let shots = 0;
    for (let k = 0; k < 80 && s.projectiles.length > 0; k++) {
      if (s.projectiles[0]!.returning) back++;
      shots += of(step(s, input({ moveZ: -1, special: k % 2 === 0, dash: k % 2 === 1 })), 'shot').length;
      if (s.projectiles.length > 0) expect([me.action, me.z]).toEqual(['attack', z]);
    }
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThanOrEqual(20);
    expect(shots).toBe(0);
  });

  it('stops him where he is, however fast he came', () => {
    for (const seat of SEATS) {
      const { s, me } = match(12, seat);
      const ahead = { moveX: 1, moveZ: seat === 0 ? 1 : -1 };
      for (let k = 0; k < 20; k++) act(s, seat, input(ahead));
      expect(Math.hypot(me.vx, me.vz)).toBeGreaterThan(5);
      act(s, seat, input({ ...ahead, special: true }));
      expect([me.move, me.actionTick]).toEqual(['special', 0]);
      const { x, z } = me;
      let out = 0;
      for (let k = 0; k < 80 && me.action === 'attack'; k++) {
        act(s, seat, input(ahead));
        out += s.projectiles.length;
        if (me.action === 'attack') expect([me.x, me.z]).toEqual([x, z]);
      }
      expect(out).toBeGreaterThan(20);
    }
  });

  it('is ready 150 ticks after it is back', () => {
    const { s, me } = match(12);
    step(s, special);
    until(s, 'shot', 20);
    while (me.action === 'attack') step(s);
    expect(me.specialCooldown).toBeGreaterThanOrEqual(148);
    expect(me.specialCooldown).toBeLessThanOrEqual(150);
    run(s, 140);
    expect(of([...step(s, special), ...run(s, 20)], 'shot')).toHaveLength(0);
    expect(of([...step(s), ...step(s, special), ...run(s, 20)], 'shot')).toHaveLength(1);
  });

  it('passes under the pendulum without meeting it', () => {
    const { s } = match(8);
    const events = [...step(s, special, special), ...run(s, 30)];
    expect(of(events, 'shotClash')).toHaveLength(0);
    expect(of(events, 'shot')).toHaveLength(2);
  });
});

describe('the man', () => {
  const ibo = FIGHTERS.ibo.moves;
  const tamsin = FIGHTERS.tamsin.moves;
  const slots = Object.keys(ibo).filter((k) => k !== 'special' && k !== 'ultOpener') as MoveSlot[];

  it('starts 2 to 4 ticks later than Tamsin and hits about a third harder', () => {
    let mine = 0;
    let hers = 0;
    for (const slot of slots) {
      const late = ibo[slot]!.startup - tamsin[slot]!.startup;
      expect(late, slot).toBeGreaterThanOrEqual(2);
      expect(late, slot).toBeLessThanOrEqual(4);
      mine += ibo[slot]!.damage;
      hers += tamsin[slot]!.damage;
    }
    expect(mine / hers).toBeGreaterThan(1.25);
    expect(mine / hers).toBeLessThan(1.45);
  });

  it('strikes in threes: no fourth light and no third air blow', () => {
    expect(ibo.light4).toBeUndefined();
    expect(ibo.air3).toBeUndefined();
    expect(FIGHTERS.ibo.routes.light3!.light).toBeUndefined();
    expect(FIGHTERS.ibo.routes.air2!.light).toBe('slam');
  });

  it('is slow, huge, reaches far with his arms and has no armour', () => {
    expect([FIGHTERS.ibo.maxHp, FIGHTERS.ibo.runSpeed, FIGHTERS.ibo.grab]).toEqual([1200, 5.6, { reach: 1.8, damage: 120 }]);
    expect(ibo.light1!.reach).toBe(2.2);
    const { s, me, foe } = match();
    startAttack(me, 'smash');
    startAttack(foe, 'light1');
    until(s, 'hit', 20);
    expect(me.action).toBe('hit');
  });

  it('has six combos under the names of the design', () => {
    expect(FIGHTERS.ibo.combos.map((c) => c.name))
      .toEqual(['First Furrow', 'Grafting', 'Windfall', 'Deep Roots', 'Harvest Home', 'Garden Wall']);
    expect(FIGHTERS.ibo.combos.filter((c) => c.wall).map((c) => c.name)).toEqual(['Garden Wall']);
  });
});

describe('the computer as Ibo', () => {
  /** Plays Ibo against a foe who walks about and swings, and counts what he does. */
  function played(level: 'easy' | 'normal' | 'hard', seat: PlayerIndex, seed: number): { log: string; roots: number; throws: number; seeds: number } {
    const { s } = match(4, seat);
    const brain = createCpu(level, seed);
    const out = input();
    let log = '';
    let roots = 0;
    let throws = 0;
    let seeds = 0;
    for (let k = 0; k < 3600; k++) {
      cpuInput(brain, s, seat, out);
      const theirs = input({ attack: k % 90 === 40, moveZ: k % 240 < 60 ? (seat === 0 ? 1 : -1) : 0 });
      for (const e of act(s, seat, out, theirs)) {
        if (e.type === 'shot' && e.who === seat) roots++;
        if (e.type === 'grab' && e.who === seat) throws++;
        if (e.type === 'seedPlanted') seeds++;
        log += e.type;
      }
      for (const f of s.fighters) f.hp = f.maxHp;
      s.timer = 5000;
    }
    return { log, roots, throws, seeds };
  }

  it('uses the root and plants seeds on every level, from either seat', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      for (const seat of SEATS) {
        const all = [1, 2, 3].map((seed) => played(level, seat, seed));
        expect(all.reduce((n, g) => n + g.roots, 0), `${level} roots`).toBeGreaterThan(0);
        expect(all.reduce((n, g) => n + g.seeds, 0), `${level} seeds`).toBeGreaterThan(0);
      }
    }
  });

  it('throws more than the others on every level', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      expect(profileOf(level, 'ibo').grab, level).toBeGreaterThan(profileOf(level, 'tamsin').grab);
      expect(profileOf(level, 'ibo').grab, level).toBeGreaterThan(profileOf(level, 'juno').grab);
    }
  });

  /** How often in 20 tries it takes up a blow that met nothing, `gap` metres off, and with what. */
  function answers(level: 'easy' | 'hard', seat: PlayerIndex, gap: number): { roots: number; strings: string[] } {
    let roots = 0;
    const strings: string[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const { s, foe } = match(gap, seat);
      const brain = createCpu(level, seed * 977);
      startAttack(foe, 'heavy1');
      foe.actionTick = 25;
      const out = input();
      cpuInput(brain, s, seat, out);
      if (brain.striking) strings.push(brain.run.recipe.name);
      if (out.special) roots++;
    }
    return { roots, strings };
  }

  it('sends the root after someone who has just missed, at 2.5 to 5.3 m', () => {
    for (const seat of SEATS) {
      expect(answers('hard', seat, 4).roots).toBeGreaterThan(14);
      expect(answers('easy', seat, 4).roots).toBeLessThan(12);
    }
  });

  /** In what share of many tries he sends the root when the foe has just come down 5 m off, or has just missed, and no sooner than he sees it. */
  function openings(level: 'normal' | 'hard', seat: PlayerIndex, kind: 'missed' | 'landed', hopsAgain = false): number {
    const { react } = profileOf(level, 'ibo');
    const TRIES = 300;
    let sent = 0;
    for (let seed = 1; seed <= TRIES; seed++) {
      const { s, foe } = match(kind === 'missed' ? 4 : 5, seat);
      const brain = createCpu(level, seed * 977);
      const out = input();
      if (kind === 'missed') {
        startAttack(foe, 'heavy1');
        foe.actionTick = 25;
      } else {
        // He watches the whole hop and may not do anything else about it.
        act(s, seat, input(), input({ jump: true }));
        for (let down = 0; down <= react && !out.special;) {
          brain.rest = 1000;
          cpuInput(brain, s, seat, out);
          act(s, seat, input(), input({ jump: hopsAgain && down >= react - 4 }));
          if (foe.y === 0 || down > 0) down++;
        }
        expect(foe.y > 0).toBe(hopsAgain);
      }
      brain.rest = 0;
      if (!out.special) cpuInput(brain, s, seat, out);
      if (out.special) sent++;
    }
    return sent / TRIES;
  }

  it('sends the root after a miss or a landing often, but nobody can count on it', () => {
    for (const seat of SEATS) {
      for (const kind of ['missed', 'landed'] as const) {
        const hard = openings('hard', seat, kind);
        expect(hard, `${kind} hard`).toBeGreaterThan(0.78);
        expect(hard, `${kind} hard`).toBeLessThan(0.9);
        const normal = openings('normal', seat, kind);
        expect(normal, `${kind} normal`).toBeGreaterThan(0.6);
        expect(normal, `${kind} normal`).toBeLessThan(0.78);
      }
    }
  });

  it('does not know that someone is off the floor again before he can have seen it', () => {
    for (const seat of SEATS) expect(openings('hard', seat, 'landed', true)).toBe(openings('hard', seat, 'landed'));
  });

  it('sends the root at nobody he has seen in the air, on any level and from either seat', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const { react } = profileOf(level, 'ibo');
      for (const seat of SEATS) {
        let roots = 0;
        for (let seed = 1; seed <= 3; seed++) {
          const { s, foe } = match(4, seat);
          const brain = createCpu(level, seed * 977);
          const out = input();
          const up: boolean[] = [];
          for (let k = 0; k < 3600; k++) {
            cpuInput(brain, s, seat, out);
            if (out.special) {
              roots++;
              expect(up.at(-1 - react), `${level} ${seat} ${seed} ${k}`).not.toBe(true);
            }
            const { clock } = s;
            act(s, seat, out, input({ jump: k % 70 < 8, attack: k % 210 === 30 }));
            if (s.clock > clock) up.push(foe.y > 0);
            for (const f of s.fighters) f.hp = f.maxHp;
            s.timer = 5000;
          }
        }
        expect(roots, `${level} ${seat}`).toBeGreaterThan(0);
      }
    }
  });

  it('plants on hard when someone close by is left open', () => {
    for (const seat of SEATS) {
      const taken = answers('hard', seat, 1.5).strings.filter((name) => name === 'First Furrow');
      expect(taken.length).toBeGreaterThan(14);
    }
  });

  it('plays the same match from the same seed', () => {
    expect(played('hard', 0, 7).log).toBe(played('hard', 0, 7).log);
  });
});
