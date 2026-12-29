/** Marlo's own rules, and the computer that plays them. The design's numbers are written out here. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, MoveSlot, PlayerIndex } from '../../../src/core/types';
import { enter } from '../../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, METER_MAX, PERFECT_STAGGER } from '../../../src/sim/constants';
import { createCpu, cpuInput } from '../../../src/sim/cpu';
import { profileOf } from '../../../src/sim/cpu-profile';
import { FIGHTERS } from '../../../src/sim/fighters';
import { sendShot, stepProjectiles } from '../../../src/sim/projectiles';
import type { SimMatch } from '../../../src/sim/state';
import { plan, ready } from '../../../src/sim/traits/marlo';
import { fight, input, of, run, step, until } from '../helpers';

const SEATS: readonly PlayerIndex[] = [0, 1];
const jump = input({ jump: true });
const dash = input({ dash: true });
const attack = input({ attack: true });
const heavy = input({ heavy: true });
const special = input({ special: true });
const guard = input({ guard: true });

interface Pair { s: SimMatch; me: SimMatch['fighters'][number]; foe: SimMatch['fighters'][number]; seat: PlayerIndex }

/** Marlo in `seat`, facing Tamsin (or another) `gap` metres away. */
function match(gap = 8, seat: PlayerIndex = 0, other: FighterId = 'tamsin'): Pair {
  const s = fight({ fighters: seat === 0 ? ['marlo', other] : [other, 'marlo'] }, gap);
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

/** Holds jump until he hovers. */
function hovering(p: Pair): number {
  for (let k = 1; k < 60; k++) {
    act(p, jump);
    if (p.me.action === 'hover') return k;
  }
  throw new Error('never hovered');
}

/** Puts Marlo in the air under no one's blow. */
function lift(p: Pair, y: number): void {
  enter(p.me, 'fall');
  p.me.y = y;
  p.me.vy = 0;
}

const flat = (p: Pair): number => Math.hypot(p.foe.x - p.me.x, p.foe.z - p.me.z);
const state = ({ hp, meter, comboHits, stun, action }: Pair['me']) => ({ hp, meter, comboHits, stun, action });

describe('the keeper', () => {
  it('has 1000 health, runs at 6.8, reaches 2.1, dazzles and holds oil', () => {
    const def = FIGHTERS.marlo;
    expect([def.maxHp, def.runSpeed, def.moves.light1!.reach, def.gauge, def.parry, def.throwsWeapon])
      .toEqual([1000, 6.8, 2.1, 'oil', 'dazzle', false]);
  });

  it('has six combos under the names of the design, one of them at the wall', () => {
    expect(FIGHTERS.marlo.combos.map((c) => c.name))
      .toEqual(['Lamp Lighting', 'High Water', 'Fog Horn', 'Night Shift', 'Homeward', 'Rock Bottom']);
    expect(FIGHTERS.marlo.combos.filter((c) => c.wall).map((c) => c.name)).toEqual(['Rock Bottom']);
  });
});

describe('the oil', () => {
  it('starts full and comes back at 12 a second with both feet on the floor, saying so once', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      expect(p.me.own).toBe(100);
      p.me.own = 10;
      expect(of(hold(p, 60), 'ownFull')).toHaveLength(0);
      expect(p.me.own).toBeCloseTo(22, 5);
      expect(of(hold(p, 600), 'ownFull')).toEqual([{ type: 'ownFull', who: seat }]);
      expect(p.me.own).toBe(100);
    }
  });

  it('does not come back in the air, during the beam, or while he lies or flies from a blow', () => {
    const air = match();
    air.me.own = 10;
    lift(air, 3);
    hold(air, 10);
    expect(air.me.own).toBe(10);
    const beam = match();
    act(beam, special);
    hold(beam, 30);
    const left = beam.me.own;
    hold(beam, 20);
    expect([beam.me.move, beam.me.own]).toEqual(['special', left]);
    for (const action of ['down', 'getup', 'launched'] as const) {
      const p = match();
      p.me.own = 10;
      enter(p.me, action, 60);
      hold(p, 5);
      expect(p.me.own, action).toBe(10);
    }
  });
});

describe('the hover', () => {
  it('begins at the top of a held jump, so that a jump stays a jump', () => {
    const tapped = match();
    hold(tapped, 4, jump);
    hold(tapped, 16);
    expect(tapped.me.action).not.toBe('hover');
    const held = match();
    act(held, jump);
    expect(held.me.action).toBe('jump');
    const ticks = hovering(held);
    expect(ticks).toBeGreaterThan(15);
    expect(held.me.own).toBeGreaterThan(99);
  });

  it('burns 30 a second, rises at up to 3 m/s to 3 m and steers at up to 6 m/s, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(12, seat);
      hovering(p);
      const own = p.me.own;
      let fastest = 0;
      let top = 0;
      let quickest = 0;
      for (let k = 0; k < 60; k++) {
        const { x, z, y } = p.me;
        act(p, input({ jump: true, moveX: 1 }));
        fastest = Math.max(fastest, (p.me.y - y) * 60);
        quickest = Math.max(quickest, Math.hypot(p.me.x - x, p.me.z - z) * 60);
        top = Math.max(top, p.me.y);
      }
      expect(own - p.me.own).toBeCloseTo(30, 5);
      expect(fastest).toBeLessThanOrEqual(3 + 1e-6);
      expect(fastest).toBeGreaterThan(2.5);
      expect(top).toBeLessThanOrEqual(3 + 1e-6);
      expect(top).toBeGreaterThan(2.9);
      expect(quickest).toBeLessThanOrEqual(6 + 1e-6);
      expect(quickest).toBeGreaterThan(5.9);
    }
  });

  it('never goes higher than 3 m or faster than 3 m/s up, whatever has pushed at him', () => {
    for (const seat of SEATS) {
      const p = match(12, seat);
      hovering(p);
      for (let k = 0; k < 600; k++) {
        p.me.own = 100;
        if (k % 50 === 0) p.me.vy = 9;
        const y = p.me.y;
        act(p, jump);
        expect(p.me.y).toBeLessThanOrEqual(3 + 1e-6);
        expect(p.me.y - y).toBeLessThanOrEqual(3 / 60 + 1e-6);
      }
    }
  });

  it('is not carried higher by a blow he lands from up there, a slip or an ultimate, nor rises past the wall', () => {
    for (const seat of SEATS) {
      const p = match(1.2, seat);
      hovering(p);
      let hits = 0;
      for (let k = 0; k < 600; k++) {
        p.me.own = 100;
        p.foe.hp = p.foe.maxHp;
        if (k % 24 === 0) {
          enter(p.foe, 'idle');
          // One blow a flight is the rule; the test gives it back, to land many from up there.
          p.me.airUsed = false;
          // Struck from just under the ceiling.
          if (p.me.action === 'hover') p.me.y = 2.97;
        }
        p.foe.y = 0;
        // The foe is held up beside him, where a blow of his reaches.
        if (k % 24 < 12) {
          enter(p.foe, 'fall');
          p.foe.y = Math.max(0.1, p.me.y - 0.4);
          p.foe.vy = 0;
        }
        p.foe.x = p.me.x;
        p.foe.z = p.me.z + 1.2;
        p.me.facing = 0;
        hits += of(act(p, input({ jump: true, attack: k % 24 === 0 })), 'hit').length;
        expect(p.me.y, `${k}`).toBeLessThanOrEqual(3 + 1e-6);
      }
      expect(hits).toBeGreaterThan(3);
      const wall = match(8, seat);
      wall.me.x = 0;
      wall.me.z = ARENA_RADIUS - FIGHTER_RADIUS - 0.2;
      hovering(wall);
      for (let k = 0; k < 120; k++) {
        act(wall, input({ jump: true, moveZ: 1 }));
        expect(wall.me.y).toBeLessThanOrEqual(3 + 1e-6);
        expect(Math.hypot(wall.me.x, wall.me.z)).toBeLessThanOrEqual(ARENA_RADIUS - FIGHTER_RADIUS + 1e-6);
      }
      const ult = match(3, seat);
      hovering(ult);
      ult.foe.meter = METER_MAX;
      act(ult, jump, input({ ult: true }));
      for (let k = 0; k < 600; k++) {
        act(ult, jump);
        expect(ult.me.y).toBeLessThanOrEqual(3 + 1e-6);
      }
    }
  });

  it('ends when the button is let go, when the oil is gone and when he is hit', () => {
    const let_go = match();
    hovering(let_go);
    act(let_go);
    expect([let_go.me.action, let_go.me.vy <= 0]).toEqual(['fall', true]);
    for (const seat of SEATS) {
      const dry = match(12, seat);
      hovering(dry);
      const events = hold(dry, 210, jump);
      expect(of(events, 'ownSpent')).toEqual([{ type: 'ownSpent', who: seat }]);
      expect(dry.me.action).not.toBe('hover');
      expect(dry.me.own).toBeLessThan(100 * 0.1);
      run(dry.s, 60);
      expect(dry.me.y).toBe(0);
    }
    const hit = match(1.6);
    hovering(hit);
    hit.me.y = 1;
    enter(hit.me, 'launched');
    const own = hit.me.own;
    hold(hit, 3, jump);
    expect([hit.me.action, hit.me.own]).toEqual(['launched', own]);
  });

  it('cannot be had by a rooted man, and any air move works out of it at full speed', () => {
    const rooted = match();
    lift(rooted, 2);
    rooted.me.rooted = 30;
    hold(rooted, 2, jump);
    expect(rooted.me.action).toBe('fall');
    for (const [button, move] of [[input({ jump: true, attack: true }), 'air1'], [input({ jump: true, heavy: true }), 'slam']] as const) {
      const p = match();
      hovering(p);
      act(p, button);
      expect([p.me.action, p.me.move, p.me.haste]).toEqual(['attack', move, 1]);
    }
  });

  it('can be struck by someone who jumps at him', () => {
    for (const seat of SEATS) {
      const p = match(1.2, seat);
      hovering(p);
      hold(p, 20, jump);
      let hit = 0;
      for (let k = 0; k < 60 && hit === 0; k++) {
        p.foe.x = p.me.x;
        p.foe.z = p.me.z + 1.2;
        hit += of(act(p, jump, input({ jump: k < 12, attack: k > 10 && k % 6 === 0 })), 'hit').filter((e) => e.by !== seat).length;
      }
      expect(hit).toBe(1);
      expect(p.me.action).not.toBe('hover');
    }
  });
});

describe('the rush', () => {
  it('takes 25 oil and goes straight at the foe at 22 m/s to arm\'s length, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(6, seat);
      lift(p, 2.5);
      const events = act(p, dash);
      expect(of(events, 'airJump')).toHaveLength(1);
      expect(p.me.own).toBe(75);
      expect(Math.hypot(p.me.vx, p.me.vy, p.me.vz)).toBeCloseTo(22, 5);
      expect(p.me.vy).toBeLessThan(0);
      hold(p, 30);
      expect(flat(p)).toBeGreaterThan(1);
      expect(flat(p)).toBeLessThan(1.6);
      // Getting there is no blow.
      expect(state(p.foe)).toMatchObject({ hp: p.foe.maxHp, comboHits: 0, stun: 0, action: 'idle' });
      expect(state(p.me)).toMatchObject({ hp: 1000, comboHits: 0, stun: 0 });
    }
  });

  it('goes no more than 8 m', () => {
    const p = match(14);
    lift(p, 2.5);
    const z = p.me.z;
    act(p, dash);
    for (let k = 0; k < 60 && p.me.action === 'dash'; k++) act(p);
    expect(Math.abs(p.me.z - z)).toBeGreaterThan(7.6);
    expect(Math.abs(p.me.z - z)).toBeLessThanOrEqual(8 + 1e-6);
  });

  it('is nothing without 25 oil', () => {
    for (const seat of SEATS) {
      const p = match(6, seat);
      p.me.own = 24;
      lift(p, 2.5);
      const events = act(p, dash);
      hold(p, 6);
      expect(of(events, 'airJump')).toHaveLength(0);
      expect([p.me.action, p.me.own]).toEqual(['fall', 24]);
      expect(flat(p)).toBeCloseTo(6, 5);
      const just = match(6, seat);
      just.me.own = 25;
      lift(just, 2.5);
      expect(of(act(just, dash), 'ownSpent')).toHaveLength(1);
      expect(just.me.own).toBe(0);
    }
  });

  it('comes once a flight', () => {
    const p = match(14);
    hovering(p);
    act(p, input({ jump: true, dash: true }));
    for (let k = 0; k < 40; k++) act(p, jump);
    p.me.dashCooldown = 0;
    expect(of(act(p, input({ jump: true, dash: true })), 'airJump')).toHaveLength(0);
    run(p.s, 90);
    expect(p.me.y).toBe(0);
    lift(p, 2);
    p.me.dashCooldown = 0;
    expect(of(act(p, dash), 'airJump')).toHaveLength(1);
  });

  it('leads into air1 and into the slam', () => {
    for (const [button, move] of [[attack, 'air1'], [heavy, 'slam']] as const) {
      const p = match(5);
      lift(p, 1.2);
      act(p, dash);
      hold(p, 6);
      act(p, button);
      hold(p, 8);
      expect([p.me.action, p.me.move]).toEqual(['attack', move]);
    }
  });

  it('goes for the double when the stick points at it', () => {
    for (const seat of SEATS) {
      const p = match(6, seat);
      lift(p, 2);
      p.foe.doubleTicks = 300;
      p.foe.doubleX = p.me.x + 6;
      p.foe.doubleZ = p.me.z;
      act(p, input({ dash: true, moveX: 1 }));
      hold(p, 8);
      expect(p.me.vx).toBeGreaterThan(0);
      expect(Math.abs(p.me.z - (seat === 0 ? -3 : 3))).toBeLessThan(0.1);
    }
  });
});

describe('a rush, once more', () => {
  it('goes at the fighter on the next flight, when the last one went at the double', () => {
    for (const seat of SEATS) {
      const p = match(6, seat);
      Object.assign(p.foe, { doubleTicks: 900, doubleX: 8, doubleZ: p.me.z });
      lift(p, 2);
      act(p, input({ dash: true, moveX: 1 }));
      hold(p, 60);
      expect([p.me.y, p.me.x > 5]).toEqual([0, true]);
      // Back to where the fighter is the nearer.
      Object.assign(p.me, { x: 0, z: p.foe.z - Math.sign(p.foe.z) * 5, dashCooldown: 0 });
      lift(p, 2);
      act(p, dash);
      hold(p, 14);
      expect(flat(p), `${seat}`).toBeLessThan(1.6);
    }
  });

  it('never goes lower than a quarter of a metre, nor lower than where it began', () => {
    for (const seat of SEATS) {
      for (const from of [0.1, 0.3, 1, 2.5]) {
        const p = match(7, seat);
        lift(p, from);
        act(p, dash);
        let lowest = p.me.y;
        for (let k = 0; k < 40 && p.me.action === 'dash'; k++) {
          lowest = Math.min(lowest, p.me.y);
          act(p);
        }
        expect(flat(p), `${from}`).toBeLessThan(1.6);
        expect(lowest, `${from}`).toBeGreaterThanOrEqual(Math.min(from, 0.25) - 1e-9);
      }
    }
  });
});

describe('the hover, from the floor', () => {
  it('is out of reach from 1.6 m up, but for a blow made against the air, from either seat', () => {
    for (const seat of SEATS) {
      // Sable's first heavy blow is made against the air, her second is not.
      for (const [slot, y, reached] of [
        ['heavy1', 1.5, true], ['heavy1', 2, true], ['heavy1', 3, true],
        ['heavy2', 1.5, true], ['heavy2', 2, false], ['heavy2', 3, false],
      ] as const) {
        const p = match(1.5, seat, 'sable');
        enter(p.me, 'hover');
        p.me.y = y;
        enter(p.foe, 'attack');
        p.foe.move = slot;
        p.foe.actionTick = FIGHTERS.sable.moves[slot]!.startup - 1;
        const events = act(p, jump);
        expect(of(events, 'hit').length > 0, `${seat} ${slot} ${y}`).toBe(reached);
        expect(p.me.action, `${seat} ${slot} ${y}`).toBe(reached ? 'launched' : 'hover');
      }
    }
  });

  /** An opener from 4 m at a Marlo doing `mine`, up to the cinematic or the fight that goes on. */
  function opened(p: Pair, cpu: boolean, mine = jump): GameEvent[] {
    const ult = input({ ult: true });
    p.foe.meter = METER_MAX;
    if (cpu) p.foe.controller = 'cpu';
    const events = act(p, mine, ult);
    while (p.s.phase === 'ultWindow') events.push(...act(p, mine, ult));
    expect(p.s.phase).toBe('ultOpener');
    while (p.s.phase === 'ultOpener') events.push(...act(p, mine));
    return events;
  }

  it('does not save him from an opener, which stands him on the floor, from either seat', () => {
    for (const seat of SEATS) {
      for (const cpu of [true, false]) {
        for (const held of [6, 20, 40, 60]) {
          const what = `seat ${seat}, computer ${cpu}, jump for ${held}`;
          const p = match(4, seat);
          hold(p, held, jump);
          expect(p.me.y, what).toBeGreaterThan(0);
          expect(of(opened(p, cpu), 'ultCinematic'), what).toHaveLength(1);
          expect(p.me, what).toMatchObject({ action: 'ultVictim', y: 0, vx: 0, vy: 0, vz: 0, memB: 0, memC: 0 });
          while (p.s.phase === 'ultCinematic') {
            act(p, jump);
            expect(p.me.y, what).toBe(0);
          }
          expect(p.me.action, what).toBe('down');
          expect(p.me.hp, what).toBe(1000 - (cpu ? 300 : 220));
        }
      }
    }
  });

  it('leaves nothing of a rush either: the next flight has its own', () => {
    for (const seat of SEATS) {
      const p = match(8, seat);
      lift(p, 2.5);
      p.foe.controller = 'cpu';
      p.foe.meter = METER_MAX;
      act(p, input(), input({ ult: true }));
      hold(p, 14, jump);
      act(p, dash);
      const { action } = p.me;
      while (p.s.phase === 'ultOpener') act(p);
      expect([action, p.s.phase, p.me.memC]).toEqual(['dash', 'ultCinematic', 0]);
      while (p.s.phase !== 'fight' || p.me.action !== 'idle') act(p);
      p.me.dashCooldown = 0;
      lift(p, 1.5);
      act(p, dash);
      expect(p.me.action).toBe('dash');
      expect(p.me.memC).not.toBe(0);
    }
  });
});

describe('a rush at one who changes places', () => {
  /** Where the double stands as seen from her: metres toward him, and to the side. */
  const SPOTS: readonly (readonly [number, number])[] = [[2.5, 0], [-2.5, 0], [0, 4], [2, -3]];

  /** A rush from 7 m, begun with the stick at Nell, who on tick `when` of it changes places with her double. */
  function rush(seat: PlayerIndex, when: number, [ahead, aside]: readonly [number, number], stick = input()): { p: Pair; spot: { x: number; z: number } } {
    const p = match(7, seat, 'nell');
    const toward = Math.sign(p.me.z - p.foe.z);
    lift(p, 2);
    Object.assign(p.foe, { doubleX: p.foe.x + aside, doubleZ: p.foe.z + toward * ahead, doubleTicks: 300, memC: 1 });
    const spot = { x: p.foe.x, z: p.foe.z };
    const at = input({ dash: true, moveZ: seat === 0 ? 1 : -1 });
    for (let k = 1; k <= when; k++) {
      if (k === when) {
        enter(p.foe, 'attack');
        p.foe.move = 'special';
        p.foe.actionTick = 4;
      }
      const events = act(p, k === 1 ? at : stick);
      expect(of(events, 'swap'), `${k}`).toHaveLength(k === when ? 1 : 0);
      expect(p.me.action).toBe('dash');
    }
    return { p, spot };
  }

  const gap = (f: { x: number; z: number }, to: { x: number; z: number }): number => Math.hypot(f.x - to.x, f.z - to.z);

  it('goes on to where she stood and finds cardboard there: the blow after it never strikes her, from either seat', () => {
    for (const seat of SEATS) {
      for (const when of [3, 7, 10, 14]) {
        for (const spot of SPOTS) {
          for (const pushed of [false, true]) {
            const what = `seat ${seat}, tick ${when}, double ${spot}, stick ${pushed}`;
            // The stick at rest, or still pushed the way he was going.
            const stick = pushed ? input({ moveZ: seat === 0 ? 1 : -1 }) : input();
            const { p, spot: old } = rush(seat, when, spot, stick);
            const events: GameEvent[] = [];
            let k = 0;
            for (; k < 40 && p.me.action !== 'attack'; k++) events.push(...act(p, { ...stick, attack: k % 2 === 0 }));
            expect(p.me.move, what).toBe('air1');
            expect(gap(p.me, old), what).toBeLessThan(1.5);
            events.push(...hold(p, 30, stick));
            expect(of(events, 'hit'), what).toHaveLength(0);
            expect(of(events, 'doubleGone'), what).toMatchObject([{ struck: true }]);
            expect(p.foe.hp, what).toBe(p.foe.maxHp);
          }
        }
      }
    }
  });

  it('follows her when she only steps or slips aside, walks through her double or has it elsewhere', () => {
    for (const seat of SEATS) {
      for (const [step, double] of [[1.8, null], [-1.8, 4], [1.8, 0], [0.12, 0]] as const) {
        const p = match(7, seat, 'nell');
        lift(p, 2);
        if (double !== null) Object.assign(p.foe, { doubleX: 9, doubleZ: p.foe.z + double, doubleTicks: 300, memC: 1 });
        act(p, dash);
        hold(p, 5);
        // On her own double's spot, when it is that.
        if (step === 0.12) p.foe.doubleX = p.foe.x;
        p.foe.x += step;
        for (let k = 0; k < 20; k++) {
          act(p);
          if (step === 0.12 && k < 8) p.foe.x += step;
        }
        expect(flat(p), `${seat} ${step} ${double}`).toBeLessThan(1.5);
      }
    }
  });

  it('goes for a double she lays on his way as well: it stands where she stood', () => {
    for (const seat of SEATS) {
      const p = match(7, seat, 'nell');
      lift(p, 2);
      const old = { x: p.foe.x, z: p.foe.z };
      act(p, dash);
      hold(p, 5);
      enter(p.foe, 'attack');
      p.foe.move = 'special';
      p.foe.actionTick = 4;
      expect(of(act(p), 'double')).toHaveLength(1);
      hold(p, 20);
      expect(gap(p.me, old)).toBeLessThan(1.5);
      expect(flat(p)).toBeGreaterThan(2);
    }
  });

  it('that was meant for the double finds her where that stood', () => {
    for (const seat of SEATS) {
      const p = match(7, seat, 'nell');
      lift(p, 2);
      Object.assign(p.foe, { doubleX: 6, doubleZ: p.me.z, doubleTicks: 300, memC: 1 });
      act(p, input({ dash: true, moveX: 1 }));
      hold(p, 4);
      enter(p.foe, 'attack');
      p.foe.move = 'special';
      p.foe.actionTick = 4;
      expect(of(act(p), 'swap')).toHaveLength(1);
      hold(p, 20);
      expect(gap(p.me, { x: 6, z: seat === 0 ? -3.5 : 3.5 })).toBeLessThan(1.5);
      expect(flat(p)).toBeLessThan(1.5);
    }
  });
});

describe('the beam', () => {
  /** Presses it and returns every hit it lands. */
  function cast(p: Pair, ticks = 70, theirs = input()): GameEvent[] {
    return [...act(p, special, theirs), ...hold(p, ticks, input(), theirs)];
  }

  it('costs 40 oil, leaves after 16 ticks and strikes three times for 20, 8 ticks apart, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(6, seat);
      const at: number[] = [];
      let sent = -1;
      let gone = -1;
      act(p, special);
      for (let k = 1; k < 90; k++) {
        const events = act(p);
        if (of(events, 'shot').length > 0) sent = k;
        for (const hit of of(events, 'hit')) {
          expect(hit.damage).toBe(20);
          at.push(k);
        }
        if (sent >= 0 && gone < 0 && p.s.projectiles.length === 0) gone = k;
      }
      expect(sent).toBe(16);
      expect(at).toHaveLength(3);
      // Each blow holds the whole match for a few ticks, which is not the beam's own time.
      const gaps = [at[1]! - at[0]!, at[2]! - at[1]!];
      expect(gaps[0]).toBe(gaps[1]);
      expect(gaps[0]! - 8).toBeGreaterThanOrEqual(0);
      expect(gaps[0]! - 8).toBeLessThanOrEqual(8);
      expect(p.foe.maxHp - p.foe.hp).toBe(60);
      expect(p.me.own).toBeGreaterThanOrEqual(60);
      expect(p.me.hp).toBe(p.me.maxHp);
      run(p.s, 90);
      expect(state(p.me)).toMatchObject({ hp: 1000, comboHits: 0, stun: 0, action: 'idle' });
      expect(state(p.foe)).toMatchObject({ hp: p.foe.maxHp - 60, comboHits: 0, stun: 0, action: 'idle' });
      expect(p.me.meter).toBeGreaterThan(0);
      expect(p.foe.meter).toBeGreaterThan(0);
    }
  });

  it('is out for 24 ticks and then he recovers for 26', () => {
    const p = match(14);
    act(p, special);
    let ticks = 1;
    let out = 0;
    for (; p.me.action === 'attack' && ticks < 200; ticks++) {
      act(p);
      if (p.s.projectiles.length > 0) out++;
    }
    expect(out).toBe(24);
    expect(ticks - 1).toBe(16 + 24 + 26);
  });

  /** Casts and steps to the first blow, which lands as the beam leaves the lamp. */
  function first(p: Pair): void {
    act(p, special);
    until(p.s, 'hit', 40);
  }

  it('is 11 m long and 0.35 across', () => {
    for (const [gap, hits] of [[10.8, 3], [12.2, 0]] as const) {
      const p = match(gap);
      expect(of(cast(p), 'hit'), `${gap}`).toHaveLength(hits);
    }
    // Off the line by less than the two widths together, then by more: 0.35 of light and 0.45 of body.
    for (const [aside, hits] of [[0.75, 2], [0.85, 0]] as const) {
      const p = match(6);
      first(p);
      p.foe.x = aside;
      expect(of(hold(p, 50), 'hit'), `${aside}`).toHaveLength(hits);
    }
  });

  it('does not follow: it is straight ahead of where he stood at release', () => {
    const p = match(6);
    first(p);
    const facing = p.me.facing;
    p.foe.x = 4;
    expect(of(hold(p, 30), 'hit')).toHaveLength(0);
    expect(p.me.facing).toBe(facing);
  });

  it('knocks back with the third blow', () => {
    const p = match(6);
    act(p, special);
    until(p.s, 'hit', 40);
    hold(p, 14);
    const before = flat(p);
    until(p.s, 'hit', 30);
    until(p.s, 'hit', 30);
    hold(p, 40);
    expect(flat(p) - before).toBeGreaterThan(0.4);
  });

  it('is not to be had with less than 40 oil', () => {
    for (const seat of SEATS) {
      const p = match(6, seat);
      p.me.own = 37;
      cast(p, 40);
      expect([p.s.projectiles.length, p.foe.hp]).toEqual([0, p.foe.maxHp]);
      expect(p.me.move).not.toBe('special');
      const just = match(6, seat);
      just.me.own = 40;
      expect(of(cast(just, 40), 'ownSpent')).toHaveLength(1);
      expect(just.foe.hp).toBeLessThan(just.foe.maxHp);
    }
  });

  it('can be punished when it misses or is guarded, and left by a dash only once all three have landed', () => {
    const missed = match(14);
    act(missed, special);
    hold(missed, 44);
    act(missed, dash);
    expect([missed.me.action, missed.me.move]).toEqual(['attack', 'special']);
    const guarded = match(6);
    act(guarded, special, guard);
    hold(guarded, 60, input(), guard);
    act(guarded, dash, guard);
    expect(guarded.me.action).toBe('attack');
    const landed = match(6);
    act(landed, special);
    let hits = 0;
    for (let k = 0; k < 80 && hits < 3; k++) hits += of(act(landed), 'hit').length;
    hold(landed, 12);
    act(landed, dash);
    hold(landed, 2);
    expect(landed.me.action).toBe('dash');
  });

  it('lets him leave by a dash after the third blow, and not when only one or two have landed, from either seat', () => {
    for (const seat of SEATS) {
      for (const blows of [1, 2, 3]) {
        const p = match(6, seat);
        act(p, special);
        let hits = 0;
        while (hits < blows) hits += of(act(p), 'hit').length;
        // Out of the light, so that no more of it lands.
        p.foe.x = 6;
        let last = 0;
        for (let k = 0; p.me.action === 'attack'; k++) {
          last = p.me.actionTick;
          hits += of(act(p, k % 2 === 0 ? dash : input()), 'hit').length;
        }
        expect(hits, `${seat}`).toBe(blows);
        // The whole move is 16 + 24 + 26 ticks.
        if (blows === 3) expect(last, `${seat}`).toBeLessThan(45);
        else expect(last, `${seat} ${blows}`).toBeGreaterThanOrEqual(65);
      }
    }
  });

  it('goes out when he is hit, thrown or knocked out', () => {
    for (const action of ['hit', 'held', 'down'] as const) {
      const p = match(6);
      act(p, special);
      hold(p, 17);
      expect(p.s.projectiles).toHaveLength(1);
      enter(p.me, action, 40);
      hold(p, 20);
      expect(p.s.projectiles, action).toHaveLength(0);
    }
  });

  it('stops what is thrown at its height', () => {
    for (const seat of SEATS) {
      const p = match(9, seat);
      act(p, special);
      let stopped = 0;
      for (let k = 0; k < 60; k++) stopped += of(act(p, input(), input({ special: k === 2 })), 'shotClash').length;
      expect(stopped).toBeGreaterThan(0);
      expect(p.me.hp).toBe(p.me.maxHp);
    }
  });

  it('shines over roots: they are not stopped, and whoever grew them is hit', () => {
    const p = match(6, 0, 'ibo');
    const events = [...act(p, special, special), ...hold(p, 60)];
    expect(of(events, 'shotClash')).toHaveLength(0);
    expect(p.foe.hp).toBeLessThan(p.foe.maxHp);
  });

  it('is for the floor: a press in the air does nothing and is not saved for the landing', () => {
    const p = match(6);
    lift(p, 0.3);
    expect(ready(p.s, p.seat)).toBe(false);
    act(p, special);
    hold(p, 40);
    expect([p.me.action, p.me.own, p.s.projectiles.length]).toEqual(['idle', 100, 0]);
  });
});

describe('beam against beam', () => {
  /** Two of him, both casting at once, then pressing special so many times each. */
  function push(presses: readonly [number, number]): { s: SimMatch; events: GameEvent[]; stood: number } {
    const s = fight({ fighters: ['marlo', 'marlo'] }, 7);
    const events = [...step(s, special, special)];
    while (s.projectiles.length < 2 || events.every((e) => e.type !== 'shotClash')) events.push(...step(s));
    let stood = 1;
    for (let k = 0; k < 100; k++) {
      const [a, b] = presses.map((n) => input({ special: k % 2 === 0 && k / 2 < n }));
      const now = step(s, a, b);
      events.push(...now);
      if (s.fighters[0].memB > 0) stood++;
      if (now.some((e) => e.type === 'shotClash')) break;
    }
    events.push(...run(s, 90));
    return { s, events, stood };
  }

  it('makes both stand 60 ticks, and more presses win: the winner\'s runs on and hits once for 60', () => {
    for (const winner of SEATS) {
      const { s, events, stood } = push(winner === 0 ? [9, 4] : [4, 9]);
      const loser = winner === 0 ? 1 : 0;
      expect(of(events, 'shotClash').map((e) => e.winner)).toEqual([null, winner]);
      expect(stood).toBeGreaterThanOrEqual(58);
      expect(stood).toBeLessThanOrEqual(62);
      expect(of(events, 'hit').map((e) => [e.by, e.damage])).toEqual([[winner, 60]]);
      expect([s.fighters[winner].hp, s.fighters[loser].hp]).toEqual([1000, 940]);
    }
  });

  /** Both cast at once and pressed as `before` says until the two beams meet. */
  function met(before: (tick: number) => readonly [boolean, boolean] = () => [false, false]): SimMatch {
    const s = fight({ fighters: ['marlo', 'marlo'] }, 7);
    step(s, special, special);
    for (let k = 1; k < 40; k++) {
      const [a, b] = before(k);
      if (of(step(s, input({ special: a }), input({ special: b })), 'shotClash').length > 0) return s;
    }
    throw new Error('never met');
  }

  it('lasts exactly 60 ticks', () => {
    const s = met();
    expect(of(run(s, 59), 'shotClash')).toHaveLength(0);
    expect(of(step(s), 'shotClash')).toHaveLength(1);
  });

  it('counts every fresh press and none that is only held', () => {
    for (const seat of SEATS) {
      const s = met();
      const events: GameEvent[] = [];
      for (let k = 0; k < 60; k++) {
        // Three presses against a button held down from the second tick to the end, which is one.
        const mine = input({ special: k === 5 || k === 7 || k === 30 });
        const theirs = input({ special: k > 0 });
        if (k === 59) expect([s.fighters[seat].memA, s.fighters[seat === 0 ? 1 : 0].memA]).toEqual([3, 1]);
        events.push(...(seat === 0 ? step(s, mine, theirs) : step(s, theirs, mine)));
      }
      expect(of(events, 'shotClash')).toMatchObject([{ winner: seat }]);
    }
  });

  it('counts no press from before it, nor a button held since', () => {
    for (const seat of SEATS) {
      // The other presses on every second tick until the beams meet, and then holds on.
      const s = met((k) => (seat === 0 ? [false, k % 2 === 0] : [k % 2 === 0, false]));
      const events: GameEvent[] = [];
      for (let k = 0; k < 60; k++) {
        const mine = input({ special: k === 20 });
        const theirs = input({ special: s.fighters[seat === 0 ? 1 : 0].heldSpecial });
        if (k === 10) expect(s.fighters.map((f) => f.memA)).toEqual([0, 0]);
        events.push(...(seat === 0 ? step(s, mine, theirs) : step(s, theirs, mine)));
      }
      expect(of(events, 'shotClash')).toMatchObject([{ winner: seat }]);
    }
  });

  it('comes about only where the two lie in one line, 0.35 m of light each', () => {
    for (const [aside, push] of [[0, true], [0.65, true], [0.75, false], [1.5, false], [-1.5, false]] as const) {
      const s = fight({ fighters: ['marlo', 'marlo'] }, 7);
      for (const i of SEATS) {
        const f = s.fighters[i];
        enter(f, 'attack');
        Object.assign(f, { move: 'special', actionTick: 16, facing: i === 0 ? 0 : Math.PI, x: i === 0 ? 0 : aside });
      }
      for (const i of SEATS) sendShot(s, i, 'beam', 0, 0.35).reach = 11;
      s.events.length = 0;
      stepProjectiles(s);
      expect(of(s.events, 'shotClash').length > 0, `${aside}`).toBe(push);
    }
  });

  it('runs on as any beam when the other is taken out of it', () => {
    for (const seat of SEATS) {
      const s = fight({ fighters: ['marlo', 'marlo'] }, 7);
      step(s, special, special);
      until(s, 'shotClash', 40);
      enter(s.fighters[seat], 'hit', 30);
      const hits = of(run(s, 90), 'hit');
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.every((e) => e.by !== seat && e.damage === 20)).toBe(true);
      expect(s.fighters.map((f) => f.memB)).toEqual([0, 0]);
    }
  });

  it('parts both without harm when they press as often', () => {
    const { s, events } = push([5, 5]);
    expect(of(events, 'shotClash').map((e) => e.winner)).toEqual([null, null]);
    expect(of(events, 'hit')).toHaveLength(0);
    expect(s.fighters.map((f) => [f.hp, f.action])).toEqual([[1000, 'idle'], [1000, 'idle']]);
  });
});

describe('the perfect guard', () => {
  it('dazzles: 15 more ticks of stagger, from either seat', () => {
    for (const seat of SEATS) {
      const p = match(1.6, seat, 'juno');
      const startup = FIGHTERS.juno.moves.light1!.startup;
      act(p, input(), attack);
      for (let k = 0; k < startup - 3; k++) act(p);
      let events: GameEvent[] = [];
      for (let k = 0; k < 10 && of(events, 'perfectGuard').length === 0; k++) events = act(p, guard);
      expect(of(events, 'perfectGuard')).toHaveLength(1);
      expect([p.foe.action, p.foe.stun]).toEqual(['stagger', PERFECT_STAGGER + 15]);
      expect([p.me.hp, p.me.own]).toEqual([1000, 100]);
    }
  });
});

describe('the computer as Marlo', () => {
  interface Seen { rushes: number; beams: number; hovers: number; nearBeams: number; slams: number }

  /** Runs a computer Marlo against a foe whose buttons come from `theirs`, with the two set as `set` says each tick. */
  function watch(level: Difficulty, seed: number, seat: PlayerIndex, ticks: number, gap: number,
    theirs: (k: number) => ReturnType<typeof input> = () => input(), other: FighterId = 'tamsin', set: (p: Pair) => void = () => {}): Seen {
    const p = match(gap, seat, other);
    const brain = createCpu(level, seed * 977);
    const out = input();
    const seen: Seen = { rushes: 0, beams: 0, hovers: 0, nearBeams: 0, slams: 0 };
    for (let k = 0; k < ticks; k++) {
      set(p);
      p.me.hp = p.me.maxHp;
      p.foe.hp = p.foe.maxHp;
      cpuInput(brain, p.s, seat, out);
      // A step of a taught string is not a beam sent for its own sake.
      const near = flat(p) < 3 && p.me.action !== 'attack';
      if (out.special && near) seen.nearBeams++;
      const before = p.me.action;
      const events = act(p, out, theirs(k));
      seen.rushes += of(events, 'airJump').filter((e) => e.who === seat).length;
      const sent = of(events, 'shot').filter((e) => e.who === seat).length;
      seen.beams += sent;
      if (p.me.action === 'hover' && before !== 'hover') seen.hovers++;
      seen.slams += of(events, 'swing').filter((e) => e.who === seat && e.move === 'slam').length;
    }
    return seen;
  }

  const total = (runs: (seed: number, seat: PlayerIndex) => Seen): Seen => {
    const sum: Seen = { rushes: 0, beams: 0, hovers: 0, nearBeams: 0, slams: 0 };
    for (let seed = 1; seed <= 6; seed++) {
      for (const seat of SEATS) {
        const one = runs(seed, seat);
        for (const key of Object.keys(sum) as (keyof Seen)[]) sum[key] += one[key];
      }
    }
    return sum;
  };

  /** The foe swings at nothing now and then. */
  const whiffs = (k: number) => input({ heavy: k % 90 === 0 });
  /** The foe is stood where it began each time it is free, so that it stays a long way off. */
  const stays = (p: Pair) => {
    if (p.foe.action === 'idle' && p.me.y === 0 && p.me.action === 'idle') p.foe.z = p.me.z + (p.seat === 0 ? 7 : -7);
  };

  /** Of a hundred, how many take off to rush at a foe so far off whose blow is spent. Then, that one rushing. */
  function rushesAt(level: Difficulty, gap: number, oil = 100): number {
    let count = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const p = match(gap, seed % 2 === 0 ? 0 : 1, 'juno');
      const def = FIGHTERS.juno.moves.heavy1!;
      p.me.own = oil;
      enter(p.foe, 'attack');
      p.foe.move = 'heavy1';
      p.foe.actionTick = Math.max(profileOf(level, 'marlo').react, def.startup + def.active);
      const brain = createCpu(level, seed * 977);
      const out = input();
      if (!plan(brain, p.s, p.seat, gap, out) || !out.jump || brain.planB >= 0) continue;
      let rushed = false;
      act(p, out);
      for (let k = 0; k < 20 && !rushed; k++) {
        cpuInput(brain, p.s, p.seat, out);
        rushed = of(act(p, out), 'airJump').some((e) => e.who === p.seat);
      }
      if (rushed) count++;
    }
    return count;
  }

  it('rushes at someone who has just missed far away, hard far more than easy', () => {
    expect(rushesAt('hard', 6)).toBeGreaterThan(60);
    expect(rushesAt('easy', 6)).toBeLessThan(30);
    expect(rushesAt('hard', 2.5)).toBe(0);
    expect(rushesAt('hard', 6, 24)).toBe(0);
  });

  /** How often, of a hundred, it takes off on the tick it sees this blow of the foe. */
  function takesOff(level: Difficulty, other: FighterId, move: MoveSlot, rooted = 0): number {
    let count = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const p = match(2.5, seed % 2 === 0 ? 0 : 1, other);
      p.me.rooted = rooted;
      enter(p.foe, 'attack');
      p.foe.move = move;
      p.foe.actionTick = profileOf(level, 'marlo').react;
      const brain = createCpu(level, seed * 977);
      const out = input();
      if (plan(brain, p.s, p.seat, flat(p), out) && out.jump) count++;
    }
    return count;
  }

  it('goes up over a sweep and over a root it has seen, and takes a plain blow on the floor', () => {
    for (const [other, move] of [['tamsin', 'light3'], ['ibo', 'special']] as const) {
      const hard = takesOff('hard', other, move);
      expect(hard, move).toBeGreaterThan(45);
      expect(takesOff('easy', other, move), move).toBeLessThan(hard / 3);
      expect(takesOff('hard', other, move, 30), move).toBe(0);
    }
    expect(takesOff('hard', 'tamsin', 'light1')).toBeLessThan(25);
  });

  it('comes down from up there with the slam', () => {
    for (const seat of SEATS) {
      let dives = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const p = match(2.5, seat, 'ibo');
        enter(p.foe, 'attack');
        p.foe.move = 'special';
        p.foe.actionTick = profileOf('hard', 'marlo').react;
        const brain = createCpu('hard', seed * 977);
        const out = input();
        for (let k = 0; k < 120; k++) {
          cpuInput(brain, p.s, seat, out);
          dives += of(act(p, out), 'swing').filter((e) => e.who === seat && e.move === 'slam').length;
        }
      }
      expect(dives).toBeGreaterThan(5);
    }
  });

  it('sends the beam down a long line and never up close', () => {
    const far = total((seed, seat) => watch('normal', seed, seat, 900, 7, () => input(), 'tamsin', stays));
    expect(far.beams).toBeGreaterThan(5);
    const close = total((seed, seat) => watch('normal', seed, seat, 600, 1.8));
    expect(close.nearBeams).toBe(0);
  });

  /** Of a hundred computers left so long before a standing foe, how many once ask for this button. */
  function asks(button: 'jump' | 'special', gap: number, oil: number, action: 'idle' | 'guard' = 'idle'): number {
    let count = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const p = match(gap, seed % 2 === 0 ? 0 : 1);
      p.me.own = oil;
      enter(p.foe, action, 600);
      const brain = createCpu('hard', seed * 977);
      // Long enough for it to have been seen.
      if (action === 'guard') brain.guardAge = 60;
      for (let k = 0; k < 60; k++) {
        const out = input();
        brain.planA = brain.planB = 0;
        if (plan(brain, p.s, p.seat, gap, out) && out[button]) {
          count++;
          break;
        }
      }
    }
    return count;
  }

  it('asks for the beam of its own accord from far off, not from near and not at a guard', () => {
    expect(asks('special', 7, 100)).toBeGreaterThan(80);
    expect(asks('special', 3, 100)).toBe(0);
    expect(asks('special', 7, 100, 'guard')).toBe(0);
    expect(asks('special', 7, 39)).toBe(0);
  });

  it('does not take off with the oil low', () => {
    expect(asks('jump', 3.5, 100)).toBeGreaterThan(80);
    expect(asks('jump', 3.5, 20)).toBe(0);
  });

  it('keeps to the floor to fill up when the oil is low', () => {
    const low = total((seed, seat) => watch('hard', seed, seat, 900, 3.5, whiffs, 'juno', (p) => { p.me.own = 20; }));
    expect([low.hovers, low.rushes]).toEqual([0, 0]);
  });

  const LEVELS: readonly Difficulty[] = ['easy', 'normal', 'hard'];
  /** After so many ticks it sees what the foe does. */
  const REACT = { easy: 20, normal: 12, hard: 11 } as const;

  type Set = (p: Pair) => void;
  /** Where he is and what he is about: on the floor, hovering and falling to a dive, and about to strike out of a rush. */
  const PLACES: readonly [string, number, number, Set][] = [
    ...[1.6, 2.5, 5, 7].map((gap): [string, number, number, Set] => [`standing ${gap} m off`, gap, 0, () => {}]),
    ['hovering', 1.5, 60, (p) => { enter(p.me, 'hover'); p.me.y = 2.5; }],
    ['falling', 1.5, 60, (p) => lift(p, 1)],
    ['falling from high up', 1.5, 60, (p) => lift(p, 2.5)],
    ['at the end of a rush', 1.2, -10, (p) => { lift(p, 1); p.me.memC = 1; }],
    ['at the end of a rush high up', 1.2, -10, (p) => { lift(p, 2.5); p.me.memC = 1; }],
  ];
  /** What the foe can have begun a moment ago. */
  const BEGUN: readonly [string, Set][] = [
    ...(['light1', 'light3', 'heavy1', 'heavy3', 'special', 'dash'] as const).map((move): [string, Set] => [move, (p) => {
      enter(p.foe, 'attack');
      p.foe.move = move;
    }]),
    ...(['guard', 'dash', 'down', 'run', 'grab'] as const).map((action): [string, Set] => [`${action}ing`, (p) => enter(p.foe, action)]),
    ['jumping', (p) => { enter(p.foe, 'jump'); p.foe.y = 1.5; }],
  ];

  /** What a hundred computers do in this place, the foe having begun this so many ticks ago. */
  function answers(level: Difficulty, place: (typeof PLACES)[number], begun: Set | null, age: number): string {
    const [, gap, planB, set] = place;
    const all: unknown[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const p = match(gap, seed % 2 === 0 ? 0 : 1);
      set(p);
      if (begun) {
        begun(p);
        p.foe.actionTick = age;
        if (p.foe.y > 0) p.foe.upLately = 2 ** (age + 1) - 1;
      }
      const brain = createCpu(level, seed * 977);
      Object.assign(brain, { planB, guardAge: p.foe.action === 'guard' ? age + 1 : 0 });
      const out = input();
      all.push([plan(brain, p.s, p.seat, gap, out), out, brain.rng, brain.planA, brain.planB]);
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

  it('does not dive into a blow it can see, and does into one it has not seen or that is over', () => {
    for (const seat of SEATS) {
      // Ibo's comes out after 20 ticks.
      for (const [age, dives] of [[0, true], [10, true], [11, false], [19, false], [20, true]] as const) {
        const p = match(1.5, seat, 'ibo');
        enter(p.me, 'hover');
        p.me.y = 2.5;
        enter(p.foe, 'attack');
        p.foe.move = 'heavy3';
        p.foe.actionTick = age;
        const brain = createCpu('hard', 5);
        brain.planB = 60;
        const out = input();
        expect(plan(brain, p.s, seat, 1.5, out)).toBe(true);
        expect(out.heavy, `${age}`).toBe(dives);
      }
    }
  });

  it('sends no beam at a jump and does not take off after one, from the tick it sees it', () => {
    for (const [level, react] of [['normal', 12], ['hard', 11]] as const) {
      for (const [button, gap] of [['special', 7], ['jump', 3.5]] as const) {
        const p = match(gap, 0);
        for (let age = 0; age < 24; age++) {
          act(p, input(), jump);
          expect(p.foe.actionTick === age || p.foe.action === 'fall').toBe(true);
          let asked = 0;
          for (let seed = 1; seed <= 200; seed++) {
            const out = input();
            if (plan(createCpu(level, seed * 977), p.s, p.seat, gap, out) && out[button]) asked++;
          }
          expect(asked > 0, `${level} ${button} ${age}`).toBe(age < react);
        }
      }
    }
  });

  it('waits for the miss before it rushes', () => {
    // Juno's comes out after 11 ticks and is out for 4.
    for (const [age, rushes] of [[11, false], [14, false], [15, true]] as const) {
      let count = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const p = match(6, seed % 2 === 0 ? 0 : 1, 'juno');
        enter(p.foe, 'attack');
        p.foe.move = 'heavy1';
        p.foe.actionTick = age;
        const brain = createCpu('hard', seed * 977);
        if (plan(brain, p.s, p.seat, 6, input()) && brain.planB < 0) count++;
      }
      expect(count > 60, `${age}`).toBe(rushes);
      if (!rushes) expect(count).toBe(0);
    }
  });

  it('hardly flies on easy', () => {
    const at = (level: Difficulty) => total((seed, seat) => watch(level, seed, seat, 1200, 3.5));
    const easy = at('easy');
    const normal = at('normal');
    expect(normal.hovers).toBeGreaterThanOrEqual(4);
    expect(normal.slams).toBeGreaterThan(10);
    expect(easy.hovers).toBeLessThan(normal.hovers / 3);
  });

  it('presses on against another beam, hard more than easy, and never on the same ticks as a machine would', () => {
    const presses = (level: Difficulty): number => {
      let count = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const s = fight({ fighters: ['marlo', 'marlo'] }, 7);
        const brain = createCpu(level, seed * 977);
        const out = input();
        step(s, special, special);
        for (let k = 0; k < 120; k++) {
          cpuInput(brain, s, 0, out);
          if (s.fighters[0].memB === 0) out.special = false;
          step(s, out, input());
          if (s.fighters[0].memB === 1) count += s.fighters[0].memA;
        }
      }
      return count;
    };
    const easy = presses('easy');
    expect(easy).toBeGreaterThan(0);
    expect(presses('hard')).toBeGreaterThan(easy * 2);
  });
});
