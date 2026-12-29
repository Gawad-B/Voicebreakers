/** What the computer does about the simple plans a person tries on it. The computer is fighter 1. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, InputFrame } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS } from '../../src/sim/constants';
import { cpuInput, cpuPower, createCpu, type CpuBrain } from '../../src/sim/cpu';
import { profileOf, STYLES } from '../../src/sim/cpu-profile';
import { startString } from '../../src/sim/cpu-string';
import { FIGHTERS } from '../../src/sim/fighters';
import { stepMatch } from '../../src/sim/match';
import type { SimFighter, SimMatch } from '../../src/sim/state';
import { fight, input, newMatch, step } from './helpers';

const LEVELS = ['normal', 'hard'] as const;
const PAIRS = [['tamsin', 'juno'], ['juno', 'tamsin']] as const;

const stage = (cpu: FighterId, gap: number): SimMatch =>
  fight({ fighters: [cpu === 'tamsin' ? 'juno' : 'tamsin', cpu], controllers: ['human', 'cpu'] }, gap);

type Plan = (s: SimMatch, me: SimFighter, foe: SimFighter, dist: number, out: InputFrame) => void;

/** Down for three ticks of every eight. */
const mash = (s: SimMatch): boolean => s.tick % 8 < 3;

/** Of so many matches, the share won by a person who only follows the plan. */
function won(plan: () => Plan, level: Difficulty, pair: readonly [FighterId, FighterId], matches: number): number {
  let wins = 0;
  for (let seed = 1; seed <= matches; seed++) {
    const s = newMatch({ fighters: [pair[0], pair[1]], controllers: ['human', 'cpu'], seed, power: [1, cpuPower(level)] });
    const brain = createCpu(level, seed * 11);
    const acts = plan();
    const frames: [InputFrame, InputFrame] = [input(), input()];
    while (s.phase !== 'matchEnd' && s.tick < 40_000) {
      const [me, foe] = s.fighters;
      const dist = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
      frames[0] = input({ moveX: (foe.x - me.x) / dist, moveZ: (foe.z - me.z) / dist });
      if (s.phase === 'fight') acts(s, me, foe, dist, frames[0]);
      cpuInput(brain, s, 1, frames[1]);
      stepMatch(s, frames, null);
    }
    if (s.winner === 0) wins++;
  }
  return wins / matches;
}

const slipping = (): Plan => {
  let since = 0;
  return (s, me, _, dist, out) => {
    out.attack = dist < 4 && mash(s);
    since = me.action === 'hit' || me.action === 'launched' || me.action === 'splat' ? since + 1 : 0;
    out.guard = since >= 16 && since < 19;
  };
};

const jumping = (): Plan => (s, me, foe, dist, out) => {
  const held = foe.action === 'hit' || foe.action === 'launched' || foe.action === 'splat';
  if (me.y > 0 || held) out.attack = mash(s);
  else out.jump = dist < 4.5 && mash(s);
};

describe('someone with a single plan', () => {
  // Measured over 250 matches the shares are at most 0.53 and 0.20. So few as here scatter widely.
  for (const [name, plan] of [['mashes light and slips', slipping], ['jumps in and mashes light', jumping]] as const) {
    it(`does not win most matches on hard when they ${name}`, () => {
      for (const pair of PAIRS) expect(won(plan, 'hard', pair, 24), pair[0]).toBeLessThanOrEqual(0.7);
    });
  }
});

describe('a foe who has slipped behind it', () => {
  it('is not swung at again: it guards or dashes away, out of its own swing if it has to', () => {
    for (const level of LEVELS) {
      const answers = { guard: 0, dash: 0, late: 0 };
      for (let seed = 1; seed <= 200; seed++) {
        const s = stage('tamsin', 1.2);
        const [foe, me] = s.fighters;
        const brain = createCpu(level, seed);
        startAttack(me, 'light2');
        me.actionTick = 6;
        enter(foe, 'slip');
        foe.invulnerable = foe.wakeSafe = 19;
        const out = input();
        for (let t = 1; t <= 30; t++) {
          cpuInput(brain, s, 1, out);
          step(s, input(), out);
          if (out.dash) answers.dash++;
          else if (out.guard) answers.guard++;
          if (out.dash || out.guard) {
            // Not before the level can have seen it.
            if (t <= profileOf(level, 'tamsin').react) answers.late++;
            break;
          }
        }
      }
      const { lostGuard, lostDash } = profileOf(level, 'tamsin');
      expect(answers.late).toBe(0);
      expect(answers.dash / 200).toBeCloseTo(lostDash, 0);
      expect((answers.dash + answers.guard) / 200).toBeGreaterThan(lostGuard + lostDash - 0.12);
    }
  });
});

describe('someone jumping in', () => {
  /** Lets the foe jump at it from 4 m, landing a blow or not, and says what it had done by the given tick. */
  function guardedBy(brain: CpuBrain, ticks: number): boolean {
    const s = stage('tamsin', 4);
    const out = input();
    for (let t = 1; t <= ticks; t++) {
      cpuInput(brain, s, 1, out);
      if (out.guard) return true;
      step(s, input({ jump: t === 1, moveZ: 1 }), out);
    }
    return false;
  }

  it('is guarded ahead of time once they always do it, and not before', () => {
    let first = 0;
    let used = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const fresh = createCpu('hard', seed);
      fresh.rest = 200;
      if (guardedBy(fresh, 7)) first++;
      const knowing = createCpu('hard', seed);
      knowing.rest = 200;
      knowing.hopping = 1;
      if (guardedBy(knowing, 7)) used++;
    }
    expect(first / 200).toBeLessThan(0.1);
    expect(used / 200).toBeGreaterThan(0.75);
  });

  it('is learned from strings that begin in the air and forgotten over those that do not', () => {
    const s = stage('tamsin', 2);
    const [foe, me] = s.fighters;
    const brain = createCpu('hard', 1);
    const swing = (height: number): void => {
      me.action = 'idle';
      startAttack(foe, height > 0 ? 'air1' : 'light1');
      foe.y = height;
      cpuInput(brain, s, 1, input());
      enter(foe, 'idle');
      foe.y = 0;
      cpuInput(brain, s, 1, input());
    };
    swing(1);
    expect(brain.hopping).toBeLessThan(0.5);
    for (let k = 0; k < 4; k++) swing(1);
    expect(brain.hopping).toBeGreaterThan(0.5);
    for (let k = 0; k < 3; k++) swing(0);
    expect(brain.hopping).toBeLessThan(0.5);
  });
});

describe('the end of a string', () => {
  /** Ticks after the foe's last move began at which it no longer holds its guard for that string. */
  function letsGo(level: Difficulty, move: 'light1' | 'light4'): number {
    const s = stage('tamsin', 1.6);
    const [foe] = s.fighters;
    const brain = createCpu(level, 1);
    brain.willGuard = true;
    brain.threatTicks = 30;
    startAttack(foe, move);
    const out = input();
    for (let t = 1; t < 90; t++) {
      cpuInput(brain, s, 1, out);
      if (!brain.willGuard) return t;
      step(s, input(), out);
    }
    return 90;
  }

  it('is seen when it could have gone on and has not, so one jab now and then does not hold it in guard', () => {
    // A jab every 38 ticks: over before the next, on both levels.
    for (const level of LEVELS) expect(letsGo(level, 'light1')).toBeLessThan(38);
  });

  it('is seen at once after a blocked blow that throws up, which nothing follows', () => {
    // Hit-stop included, with the recovery still to come.
    for (const level of LEVELS) expect(letsGo(level, 'light4')).toBeLessThan(13 + 5 + 9 + 4);
  });
});

describe('a foe who does nothing', () => {
  const HELD = ['hit', 'launched', 'splat', 'down', 'getup'];
  const EVERY = ['easy', ...LEVELS] as const;
  const patience = (level: Difficulty): number => (level === 'easy' ? 240 : 150);

  /** Lets a person land what they open with, then only follow the habit. Returns the longest wait for a blow. */
  function longest(level: Difficulty, cpu: FighterId, seed: number, opening: Partial<InputFrame>, habit: Plan, runs = false): number {
    const s = stage(cpu, 1.6);
    const [me, foe] = s.fighters;
    const brain = createCpu(level, seed);
    const out = input();
    let wait = 0;
    let most = 0;
    // For someone who runs the wait begins once they are close enough to be struck.
    let close = !runs;
    for (let t = 0; t < 1500; t++) {
      me.hp = me.maxHp;
      me.guardStamina = 100;
      foe.meter = 0;
      s.timer = 5000;
      const dist = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
      const frame = input(t < 3 ? opening : {});
      if (t > 20) habit(s, me, foe, dist, frame);
      cpuInput(brain, s, 1, out);
      step(s, frame, out);
      if (foe.action === 'attack' || HELD.includes(me.action) || HELD.includes(foe.action)) {
        wait = 0;
        close = !runs;
      }
      if (dist <= STYLES[cpu].poke) close = true;
      if (close) most = Math.max(most, ++wait);
    }
    return most;
  }

  const near = (buttons: (t: number) => Partial<InputFrame>): Plan => (s, me, foe, dist, out) => {
    if (dist > 1.6) Object.assign(out, { moveX: (foe.x - me.x) / dist, moveZ: (foe.z - me.z) / dist });
    else Object.assign(out, buttons(s.tick));
  };
  const alongTheWall: Plan = (_, me, __, ___, out) => {
    const r = Math.hypot(me.x, me.z) || 1;
    const outward = r < ARENA_RADIUS - 1.5 ? 1 : 0;
    const l = Math.hypot(1, outward);
    out.moveX = (-me.z / r + (me.x / r) * outward) / l;
    out.moveZ = (me.x / r + (me.z / r) * outward) / l;
  };

  it('is never waited for longer than 2.5 seconds, or 4 on easy, whatever they opened with', () => {
    const ways: Record<string, Plan> = {
      stands: near(() => ({})), guards: near(() => ({ guard: true })), hops: near((t) => ({ jump: t % 8 < 3 })),
      'jumps without a break': (s, _, __, ___, out) => { out.jump = s.tick % 2 === 0; },
    };
    for (const level of EVERY) for (const [way, habit] of Object.entries(ways)) for (const opening of [{}, { attack: true }, { heavy: true }]) {
      for (let seed = 1; seed <= 4; seed++) {
        expect(longest(level, 'tamsin', seed, opening, habit), `${level}, ${way}`).toBeLessThanOrEqual(patience(level));
      }
    }
  });

  it('is caught as soon when they run along the wall, on foot or in leaps', () => {
    const leaping: Plan = (s, me, foe, dist, out) => {
      alongTheWall(s, me, foe, dist, out);
      out.jump = s.tick % 2 === 0;
    };
    for (const level of EVERY) for (const cpu of ['tamsin', 'juno'] as const) for (const habit of [alongTheWall, leaping]) {
      for (let seed = 1; seed <= 6; seed++) {
        const wait = longest(level, cpu, seed, { attack: true }, habit, true);
        expect(wait, `${level}, ${cpu}, ${habit === leaping ? 'leaping' : 'running'}`).toBeLessThanOrEqual(patience(level));
      }
    }
  });
});

describe('a dash to get away', () => {
  it('goes along the wall or off it, never into it', () => {
    for (const cpu of ['tamsin', 'juno'] as const) {
      let dashes = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const s = stage(cpu, 1.5);
        const [foe, me] = s.fighters;
        const brain = createCpu('normal', seed);
        // Its back close to the wall, a little to one side for every other seed.
        me.x = (seed % 5) * 0.8;
        me.z = Math.sqrt((ARENA_RADIUS - FIGHTER_RADIUS - (seed % 3)) ** 2 - me.x ** 2);
        foe.x = me.x;
        foe.z = me.z - 1.5;
        brain.answer = 'dash';
        const out = input();
        const from = { x: me.x, z: me.z };
        for (let t = 0; t < 30; t++) {
          cpuInput(brain, s, 1, out);
          step(s, input(), out);
        }
        if (me.dashCooldown === 0) continue;
        dashes++;
        expect(Math.hypot(me.x - from.x, me.z - from.z), `${cpu}, seed ${seed}`).toBeGreaterThan(2);
      }
      expect(dashes).toBeGreaterThan(200);
    }
  });
});

describe('a foe getting up', () => {
  it('is struck at now sooner and now later', () => {
    for (const level of LEVELS) {
      const first = new Map<number, number>();
      let blows = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const s = stage('tamsin', 1.8);
        const brain = createCpu(level, seed);
        enter(s.fighters[0], 'down');
        const out = input();
        for (let t = 1; t <= 130; t++) {
          cpuInput(brain, s, 1, out);
          step(s, input(), out);
          if (s.fighters[1].action !== 'attack') continue;
          first.set(t, (first.get(t) ?? 0) + 1);
          blows++;
          break;
        }
      }
      expect(blows, level).toBeGreaterThan(200);
      expect(Math.max(...first.values()) / blows, level).toBeLessThan(0.2);
    }
  });
});

describe('its own combos', () => {
  /** The share of a combo it has begun that it plays to the end, on someone who stands still with the wall near behind them. */
  function finished(level: Difficulty, id: FighterId, name: string): number {
    const recipe = FIGHTERS[id].combos.find((c) => c.name === name)!;
    let whole = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = stage(id, 1);
      const [foe, me] = s.fighters;
      foe.z = ARENA_RADIUS - FIGHTER_RADIUS - (seed % 11) * 0.25;
      me.z = foe.z - 1 - (recipe.steps[0] === 'special' ? (seed % 7) * 0.5 : (seed % 3) * 0.3);
      const brain = createCpu(level, seed * 3);
      const out = input();
      startString(brain, s, 1, recipe, out);
      step(s, input(), out);
      for (let t = 0; t < 500 && brain.striking; t++) {
        foe.hp = foe.maxHp;
        me.meter = 0;
        cpuInput(brain, s, 1, out);
        step(s, input(), out);
      }
      if (brain.run.step === recipe.steps.length) whole++;
    }
    return whole / 300;
  }

  it('finishes most hammer and wall combos on hard and about half of its hammers on normal', () => {
    for (const [id, name] of [
      ['tamsin', 'Falling Weight'], ['tamsin', 'Against the Clock'], ['juno', 'Pile Driver'], ['juno', 'Express'],
    ] as const) expect(finished('hard', id, name), name).toBeGreaterThanOrEqual(0.7);
    for (const [id, name] of [['tamsin', 'Falling Weight'], ['juno', 'Pile Driver']] as const) {
      const share = finished('normal', id, name);
      expect(share, name).toBeGreaterThan(0.35);
      expect(share, name).toBeLessThan(0.7);
    }
  });
});
