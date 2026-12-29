/** The computer's sidestep, roll, hop and throw. The computer is fighter 1. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, GameEvent, InputFrame } from '../../src/core/types';
import { enter } from '../../src/sim/actions';
import { ARENA_RADIUS } from '../../src/sim/constants';
import { cpuInput, cpuPower, createCpu, type CpuBrain } from '../../src/sim/cpu';
import { profileOf } from '../../src/sim/cpu-profile';
import { startGrab } from '../../src/sim/throw';
import type { SimMatch } from '../../src/sim/state';
import { fight, input, newMatch, step } from './helpers';

const LEVELS = ['easy', 'normal', 'hard'] as const;
const SEEDS = 1000;
/** Easy, normal, hard. */
const RATES = {
  grab: [0.05, 0.35, 0.5], grabBlocked: [0, 0.15, 0.3], breakOut: [0.1, 0.35, 0.6], sidestep: [0, 0.15, 0.3],
  roll: [0, 0.1, 0.3], hop: [0, 0.1, 0.25], flee: [0, 0.1, 0.25],
} as const;

function stage(cpu: FighterId, gap: number): SimMatch {
  return fight({ fighters: [cpu === 'tamsin' ? 'juno' : 'tamsin', cpu], controllers: ['human', 'cpu'] }, gap);
}

/** A computer that starts no string, dash or special of its own, so only the move under test can happen. */
function quiet(level: Difficulty, seed: number, s: SimMatch): CpuBrain {
  const brain = createCpu(level, seed);
  brain.rest = 10_000;
  s.fighters[1].dashCooldown = s.fighters[1].specialCooldown = 0;
  return brain;
}

function near(share: number, rate: number, what: string): void {
  if (rate === 0) expect(share, what).toBe(0);
  else expect(Math.abs(share - rate), `${what}: ${share} for ${rate}`).toBeLessThan(Math.max(0.025, rate * 0.15));
}

/** Plays up to `ticks` with the foe on `foe`, and says whether `seen` came up. */
function comes(
  s: SimMatch, brain: CpuBrain, ticks: number, foe: (t: number) => InputFrame, seen: (events: GameEvent[], out: InputFrame) => boolean,
): boolean {
  const out = input();
  for (let t = 0; t < ticks; t++) {
    cpuInput(brain, s, 1, out);
    if (seen(step(s, foe(t), out), out)) return true;
  }
  return false;
}

function share(level: Difficulty, once: (level: Difficulty, seed: number) => boolean): number {
  let count = 0;
  for (let seed = 1; seed <= SEEDS; seed++) if (once(level, seed)) count++;
  return count / SEEDS;
}

const idle = (): InputFrame => input();
const guard = (): InputFrame => input({ guard: true });
const did = (type: GameEvent['type']) => (events: GameEvent[]): boolean => events.some((e) => e.type === type && 'who' in e && e.who === 1);

describe('how often each level does it', () => {
  it('throws someone who stands near', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('tamsin', 2);
      return comes(s, quiet(l, seed, s), 120, idle, did('grab'));
    }), RATES.grab[k]!, level));
  });

  it('throws after its blocked string someone who keeps guarding', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('tamsin', 1.5);
      enter(s.fighters[0], 'guard');
      const brain = createCpu(l, seed);
      brain.wasBlocked = true;
      brain.answer = 'guard';
      cpuInput(brain, s, 1, input());
      return brain.grabWalk > 0;
    }), RATES.grabBlocked[k]!, level));
  });

  it('breaks out of a throw, and only in time', () => {
    LEVELS.forEach((level, k) => {
      const ticks = new Set<number>();
      near(share(level, (l, seed) => {
        const s = stage('tamsin', 1);
        startGrab(s, 0);
        const brain = quiet(l, seed, s);
        const out = input();
        let pressed = false;
        for (let t = 0; t < 60; t++) {
          const me = s.fighters[1];
          if (me.action === 'held') cpuInput(brain, s, 1, out);
          else Object.assign(out, input());
          pressed ||= out.attack || out.guard;
          const judged = me.actionTick + 1;
          const events = step(s, input(), out);
          if (events.some((e) => e.type === 'throwBreak')) {
            ticks.add(judged);
            return true;
          }
          if (events.some((e) => e.type === 'thrown')) break;
        }
        // A break that fails is no press at all.
        expect(pressed).toBe(false);
        return false;
      }), RATES.breakOut[k]!, level);
      expect([Math.min(...ticks), Math.max(...ticks)], level).toEqual([4, 10]);
    });
  });

  it('sidesteps a thrown blade, and is missed by it', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('juno', 6);
      const brain = quiet(l, seed, s);
      s.fighters[1].dashCooldown = 999;
      let stepped = false;
      let struck = false;
      comes(s, brain, 70, (t) => input({ special: t === 0 }), (events) => {
        stepped ||= did('sidestep')(events);
        // On its way back it is another matter.
        struck ||= events.some((e) => e.type === 'hit') && s.projectiles.every((blade) => !blade.returning);
        return false;
      });
      if (stepped) expect(struck, `seed ${seed}`).toBe(false);
      return stepped;
    }), RATES.sidestep[k]!, level));
  });

  it('rolls through the opener of an ultimate', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('tamsin', 3);
      s.fighters[0].meter = 100;
      return comes(s, quiet(l, seed, s), 150, () => input({ ult: true }), did('roll'));
    }), RATES.roll[k]!, level));
  });

  it('rolls off the wall when cornered', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('tamsin', 2);
      const [foe, me] = s.fighters;
      me.z = ARENA_RADIUS - 1;
      foe.z = me.z - 2;
      const rolled = comes(s, quiet(l, seed, s), 40, idle, did('roll'));
      return rolled;
    }), RATES.roll[k]!, level));
  });

  it('hops short at someone guarding, and strikes from the air', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('tamsin', 2);
      const brain = quiet(l, seed, s);
      let top = 0;
      let struck = false;
      let tick = 0;
      let leapt = false;
      comes(s, brain, 60, guard, (events) => {
        tick++;
        if (did('jump')(events)) {
          // Not before it can have seen the guard.
          if (brain.hop > 0) expect(tick, `seed ${seed}`).toBeGreaterThanOrEqual(profileOf(l, 'tamsin').react);
          // Away from a throw it expects.
          else leapt = true;
        }
        if (leapt) return true;
        top = Math.max(top, s.fighters[1].y);
        struck ||= events.some((e) => e.type === 'swing' && e.who === 1 && e.move === 'air1');
        return top > 0 && s.fighters[1].y === 0;
      });
      if (top === 0) return false;
      expect(top, `seed ${seed}`).toBeLessThan(0.8);
      expect(struck, `seed ${seed}`).toBe(true);
      return true;
    }), RATES.hop[k]!, level));
  });

  it('does not hop at a guard that was up only for a moment', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = stage('tamsin', 2);
      const { react } = profileOf('hard', 'tamsin');
      // Up for one tick less than it takes to see it, again and again.
      const jumped = comes(s, quiet('hard', seed, s), 40, (t) => input({ guard: t % react !== react - 1 }), did('jump'));
      expect(jumped, `seed ${seed}`).toBe(false);
    }
  });

  it('gets away from a throw it expects after guarding for long', () => {
    LEVELS.forEach((level, k) => near(share(level, (l, seed) => {
      const s = stage('tamsin', 1.8);
      const brain = quiet(l, seed, s);
      brain.guardTicks = 100;
      // Its own throw of someone standing would come first.
      brain.grabWait = 10_000;
      return comes(s, brain, 45, idle, (events) => did('dash')(events) || did('jump')(events));
    }), RATES.flee[k]!, level));
  });
});

describe('what it makes of the new states', () => {
  it('punishes a reach that met nothing', () => {
    for (const [level, rate] of [['easy', 0.1], ['hard', 0.9]] as const) {
      near(share(level, (l, seed) => {
        const s = stage('tamsin', 2);
        const brain = quiet(l, seed, s);
        enter(s.fighters[0], 'grab');
        s.fighters[0].actionTick = 20;
        if (l === 'hard') s.fighters[0].actionTick = 12;
        cpuInput(brain, s, 1, input());
        return brain.striking;
      }), rate, level);
    }
  });

  it('does not swing at someone stepping or rolling, but may on easy', () => {
    for (const action of ['sidestep', 'roll'] as const) for (const level of LEVELS) {
      let swings = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const s = stage('tamsin', 2);
        enter(s.fighters[0], action);
        const brain = createCpu(level, seed);
        brain.rest = 0;
        cpuInput(brain, s, 1, input());
        if (brain.striking) swings++;
      }
      if (level === 'easy') expect(swings).toBeGreaterThan(0);
      else expect(swings, `${level}, ${action}`).toBe(0);
    }
  });

  it('leaves someone it has thrown alone until they can be touched again', () => {
    let throws = 0;
    for (const level of LEVELS) for (let seed = 1; seed <= 40; seed++) {
      const s = stage('tamsin', 1.2);
      const brain = createCpu(level, seed);
      let down = false;
      comes(s, brain, 600, idle, (events) => {
        const [foe] = s.fighters;
        if (events.some((e) => e.type === 'thrown' && e.by === 1)) {
          down = true;
          throws++;
        }
        if (down) {
          if (events.some((e) => e.type === 'swing' && e.who === 1)) {
            expect(['launched', 'down', 'getup'], `${level}, seed ${seed}`).not.toContain(foe.action);
            expect(foe.invulnerable, `${level}, seed ${seed}`).toBe(0);
          }
          down = foe.action === 'launched' || foe.action === 'down' || foe.action === 'getup' || foe.invulnerable > 0;
        }
        return false;
      });
    }
    expect(throws).toBeGreaterThan(20);
  });
});

describe('it stays fun', () => {
  it('throws someone who only guards no more than about once in eight seconds', () => {
    for (const level of LEVELS) for (const cpu of ['tamsin', 'juno'] as const) {
      let grabs = 0;
      const ticks = 60 * 120;
      for (let seed = 1; seed <= 4; seed++) {
        const s = stage(cpu, 2);
        const brain = createCpu(level, seed);
        comes(s, brain, ticks, guard, (events) => {
          s.fighters[0].guardStamina = 100;
          s.fighters[1].meter = 0;
          s.fighters[0].hp = s.fighters[0].maxHp;
          s.timer = 5000;
          if (did('grab')(events)) grabs++;
          return false;
        });
      }
      expect(grabs / ((4 * ticks) / 60), `${level}, ${cpu}`).toBeLessThan(1 / 7.5);
      if (level !== 'easy') expect(grabs, `${level}, ${cpu}`).toBeGreaterThan(20);
    }
  });

  it('never misses twice running from the same distance', () => {
    let misses = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = stage('tamsin', 2);
      const brain = createCpu('hard', seed);
      let from = 0;
      let last = 0;
      let out = false;
      // Stands, and hops just as it is reached for.
      comes(s, brain, 7200, () => input({ jump: s.fighters[1].action === 'grab' }), (events) => {
        s.fighters[0].hp = s.fighters[0].maxHp;
        s.timer = 5000;
        const [foe, me] = s.fighters;
        if (did('grab')(events)) {
          out = true;
          from = brain.grabAt;
        }
        if (events.some((e) => e.type === 'grabbed' && e.by === 1)) {
          out = false;
          last = 0;
        }
        if (out && me.action !== 'grab' && foe.action !== 'held') {
          out = false;
          misses++;
          if (last > 0) expect(Math.abs(from - last), `seed ${seed}`).toBeGreaterThan(0.01);
          last = from;
        }
        return false;
      });
    }
    expect(misses).toBeGreaterThan(5);
  });
});

/** A person who does everything at random, so the computer meets every state. */
function wild(seed: number): (t: number) => InputFrame {
  let a = seed;
  const random = (): number => (a = (a * 48271) % 2147483647) / 2147483647;
  let held = input();
  return (t) => {
    if (t % 6 === 0) {
      held = input({
        moveX: random() * 2 - 1, moveZ: random() * 2 - 1, jump: random() < 0.08, attack: random() < 0.35,
        heavy: random() < 0.15, special: random() < 0.05, dash: random() < 0.06, guard: random() < 0.25, ult: random() < 0.02,
      });
    }
    return held;
  };
}

describe('no accidents', () => {
  it('reaches, sidesteps and rolls only when it means to', () => {
    const seen = { grab: 0, sidestep: 0, roll: 0 };
    for (const level of LEVELS) for (let seed = 1; seed <= 24; seed++) {
      const s = newMatch({
        fighters: seed % 2 ? ['tamsin', 'juno'] : ['juno', 'tamsin'], controllers: ['cpu', 'cpu'], seed,
        power: [cpuPower(level), cpuPower(level)],
      });
      const brains = [createCpu(level, seed), createCpu(level, seed + 100)] as const;
      const person = seed > 12 ? wild(seed) : null;
      const frames: [InputFrame, InputFrame] = [input(), input()];
      const grabbed = [-1000, -1000];
      const stepped = [-1000, -1000];
      while (s.phase !== 'matchEnd' && s.tick < 12_000) {
        for (const i of [0, 1] as const) {
          if (i === 0 && person) {
            frames[0] = person(s.tick);
            continue;
          }
          cpuInput(brains[i], s, i, frames[i]);
          if (brains[i].meansGrab) grabbed[i] = s.tick;
          if (brains[i].meansStep) stepped[i] = s.tick;
        }
        for (const e of step(s, frames[0], frames[1])) {
          if ((e.type !== 'grab' && e.type !== 'sidestep' && e.type !== 'roll') || (e.who === 0 && person)) continue;
          seen[e.type]++;
          const meant = e.type === 'grab' ? grabbed[e.who]! : stepped[e.who]!;
          // The press may wait out a freeze.
          expect(s.tick - meant, `${level}, seed ${seed}, ${e.type} at ${s.tick}`).toBeLessThan(30);
        }
      }
    }
    expect(Math.min(seen.grab, seen.sidestep, seen.roll)).toBeGreaterThan(5);
  });
});

