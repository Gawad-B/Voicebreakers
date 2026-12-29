/** Single decisions of the computer, rolled over many seeds from a staged moment. The computer is fighter 1. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, InputFrame } from '../../src/core/types';
import { enter, startAttack } from '../../src/sim/actions';
import { cpuInput, cpuPower, createCpu, type CpuBrain } from '../../src/sim/cpu';
import { profileOf } from '../../src/sim/cpu-profile';
import type { SimFighter, SimMatch } from '../../src/sim/state';
import { fight, input } from './helpers';

const LEVELS = ['easy', 'normal', 'hard'] as const;
const SEEDS = 1000;

function stage(cpu: FighterId, gap: number, pose: (foe: SimFighter) => void = () => {}): SimMatch {
  const s = fight({ fighters: [cpu === 'tamsin' ? 'juno' : 'tamsin', cpu], controllers: ['human', 'cpu'] }, gap);
  pose(s.fighters[0]);
  return s;
}

const swinging = (tick: number) => (foe: SimFighter): void => {
  startAttack(foe, 'light1');
  foe.actionTick = tick;
};

describe('levels and fighters', () => {
  it('raises the power with the level', () => {
    expect(LEVELS.map((level) => cpuPower(level))).toEqual([0.8, 1.15, 1.2]);
  });

  it('gives each fighter its own settings on top of the level', () => {
    expect(profileOf('normal', 'tamsin')).toMatchObject({ comboShare: 0.45, slip: 0.2 });
    expect(profileOf('normal', 'juno')).toMatchObject({ comboShare: 0.75, slip: 0.17 });
    expect(profileOf('hard', 'tamsin')).toMatchObject({ turtle: 0.85 });
    expect(profileOf('hard', 'juno')).toMatchObject({ turtle: 0.6 });
    expect(profileOf('easy', 'tamsin')).toEqual(profileOf('easy', 'juno'));
  });

  it('plays by the settings of its own fighter', () => {
    for (const [id, turtle] of [['tamsin', 0.85], ['juno', 0.6]] as const) {
      const s = stage(id, 2);
      enter(s.fighters[1], 'hit', 20);
      let guards = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const brain = createCpu('hard', seed);
        brain.pressure = 1;
        cpuInput(brain, s, 1, input());
        if (brain.escape === 'guard') guards++;
      }
      expect(guards / SEEDS).toBeCloseTo(turtle, 1);
    }
  });
});

describe('starting a string', () => {
  /** What it does on a tick when it is free and rested, as shares of all seeds. `look` sees each choice. */
  function answers(level: Difficulty, s: SimMatch, look: (out: InputFrame, brain: CpuBrain) => void = () => {}) {
    let swings = 0;
    let dashes = 0;
    let guards = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const brain = createCpu(level, seed);
      const out = input();
      brain.rest = 0;
      cpuInput(brain, s, 1, out);
      if (brain.striking) swings++;
      else if (out.dash) dashes++;
      else if (brain.guardTicks > 0) guards++;
      look(out, brain);
    }
    return { swing: swings / SEEDS, dash: dashes / SEEDS, guard: guards / SEEDS };
  }

  function ticksGuarded(brain: CpuBrain, s: SimMatch): number {
    const out = input();
    let ticks = -1;
    do {
      cpuInput(brain, s, 1, out);
      ticks++;
    } while (out.guard && ticks < 100);
    return ticks;
  }

  it('starts from 3.4 m as Tamsin and 3 m as Juno', () => {
    for (const [id, from] of [['tamsin', 3.4], ['juno', 3]] as const) {
      expect(answers('normal', stage(id, from - 0.01)).swing).toBe(1);
      expect(answers('normal', stage(id, from + 0.01)).swing).toBe(0);
    }
  });

  it('seldom swings first at a foe whose quicker jab already reaches', () => {
    for (const [level, trade] of [['easy', 1], ['normal', 0.1], ['hard', 0.1]] as const) {
      for (const pose of [undefined, swinging(3)]) {
        const { swing, dash, guard } = answers(level, stage('tamsin', 2.7, pose));
        expect(swing).toBeCloseTo(trade, 1);
        expect(dash).toBeCloseTo((1 - trade) / 2, 1);
        expect(guard).toBeCloseTo((1 - trade) / 2, 1);
      }
    }
  });

  it('dashes away from the foe with some drift, or guards for 15 to 35 ticks', () => {
    const s = stage('tamsin', 2);
    const lengths: number[] = [];
    answers('hard', s, (out, brain) => {
      if (out.dash) {
        // The foe is straight down -Z.
        expect(out.moveZ).toBeCloseTo(1 / Math.hypot(1, 0.4));
        expect(Math.abs(out.moveX)).toBeCloseTo(0.4 / Math.hypot(1, 0.4));
      } else if (!brain.striking) {
        lengths.push(ticksGuarded(brain, s));
      }
    });
    expect([Math.min(...lengths), Math.max(...lengths)]).toEqual([15, 35]);
  });

  it('always guards instead while its dash is not ready', () => {
    const s = stage('tamsin', 2);
    s.fighters[1].dashCooldown = 5;
    const { swing, dash, guard } = answers('hard', s);
    expect(swing).toBeCloseTo(0.1, 1);
    expect(dash).toBe(0);
    expect(guard).toBeCloseTo(0.9, 1);
  });

  it('swings at a foe who is open, out of their own reach or slower', () => {
    const chances: Record<string, SimMatch> = {
      hit: stage('tamsin', 2, (foe) => enter(foe, 'hit', 20)),
      staggered: stage('tamsin', 2, (foe) => enter(foe, 'stagger', 45)),
      landing: stage('tamsin', 2, (foe) => enter(foe, 'land')),
      recovering: stage('tamsin', 2, swinging(9)),
      'out of reach': stage('tamsin', 2.81),
      slower: stage('juno', 2),
    };
    for (const [name, s] of Object.entries(chances)) expect(answers('hard', s).swing, name).toBe(1);
  });
});

describe('getting up', () => {
  /** Of two knockdowns in a row that it planned to strike out of, the share it got up from guarding. */
  function changed(level: Difficulty, s: SimMatch): [number, number] {
    const me = s.fighters[1];
    const plans = [0, 0];
    const guards = [0, 0];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const brain = createCpu(level, seed);
      const out = input();
      for (let round = 0; round < 2; round++) {
        enter(me, 'down');
        for (let t = 0; t < 24; t++) cpuInput(brain, s, 1, out);
        const strikes = brain.escape === 'strike';
        enter(me, 'getup');
        for (let t = 0; t < 22; t++) cpuInput(brain, s, 1, out);
        if (strikes) plans[round]!++;
        if (strikes && out.guard) guards[round]!++;
        enter(me, 'idle');
        cpuInput(brain, s, 1, out);
      }
    }
    return [guards[0]! / plans[0]!, guards[1]! / plans[1]!];
  }

  it('may turn a planned strike into a guard, once per knockdown, when the foe is swinging', () => {
    for (const [level, rise] of [['easy', 0], ['normal', 0.7], ['hard', 0.7]] as const) {
      for (const share of changed(level, stage('tamsin', 2, swinging(3)))) expect(share).toBeCloseTo(rise, 1);
    }
  });

  it('keeps the plan when nobody swings within 3.6 m', () => {
    expect(changed('hard', stage('tamsin', 2))).toEqual([0, 0]);
    expect(changed('hard', stage('tamsin', 3.61, swinging(3)))).toEqual([0, 0]);
  });
});
