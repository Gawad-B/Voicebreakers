/** A cardboard double of the foe: which of the two a swing goes to, and how the computer is taken in by it. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, InputFrame, PlayerIndex } from '../../src/core/types';
import { startAttack } from '../../src/sim/actions';
import { aimOf } from '../../src/sim/aim';
import { cpuInput, createCpu, type CpuBrain } from '../../src/sim/cpu';
import { profileOf } from '../../src/sim/cpu-profile';
import { yawTo } from '../../src/sim/physics';
import type { SimMatch } from '../../src/sim/state';
import { fight, input, of, place, run, step } from './helpers';
import { made } from './made';

/** The foe of seat `by` has a double here, for as long as the test needs it. */
function stand(s: SimMatch, by: PlayerIndex, x: number, z: number, ticks = 10_000): { x: number; z: number } {
  Object.assign(s.fighters[by === 0 ? 1 : 0], { doubleX: x, doubleZ: z, doubleTicks: ticks });
  return { x, z };
}

describe('a swing at one who has a double', () => {
  const scene = () => {
    const s = fight({}, 4);
    return { s, me: s.fighters[0], foe: s.fighters[1], double: stand(s, 0, 1.5, -1) };
  };
  const strike = (patch: Partial<InputFrame> = {}) => input({ attack: true, ...patch });

  it('turns to the nearer of the two with the stick at rest, and comes nearer to it', () => {
    const { s, me, double } = scene();
    step(s, strike());
    expect(me.facing).toBeCloseTo(yawTo({ x: 0, z: -2 }, double), 10);
    run(s, 8);
    expect(me.x).toBeGreaterThan(0.3);
    const far = scene();
    stand(far.s, 0, 6, -2);
    step(far.s, strike());
    expect(far.me.facing).toBeCloseTo(0, 10);
  });

  it('turns to the one the stick points at more nearly', () => {
    for (const [moveX, moveZ, atDouble] of [[0, 1, false], [0.2, 0.9, false], [1, 0, true], [0.5, 0.5, true], [-1, 0, false], [0.1, 0, true]] as const) {
      const { s, me, foe, double } = scene();
      step(s, strike({ moveX, moveZ }));
      run(s, 3, input({ moveX, moveZ }));
      expect(me.facing, `${moveX} ${moveZ}`).toBeCloseTo(yawTo(me, atDouble ? double : foe), 1);
    }
  });

  it('may be turned with the stick until it comes out, and at each blow of a string', () => {
    const { s, me, foe, double } = scene();
    step(s, strike());
    run(s, 6, input({ moveZ: 1 }));
    expect(me.facing).toBeCloseTo(yawTo(me, foe), 1);
    run(s, 20, input({ attack: true, moveX: 1, moveZ: 0.2 }));
    expect(me.move).toBe('light2');
    expect(me.facing).toBeCloseTo(yawTo(me, double), 1);
  });

  it('goes for the opener of an ultimate as well', () => {
    const { s, me, double } = scene();
    me.controller = 'cpu';
    me.meter = 100;
    step(s, input({ ult: true }));
    expect(s.phase).toBe('ultOpener');
    expect(me.facing).toBeCloseTo(yawTo(me, double), 10);
    run(s, 26);
    expect(me.x).toBeGreaterThan(0.5);
  });

  it('leaves the walk, the guard and the throw facing the real one', () => {
    for (const patch of [{ guard: true }, { guard: true, attack: true }, {}] as const) {
      const { s, me } = scene();
      run(s, 5, input(patch));
      expect(me.facing).toBeCloseTo(0, 10);
    }
  });

  it('is about the foe alone when there is no double, or only one of one\'s own', () => {
    const { s, me, foe } = scene();
    foe.doubleTicks = 0;
    expect(aimOf(s, 0, 1, 0)).toBe(foe);
    me.doubleTicks = 50;
    expect(aimOf(s, 0, 1, 0)).toBe(foe);
  });
});

const LEVELS: readonly Difficulty[] = ['easy', 'normal', 'hard'];

/** The computer is Tamsin in the second seat; the one with the double is a made-up fighter. */
const stage = (gap: number): SimMatch => fight({ fighters: ['juno', 'tamsin'], controllers: ['human', 'cpu'] }, gap);

/** The first computer of this level that does, or does not, believe in the double standing there. */
function believer(level: Difficulty, believes: boolean, s: SimMatch): CpuBrain {
  for (let seed = 1; ; seed++) {
    const brain = createCpu(level, seed);
    brain.rest = 0;
    cpuInput(brain, s, 1, input());
    if (brain.decoy === believes) return brain;
  }
}

describe('the computer and a double', () => {
  it('is taken in as often as its level says, once for each', () => {
    expect(LEVELS.map((level) => profileOf(level, 'tamsin').fooled)).toEqual([0.7, 0.4, 0.15]);
    for (const level of LEVELS) {
      let fooled = 0;
      for (let seed = 1; seed <= 1000; seed++) {
        const s = stage(8);
        const brain = createCpu(level, seed);
        cpuInput(brain, s, 1, input());
        expect(brain.decoy).toBe(false);
        stand(s, 1, 3, 0, 300);
        cpuInput(brain, s, 1, input());
        const { decoy } = brain;
        if (decoy) fooled++;
        for (let t = 0; t < 5; t++) {
          s.fighters[0].doubleTicks--;
          cpuInput(brain, s, 1, input());
          expect(brain.decoy).toBe(decoy);
        }
      }
      expect(Math.abs(fooled / 1000 - profileOf(level, 'tamsin').fooled), level).toBeLessThan(0.05);
    }
  });

  it('decides anew about another one, and forgets one that is gone', () => {
    const s = stage(8);
    stand(s, 1, 3, 0, 300);
    const brain = believer('easy', true, s);
    s.fighters[0].doubleTicks = 0;
    cpuInput(brain, s, 1, input());
    expect(brain.decoy).toBe(false);
    const seen = new Set<boolean>();
    for (let k = 0; k < 40; k++) {
      stand(s, 1, 3, 0, 300 + k);
      cpuInput(brain, s, 1, input());
      seen.add(brain.decoy);
    }
    expect(seen.size).toBe(2);
  });

  it('is taken in by the next one as often, after it has struck one', () => {
    for (const level of LEVELS) {
      for (const gap of [true, false]) {
        const s = stage(8);
        const [foe, me] = s.fighters;
        const brain = createCpu(level, 5);
        // It has struck one, and no attack of its own has begun since.
        me.metDouble = true;
        const rounds = 6000;
        let fooled = 0;
        for (let k = 0; k < rounds; k++) {
          if (gap) {
            foe.doubleTicks = 0;
            cpuInput(brain, s, 1, input());
            expect(brain.decoy).toBe(false);
          }
          stand(s, 1, 3, 0, 300);
          cpuInput(brain, s, 1, input());
          const { decoy } = brain;
          if (decoy) fooled++;
          // For as long as this one stands it stays with that.
          for (let t = 0; t < 3; t++) {
            foe.doubleTicks--;
            cpuInput(brain, s, 1, input());
            expect(brain.decoy).toBe(decoy);
          }
        }
        expect(Math.abs(fooled / rounds - profileOf(level, 'tamsin').fooled), `${level}, ${gap ? 'after a gap' : 'at once'}`).toBeLessThan(0.03);
      }
    }
  });

  it('knows the one it struck, for as long as that stands, and may believe in the next', () => {
    made({ met: (s, _owner, by) => { s.fighters[by].caught = 14; } });
    let believed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = stage(8);
      const [foe, me] = s.fighters;
      const brain = createCpu('easy', seed);
      brain.rest = 10_000;
      stand(s, 1, 0, me.z - 1.5, 300);
      cpuInput(brain, s, 1, input());
      // Its swing goes for the double, which is the nearer of the two.
      startAttack(me, 'light1');
      const out = input();
      for (let t = 0; t < 40; t++) {
        step(s, input(), out);
        foe.doubleTicks--;
        cpuInput(brain, s, 1, out);
        if (me.metDouble) expect(brain.decoy, `seed ${seed}, tick ${t}`).toBe(false);
      }
      expect(me.metDouble).toBe(true);
      // Another one, put up while the first still stood.
      stand(s, 1, 3, 0, 300);
      cpuInput(brain, s, 1, out);
      if (brain.decoy) believed++;
    }
    expect(believed).toBeGreaterThan(30);
    expect(believed).toBeLessThan(54);
  });

  it('does not decide again about the same one after an ultimate window that came to nothing', () => {
    let changed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = stage(8);
      const [foe] = s.fighters;
      const brain = createCpu('normal', seed);
      brain.rest = 10_000;
      stand(s, 1, 3, 0, 300);
      const out = input();
      cpuInput(brain, s, 1, out);
      const { decoy } = brain;
      foe.meter = 100;
      step(s, input({ ult: true }), out);
      expect(s.phase).toBe('ultWindow');
      for (let t = 0; t < 30; t++) {
        cpuInput(brain, s, 1, out);
        step(s, input(), out);
      }
      cpuInput(brain, s, 1, out);
      step(s, input({ guard: true }), out);
      expect(s.phase).toBe('fight');
      cpuInput(brain, s, 1, out);
      if (brain.decoy !== decoy) changed++;
    }
    expect(changed).toBe(0);
  });

  it('forgets the double with the round', () => {
    const s = stage(8);
    stand(s, 1, 3, 0, 300);
    const brain = believer('easy', true, s);
    s.phase = 'intro';
    s.fighters[0].doubleTicks = 0;
    cpuInput(brain, s, 1, input());
    expect([brain.decoy, brain.doubleLeft]).toEqual([false, 0]);
  });

  it('walks to the double while it believes in it, and to the real one otherwise', () => {
    for (const believes of [true, false]) {
      const s = stage(10);
      const me = s.fighters[1];
      Object.assign(me, { x: 0, z: 0 });
      Object.assign(s.fighters[0], { x: -6, z: 0 });
      stand(s, 1, 6, 0);
      const brain = believer('normal', believes, s);
      brain.rest = 10_000;
      const out = input();
      for (let t = 0; t < 40; t++) {
        cpuInput(brain, s, 1, out);
        step(s, input(), out);
      }
      expect(me.x > 1, `${believes}`).toBe(believes);
      expect(me.x < -1, `${believes}`).toBe(!believes);
    }
  });

  it('strikes the one it takes for real, with the stick, though the other is nearer', () => {
    for (const believes of [true, false]) {
      let met = 0;
      made({ met: (s, owner, by) => { met++; s.fighters[by].caught = 14; s.fighters[owner].hp = 1100; } });
      const s = stage(10);
      const [foe, me] = s.fighters;
      Object.assign(me, { x: 0, z: 0 });
      // The one it does not mean stands closer, off to the side.
      const near = 1.1;
      const far = 1.9;
      Object.assign(foe, { x: 0, z: believes ? near : far });
      stand(s, 1, believes ? far : near, 0);
      const brain = believer('hard', believes, s);
      // The foe has not swung for so long that it takes the first step.
      brain.guardTicks = 0;
      brain.calm = 100;
      const out = input();
      let hits = 0;
      for (let t = 0; t < 40 && hits + met === 0; t++) {
        cpuInput(brain, s, 1, out);
        hits += of(step(s, input(), out), 'hit').length;
      }
      expect([met, hits], `${believes}`).toEqual(believes ? [1, 0] : [0, 1]);
      // Having struck cardboard, it knows, though this one still stands.
      cpuInput(brain, s, 1, out);
      expect(brain.decoy).toBe(false);
    }
  });

  it('still guards against the real one', () => {
    let guarded = 0;
    let fooled = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = stage(3.9);
      stand(s, 1, 7, 0);
      const brain = createCpu('easy', seed);
      brain.rest = 10_000;
      const out = input();
      for (let t = 0; t < 45; t++) {
        // Swung at from just out of reach, again and again.
        place(s, 3.9);
        cpuInput(brain, s, 1, out);
        if (!brain.decoy) break;
        if (t === 0) fooled++;
        step(s, input({ heavy: t % 12 === 0 }), out);
        if (out.guard && brain.willGuard) {
          guarded++;
          break;
        }
      }
    }
    // As often as without a double.
    expect(guarded / fooled).toBeGreaterThan(0.35);
    expect(guarded / fooled).toBeLessThan(0.65);
  });

  it('neither reaches for a throw nor hops at the real one meanwhile', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = stage(2);
      stand(s, 1, 7, 0);
      const brain = createCpu('hard', seed);
      brain.rest = 10_000;
      const out = input();
      for (let t = 0; t < 60; t++) {
        cpuInput(brain, s, 1, out);
        if (!brain.decoy) break;
        expect(brain.grabWalk + brain.hop, `seed ${seed}`).toBe(0);
        step(s, input({ guard: true }), out);
      }
    }
  });
});
