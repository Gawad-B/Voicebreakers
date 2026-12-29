/** Nell's own rules, and the computer that plays them. The design's numbers are written out here. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, InputFrame, MoveSlot, PlayerIndex, ShotKind } from '../../../src/core/types';
import { enter, isFree, startAttack } from '../../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, METER_MAX, PERFECT_STAGGER } from '../../../src/sim/constants';
import { createCpu, cpuInput } from '../../../src/sim/cpu';
import { FIGHTERS } from '../../../src/sim/fighters';
import { circleTouches, sendShot } from '../../../src/sim/projectiles';
import type { SimMatch } from '../../../src/sim/state';
import { plan } from '../../../src/sim/traits/nell';
import { EVERYONE, fight, input, of, run, step } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;
const special = input({ special: true });
const attack = input({ attack: true });
const heavy = input({ heavy: true });
const guard = input({ guard: true });
const jump = input({ jump: true });
const both = input({ attack: true, guard: true });

interface Pair { s: SimMatch; me: SimMatch['fighters'][number]; foe: SimMatch['fighters'][number]; seat: PlayerIndex }

/** Nell in `seat`, facing Tamsin (or another) `gap` metres away, after the first tick of the fight. */
function match(gap = 3, seat: PlayerIndex = 0, other: FighterId = 'tamsin'): Pair {
  const s = fight({ fighters: seat === 0 ? ['nell', other] : [other, 'nell'] }, gap);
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

/** Presses special once and lets the move run out. */
function press(p: Pair, ticks = 25): GameEvent[] {
  return [...act(p, special), ...hold(p, ticks)];
}

/** A double standing at `x`, `z`, as laid a moment ago. */
function stand(p: Pair, x: number, z: number, ticks = 300): void {
  Object.assign(p.me, { doubleX: x, doubleZ: z, doubleTicks: ticks, memC: 1 });
}

const flat = (p: Pair): number => Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z);
const at = (f: { x: number; z: number }) => ({ x: f.x, z: f.z });
const state = ({ hp, meter, comboHits, stun, action }: Pair['me']) => ({ hp, meter, comboHits, stun, action });

describe('the puppeteer', () => {
  it('has 900 health in a bar, runs at 7, reaches 2.1, holds five slips and changes places on a perfect guard', () => {
    const def = FIGHTERS.nell;
    expect([def.maxHp, def.runSpeed, def.moves.light1!.reach, def.slips, def.gauge, def.parry, def.throwsWeapon, def.name])
      .toEqual([900, 7, 2.1, 5, 'double', 'swap', false, 'Nell Thimble']);
    expect(match().me.slips).toBe(5);
  });

  it('hits lighter than Tamsin, blow for blow, on the whole', () => {
    const slots = ['light1', 'light2', 'light3', 'heavy1', 'heavy2', 'heavy3', 'smash', 'hammer'] as const;
    const total = (id: FighterId) => slots.reduce((n, slot) => n + FIGHTERS[id].moves[slot]!.damage, 0);
    expect(total('nell')).toBeLessThan(total('tamsin'));
  });

  it('has six combos under the names of the design, one of them at the wall', () => {
    expect(FIGHTERS.nell.combos.map((c) => c.name))
      .toEqual(['First Act', 'Quick Change', 'Trapdoor', 'Understudy', 'Full House', 'Safety Curtain']);
    expect(FIGHTERS.nell.combos.filter((c) => c.wall).map((c) => c.name)).toEqual(['Safety Curtain']);
  });
});

describe('laying a double', () => {
  it('leaves it where she stood and takes her 2.5 m straight back, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(3, seat);
      const old = at(p.me);
      const events = press(p);
      expect(of(events, 'double')).toEqual([{ type: 'double', who: seat, x: old.x, y: 0, z: old.z }]);
      expect([p.me.doubleX, p.me.doubleZ]).toEqual([old.x, old.z]);
      expect(flat(p)).toBeCloseTo(5.5, 5);
      expect(Math.abs(p.me.x - old.x)).toBeLessThan(1e-9);
      expect(p.foe.hp).toBe(p.foe.maxHp);
    }
  });

  it('comes out on the sixth tick at the latest and is over within 17', () => {
    const p = match();
    let laid = 0;
    let done = 0;
    for (let k = 0; k < 40 && !done; k++) {
      if (of(act(p, k === 0 ? special : input()), 'double').length) laid = k;
      else if (laid && p.me.action === 'idle') done = k;
    }
    expect(laid).toBeGreaterThan(0);
    expect(laid).toBeLessThanOrEqual(6);
    expect(done - laid).toBeGreaterThanOrEqual(8);
    expect(done).toBeLessThanOrEqual(17);
  });

  it('keeps her safe for 8 ticks from there', () => {
    const p = match();
    act(p, special);
    while (p.me.doubleTicks === 0) act(p);
    let safe = 0;
    while (p.me.invulnerable > 0) {
      act(p);
      safe++;
    }
    expect(safe).toBe(8);
  });

  it('is stopped by the wall, which never puts her into the foe or out of the court', () => {
    for (const seat of SEATS) {
      for (const aside of [0, 1.2]) {
        const p = match(2, seat);
        Object.assign(p.me, { x: 0, z: LIMIT - 0.3 });
        Object.assign(p.foe, { x: aside, z: LIMIT - 2 });
        press(p);
        expect(Math.hypot(p.me.x, p.me.z)).toBeLessThanOrEqual(LIMIT + 1e-6);
        expect(flat(p)).toBeGreaterThanOrEqual(2 * FIGHTER_RADIUS - 1e-6);
        expect(p.me.doubleTicks).toBeGreaterThan(0);
      }
    }
  });

  it('is for the floor: a press in the air does nothing and is not saved for the landing', () => {
    const p = match();
    act(p, jump);
    hold(p, 26);
    act(p, special);
    hold(p, 40);
    expect([p.me.doubleTicks, p.me.y]).toEqual([0, 0]);
  });

  it('cannot be started while she is reeling, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(1.2, seat);
      enter(p.me, 'hit', 40);
      press(p, 3);
      expect([p.me.action, p.me.doubleTicks]).toEqual(['hit', 0]);
      hold(p, 60);
      expect(p.me.doubleTicks).toBe(0);
    }
  });

  it('is not laid when she is hit before it comes out', () => {
    const p = match(1.2);
    startAttack(p.foe, 'light1');
    p.foe.actionTick = FIGHTERS.tamsin.moves.light1!.startup - 2;
    act(p, special);
    hold(p, 30);
    expect([p.me.doubleTicks, p.me.memA]).toEqual([0, 0]);
  });

  it('stands 360 ticks, shows the time left, goes without a blow and can be laid again 150 ticks later', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      act(p, special);
      while (p.me.doubleTicks === 0) act(p);
      expect([p.me.doubleTicks, p.me.own, p.me.specialCooldown]).toEqual([360, 100, 0]);
      hold(p, 180);
      expect(p.me.own).toBe(50);
      expect(of(hold(p, 179), 'doubleGone')).toHaveLength(0);
      expect(p.me.doubleTicks).toBe(1);
      const where = at({ x: p.me.doubleX, z: p.me.doubleZ });
      expect(of(act(p), 'doubleGone')).toEqual([{ type: 'doubleGone', who: seat, struck: false, ...where, y: 0 }]);
      expect([p.me.own, p.me.specialCooldown]).toEqual([0, 150]);
      hold(p, 149);
      press(p, 0);
      expect(p.me.specialCooldown).toBe(0);
    }
  });

  it('is not to be had before the 150 ticks are over', () => {
    const p = match(8);
    press(p);
    p.me.doubleTicks = 1;
    act(p);
    expect(p.me.specialCooldown).toBe(150);
    hold(p, 130);
    press(p, 0);
    expect(of(hold(p, 6), 'double')).toHaveLength(0);
    hold(p, 20);
    expect(of(press(p), 'double')).toHaveLength(1);
  });

  it('stays when she is launched or down, and she cannot change places then', () => {
    const p = match(3);
    press(p);
    const where = p.me.doubleX;
    enter(p.me, 'launched');
    p.me.y = 1;
    p.me.vy = 2;
    const events = hold(p, 4, special);
    hold(p, 4);
    events.push(...hold(p, 4, special));
    expect(of(events, 'swap')).toHaveLength(0);
    expect([p.me.doubleTicks > 0, p.me.doubleX]).toEqual([true, where]);
  });
});

describe('changing places', () => {
  it('swaps the two, both looking at the foe, safe for 8 ticks, as a slip that costs none, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(3, seat);
      press(p);
      const mine = at(p.me);
      const double = { x: p.me.doubleX, z: p.me.doubleZ };
      const left = p.me.doubleTicks;
      const events = [...act(p, special)];
      while (p.me.action === 'attack') events.push(...act(p));
      expect(of(events, 'swap')).toEqual([{ type: 'swap', who: seat, ...mine, y: 0 }]);
      expect(p.me.action).toBe('slip');
      expect(at(p.me)).toEqual(double);
      expect([p.me.doubleX, p.me.doubleZ]).toEqual([mine.x, mine.z]);
      expect(p.me.facing).toBeCloseTo(Math.atan2(p.foe.x - p.me.x, p.foe.z - p.me.z), 9);
      expect(p.me.doubleFacing).toBeCloseTo(Math.atan2(p.foe.x - mine.x, p.foe.z - mine.z), 9);
      expect(p.me.slips).toBe(5);
      expect(p.me.invulnerable).toBe(8);
      // Its time runs on.
      expect(p.me.doubleTicks).toBeLessThan(left);
      expect(p.me.doubleTicks).toBeGreaterThan(left - 10);
      hold(p, 8);
      expect(p.me.invulnerable).toBe(0);
    }
  });

  it('works up to 10 m apart; farther off nothing happens and nothing is used up', () => {
    for (const [far, swaps] of [[9.9, true], [10.1, false]] as const) {
      const p = match(8);
      stand(p, p.me.x, p.me.z - far);
      const events = press(p);
      expect(of(events, 'swap').length > 0, `${far}`).toBe(swaps);
      if (swaps) continue;
      expect([p.me.memB, p.me.action, p.me.doubleTicks > 0]).toEqual([0, 'idle', true]);
      // Walking back into range, a new press serves.
      p.me.z -= 1;
      expect(of(press(p), 'swap')).toHaveLength(1);
    }
  });

  it('comes no sooner than 30 ticks after the last one', () => {
    const p = match(8);
    stand(p, p.me.x + 2, p.me.z);
    const when: number[] = [];
    for (let k = 0; k < 100; k++) if (of(act(p, k % 2 === 0 ? special : input()), 'swap').length) when.push(k);
    expect(when.length).toBeGreaterThan(2);
    for (let k = 1; k < when.length; k++) expect(when[k]! - when[k - 1]!).toBeGreaterThanOrEqual(30);
    expect(when[1]! - when[0]!).toBeLessThan(40);
  });

  it('carries her out of a blow that would have landed, which finds cardboard', () => {
    for (const seat of SEATS) {
      const p = match(1.4, seat);
      stand(p, p.me.x + 5, p.me.z);
      startAttack(p.foe, 'heavy1');
      p.foe.actionTick = FIGHTERS.tamsin.moves.heavy1!.startup - 6;
      const events = [...act(p, special), ...hold(p, 30)];
      expect(of(events, 'swap')).toHaveLength(1);
      expect(of(events, 'hit')).toHaveLength(0);
      expect(of(events, 'doubleGone')).toMatchObject([{ who: seat, struck: true }]);
      expect(p.me.hp).toBe(p.me.maxHp);
    }
  });

  it('does not put her into the foe, nor out of the court', () => {
    const p = match(3);
    stand(p, p.foe.x, p.foe.z);
    press(p, 8);
    expect(flat(p)).toBeGreaterThanOrEqual(2 * FIGHTER_RADIUS - 1e-6);
    const q = match(3);
    stand(q, 0, -LIMIT);
    Object.assign(q.me, { x: 0, z: -LIMIT + 4 });
    press(q, 12);
    expect(Math.hypot(q.me.x, q.me.z)).toBeLessThanOrEqual(LIMIT + 1e-6);
  });

  it('leaves no chase under way, and nothing held, caught or met', () => {
    const p = match(8);
    stand(p, p.me.x + 2, p.me.z);
    Object.assign(p.me, { chaseLeft: 5, chaseQueued: true, pushTicks: 6, pushX: 3 });
    press(p, 6);
    expect([p.me.chaseLeft, p.me.chaseQueued, p.me.pushTicks, p.me.caught, p.me.metDouble]).toEqual([0, false, 0, 0, false]);
  });
});

describe('a blow that meets the double', () => {
  it('is spent: it falls, the foe is held 14 ticks in the swing, and nobody is hurt or fed, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      stand(p, p.foe.x, p.foe.z - 1.3 * Math.sign(p.foe.z));
      const before = [state(p.me), p.foe.hp];
      startAttack(p.foe, 'light1');
      const events = hold(p, 9);
      expect(of(events, 'doubleGone')).toMatchObject([{ who: seat, struck: true }]);
      expect(of(events, 'hit')).toHaveLength(0);
      expect(p.foe.caught).toBeGreaterThan(11);
      const tick = p.foe.actionTick;
      hold(p, p.foe.caught);
      expect(p.foe.actionTick).toBe(tick);
      act(p);
      expect(p.foe.actionTick).toBe(tick + 1);
      expect([p.me.hp, p.me.comboHits, p.foe.hp]).toEqual([(before[0] as { hp: number }).hp, 0, before[1]]);
      expect(p.foe.meter).toBeLessThan(1);
      expect([p.me.doubleTicks, p.me.specialCooldown > 120]).toEqual([0, true]);
    }
  });

  /** The foe swings once, from the floor or from up there, and drifts as they do: at cardboard or at nothing. */
  function swing(seat: PlayerIndex, id: FighterId, slot: MoveSlot, cardboard: boolean): Pair {
    const p = match(8, seat, id);
    const toward = Math.sign(p.me.z - p.foe.z);
    if (cardboard) stand(p, p.foe.x, p.foe.z + 1.3 * toward);
    if (slot.startsWith('air') || slot === 'slam') Object.assign(p.foe, { y: 1.2, vy: 2 });
    Object.assign(p.foe, { vx: 1.5, facing: toward > 0 ? 0 : Math.PI });
    startAttack(p.foe, slot);
    return p;
  }

  const SWINGS: readonly MoveSlot[] = ['light1', 'heavy1', 'air1', 'air3', 'slam'];

  it.each(SWINGS)('costs whoever threw %s exactly 14 ticks, on the floor and in the air, from either seat', (slot) => {
    for (const seat of SEATS) {
      for (const id of ['tamsin', 'juno'] as const) {
        const [free, late] = [false, true].map((cardboard) => {
          const p = swing(seat, id, slot, cardboard);
          let ticks = 0;
          for (; p.foe.action === 'attack' && ticks < 200; ticks++) act(p);
          expect(p.foe.metDouble, `${id} ${seat}`).toBe(cardboard);
          return ticks;
        });
        expect(late! - free!, `${id} ${seat}`).toBe(14);
      }
    }
  });

  it.each(SWINGS)('holds %s where it is for those ticks, and lets it go on as it was', (slot) => {
    for (const seat of SEATS) {
      const p = swing(seat, 'tamsin', slot, true);
      while (!p.foe.metDouble) act(p);
      const { x, y, z, vx, vy, vz, actionTick } = p.foe;
      for (let k = 1; k <= 14; k++) {
        act(p);
        expect({ ...at(p.foe), y: p.foe.y, vx: p.foe.vx, vy: p.foe.vy, vz: p.foe.vz, actionTick: p.foe.actionTick }, `${seat} tick ${k}`)
          .toEqual({ x, y, z, vx, vy, vz, actionTick });
      }
      act(p);
      expect([p.foe.caught, p.foe.actionTick]).toEqual([0, actionTick + 1]);
      if (y > 0) expect(p.foe.y).toBeCloseTo(y + (vy - 24 / 60) / 60, 9);
    }
  });

  it('holds one who has gone up after her as well: the way up waits with the rest', () => {
    const p = swing(0, 'tamsin', 'air1', true);
    enter(p.me, 'launched');
    Object.assign(p.me, { y: 3, vy: 9, vx: 4 });
    p.foe.chaseLeft = 12;
    while (!p.foe.metDouble) act(p);
    const { chaseLeft, vx, vy } = p.foe;
    expect(chaseLeft).toBeGreaterThan(0);
    hold(p, 14);
    expect(p.foe).toMatchObject({ chaseLeft, vx, vy });
  });

  it('leaves them open to a blow, which ends the hold with nothing of it left over', () => {
    for (const seat of SEATS) {
      for (const slot of ['light1', 'air1'] as const) {
        const p = swing(seat, 'tamsin', slot, true);
        while (!p.foe.metDouble) act(p);
        hold(p, 3);
        const { y } = p.foe;
        Object.assign(p.me, { x: p.foe.x, z: p.foe.z + Math.sign(p.me.z - p.foe.z) * 1.2 });
        startAttack(p.me, 'heavy1');
        p.me.actionTick = FIGHTERS.nell.moves.heavy1!.startup - 1;
        expect(of(act(p), 'hit'), `${slot} ${seat}`).toMatchObject([{ by: seat }]);
        expect(p.foe.action).toBe(y > 0 ? 'launched' : 'hit');
        while (p.s.hitStop > 0) act(p);
        const was = p.foe.actionTick;
        act(p);
        expect([p.foe.caught, p.foe.actionTick]).toEqual([0, was + 1]);
        if (y > 0) expect(p.foe.y).not.toBe(y);
      }
    }
  });

  it('counts when laid and struck on the same tick', () => {
    for (const seat of SEATS) {
      const p = match(1.6, seat);
      act(p, special);
      hold(p, 3);
      startAttack(p.foe, 'light3');
      p.foe.actionTick = FIGHTERS.tamsin.moves.light3!.startup - 2;
      const events = hold(p, 4);
      expect(of(events, 'double')).toHaveLength(1);
      expect(of(events, 'doubleGone')).toMatchObject([{ struck: true }]);
      expect(of(events, 'hit')).toHaveLength(0);
      expect([p.me.doubleTicks, p.me.specialCooldown > 120]).toEqual([0, true]);
    }
  });

  it.each(SWINGS)('feeds nobody: after %s both meters are what they would be without it', (slot) => {
    for (const seat of SEATS) {
      const [free, met] = [false, true].map((cardboard) => {
        const p = swing(seat, 'tamsin', slot, cardboard);
        hold(p, 40);
        expect(p.foe.metDouble).toBe(cardboard);
        return [p.me.meter, p.foe.meter, p.me.hp, p.foe.hp, p.me.guardStamina, p.foe.guardStamina];
      });
      expect(met, `${seat}`).toEqual(free);
    }
  });

  it('that fells it while she is about to change places costs her the 150 ticks, and lays no other', () => {
    for (const seat of SEATS) {
      for (const tick of [1, 2, 3, 4]) {
        const p = match(8, seat);
        stand(p, p.foe.x, p.foe.z + 1.3 * Math.sign(p.me.z - p.foe.z));
        const events = act(p, special);
        for (let k = 1; k < tick; k++) events.push(...act(p));
        startAttack(p.foe, 'light1');
        p.foe.actionTick = FIGHTERS.tamsin.moves.light1!.startup - 1;
        events.push(...act(p));
        const what = `${seat} ${tick}`;
        expect([p.me.action, p.me.move], what).toEqual(['attack', 'special']);
        expect(of(events, 'doubleGone'), what).toMatchObject([{ struck: true }]);
        expect(p.me.specialCooldown, what).toBe(150);
        for (let k = 1; k <= 149; k++) events.push(...act(p, k < 130 && k % 2 === 0 ? special : input()));
        expect(p.me.specialCooldown, what).toBe(1);
        expect([...of(events, 'swap'), ...of(events, 'double')], what).toHaveLength(0);
        act(p);
        expect(of(press(p), 'double'), what).toHaveLength(1);
      }
    }
  });

  it('is not one a throw takes hold of: the reach for it misses', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      stand(p, p.foe.x, p.foe.z - 1 * Math.sign(p.foe.z));
      const events = [...act(p, input(), both), ...hold(p, 40)];
      expect(of(events, 'grab')).toHaveLength(1);
      expect(of(events, 'grabbed')).toHaveLength(0);
      expect(of(events, 'doubleGone')).toHaveLength(0);
      expect(p.me.doubleTicks).toBeGreaterThan(0);
    }
  });

  it('is no wall and casts no guard: the foe walks through it', () => {
    const p = match(8);
    stand(p, 0, 0);
    Object.assign(p.foe, { x: 0, z: 1 });
    Object.assign(p.me, { x: 0, z: -6 });
    hold(p, 30, input(), input({ moveZ: -1 }));
    expect(p.foe.z).toBeLessThan(-2);
    expect(p.me.doubleTicks).toBeGreaterThan(0);
  });
});

describe('something sent out', () => {
  /** The foe sends one of these at Nell, past a double half way. */
  function sent(seat: PlayerIndex, foe: FighterId, double = 3, ticks = 90) {
    const p = match(6, seat, foe);
    const toward = Math.sign(p.me.z - p.foe.z);
    stand(p, 0, p.foe.z + toward * double);
    const events = [...act(p, input(), special), ...hold(p, ticks)];
    return { p, events };
  }

  const KINDS: readonly [FighterId, ShotKind][] = [['tamsin', 'pendulum'], ['ibo', 'root'], ['quill', 'kite'], ['marlo', 'beam']];

  it.each(KINDS)('of %s (%s) is spent on the double it meets first, and its sender is not held', (id, kind) => {
    for (const seat of SEATS) {
      const { p, events } = sent(seat, id);
      expect(of(events, 'shot')[0]).toMatchObject({ kind });
      expect(of(events, 'doubleGone'), `seat ${seat}`).toMatchObject([{ who: seat, struck: true }]);
      expect(of(events, 'hit'), `seat ${seat}`).toHaveLength(0);
      expect(p.foe.caught).toBe(0);
      expect([p.me.hp, p.me.doubleTicks]).toEqual([p.me.maxHp, 0]);
      expect(p.s.projectiles.filter((s) => s.kind === kind)).toHaveLength(0);
    }
  });

  it('is met by whichever of the two is nearer where it covers both', () => {
    for (const [double, hers] of [[-0.4, false], [0.4, true]] as const) {
      const p = match(6);
      stand(p, p.me.x, p.me.z + double * Math.sign(p.me.z - p.foe.z));
      const def = FIGHTERS.ibo.moves.special!;
      expect(circleTouches(p.s, p.seat, p.me.x, 1.1, p.me.z - 0.3 * Math.sign(p.me.z - p.foe.z), 0.5, def), `${double}`).toBe(hers);
    }
  });

  it('turns the blade back from there', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      stand(p, 0, 0);
      act(p, input(), special);
      let turned = 0;
      let farthest = 0;
      for (let k = 0; k < 80; k++) {
        act(p);
        const shot = p.s.projectiles[0];
        if (!shot) continue;
        farthest = Math.max(farthest, Math.abs(shot.z - p.foe.z));
        if (shot.returning && !turned) turned = k;
      }
      expect(turned).toBeGreaterThan(0);
      expect(farthest).toBeLessThan(5);
      expect(p.me.hp).toBe(p.me.maxHp);
    }
  });

  it('that is already on its way home is spent on a double as well, and still comes home', () => {
    const p = match(8);
    act(p, input(), special);
    while (!p.s.projectiles[0]?.returning) {
      p.me.x = 6;
      act(p);
    }
    const shot = p.s.projectiles[0]!;
    stand(p, shot.x, shot.z);
    const events = act(p);
    expect(of(events, 'doubleGone')).toHaveLength(1);
    expect(p.s.projectiles).toHaveLength(1);
    expect(p.s.projectiles[0]!.hitBack).toBe(true);
  });

  it('that meets its owner first leaves the double behind her standing', () => {
    for (const [id] of KINDS) {
      const { p, events } = sent(0, id, 6.5);
      // The blade comes back through the double afterwards; on the way out it is she who is met first.
      const hit = events.findIndex((e) => e.type === 'hit');
      expect(hit, id).toBeGreaterThanOrEqual(0);
      expect(of(events.slice(0, hit), 'doubleGone'), id).toHaveLength(0);
      expect(p.me.hp).toBeLessThan(p.me.maxHp);
    }
  });

  it('flies over a double it does not come down to', () => {
    const p = match(8);
    stand(p, 0, 0);
    const shot = sendShot(p.s, 1, 'kite', 0, 0.45);
    Object.assign(shot, { x: 0, y: 3, z: 0 });
    act(p);
    expect(p.me.doubleTicks).toBeGreaterThan(0);
  });
});

describe('both pressing at once', () => {
  it('comes to the same from either seat', () => {
    const [a, b] = SEATS.map((seat) => {
      const p = match(1.6, seat);
      stand(p, 4, 0);
      const events = [...act(p, special, attack), ...hold(p, 40)];
      return [of(events, 'swap').length, of(events, 'hit').length, of(events, 'doubleGone').length, p.me.hp, Math.abs(p.me.x), Math.abs(p.me.z - p.foe.z)];
    });
    expect(a).toEqual(b);
  });
});

describe('a perfect guard', () => {
  /** The foe's blow lands on a guard raised just in time. */
  function parry(p: Pair): GameEvent[] {
    startAttack(p.foe, 'light1');
    const events: GameEvent[] = [];
    for (let k = 0; k < 20; k++) {
      events.push(...act(p, p.foe.actionTick >= FIGHTERS.tamsin.moves.light1!.startup - 3 ? guard : input()));
      if (of(events, 'perfectGuard').length) break;
    }
    expect(of(events, 'perfectGuard')).toHaveLength(1);
    return events;
  }

  it('leaves a double where she stood and puts her 1.2 m behind the foe, facing them, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(2, seat);
      const old = at(p.me);
      const events = parry(p);
      expect(of(events, 'swap')).toEqual([{ type: 'swap', who: seat, ...old, y: 0 }]);
      expect([p.me.doubleX, p.me.doubleZ]).toEqual([old.x, old.z]);
      expect(p.me.doubleTicks).toBe(360);
      expect(flat(p)).toBeCloseTo(1.2, 5);
      expect((p.me.z - p.foe.z) * (old.z - p.foe.z)).toBeLessThan(0);
      expect(p.me.facing).toBeCloseTo(Math.atan2(p.foe.x - p.me.x, p.foe.z - p.me.z), 9);
      expect([p.foe.action, p.foe.stun]).toEqual(['stagger', PERFECT_STAGGER]);
    }
  });

  it('takes away one already standing without its falling', () => {
    const p = match(2);
    stand(p, 6, 6);
    const old = at(p.me);
    const events = parry(p);
    expect(of(events, 'doubleGone')).toHaveLength(0);
    expect([p.me.doubleX, p.me.doubleZ]).toEqual([old.x, old.z]);
  });

  it('frees her from roots, which otherwise keep her from laying and from changing places', () => {
    for (const seat of SEATS) {
      const p = match(2, seat);
      p.me.rooted = 60;
      parry(p);
      expect(p.me.rooted).toBe(0);
      while (p.s.hitStop > 0 || !isFree(p.me)) act(p);
      const old = at(p.me);
      hold(p, 5, input({ moveX: 1 }));
      expect(Math.hypot(p.me.x - old.x, p.me.z - old.z)).toBeGreaterThan(0.2);

      for (const standing of [false, true]) {
        const held = match(6, seat);
        if (standing) stand(held, 6, 0);
        held.me.rooted = 60;
        const events = press(held);
        expect([...of(events, 'double'), ...of(events, 'swap')]).toHaveLength(0);
        expect(held.me.rooted).toBeGreaterThan(0);
      }
    }
  });

  it('stands her beside the foe at the wall, never in front of them and never behind the wall', () => {
    let beside = 0;
    for (const seat of SEATS) {
      for (const around of [0, 1, 2.5, 4]) {
        for (const off of [0, 0.2, 0.7, 1.1]) {
          // Where she stands as seen from the foe: straight in from the wall, and ever more along it.
          for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
            const what = `${seat} ${around} ${off} ${turn}`;
            const p = match(2, seat);
            const r = LIMIT - off;
            Object.assign(p.foe, { x: Math.sin(around) * r, z: Math.cos(around) * r, facing: around + Math.PI + turn });
            Object.assign(p.me, {
              x: p.foe.x + Math.sin(around + Math.PI + turn) * 1.8, z: p.foe.z + Math.cos(around + Math.PI + turn) * 1.8,
              facing: around + turn,
            });
            // Rooted feet: a lunge would carry them away from the wall.
            p.foe.rooted = 60;
            const [from] = of(parry(p), 'swap');
            expect(Math.hypot(p.me.x, p.me.z), what).toBeLessThanOrEqual(LIMIT + 1e-6);
            expect(flat(p), what).toBeGreaterThanOrEqual(2 * FIGHTER_RADIUS);
            expect(flat(p), what).toBeLessThanOrEqual(1.3);
            // From the foe, how nearly the way to her is the way to where she was: 1 in front, 0 beside, -1 behind.
            const old = { x: from!.x - p.foe.x, z: from!.z - p.foe.z };
            const now = { x: p.me.x - p.foe.x, z: p.me.z - p.foe.z };
            const front = (old.x * now.x + old.z * now.z) / Math.hypot(old.x, old.z) / Math.hypot(now.x, now.z);
            expect(front, what).toBeLessThan(0.1);
            if (front > -0.1) beside++;
          }
        }
      }
    }
    expect(beside).toBeGreaterThan(40);
  });
});

describe('an ultimate and the end of a round', () => {
  it('takes the double away without its falling before the cinematic or under an opener', () => {
    for (const cpu of [false, true]) {
      for (const owner of ['me', 'foe'] as const) {
        const p = match(8);
        press(p);
        const caster = p[owner];
        caster.meter = METER_MAX;
        if (cpu) caster.controller = 'cpu';
        const ult = input({ ult: true });
        const events = [...(owner === 'me' ? act(p, ult) : act(p, input(), ult))];
        for (let k = 0; k < 900 && !(p.s.phase === 'fight' && p.me.doubleTicks === 0); k++) {
          events.push(...step(p.s, input(), input(), { sign: true, shout: true, shoutPower: 1 }));
          if (p.s.phase === 'ultCinematic') expect(p.me.doubleTicks, `${cpu} ${owner} tick ${p.s.phaseTick}`).toBe(0);
        }
        expect(p.me.doubleTicks, `${cpu} ${owner}`).toBe(0);
        expect(of(events, 'doubleGone')).toHaveLength(0);
      }
    }
  });

  /** The computer's opener, which comes without a window. From 13 m off it reaches nobody. */
  function opener(p: Pair, mine = input()): GameEvent[] {
    p.foe.controller = 'cpu';
    p.foe.meter = METER_MAX;
    const events = act(p, mine, input({ ult: true }));
    expect(p.s.phase).toBe('ultOpener');
    return events;
  }

  it('lets her lay none while an opener is out, saves no press for later and counts no 150 ticks', () => {
    for (const seat of SEATS) {
      const p = match(13, seat);
      const events = opener(p);
      for (let k = 0; p.s.phase === 'ultOpener'; k++) {
        events.push(...act(p, k % 2 === 0 ? special : input()));
        expect([p.me.action, p.me.doubleTicks, p.me.specialCooldown], `${seat} ${k}`).toEqual(['idle', 0, 0]);
      }
      expect(p.s.phase).toBe('fight');
      events.push(...hold(p, 20));
      expect(of(events, 'double')).toHaveLength(0);
      expect(of(press(p), 'double')).toHaveLength(1);
      expect(p.me.doubleTicks).toBeGreaterThan(300);
    }
  });

  it('nor lets one come out that was begun just before the opener', () => {
    for (const seat of SEATS) {
      for (const before of [1, 3, 5]) {
        const p = match(13, seat);
        const old = at(p.me);
        const events = [...act(p, special), ...hold(p, before - 1), ...opener(p)];
        expect(p.me.move).toBe('special');
        while (p.s.phase === 'ultOpener') events.push(...act(p));
        expect(of(events, 'double'), `${seat} ${before}`).toHaveLength(0);
        expect([p.me.doubleTicks, p.me.specialCooldown], `${seat} ${before}`).toEqual([0, 0]);
        expect(at(p.me)).toEqual(old);
      }
    }
  });

  it('leaves the one of a perfect guard, which ends the opener', () => {
    for (const seat of SEATS) {
      const p = match(13, seat);
      opener(p);
      // The blade she threw before it.
      const blade = sendShot(p.s, seat === 0 ? 1 : 0, 'pendulum', 12, 0.4);
      blade.z = p.me.z + Math.sign(p.foe.z - p.me.z) * 2;
      const events: GameEvent[] = [];
      for (let k = 0; k < 12 && !of(events, 'perfectGuard').length; k++) {
        expect(p.s.phase).toBe('ultOpener');
        events.push(...act(p, Math.abs(blade.z - p.me.z) < 1.3 ? guard : input()));
      }
      expect(of(events, 'perfectGuard')).toHaveLength(1);
      expect(p.s.phase).toBe('fight');
      hold(p, 5);
      expect(p.me.doubleTicks).toBeGreaterThan(300);
    }
  });

  it('leaves the double standing when the window is called off, and it may be laid anew 150 ticks after a cinematic', () => {
    const off = match(8);
    press(off);
    off.me.meter = METER_MAX;
    act(off, input({ ult: true }));
    expect(off.s.phase).toBe('ultWindow');
    act(off);
    act(off, guard);
    expect(off.s.phase).toBe('fight');
    hold(off, 3);
    expect(off.me.doubleTicks).toBeGreaterThan(300);

    const p = match(8);
    press(p);
    p.me.meter = METER_MAX;
    act(p, input({ ult: true }));
    for (let k = 0; k < 900 && !(k > 0 && p.s.phase === 'fight'); k++) step(p.s, input(), input(), { sign: true, shout: true, shoutPower: 1 });
    hold(p, 2);
    expect(p.me.specialCooldown).toBeGreaterThan(140);
    expect(p.me.specialCooldown).toBeLessThanOrEqual(150);
  });

  it('starts the next round clean', () => {
    const p = match(8);
    press(p);
    expect(p.me.doubleTicks).toBeGreaterThan(0);
    p.foe.hp = 0;
    hold(p, 500);
    expect(p.s.round).toBe(2);
    expect([p.me.doubleTicks, p.me.own, p.me.specialCooldown, p.me.memA, p.me.memB, p.me.memC]).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('the special in a string', () => {
  /**
   * Presses each button of a string until it has started something, against someone who guards from the first blow on: the blows
   * that land and the ticks they were free. A double stands behind them when `behind`.
   */
  function play(keys: readonly ('attack' | 'heavy' | 'special')[], victim: FighterId, behind: boolean) {
    const s = fight({ fighters: ['nell', victim] }, 0.95);
    step(s);
    const [me, foe] = s.fighters;
    if (behind) Object.assign(me, { doubleX: 0, doubleZ: foe.z + 1.6, doubleTicks: 300, memC: 1 });
    const hits: string[] = [];
    let free = 0;
    let next = 0;
    let last = 0;
    for (let k = 0; k < 240; k++) {
      const out = input();
      const key = keys[next];
      if (key && k % 2 === 0 && s.hitStop === 0) out[key] = true;
      if (hits.length > 0) foe.slips = 0;
      const events = step(s, out, hits.length > 0 ? guard : input());
      if (me.action === 'attack' && me.actionTick === 0 && s.hitStop === 0) next++;
      hits.push(...of(events, 'hit').map((e) => e.move));
      free += of(events, 'guarded').length;
      if (hits.length > 0 && next < keys.length && isFree(foe)) free++;
      if (of(events, 'hit').length) last = k;
    }
    return { hits, free, last, behind: me.z > foe.z };
  }

  it('changes places out of the third light blow and goes on behind them', () => {
    for (const victim of EVERYONE) {
      const r = play(['attack', 'attack', 'attack', 'special', 'heavy', 'heavy'], victim, true);
      expect(r, victim).toMatchObject({ free: 0, behind: true, hits: ['light1', 'light2', 'light3', 'heavy1', 'heavy2'] });
    }
  });

  it('may lay a double first and come back in with a string', () => {
    for (const victim of EVERYONE) {
      const r = play(['special', 'attack', 'attack', 'attack', 'heavy'], victim, false);
      expect(r, victim).toMatchObject({ free: 0, hits: ['light1', 'light2', 'light3', 'hammer'] });
    }
  });

  it('gives no endless string by laying and changing places', () => {
    for (const seat of SEATS) {
      const p = match(1.2, seat);
      let longest = 0;
      let held = 0;
      const pattern: InputFrame[] = [attack, input(), attack, input(), special, input(), heavy, input()];
      for (let k = 0; k < 1500; k++) {
        p.foe.hp = p.foe.maxHp;
        p.foe.slips = 0;
        act(p, pattern[(k >> 2) % pattern.length]!, k % 2 === 0 ? guard : input({ guard: true }));
        held = isFree(p.foe) ? 0 : held + 1;
        longest = Math.max(longest, held);
      }
      expect(longest).toBeLessThan(300);
      run(p.s, 1);
    }
  });
});

const LEVELS: readonly Difficulty[] = ['easy', 'normal', 'hard'];

/** Nell played by the computer in seat 1 against Tamsin, who is whatever `theirs` makes of them. */
function duel(level: Difficulty, seed: number, ticks: number, theirs: (s: SimMatch, t: number) => InputFrame = () => input()) {
  const s = fight({ fighters: ['tamsin', 'nell'], controllers: ['human', 'cpu'] }, 7);
  const brain = createCpu(level, seed);
  const out = input();
  const tally = { double: 0, most: 0 };
  let swaps = 0;
  for (let t = 0; t < ticks; t++) {
    cpuInput(brain, s, 1, out);
    const events = step(s, theirs(s, t), out);
    tally.double += of(events, 'double').length;
    const parried = of(events, 'perfectGuard').length > 0;
    for (const e of events) {
      // A perfect guard puts up a new one; its change of places is not one she chose.
      if (e.type === 'double' || (e.type === 'swap' && parried)) swaps = 0;
      if (e.type === 'swap' && !parried) {
        tally.most = Math.max(tally.most, ++swaps);
      }
    }
    s.fighters[0].hp = s.fighters[0].maxHp;
    s.fighters[1].hp = s.fighters[1].maxHp;
    s.timer = 5000;
  }
  return tally;
}

/** A Tamsin who walks up and swings, now and then heavily. */
function swinger(s: SimMatch, t: number): InputFrame {
  const [a, b] = s.fighters;
  const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const walk = d > 2 ? 1 : 0;
  return input({ moveX: ((b.x - a.x) / d) * walk, moveZ: ((b.z - a.z) / d) * walk, heavy: d < 3.4 && t % 45 === 0 });
}

describe('the computer as Nell', () => {
  const total = (level: Difficulty) => {
    const sum = { double: 0, most: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const t = duel(level, seed, 3600, swinger);
      sum.double += t.double;
      sum.most = Math.max(sum.most, t.most);
    }
    return sum;
  };

  it('lays doubles now and then on easy, more on normal, most on hard, and never changes places over and over', () => {
    const [easy, normal, hard] = LEVELS.map(total);
    expect(easy!.double).toBeGreaterThan(3);
    expect(normal!.double).toBeGreaterThan(easy!.double * 1.4);
    expect(hard!.double).toBeGreaterThan(normal!.double);
    // At most so many for one double.
    expect(easy!.most).toBeLessThanOrEqual(1);
    expect(normal!.most).toBeLessThanOrEqual(2);
    expect(hard!.most).toBeLessThanOrEqual(3);
  });

  /** Of 100 seeds, how often it changes places when Tamsin does this and the double stands at `doubleZ`. */
  function swapped(level: Difficulty, set: (s: SimMatch) => void, gap: number, foe: FighterId = 'tamsin'): number {
    let n = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const s = fight({ fighters: [foe, 'nell'], controllers: ['human', 'cpu'] }, gap);
      step(s);
      const brain = createCpu(level, seed);
      brain.rest = 10_000;
      brain.planA = 10_000;
      set(s);
      const out = input();
      for (let t = 0; t < 40; t++) {
        cpuInput(brain, s, 1, out);
        const events = step(s, input(), out);
        if (of(events, 'swap').length) {
          if (!of(events, 'perfectGuard').length) n++;
          break;
        }
      }
    }
    return n;
  }

  const behindHer = (s: SimMatch) => Object.assign(s.fighters[1], { doubleX: 6, doubleZ: s.fighters[1].z, doubleTicks: 300, memC: 1 });

  it('changes places out of a slow blow it has seen, hardly ever on easy, often on normal, nearly always on hard', () => {
    const swing = (s: SimMatch) => {
      behindHer(s);
      startAttack(s.fighters[0], 'heavy3');
    };
    const [easy, normal, hard] = LEVELS.map((level) => swapped(level, swing, 3, 'ibo'));
    expect(easy!).toBeLessThan(25);
    expect(normal!).toBeGreaterThan(35);
    expect(normal!).toBeLessThan(80);
    expect(hard!).toBeGreaterThan(normal!);
  });

  it('changes places only so often for one double: twice on normal, three times on hard', () => {
    for (const [level, most] of [['normal', 2], ['hard', 3]] as const) {
      const after = (made: number) => {
        let n = 0;
        for (let seed = 1; seed <= 40; seed++) {
          const s = fight({ fighters: ['tamsin', 'nell'], controllers: ['human', 'cpu'] }, 3);
          step(s);
          const [foe, me] = s.fighters;
          Object.assign(me, { x: 0, z: LIMIT - 0.2, doubleX: 0, doubleZ: LIMIT - 9, doubleTicks: 300, memC: 1 });
          Object.assign(foe, { x: 0, z: LIMIT - 2.6 });
          const brain = createCpu(level, seed);
          brain.rest = 10_000;
          brain.planB = made;
          const out = input();
          for (let t = 0; t < 40; t++) {
            cpuInput(brain, s, 1, out);
            const events = step(s, input(), out);
            if (of(events, 'swap').length) {
              n++;
              break;
            }
          }
        }
        return n;
      };
      expect(after(most - 1), level).toBeGreaterThan(5);
      expect(after(most), level).toBe(0);
    }
  });

  it('changes places out of a corner', () => {
    const wall = (s: SimMatch) => {
      const [foe, me] = s.fighters;
      Object.assign(me, { x: 0, z: LIMIT - 0.2, doubleX: 0, doubleZ: LIMIT - 9, doubleTicks: 300, memC: 1 });
      Object.assign(foe, { x: 0, z: LIMIT - 2.6 });
    };
    expect(swapped('hard', wall, 3)).toBeGreaterThan(50);
  });

  it('does not change places for no reason, nor when that would carry her nowhere', () => {
    expect(swapped('hard', behindHer, 6)).toBe(0);
    const near = (s: SimMatch) => {
      const [foe, me] = s.fighters;
      Object.assign(me, { doubleX: foe.x, doubleZ: foe.z + 0.5, doubleTicks: 300, memC: 1 });
      startAttack(foe, 'heavy3');
    };
    expect(swapped('hard', near, 3, 'ibo')).toBe(0);
  });

  /** After so many ticks it sees what the foe does. */
  const REACT = { easy: 20, normal: 12, hard: 11 } as const;

  type Set = (s: SimMatch) => void;
  const between = (s: SimMatch, share: number) => {
    const [foe, me] = s.fighters;
    Object.assign(me, { doubleX: 0.5, doubleZ: foe.z + (me.z - foe.z) * share, doubleTicks: 300, memC: 1 });
  };
  const PLACES: readonly [string, number, Set][] = [
    ...[1.5, 2.5, 5, 8].map((gap): [string, number, Set] => [`${gap} m off without a double`, gap, () => {}]),
    ['with a double between them', 7, (s) => between(s, 0.5)],
    ['with a double far off', 3, behindHer],
    ['with a double beside the foe', 4, (s) => between(s, 0.2)],
  ];
  /** What the foe can have begun a moment ago. */
  const BEGUN: readonly [string, Set][] = [
    ...(['light1', 'light3', 'heavy1', 'heavy3', 'special', 'dash'] as const).map((move): [string, Set] => [move, (s) => startAttack(s.fighters[0], move)]),
    ...(['guard', 'dash', 'down', 'run', 'grab'] as const).map((action): [string, Set] => [`${action}ing`, (s) => enter(s.fighters[0], action)]),
    ['jumping', (s) => { enter(s.fighters[0], 'jump'); s.fighters[0].y = 1.5; }],
  ];

  /** What a hundred computers do in this place, the foe having begun this so many ticks ago. */
  function answers(level: Difficulty, [, gap, set]: (typeof PLACES)[number], begun: Set | null, age: number): string {
    const all: unknown[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const s = fight({ fighters: ['ibo', 'nell'], controllers: ['human', 'cpu'] }, gap);
      set(s);
      if (begun) {
        begun(s);
        s.fighters[0].actionTick = age;
        if (s.fighters[0].y > 0) s.fighters[0].upLately = 2 ** (age + 1) - 1;
      }
      const brain = createCpu(level, seed * 977);
      const out = input();
      all.push([plan(brain, s, 1, gap, out), out, brain.rng, brain.planA, brain.planB]);
    }
    return JSON.stringify(all);
  }

  it('does what it would have done had nothing begun, until it has seen what the foe does', () => {
    const early: string[] = [];
    for (const level of LEVELS) {
      for (const place of PLACES) {
        const nothing = answers(level, place, null, 0);
        for (const [name, begun] of BEGUN) {
          for (const age of [0, 1, 5, REACT[level] - 1]) {
            if (answers(level, place, begun, age) !== nothing) early.push(`${level}, ${place[0]}, ${name} for ${age}`);
          }
        }
      }
    }
    expect(early).toEqual([]);
  });

  /** For each of a hundred computers that does it: how many ticks after `set` it asks for the special, or starts a string. */
  function delays(level: Difficulty, gap: number, set: Set, what: 'special' | 'string'): number[] {
    const all: number[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const s = fight({ fighters: ['ibo', 'nell'], controllers: ['human', 'cpu'] }, gap);
      step(s);
      set(s);
      const brain = createCpu(level, seed * 977);
      brain.rest = brain.planA = 10_000;
      const out = input();
      for (let t = 0; t < 40; t++) {
        cpuInput(brain, s, 1, out);
        if (what === 'special' ? out.special : brain.striking) {
          all.push(t);
          break;
        }
        step(s, input(), out);
      }
    }
    return all;
  }

  it('changes places out of a swing, a dash and a corner as many ticks late as it sees anything', () => {
    const far = (s: SimMatch) => Object.assign(s.fighters[1], { doubleX: 7, doubleZ: s.fighters[1].z, doubleTicks: 300, memC: 1 });
    const reasons: readonly [string, number, Set][] = [
      ['swing', 3, (s) => { far(s); startAttack(s.fighters[0], 'heavy3'); }],
      ['dash', 4, (s) => { far(s); enter(s.fighters[0], 'dash'); }],
      ['corner', 3, (s) => {
        const [foe, me] = s.fighters;
        Object.assign(me, { x: 0, z: LIMIT - 0.2, doubleX: 0, doubleZ: LIMIT - 9, doubleTicks: 300, memC: 1 });
        Object.assign(foe, { x: 0, z: LIMIT - 2.6 });
      }],
    ];
    for (const [level, least] of [['normal', 25], ['hard', 50]] as const) {
      for (const [name, gap, set] of reasons) {
        const late = delays(level, gap, set, 'special');
        expect(late.length, `${level} ${name}`).toBeGreaterThan(least);
        expect([...new Set(late)], `${level} ${name}`).toEqual([REACT[level]]);
      }
    }
  });

  it('strikes at the one held in the cardboard as many ticks late', () => {
    const held = (s: SimMatch) => {
      const [foe] = s.fighters;
      startAttack(foe, 'light1');
      Object.assign(foe, { actionTick: 12, swingDone: true, metDouble: true, caught: 14 });
    };
    for (const level of ['normal', 'hard'] as const) {
      const late = delays(level, 2, held, 'string');
      expect(late.length, level).toBeGreaterThan(50);
      expect(Math.min(...late), level).toBe(REACT[level]);
    }
  });

  it('lays none while it sees a dash coming, and lays one beside someone it has seen go down', () => {
    const lays = (set: Set, gap: number, seen: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const s = fight({ fighters: ['ibo', 'nell'], controllers: ['human', 'cpu'] }, gap);
        set(s);
        const brain = createCpu('hard', seed * 977);
        brain.untouchable = seen;
        const out = input();
        if (plan(brain, s, 1, gap, out) && out.special) n++;
      }
      return n;
    };
    const dashing = (age: number) => (s: SimMatch) => { enter(s.fighters[0], 'dash'); s.fighters[0].actionTick = age; };
    const down = (age: number) => (s: SimMatch) => { enter(s.fighters[0], 'down'); s.fighters[0].actionTick = age; };
    expect(lays(dashing(10), 6, false)).toBeGreaterThan(10);
    expect(lays(dashing(11), 6, false)).toBe(0);
    expect(lays(down(11), 2, true)).toBeGreaterThan(10);
    expect(lays(down(11), 2, false)).toBe(0);
    // Out of reach already for another reason, a slip for one: that they lie is seen no sooner for it.
    expect(lays(down(10), 2, true)).toBe(0);
  });

  it('does not lay one with the foe on top of it', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = fight({ fighters: ['tamsin', 'nell'], controllers: ['human', 'cpu'] }, 1.5);
      const brain = createCpu('hard', seed);
      const out = input();
      for (let t = 0; t < 120; t++) {
        Object.assign(s.fighters[0], { x: s.fighters[1].x, z: s.fighters[1].z - 1.5 });
        cpuInput(brain, s, 1, out);
        expect(of(step(s, input(), out), 'double')).toHaveLength(0);
      }
    }
  });

  it('goes for someone held in the cardboard, and sooner the quicker it sees', () => {
    for (const level of ['normal', 'hard'] as const) {
      let struck = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const s = fight({ fighters: ['tamsin', 'nell'], controllers: ['human', 'cpu'] }, 3.5);
        step(s);
        const [foe, me] = s.fighters;
        Object.assign(me, { doubleX: 0, doubleZ: foe.z + 1.4, doubleTicks: 300, memC: 1 });
        const brain = createCpu(level, seed);
        brain.rest = 10_000;
        brain.planA = 10_000;
        startAttack(foe, 'light1');
        const out = input();
        let hits = 0;
        for (let t = 0; t < 45; t++) {
          cpuInput(brain, s, 1, out);
          hits += of(step(s, input(), out), 'hit').filter((e) => e.by === 1).length;
        }
        if (hits > 0) struck++;
      }
      expect(struck, level).toBeGreaterThan(25);
    }
  });

  it('plays the same match from the same seed', () => {
    const once = () => duel('hard', 9, 1500, swinger);
    expect(once()).toEqual(once());
  });
});
