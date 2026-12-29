/** Sable's own rules, and the computer that plays them. The numbers of the design and the brief are written out here. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, InputFrame, MoveSlot, PlayerIndex } from '../../../src/core/types';
import { enter, startAttack } from '../../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, METER_MAX } from '../../../src/sim/constants';
import { createCpu, cpuInput } from '../../../src/sim/cpu';
import { resolveMelee, weigh } from '../../../src/sim/combat';
import { FIGHTERS } from '../../../src/sim/fighters';
import type { SimMatch, SimProjectile } from '../../../src/sim/state';
import { flight, plan, ready } from '../../../src/sim/traits/sable';
import { fight, input, of, run, step } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const attack = input({ attack: true });
const special = input({ special: true });
const guard = input({ guard: true });

interface Pair { s: SimMatch; me: SimMatch['fighters'][number]; foe: SimMatch['fighters'][number]; seat: PlayerIndex }

/** Sable in `seat`, facing Juno (or another) `gap` metres away. */
function match(gap = 8, seat: PlayerIndex = 0, other: FighterId = 'juno'): Pair {
  const s = fight({ fighters: seat === 0 ? ['sable', other] : [other, 'sable'] }, gap);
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

const flat = (p: Pair): number => Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z);
const waves = (p: Pair): SimProjectile[] => p.s.projectiles.filter((w) => w.kind === 'wave');

interface Blow { damage: number; accent: string | undefined; stun: number; events: GameEvent[] }

/** One blow that lands at exactly `gap`: rooted feet keep Sable from lunging. */
function blow(slot: MoveSlot, gap: number, seat: PlayerIndex = 0, theirs = input()): Blow {
  const p = match(gap, seat);
  p.me.rooted = 200;
  startAttack(p.me, slot);
  const events: GameEvent[] = [];
  for (let k = 0; k < 40; k++) {
    events.push(...act(p, input(), theirs));
    const [hit] = of(events, 'hit');
    if (hit) return { damage: hit.damage, accent: hit.accent, stun: p.foe.stun, events };
    if (of(events, 'guarded').length > 0) break;
  }
  return { damage: 0, accent: undefined, stun: 0, events };
}

describe('the thrust upward', () => {
  /** Juno hangs at `y`, `gap` metres off and `aside` of the line, while this blow of Sable's (herself at `from`) is out. */
  function hits(slot: MoveSlot, y: number, gap = 1.5, aside = 0, from = 0, seat: PlayerIndex = 0): boolean {
    const p = match(gap, seat);
    startAttack(p.me, slot);
    p.me.actionTick = FIGHTERS.sable.moves[slot]!.startup;
    p.me.y = from;
    enter(p.foe, y > 0 ? 'fall' : 'idle');
    Object.assign(p.foe, { y, x: aside });
    p.s.events.length = 0;
    resolveMelee(p.s);
    return of(p.s.events, 'hit').length > 0;
  }

  it('reaches 3.2 m up, and every other blow 1.6 m, from either seat', () => {
    for (const seat of SEATS) {
      expect([1.5, 2, 3, 3.2, 3.21].map((y) => hits('heavy1', y, 1.5, 0, 0, seat))).toEqual([true, true, true, true, false]);
      expect([1.5, 1.6, 1.61, 2, 3].map((y) => hits('heavy2', y, 1.5, 0, 0, seat))).toEqual([true, true, false, false, false]);
    }
  });

  it('reaches no farther down, forward or to the side for it', () => {
    expect([1.6, 1.61, 3].map((from) => hits('heavy1', 0, 1.5, 0, from))).toEqual([true, false, false]);
    // 2.6 m and the foe's own 0.45.
    expect([3, 3.1].map((gap) => hits('heavy1', 3, gap))).toEqual([true, false]);
    // 35 degrees to either side.
    expect([1, 1.1].map((aside) => hits('heavy1', 3, 1.5, aside))).toEqual([true, false]);
  });
});

describe('the rain warden', () => {
  it('has 1000 health, runs at 6.6, reaches 2.7, and holds the wave gauge', () => {
    const def = FIGHTERS.sable;
    expect([def.maxHp, def.runSpeed, def.moves.light1!.reach, def.gauge, def.parry, def.strikes, def.throwsWeapon])
      .toEqual([1000, 6.6, 2.7, 'wave', 'flood', 'blade', false]);
    for (const id of Object.keys(FIGHTERS) as FighterId[]) {
      if (id !== 'sable') expect(FIGHTERS[id].moves.light1!.reach, id).toBeLessThan(2.7);
    }
  });

  it('has six combos under the names of the design, one of them at the wall, two with the wave', () => {
    const { combos } = FIGHTERS.sable;
    expect(combos.map((c) => c.name)).toEqual(['Drizzle', 'Overcast', 'Cloudburst', 'Long Reach', 'Flood Mark', 'Storm Drain']);
    expect(combos.filter((c) => c.wall).map((c) => c.name)).toEqual(['Storm Drain']);
    expect(combos.filter((c) => c.steps.includes('special')).length).toBe(2);
  });

  it('has no launcher and no chase in the light string, whose end pushes away; heavy3 stays the launcher', () => {
    const { moves } = FIGHTERS.sable;
    for (const slot of ['light1', 'light2', 'light3', 'light4'] as const) {
      expect([moves[slot]!.strength !== 'launch', moves[slot]!.lift, moves[slot]!.chase], slot).toEqual([true, 0, undefined]);
    }
    expect(moves.light4!.knockback).toBeGreaterThan(moves.light3!.knockback * 1.5);
    expect([moves.heavy3!.strength, moves.heavy3!.chase]).toEqual(['launch', true]);
  });

  it('leaves the foe at the distance of the tip after the light string', () => {
    for (const seat of SEATS) {
      const p = match(1.6, seat);
      let hits = 0;
      for (let k = 0; k < 200 && hits < 4; k++) hits += of(act(p, k % 4 === 0 ? attack : input()), 'hit').length;
      expect(hits).toBe(4);
      hold(p, 30);
      expect(flat(p)).toBeGreaterThan(2.16);
    }
  });
});

describe('the tip', () => {
  it('does 25% more, holds 4 ticks longer and says so, from the last fifth of the reach on, from either seat', () => {
    for (const seat of SEATS) {
      const between = blow('light1', 1.6, seat);
      expect([between.damage, between.accent, between.stun]).toEqual([28, undefined, 25]);
      // The last fifth of 2.7 m begins at 2.16 m and goes on to as far as the blow reaches at all.
      for (const gap of [2.17, 2.7, 3.14]) {
        const tip = blow('light1', gap, seat);
        expect([tip.damage, tip.accent, tip.stun], `${gap}`).toEqual([35, 'tip', 29]);
      }
      expect(blow('light1', 2.14, seat).accent).toBeUndefined();
    }
  });

  it('is measured on the move\'s own reach', () => {
    // heavy1 reaches 2.6 m, so its tip begins at 2.08 m, where light1 has none.
    expect(blow('heavy1', 2.12).accent).toBe('tip');
    expect(blow('light1', 2.12).accent).toBeUndefined();
  });

  it('does 15% less under 1.1 m, without an accent', () => {
    for (const seat of SEATS) {
      const near = blow('heavy2', 1.09, seat);
      expect([near.damage, near.accent]).toEqual([Math.round(58 * 0.85), undefined]);
      expect(blow('heavy2', 1.11, seat).damage).toBe(58);
    }
  });

  it('counts on a counter hit', () => {
    const p = match(2.5);
    p.me.rooted = 100;
    startAttack(p.me, 'light1');
    hold(p, 3);
    p.foe.rooted = 100;
    startAttack(p.foe, 'heavy3');
    const [hit] = of(hold(p, 20), 'hit');
    expect([hit!.counter, hit!.accent, hit!.damage]).toEqual([true, 'tip', 35]);
  });

  it('counts for a blow out of the hop', () => {
    const p = match(2.4);
    enter(p.me, 'jump');
    p.me.y = 0.7;
    p.me.vy = 0;
    p.me.rooted = 100;
    startAttack(p.me, 'air1');
    const [hit] = of(hold(p, 20), 'hit');
    expect([hit!.accent, hit!.damage]).toEqual(['tip', Math.round(26 * 1.25)]);
  });

  it('is weighed for both seats on the same tick when both strike at once', () => {
    const s = fight({ fighters: ['sable', 'sable'] }, 2.4);
    for (const f of s.fighters) {
      f.rooted = 100;
      startAttack(f, 'light1');
    }
    const hits = of(run(s, 20), 'hit');
    expect(hits.map((h) => [h.accent, h.damage])).toEqual([['tip', 35], ['tip', 35]]);
  });

  it('adds only its damage to a blocked blow', () => {
    const near = blow('heavy2', 1.6, 0, guard).events;
    const tip = blow('heavy2', 2.5, 0, guard).events;
    expect(of(near, 'guarded')[0]!.damage).toBe(Math.round(58 * 0.08));
    expect(of(tip, 'guarded')[0]!.damage).toBe(Math.round(58 * 1.25 * 0.08));
    expect(of(tip, 'hit')).toHaveLength(0);
  });

  it('does not count for the wave or the throw', () => {
    const p = match(5);
    for (const gap of [1, 8]) {
      p.foe.z = p.me.z + gap;
      expect(weigh(p.s, 0, 'special', FIGHTERS.sable.moves.special!)).toEqual({ factor: 1, hold: 0, accent: null });
    }
    const thrown = match(1);
    const events = [...act(thrown, input({ guard: true, attack: true })), ...hold(thrown, 60)];
    expect(of(events, 'thrown')[0]!.damage).toBe(90);
  });
});

describe('the upward blow', () => {
  it('cannot be hit from the air while it is out, and can otherwise', () => {
    for (const seat of SEATS) {
      for (const [slot, safe] of [['heavy1', true], ['heavy2', false]] as const) {
        const p = match(2, seat);
        p.me.rooted = 100;
        startAttack(p.me, slot);
        hold(p, 12);
        enter(p.foe, 'fall');
        p.foe.y = 0.6;
        p.foe.vy = 0;
        startAttack(p.foe, 'air1');
        p.foe.actionTick = 4;
        const events = hold(p, 4);
        expect(of(events, 'hit').some((h) => h.by !== seat), slot).toBe(!safe);
      }
    }
  });

  it('is narrow', () => {
    expect(FIGHTERS.sable.moves.heavy1!.halfArc).toBeLessThanOrEqual((40 * Math.PI) / 180);
  });
});

describe('the recovery', () => {
  /** Ticks of the swing, hit-stop left out. */
  function swing(slot: MoveSlot, gap: number, theirs = input()): number {
    const p = match(gap);
    p.me.rooted = 200;
    startAttack(p.me, slot);
    let ticks = 0;
    for (let k = 0; k < 90 && p.me.action === 'attack'; k++) {
      if (p.s.hitStop === 0) ticks++;
      act(p, input(), theirs);
    }
    return ticks;
  }

  it('is short on what lands and long on what misses or is blocked', () => {
    for (const slot of ['light1', 'heavy2', 'light4'] as const) {
      const { startup, active, recovery } = FIGHTERS.sable.moves[slot]!;
      expect(swing(slot, 8), slot).toBe(startup + active + recovery);
      expect(swing(slot, 2), slot).toBe(startup + active + recovery - 8);
      expect(swing(slot, 2, guard), slot).toBe(startup + active + recovery);
    }
  });
});

/** Lets the wave go and returns once it is out. */
function send(p: Pair): GameEvent[] {
  const events = act(p, special);
  for (let k = 0; k < 40 && waves(p).length === 0; k++) events.push(...act(p));
  return events;
}

describe('the Gutter Wave', () => {
  it('runs along the floor at 8 m/s for 9 m, straight the way they stood at release', () => {
    for (const seat of SEATS) {
      const p = match(14, seat);
      send(p);
      const [w] = waves(p);
      const from = w!.z;
      const dir = w!.dirZ;
      // Turning away afterwards does not steer it.
      p.me.facing += 1;
      hold(p, 30);
      expect(Math.abs(waves(p)[0]!.z - from)).toBeCloseTo(4, 5);
      expect([waves(p)[0]!.dirZ, w!.y < 0.5]).toEqual([dir, true]);
      let farthest = 0;
      for (let k = 0; k < 120 && waves(p).length > 0; k++) {
        farthest = waves(p)[0]!.reach;
        act(p);
      }
      expect(farthest).toBeGreaterThan(8.8);
      expect(farthest).toBeLessThan(9);
    }
  });

  it('is 1.2 m wide, is jumped, hopped and rolled over, and strikes once', () => {
    const wide = (aside: number): number => {
      const p = match(5);
      send(p);
      p.foe.x = aside;
      return of(hold(p, 90), 'hit').length;
    };
    expect([wide(1.02), wide(1.08)]).toEqual([1, 0]);
    for (const y of [0.55, 2]) {
      const p = match(5);
      send(p);
      let hits = 0;
      for (let k = 0; k < 90; k++) {
        enter(p.foe, 'fall');
        p.foe.y = y;
        p.foe.vy = 0;
        hits += of(act(p), 'hit').length;
      }
      expect(hits, `${y}`).toBe(0);
    }
    const rolled = match(5);
    send(rolled);
    let hits = 0;
    for (let k = 0; k < 90; k++) {
      // Kept in the safe part of a roll, in place.
      enter(rolled.foe, 'roll');
      rolled.foe.actionTick = 6;
      rolled.foe.rollX = rolled.foe.rollZ = 0;
      hits += of(act(rolled), 'hit').length;
    }
    expect(hits).toBe(0);
  });

  it('is known for what it is, so that others can jump it: low, 1.2 m wide, 8 m/s and 16 when hurried', () => {
    const p = match(5);
    expect(flight('special', p.me)).toEqual({ speed: 8, radius: 0.6, low: true });
    perfectGuard(p);
    expect(flight('special', p.me)).toEqual({ speed: 16, radius: 0.6, low: true });
    expect(flight('light1', p.me)).toBeNull();
  });

  it('can be guarded', () => {
    const p = match(5);
    send(p);
    const events = hold(p, 60, input(), guard);
    expect([of(events, 'hit').length, of(events, 'guarded').length, waves(p).length]).toEqual([0, 1, 0]);
  });

  it('stops at the wall', () => {
    const p = match(14);
    send(p);
    const w = waves(p)[0]!;
    w.z = ARENA_RADIUS - 1;
    p.foe.x = 8;
    let most = 0;
    for (let k = 0; k < 30 && waves(p).length > 0; k++) {
      most = Math.max(most, w.z);
      act(p);
    }
    expect(most).toBeLessThan(ARENA_RADIUS);
    expect([waves(p).length, w.reach < 2]).toEqual([0, true]);
  });

  it('meets a foe who is already on top of them', () => {
    for (const seat of SEATS) {
      const p = match(0.9, seat);
      expect(of([...send(p), ...hold(p, 3)], 'hit').map((h) => h.move)).toEqual(['special']);
    }
  });

  it('runs one at a time, and the next is ready 90 ticks after it is gone, counted on the gauge', () => {
    for (const seat of SEATS) {
      const p = match(14, seat);
      expect([p.me.own, p.me.specialCooldown]).toEqual([100, 0]);
      send(p);
      let ticks = 0;
      const events: GameEvent[] = [];
      while (waves(p).length > 0) {
        expect([ready(p.s, seat), p.me.own]).toEqual([false, 0]);
        events.push(...act(p));
        ticks++;
      }
      expect(ticks).toBeGreaterThan(60);
      let waited = 1;
      while (!ready(p.s, seat) && waited < 200) {
        events.push(...act(p));
        waited++;
      }
      expect(waited).toBe(90);
      expect([p.me.own, p.me.specialCooldown]).toEqual([100, 0]);
      expect(of(events, 'ownFull')).toEqual([{ type: 'ownFull', who: seat }]);
      expect(of(hold(p, 200), 'ownFull')).toHaveLength(0);
    }
  });

  it('goes on when Sable is hit', () => {
    const p = match(8);
    send(p);
    p.me.invulnerable = 0;
    enter(p.me, 'hit', 40);
    expect(of(hold(p, 90), 'hit').map((h) => h.move)).toEqual(['special']);
  });

  it('lets them move while it runs: at most 20 ticks of recovery', () => {
    const { startup, active, recovery, cancelFrom } = FIGHTERS.sable.moves.special!;
    expect(recovery).toBeLessThanOrEqual(20);
    // And nothing pressed early is spent before the wave has had time to arrive.
    expect(cancelFrom).toBeGreaterThan(startup + active + recovery);
    const p = match(14);
    send(p);
    hold(p, 20);
    const z = p.me.z;
    hold(p, 20, input({ moveZ: 1 }));
    expect(p.me.z - z).toBeGreaterThan(1.5);
    expect(waves(p)).toHaveLength(1);
  });

  it('leaves the foe standing and reeling long enough for a blow from 2.7 m behind it', () => {
    for (const seat of SEATS) {
      const p = match(5, seat);
      send(p);
      let hit: GameEvent[] = [];
      for (let k = 0; k < 90 && hit.length === 0; k++) hit = of(act(p), 'hit');
      expect([p.foe.action, p.foe.y]).toEqual(['hit', 0]);
      hold(p, 8);
      p.me.z = p.foe.z - 2.7 * (seat === 0 ? 1 : -1);
      enter(p.me, 'idle');
      startAttack(p.me, 'light1');
      let next: GameEvent[] = [];
      let free = false;
      for (let k = 0; k < 40 && next.length === 0; k++) {
        free ||= p.foe.action !== 'hit';
        next = of(act(p), 'hit');
      }
      expect([next.length, free]).toEqual([1, false]);
    }
  });

  it('lets what is thrown pass over it', () => {
    const p = match(12, 0, 'tamsin');
    send(p);
    startAttack(p.foe, 'special');
    let met = 0;
    for (let k = 0; k < 40; k++) {
      met += of(act(p), 'shotClash').length;
      expect(waves(p)).toHaveLength(1);
    }
    expect(met).toBe(0);
  });

  it('runs on under a beam', () => {
    const p = match(9, 0, 'marlo');
    send(p);
    startAttack(p.foe, 'special');
    let together = 0;
    for (let k = 0; k < 40; k++) {
      expect(of(act(p), 'shotClash')).toHaveLength(0);
      if (p.s.projectiles.some((b) => b.kind === 'beam')) {
        together++;
        expect(waves(p)).toHaveLength(1);
      }
    }
    expect(together).toBeGreaterThan(5);
  });

  it('is spent on a double that stands in its way', () => {
    const p = match(8, 0, 'nell');
    send(p);
    p.foe.doubleTicks = 300;
    p.foe.doubleX = 0;
    p.foe.doubleZ = p.me.z + 4;
    p.foe.memC |= 1;
    const events = hold(p, 60);
    expect([of(events, 'doubleGone')[0]?.struck, of(events, 'hit').length, waves(p).length]).toEqual([true, 0, 0]);
  });

  it('is for the floor, and a press in the air is not saved', () => {
    const p = match(8);
    enter(p.me, 'fall');
    p.me.y = 0.4;
    p.me.vy = 0;
    expect(ready(p.s, 0)).toBe(false);
    act(p, special);
    hold(p, 40);
    expect([waves(p).length, p.me.move]).toEqual([0, null]);
  });

  it('is gone without a hit when an ultimate\'s window or cinematic begins, and with the match', () => {
    for (const seat of SEATS) {
      // Someone's window, given up again.
      const p = match(5, seat);
      send(p);
      p.foe.meter = METER_MAX;
      p.foe.controller = 'human';
      act(p, input(), input({ ult: true }));
      expect(p.s.phase).toBe('ultWindow');
      hold(p, 5);
      act(p, input(), guard);
      expect(p.s.phase).toBe('fight');
      expect([of(hold(p, 90), 'hit').length, waves(p).length]).toEqual([0, 0]);
      // The computer's opener, which has no window.
      const c = match(9, seat);
      send(c);
      c.foe.meter = METER_MAX;
      c.foe.controller = 'cpu';
      act(c, input(), input({ ult: true }));
      expect([of(hold(c, 3), 'hit').length, waves(c).length]).toEqual([0, 0]);
      const r = match(5, seat);
      r.s.config.roundsToWin = 1;
      send(r);
      r.foe.hp = 0;
      expect([of(hold(r, 2), 'hit').length, waves(r).length]).toEqual([0, 0]);
    }
  });
});

/** The foe strikes into a guard raised just in time. */
function perfectGuard(p: Pair, after = 50): GameEvent[] {
  enter(p.foe, 'idle');
  enter(p.me, 'idle');
  p.foe.z = p.me.z + (p.seat === 0 ? 1.5 : -1.5);
  p.foe.x = p.me.x;
  startAttack(p.foe, 'light1');
  p.foe.facing = p.seat === 0 ? Math.PI : 0;
  const events: GameEvent[] = [];
  for (let k = 0; k < 30 && of(events, 'perfectGuard').length === 0; k++) {
    const near = p.foe.actionTick >= FIGHTERS.juno.moves.light1!.startup - 3;
    events.push(...act(p, near ? guard : input()));
  }
  expect(of(events, 'perfectGuard')).toHaveLength(1);
  p.s.hitStop = 0;
  hold(p, after);
  return events;
}

/** Stands them `gap` apart again, facing each other. */
function apart(p: Pair, gap: number): void {
  const way = p.seat === 0 ? 1 : -1;
  p.me.x = p.foe.x = 0;
  p.me.z = -way * gap / 2;
  p.foe.z = way * gap / 2;
  p.me.facing = p.seat === 0 ? 0 : Math.PI;
  p.foe.facing = p.seat === 0 ? Math.PI : 0;
  enter(p.me, 'idle');
  enter(p.foe, 'idle');
}

const speedOfNext = (p: Pair): number => {
  apart(p, 14);
  send(p);
  const from = waves(p)[0]!.z;
  hold(p, 15);
  return Math.abs(waves(p)[0]!.z - from) * 4;
};

/** Until the wave is gone and the next may be sent. */
function rest(p: Pair): void {
  for (let k = 0; k < 300 && (waves(p).length > 0 || p.me.specialCooldown > 0); k++) act(p);
}

describe('the perfect guard', () => {
  it('has the wave ready at once, and the next one twice as fast, once', () => {
    for (const seat of SEATS) {
      const p = match(14, seat);
      send(p);
      while (waves(p).length > 0) act(p);
      expect(ready(p.s, seat)).toBe(false);
      const events = perfectGuard(p);
      expect(of(events, 'ownFull')).toEqual([{ type: 'ownFull', who: seat }]);
      expect([ready(p.s, seat), p.me.own, p.me.specialCooldown]).toEqual([true, 100, 0]);
      expect(of(perfectGuard(p), 'ownFull')).toHaveLength(0);
      expect(speedOfNext(p)).toBeCloseTo(16, 5);
      rest(p);
      expect(speedOfNext(p)).toBeCloseTo(8, 5);
    }
  });

  it('counts a wave already out: the next is ready as soon as that one is gone', () => {
    for (const seat of SEATS) {
      const p = match(14, seat);
      send(p);
      hold(p, 20);
      perfectGuardWhileOut(p);
      expect(waves(p)).toHaveLength(1);
      expect([ready(p.s, seat), p.me.own]).toEqual([false, 0]);
      while (waves(p).length > 0) act(p);
      expect([ready(p.s, seat), p.me.own]).toEqual([true, 100]);
      expect(speedOfNext(p)).toBeCloseTo(16, 5);
    }
  });

  it('stays with a winner whom the fight carries on', () => {
    const p = match(14);
    perfectGuard(p);
    p.foe.hp = 0;
    for (let k = 0; k < 600 && !(p.s.round === 2 && p.foe.action === 'idle'); k++) act(p);
    expect(p.s.round).toBe(2);
    expect(speedOfNext(p)).toBeGreaterThan(8);
  });
});

describe('the wave and an opener', () => {
  /** The foe's computer begins its ultimate, which has no window. */
  function opener(p: Pair, mine = input()): GameEvent[] {
    p.foe.controller = 'cpu';
    p.foe.meter = METER_MAX;
    const events = act(p, mine, input({ ult: true }));
    expect(p.s.phase).toBe('ultOpener');
    return events;
  }

  it('is not sent while one is out, and costs nothing: neither the 90 ticks nor the hurry', () => {
    for (const seat of SEATS) {
      for (const hurried of [false, true]) {
        for (const at of [-6, -1, 0, 1, 10]) {
          const what = `${at}, seat ${seat}${hurried ? ', hurried' : ''}`;
          const p = match(14, seat);
          if (hurried) perfectGuard(p);
          apart(p, 14);
          const events: GameEvent[] = [];
          if (at < 0) events.push(...act(p, special), ...hold(p, -at - 1));
          events.push(...opener(p, at === 0 ? special : input()));
          for (let k = 1; p.s.phase === 'ultOpener'; k++) {
            events.push(...act(p, k === at ? special : input()));
            expect([waves(p).length, p.me.own, p.me.memA], what).toEqual([0, 100, 0]);
            if (at >= 0) expect(p.me.action, what).toBe('idle');
          }
          expect(p.s.phase, what).toBe('fight');
          for (let k = 0; k < 30; k++) {
            events.push(...act(p));
            expect(waves(p), what).toHaveLength(0);
          }
          expect(of(events, 'ownFull'), what).toHaveLength(0);
          expect([ready(p.s, seat), p.me.specialCooldown], what).toEqual([true, 0]);
          expect(speedOfNext(p), what).toBeCloseTo(hurried ? 16 : 8, 5);
        }
      }
    }
  });
});

/** A perfect guard without moving either of them far from where the wave left. */
function perfectGuardWhileOut(p: Pair): void {
  const at = { x: p.foe.x, z: p.foe.z };
  p.me.x = 3;
  perfectGuard(p, 0);
  p.foe.x = at.x;
  p.foe.z = at.z;
}

describe('the wave at the wall', () => {
  it('holds nobody for ever with blows and the wave again', () => {
    for (const every of [5, 9, 14]) {
      const p = match(1.5);
      p.me.z = ARENA_RADIUS - 3.5;
      p.foe.z = ARENA_RADIUS - FIGHTER_RADIUS;
      let held = 0;
      let longest = 0;
      for (let k = 0; k < 900; k++) {
        p.foe.hp = p.foe.maxHp;
        p.foe.slips = 0;
        const out = k % every !== 0 ? input({ moveZ: 1 }) : ready(p.s, 0) ? special : attack;
        act(p, out, held > 0 ? guard : input());
        held = ['hit', 'launched', 'splat', 'down', 'getup', 'stagger'].includes(p.foe.action) && p.foe.action !== 'down' && p.foe.action !== 'getup' ? held + 1 : 0;
        longest = Math.max(longest, held);
      }
      expect(longest).toBeLessThanOrEqual(470);
    }
  });
});

/** Plays Sable's computer against a foe that does as told. */
function cpu(p: Pair, level: Difficulty, theirs: (k: number) => InputFrame, ticks: number, seed: number, each?: () => void): GameEvent[] {
  const brain = createCpu(level, seed);
  const out = input();
  const events: GameEvent[] = [];
  p.me.controller = 'cpu';
  for (let k = 0; k < ticks; k++) {
    cpuInput(brain, p.s, p.seat, out);
    events.push(...act(p, out, theirs(k)));
    each?.();
  }
  return events;
}

const LEVELS: readonly Difficulty[] = ['easy', 'normal', 'hard'];

describe('the computer', () => {
  it('gives ground to someone who walks inside, on normal and hard, and lets them in on easy', () => {
    const share = LEVELS.map((level) => {
      let away = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const p = match(1.8, (seed % 2) as PlayerIndex);
        const from = p.me.z;
        cpu(p, level, () => input(), 20, seed);
        if ((p.me.z - from) * (p.seat === 0 ? -1 : 1) > 0.6) away++;
      }
      return away / 40;
    });
    expect(share[0]).toBeLessThan(0.1);
    expect(share[1]).toBeGreaterThan(0.3);
    expect(share[2]).toBeGreaterThan(0.45);
  });

  it('goes round when the wall is at its back, and does not walk backwards for a whole round', () => {
    for (const level of ['normal', 'hard'] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const p = match(1.5);
        p.me.z = -(ARENA_RADIUS - 1);
        p.foe.z = p.me.z + 1.5;
        let back = 0;
        let longest = 0;
        cpu(p, level, () => {
          const d = flat(p) || 1;
          return input({ moveX: (p.me.x - p.foe.x) / d, moveZ: (p.me.z - p.foe.z) / d });
        }, 900, seed, () => {
          p.me.hp = p.foe.hp = 1000;
          const d = flat(p) || 1;
          const retreating = p.me.action === 'run' && (p.me.vx * (p.foe.x - p.me.x) + p.me.vz * (p.foe.z - p.me.z)) / d < -3;
          back = retreating ? back + 1 : 0;
          longest = Math.max(longest, back);
        });
        expect(longest, `${level} ${seed}`).toBeLessThan(90);
      }
    }
  });

  it('slips off along the wall from someone who has come close, not into it', () => {
    let round = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const p = match(1.8, (seed % 2) as PlayerIndex);
      p.me.x = 0;
      p.me.z = -(ARENA_RADIUS - 0.6);
      p.foe.x = 0;
      p.foe.z = p.me.z + 1.8;
      p.me.facing = 0;
      p.foe.facing = Math.PI;
      cpu(p, 'hard', () => input(), 24, seed);
      if (Math.abs(p.me.x) > 0.8) round++;
    }
    expect(round / 40).toBeGreaterThan(0.35);
  });

  it('meets a jump with the upward blow, more often the higher the level', () => {
    const met = LEVELS.map((level) => {
      let uppers = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const p = match(3, (seed % 2) as PlayerIndex);
        const events = cpu(p, level, (k) => input({ jump: k >= 4 && k < 14 }), 60, seed);
        if (of(events, 'swing').some((e) => e.who === p.seat && e.move === 'heavy1')) uppers++;
      }
      return uppers / 40;
    });
    expect(met[0]).toBeLessThan(met[1]!);
    expect(met[1]).toBeGreaterThan(0.35);
    expect(met[2]).toBeGreaterThan(0.6);
  });

  it('sends the wave from 4 to 8 m, never at someone off the floor, and walks in behind it', () => {
    for (const level of ['normal', 'hard'] as const) {
      let sent = 0;
      let followed = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const p = match(8);
        let from = 0;
        let count = 0;
        cpu(p, level, () => input(), 90, seed, () => {
          const [w] = waves(p);
          if (w && w.tick === 1 && count++ === 0) {
            sent++;
            from = flat(p);
            expect(from).toBeGreaterThan(3.8);
            expect(from).toBeLessThan(8.2);
          }
          // By the time the first is gone they have come well on.
          if (count === 1 && from > 0 && !w) {
            count++;
            if (flat(p) < from - 1) followed++;
          }
        });
      }
      expect(sent, level).toBeGreaterThan(6);
      expect(followed, level).toBeGreaterThan(sent / 2);
      const up = match(6);
      // Up there for so long that it has been seen.
      up.foe.upLately = -1;
      let waved = 0;
      cpu(up, level, () => input(), 600, 3, () => {
        enter(up.foe, 'fall');
        up.foe.y = 2;
        up.foe.vy = 0;
        waved += waves(up).length;
      });
      expect(waved).toBe(0);
    }
  });
});

describe('what the computer has seen', () => {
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

  it('is as many ticks old as it reacts late: until then it does what it would have done had nothing begun', () => {
    const early: string[] = [];
    for (const level of LEVELS) {
      for (const gap of [1.1, 1.8, 2.8, 6]) {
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

  /** Whether any of so many computers asks for this button at this distance. */
  function asks(level: Difficulty, gap: number, button: 'special' | 'heavy', set: Begin): boolean {
    for (let seed = 1; seed <= 300; seed++) {
      const p = match(gap, SEATS[seed % 2], 'ibo');
      set(p);
      const out = input();
      if (plan(createCpu(level, seed * 977), p.s, p.seat, gap, out) && out[button]) return true;
    }
    return false;
  }

  it('keeps the wave in hand from the tick it sees a guard, a swing, a dash or a jump', () => {
    for (const level of ['normal', 'hard'] as const) {
      for (const [name, begun] of BEGUN) {
        if (name === 'a run') continue;
        for (const age of [0, 5, REACT[level] - 1, REACT[level], REACT[level] + 3]) {
          const sent = asks(level, 6, 'special', (p) => {
            begun(p);
            p.foe.actionTick = age;
            if (p.foe.y > 0) p.foe.upLately = 2 ** (age + 1) - 1;
          });
          expect(sent, `${level} ${name} ${age}`).toBe(age < REACT[level]);
        }
      }
    }
  });

  it('is no older while it gives ground: a string begun then is counted from its first tick, however often it begins anew', () => {
    for (const level of ['normal', 'hard'] as const) {
      let backing = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const p = match(1.8, SEATS[seed % 2], 'ibo');
        const brain = createCpu(level, seed * 977);
        const out = input();
        for (let k = 0; k < 4; k++) {
          cpuInput(brain, p.s, p.seat, out);
          act(p, out);
        }
        if (brain.planA <= 0) continue;
        backing++;
        for (let k = 0; k < REACT[level]; k++) {
          // Two blows, neither of them old enough to be seen for itself.
          if (k === 0 || k === 7) startAttack(p.foe, k === 0 ? 'light1' : 'light2');
          p.foe.swingDone = true;
          cpuInput(brain, p.s, p.seat, out);
          expect(brain.threatTicks, `${level} ${seed}`).toBe(k + 1);
          act(p, out);
        }
      }
      expect(backing, level).toBeGreaterThan(15);
    }
  });

  it('includes at once what its own blow has done', () => {
    for (const action of ['hit', 'guardHit'] as const) {
      const back = (contact: boolean): number => {
        let count = 0;
        for (let seed = 1; seed <= 60; seed++) {
          const p = match(1.8, SEATS[seed % 2], 'ibo');
          enter(p.foe, action, 25);
          if (contact) p.me.contactAt = p.s.clock;
          const brain = createCpu('hard', seed * 977);
          plan(brain, p.s, p.seat, 1.8, input());
          if (brain.planA > 0) count++;
        }
        return count;
      };
      expect(back(true), action).toBe(0);
      expect(back(false), action).toBeGreaterThan(15);
    }
  });

  it('still strikes up at a jumper who has only just landed', () => {
    for (const level of ['normal', 'hard'] as const) {
      for (const age of [0, 3, REACT[level] - 1, REACT[level], REACT[level] + 3]) {
        const strikes = asks(level, 2.5, 'heavy', (p) => Object.assign(p.foe, { actionTick: age, upLately: -(2 ** (age + 1)) | 0 }));
        expect(strikes, `${level} ${age}`).toBe(age < REACT[level]);
      }
      // One thrown up, who lies there now, was no jumper.
      expect(asks(level, 2.5, 'heavy', (p) => Object.assign(p.foe, { action: 'down', actionTick: 3, upLately: -(2 ** 4) | 0 }))).toBe(false);
    }
  });
});

/** How many of a scripted player's blows are tips, over matches against the computer on normal. */
function tipShare(thoughtful: boolean): number {
  let tips = 0;
  let blows = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const p = match(4, 0, (['juno', 'ibo', 'nell'] as const)[seed % 3]!);
    const brain = createCpu('normal', seed);
    const theirs = input();
    let press = 0;
    let steps = 0;
    for (let k = 0; k < 1800; k++) {
      cpuInput(brain, p.s, 1, theirs);
      const d = flat(p) || 1;
      const ux = (p.foe.x - p.me.x) / d;
      const uz = (p.foe.z - p.me.z) / d;
      const out = input();
      if (press > 0) press--;
      if (thoughtful) {
        // Keeps them near the end of the umbrella: walks in, steps back, and begins a string only from out there.
        const way = d > 3.3 ? 1 : d < 3 ? -1 : 0;
        out.moveX = ux * way;
        out.moveZ = uz * way;
        const swinging = p.me.action === 'attack';
        // A string goes on only while it lands; a miss or a block ends it.
        if (!swinging) steps = 0;
        if (press === 0 && (swinging ? p.me.hitLanded && steps < 4 && d < 3.1 : d > 3 && d < 3.6)) {
          out.attack = true;
          steps++;
          press = 12;
        }
      } else {
        // Walks into them and hammers the buttons.
        out.moveX = ux;
        out.moveZ = uz;
        if (press === 0 && d < 4.5) {
          if (k % 6 === 0) out.heavy = true;
          else out.attack = true;
          press = 7 + ((k * 7) % 10);
        }
      }
      for (const e of of(step(p.s, out, theirs), 'hit')) {
        if (e.by !== 0 || e.move === 'special') continue;
        blows++;
        if (e.accent === 'tip') tips++;
      }
      p.me.hp = p.me.maxHp;
      p.foe.hp = p.foe.maxHp;
      p.s.timer = 5000;
    }
  }
  expect(blows).toBeGreaterThan(100);
  return tips / blows;
}

describe('the skill of it', () => {
  it('makes about a third of a thoughtful player\'s blows tips, and about a tenth of a masher\'s', () => {
    const thoughtful = tipShare(true);
    const masher = tipShare(false);
    expect(thoughtful).toBeGreaterThan(0.25);
    expect(masher).toBeLessThan(0.16);
    expect(thoughtful).toBeGreaterThan(2.5 * masher);
  });
});
