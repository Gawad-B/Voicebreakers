/** Shots of several fighters at once: who ends them, and that neither seat is served first. */
import { describe, expect, it } from 'vitest';
import type { FighterAction, GameEvent, PlayerIndex } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { circleTouches, endShots, landShot, sendShot } from '../../src/sim/projectiles';
import { blankProjectile, other, type SimMatch, type SimProjectile } from '../../src/sim/state';
import type { Trait } from '../../src/sim/traits/trait';
import { TRAITS } from '../../src/sim/traits';
import { fight, input, of, run, step } from './helpers';
import { before, def, made, MADE, TWO } from './made';

/** A wave that goes straight on, 0.2 m a tick, and is spent when it has hit. */
const waves: Trait = {
  shot: 'wave',
  fly(s, p) {
    p.x += p.dirX * 0.2;
    p.z += p.dirZ * 0.2;
    if (!circleTouches(s, other(p.owner), p.x, p.y, p.z, 0.4, def.moves.special!)) return p.tick < 60;
    landShot(s, p.owner, 'special', def.moves.special!, 40, p.x - p.dirX, p.z - p.dirZ);
    return false;
  },
};

const wave = (owner: PlayerIndex, z: number): SimProjectile => ({ ...blankProjectile(), kind: 'wave', owner, y: 1.1, z, dirZ: owner === 0 ? 1 : -1 });

describe('ending shots', () => {
  it('may be done from the middle of the loop, by a blow or a perfect guard, and leaves the others', () => {
    const over: Trait = { ...waves, struck: (s, on) => endShots(s, on, 'wave'), parried: (s, who) => { endShots(s, who, 'wave'); return 0; } };
    for (const guards of [false, true]) {
      made(over);
      const s = fight(MADE, 6);
      const [me] = s.fighters;
      if (guards) {
        enter(me, 'guard');
        me.heldGuard = true;
        me.guardAt = s.tick;
      }
      // Its own waves stand before and after the blade that is about to meet it.
      s.projectiles.push(wave(0, -2), { ...blankProjectile(), owner: 1, y: 1.1, z: me.z + 0.9, dirZ: -1 }, wave(0, -1), wave(0, 0));
      const events = step(s, input({ guard: guards }));
      expect(of(events, guards ? 'perfectGuard' : 'hit')).toHaveLength(1);
      expect(s.projectiles.map((p) => [p.kind, p.owner])).toEqual([['pendulum', 1]]);
    }
  });

  it('from the tick of the resources is seen on that same tick', () => {
    made({ ...waves, tick: (s, i) => endShots(s, i, 'wave') });
    const s = fight(MADE, 8);
    s.projectiles.push(wave(0, -2), { ...wave(1, 3), kind: 'pendulum' });
    step(s);
    expect(s.projectiles.map((p) => p.kind)).toEqual(['pendulum']);
  });

  it('stops all but what runs along the floor in a beam', () => {
    made({ shot: 'beam', fly: () => true });
    for (const kind of ['root', 'wave', 'kite', 'pendulum'] as const) {
      const under = kind === 'root' || kind === 'wave';
      TRAITS.tamsin = { shot: kind, fly: () => true };
      const s = fight(MADE, 8);
      sendShot(s, 0, 'beam', 0, 0.3).reach = 11;
      s.projectiles.push({ ...wave(1, 0), kind });
      expect(of(step(s), 'shotClash')).toHaveLength(under ? 0 : 1);
      expect(s.projectiles.map((p) => p.kind)).toEqual(under ? ['beam', kind] : ['beam']);
    }
  });
});

describe('two shots on one tick', () => {
  type Stance = 'open' | 'held' | 'timed';

  /** What each seat has come to, with the shots standing in the list in either order. */
  function meet(stances: readonly [Stance, Stance], firstShot: PlayerIndex): { seats: unknown[]; events: GameEvent[] } {
    made(waves);
    const s: SimMatch = fight(TWO, 6);
    s.fighters.forEach((f, k) => {
      f.guardStamina = 60;
      if (stances[k] === 'open') return;
      enter(f, 'guard');
      f.heldGuard = true;
      f.guardAt = stances[k] === 'timed' ? s.tick : s.tick - 60;
    });
    const shots = [wave(0, s.fighters[1].z - 1), wave(1, s.fighters[0].z + 1)];
    s.projectiles.push(...(firstShot === 0 ? shots : shots.reverse()));
    const [a, b] = stances.map((stance) => input({ guard: stance !== 'open' }));
    const events = step(s, a, b);
    const seats = s.fighters.map((f) => [f.action, f.stun, f.hp, f.guardStamina, f.comboHits, f.heat, Math.abs(f.vz).toFixed(6)]);
    return { seats, events };
  }

  it.each<[Stance, Stance]>([
    ['open', 'open'], ['held', 'held'], ['timed', 'timed'], ['timed', 'held'], ['timed', 'open'], ['held', 'open'],
  ])('ends the same for one who is %s and one who is %s, in either seat and either order', (one, two) => {
    const { seats, events } = meet([one, two], 0);
    expect(events.filter((e) => e.type === 'hit' || e.type === 'guarded' || e.type === 'perfectGuard')).toHaveLength(2);
    expect(meet([one, two], 1).seats).toEqual(seats);
    for (const first of [0, 1] as const) expect(meet([two, one], first).seats).toEqual([...seats].reverse());
  });

  it('gives a perfect guard its due whatever else arrives', () => {
    expect(meet(['timed', 'timed'], 0).seats.map((f) => (f as string[])[0])).toEqual(['perfectGuard', 'perfectGuard']);
    expect(meet(['timed', 'held'], 0).seats.map((f) => (f as string[])[0])).toEqual(['perfectGuard', 'stagger']);
  });

  it('weighs both before either lands', () => {
    made({
      ...waves,
      weigh: (s, by, _slot, _def, out) => { out.factor = 1 + s.fighters[by].own; },
      struck: (s, on) => { s.fighters[on].own = 1; },
    });
    const s = fight(TWO, 6);
    s.projectiles.push(wave(0, s.fighters[1].z - 1), wave(1, s.fighters[0].z + 1));
    expect(of(step(s), 'hit').map((e) => e.damage)).toEqual([40, 40]);
    run(s, 5);
    expect(s.projectiles).toHaveLength(0);
  });
});

describe('what is sent out leaves its owner alone', () => {
  const SEATS: readonly PlayerIndex[] = [0, 1];
  const up = input({ jump: true });

  /** Off the floor at `y`, in the middle of a fall. */
  function lift(f: SimMatch['fighters'][number], y: number, action: FighterAction = 'fall'): void {
    enter(f, action);
    f.y = y;
    f.vy = 0;
  }

  /** Where the owner is on each tick of the clock, with something of theirs meeting a foe in the air or with nothing sent. */
  function flight(s: SimMatch, seat: PlayerIndex, mine = input()): { way: number[][]; hits: number; foe: number[] } {
    const me = s.fighters[seat];
    const foe = s.fighters[other(seat)];
    const way: number[][] = [];
    let hits = 0;
    let after: number[] = [];
    for (const until = s.clock + 25; s.clock < until;) {
      const clock = s.clock;
      const events = seat === 0 ? step(s, mine) : step(s, input(), mine);
      if (of(events, 'hit').length > 0) {
        hits++;
        after = [foe.vx, foe.vy, foe.vz];
      }
      if (s.clock > clock) way.push([me.x, me.y, me.z, me.vx, me.vy, me.vz]);
    }
    return { way, hits, foe: after };
  }

  /** A thing on the point of touching the foe. */
  const near = (s: SimMatch, seat: PlayerIndex, kind: SimProjectile['kind'], returning = false): SimProjectile => {
    const foe = s.fighters[other(seat)];
    const dirZ = seat === 0 ? 1 : -1;
    // On its way back it comes from behind them.
    const z = foe.z + (returning ? dirZ : -dirZ) * 0.9;
    return { ...blankProjectile(), kind, owner: seat, x: foe.x, y: foe.y + 1.1, z, dirZ, returning, tick: returning ? 40 : 3 };
  };

  it.each<[string, (f: SimMatch['fighters'][number]) => void]>([
    ['jumps', (f) => { lift(f, 1, 'jump'); f.vy = 5; }],
    ['falls', (f) => { lift(f, 2.4); f.vx = 2; }],
    ['swings', (f) => { lift(f, 2.4); startAttack(f, 'air1'); }],
  ])('while the thrower of a blade %s, on its way out and back', (_, begin) => {
    for (const seat of SEATS) {
      for (const returning of [false, true]) {
        const flown = [true, false].map((sent) => {
          const s = fight({ fighters: seat === 0 ? ['tamsin', 'juno'] : ['juno', 'tamsin'] }, 6);
          begin(s.fighters[seat]);
          lift(s.fighters[other(seat)], 2);
          if (sent) s.projectiles.push(near(s, seat, 'pendulum', returning));
          return flight(s, seat);
        });
        expect(flown.map((f) => f.hits)).toEqual([1, 0]);
        expect(flown[0]!.way).toEqual(flown[1]!.way);
      }
    }
  });

  /** Stays at its height for as long as jump is held. It sets its speed once, so whatever else touches that shows. */
  const lamp: Trait = {
    ...waves,
    control(s, i, held) {
      const f = s.fighters[i];
      if (f.y > 0 && f.action === 'fall' && held.jump) {
        enter(f, 'hover');
        f.vy = 0;
      }
      return false;
    },
  };

  it('while it hovers, whatever kind of flight the hit gives', () => {
    const plain = before.moves.special!;
    for (const special of [plain, { ...plain, lift: 0 }, { ...plain, bounce: true as const }, { ...plain, bounce: true as const, lift: -14 }]) {
      made(lamp, { moves: { ...before.moves, special } });
      for (const seat of SEATS) {
        for (const bounced of [false, true]) {
          const flown = [2, 0].map((height) => {
            const s = fight({ fighters: seat === 0 ? ['juno', 'tamsin'] : ['tamsin', 'juno'] }, 6);
            const me = s.fighters[seat];
            const foe = s.fighters[other(seat)];
            lift(foe, 1.5, 'launched');
            foe.bounced = bounced;
            foe.slips = 0;
            s.fighters[seat].comboHits = 1;
            if (height > 0) lift(me, height);
            s.projectiles.push(near(s, seat, 'wave'));
            return flight(s, seat, height > 0 ? up : input());
          });
          expect(flown.map((f) => f.hits)).toEqual([1, 1]);
          expect(new Set(flown[0]!.way.map((at) => at[1]))).toEqual(new Set([2]));
          // The foe flies as from someone on the floor.
          expect(flown[0]!.foe).toEqual(flown[1]!.foe);
        }
      }
    }
  });

  it('but a blow of the hand up there carries both, and a slam takes its maker down', () => {
    for (const seat of SEATS) {
      for (const [move, mine, theirs] of [['air1', 3.5, 3.5], ['slam', -8, -14]] as const) {
        const s = fight({ fighters: seat === 0 ? ['tamsin', 'juno'] : ['juno', 'tamsin'] }, 1.2);
        const me = s.fighters[seat];
        const foe = s.fighters[other(seat)];
        lift(me, 2);
        lift(foe, 2);
        startAttack(me, move);
        me.vx = 3;
        let hits = 0;
        for (let k = 0; k < 12 && hits === 0; k++) hits = of(step(s), 'hit').length;
        expect(hits).toBe(1);
        expect([me.vy, foe.vy], move).toEqual([mine, theirs]);
        expect([me.vx, me.vz].map((v, k) => v === [foe.vx, foe.vz][k])).toEqual(move === 'air1' ? [true, true] : [false, false]);
      }
    }
  });
});

describe('a move counts as landed', () => {
  /** Sends a wave out of the special. */
  const sender: Trait = {
    ...waves,
    release(s, i, slot) {
      if (slot !== 'special') return false;
      sendShot(s, i, 'wave', 12, 0.4);
      return true;
    },
  };
  const special = { ...before.moves.special!, startup: 10, active: 4, recovery: 40, cancelFrom: 50, lunge: 0, strength: 'heavy', knockback: 0 } as const;

  it('by what that very move has sent out, not by what an earlier one did', () => {
    made(sender, { moves: { ...before.moves, special } });
    for (const seat of [0, 1] as const) {
      const s = fight({ fighters: seat === 0 ? ['juno', 'tamsin'] : ['tamsin', 'juno'] }, 6);
      const me = s.fighters[seat];
      const foe = s.fighters[other(seat)];
      startAttack(me, 'special');
      run(s, 12);
      expect(s.projectiles).toHaveLength(1);
      const earlier = s.projectiles[0]!;
      // The next one begins with the first still on its way.
      startAttack(me, 'special');
      earlier.z = foe.z - earlier.dirZ;
      expect(of(run(s, 6), 'hit')).toHaveLength(1);
      expect([me.move, me.hitLanded]).toEqual(['special', false]);
      s.hitStop = 0;
      let hits = 0;
      for (let k = 0; k < 40 && hits === 0; k++) hits = of(step(s), 'hit').length;
      expect([hits, me.move, me.hitLanded]).toEqual([1, 'special', true]);
    }
  });

  it('by an earlier one not even once the later has been sent as well', () => {
    made(sender, { moves: { ...before.moves, special } });
    const s = fight(MADE, 11);
    const [me, foe] = s.fighters;
    startAttack(me, 'special');
    run(s, 12);
    startAttack(me, 'special');
    run(s, 12);
    expect(s.projectiles).toHaveLength(2);
    s.projectiles[0]!.z = foe.z - 1;
    expect(of(run(s, 4), 'hit')).toHaveLength(1);
    expect([me.move, me.hitLanded]).toEqual(['special', false]);
  });

  it('by a blade on its way back, while its thrower is still in the throw and only then', () => {
    for (const later of [null, 'light1'] as const) {
      const s = fight({}, 4);
      const [me, foe] = s.fighters;
      startAttack(me, 'special');
      run(s, 13);
      const blade = s.projectiles[0]!;
      blade.returning = blade.hitOut = true;
      if (later) startAttack(me, later);
      blade.z = foe.z + 1;
      expect(of(run(s, 3), 'hit')).toMatchObject([{ move: 'special' }]);
      expect(me.hitLanded).toBe(later === null);
    }
  });
});
