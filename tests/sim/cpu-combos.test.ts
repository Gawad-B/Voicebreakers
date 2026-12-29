/** How the computer picks, plays and breaks off combos. The computer is fighter 1. */
import { describe, expect, it } from 'vitest';
import type { ComboRecipe, Difficulty, FighterId, InputFrame } from '../../src/core/types';
import { enter, isReeling } from '../../src/sim/actions';
import { cpuInput, cpuPower, createCpu, type CpuBrain } from '../../src/sim/cpu';
import { canStart, pickCombo } from '../../src/sim/cpu-choose';
import { profileOf } from '../../src/sim/cpu-profile';
import { ARENA_RADIUS } from '../../src/sim/constants';
import { FIGHTERS } from '../../src/sim/fighters';
import type { SimFighter, SimMatch } from '../../src/sim/state';
import { fight, input, newMatch, step } from './helpers';

function stage(id: FighterId, gap: number): SimMatch {
  return fight({ fighters: [id === 'tamsin' ? 'juno' : 'tamsin', id], controllers: ['human', 'cpu'] }, gap);
}

const named = (id: FighterId, name: string): ComboRecipe => FIGHTERS[id].combos.find((c) => c.name === name)!;

function picks(s: SimMatch, level: Difficulty, opening?: 'special'): Set<string> {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 400; seed++) {
    const combo = pickCombo(createCpu(level, seed), s, 1, opening);
    if (combo) seen.add(combo.name);
  }
  return seen;
}

describe('choosing a combo', () => {
  it('takes a wall combo only with the wall close behind the foe, in the direction of the blows', () => {
    const s = stage('tamsin', 1.5);
    const wall = named('tamsin', 'Against the Clock');
    expect(canStart(s, 1, wall)).toBe(false);
    const [foe, me] = s.fighters;
    // The computer stands on the far side of the foe from the wall, so its blows drive the foe into it.
    foe.z = 2 - ARENA_RADIUS;
    me.z = foe.z + 1.5;
    expect(canStart(s, 1, wall)).toBe(true);
    me.z = foe.z - 1.5;
    expect(canStart(s, 1, wall)).toBe(false);
  });

  it('takes the hot combo only in Overheat with time left', () => {
    const s = stage('juno', 1.5);
    const hot = named('juno', 'Boil Over');
    expect(canStart(s, 1, hot)).toBe(false);
    s.fighters[1].overheat = 100;
    expect(canStart(s, 1, hot)).toBe(false);
    s.fighters[1].overheat = 400;
    expect(canStart(s, 1, hot)).toBe(true);
  });

  it('does not open with a special that is cooling down', () => {
    const s = stage('tamsin', 6);
    expect(picks(s, 'hard', 'special')).toEqual(new Set(['Return Stroke']));
    s.fighters[1].specialCooldown = 30;
    expect(picks(s, 'hard').size).toBe(0);
  });

  it('knows the shortest on easy, the first three on normal and all of them on hard', () => {
    const s = stage('tamsin', 2.5);
    expect(picks(s, 'easy')).toEqual(new Set(['Noon Strike']));
    expect(picks(s, 'normal')).toEqual(new Set(['Noon Strike', 'Morning Round', 'Falling Weight']));
    expect(picks(s, 'hard')).toEqual(new Set(['Morning Round', 'Falling Weight', 'Winding Up', 'Return Stroke', 'Noon Strike']));
  });

  it('never takes the same one twice running while there is another', () => {
    const s = stage('tamsin', 2.5);
    const brain = createCpu('normal', 7);
    let last: ComboRecipe | null = null;
    for (let k = 0; k < 200; k++) {
      const combo: ComboRecipe | null = pickCombo(brain, s, 1);
      expect(combo).not.toBe(last);
      last = combo;
    }
  });
});

describe('a guard that stays up', () => {
  it.each(['easy', 'normal', 'hard'] as const)('is not hit with a whole combo on %s', (level) => {
    for (const id of ['tamsin', 'juno'] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const s = stage(id, 2);
        const brain = createCpu(level, seed);
        const out = input();
        let blows = 0;
        for (let t = 0; t < 1500; t++) {
          const before = brain.striking;
          cpuInput(brain, s, 1, out);
          if (brain.striking && !before) blows = 0;
          if (brain.striking && brain.blocked) expect(out.jump || out.special || out.dash).toBe(false);
          // Only the foe's guard is under test, so it is never worn out or broken.
          s.fighters[0].guardStamina = 100;
          for (const e of step(s, input({ guard: true }), out)) {
            expect(e.type).not.toBe('chase');
            if (e.type === 'guarded' && brain.striking) expect(++blows).toBeLessThanOrEqual(3);
          }
        }
      }
    }
  });
});

describe('a foe who cannot be touched', () => {
  it('is never swung at on hard once it has seen that', () => {
    const s = stage('tamsin', 2);
    enter(s.fighters[0], 'slip');
    s.fighters[0].invulnerable = 18;
    let early = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const brain = createCpu('hard', seed);
      brain.rest = 0;
      brain.ultWait = 0;
      s.fighters[1].meter = 100;
      const out = input();
      for (let t = 0; t < 30; t++) {
        cpuInput(brain, s, 1, out);
        const swings = out.attack || out.heavy || out.special || out.ult;
        if (t < profileOf('hard', 'tamsin').react) early += Number(swings);
        else expect(swings, `seed ${seed}, tick ${t}`).toBe(false);
      }
    }
    expect(early).toBeGreaterThan(0);
  });

  it('is not known for one when nothing shows it', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) for (let seed = 1; seed <= 40; seed++) {
      const seen = [0, 30].map((safe) => {
        const s = stage('tamsin', 2);
        s.fighters[0].invulnerable = safe;
        const brain = createCpu(level, seed);
        const out = input();
        let log = '';
        for (let t = 0; t < 30; t++) {
          cpuInput(brain, s, 1, out);
          log += `${+out.attack}${+out.heavy}${+out.special}${+out.guard}${+out.dash}${out.moveX.toFixed(2)};`;
        }
        return log;
      });
      expect(seen[0]).toBe(seen[1]);
    }
  });
});

interface Seen {
  log: string;
  rounds: number;
  /** Slips by the computer in seat 1. */
  slips: number;
  /** Ticks on which slip was pressed without the right to it. */
  faults: number;
}

/** Plays a match of two computers. `meddle` changes what only the other side knows before seat 1 thinks. */
function match(level: Difficulty, seed: number, options: { meddle?: boolean; noSlips?: boolean } = {}): Seen {
  const s = newMatch({ controllers: ['cpu', 'cpu'], seed, power: [cpuPower('normal'), cpuPower(level)] });
  const brains: [CpuBrain, CpuBrain] = [createCpu('normal', seed), createCpu(level, seed + 100)];
  const frames: [InputFrame, InputFrame] = [input(), input()];
  const seen: Seen = { log: '', rounds: 0, slips: 0, faults: 0 };
  let pressing = false;
  let slipped = -1;
  while (s.phase !== 'matchEnd' && s.tick < 40_000) {
    const [foe, me] = s.fighters;
    if (options.noSlips) me.slips = 0;
    cpuInput(brains[0], s, 0, frames[0]);
    const kept: SimFighter = { ...foe };
    if (options.meddle) {
      foe.heldAttack = !foe.heldAttack;
      foe.heldHeavy = !foe.heldHeavy;
      foe.heldGuard = !foe.heldGuard;
      foe.heldSlip = !foe.heldSlip;
      foe.attackAt = foe.heavyAt = foe.jumpAt = foe.dashAt = foe.specialAt = foe.guardAt = s.clock;
      foe.slipAsked = !foe.slipAsked;
    }
    cpuInput(brains[1], s, 1, frames[1]);
    Object.assign(foe, kept);

    // A slip is a press made while a blow holds it: released the tick before, and with a slip to spend.
    if (frames[1].slip && (pressing || !isReeling(me) || me.slips < 1 || foe.comboHits === 0)) seen.faults++;
    pressing = frames[1].slip;
    seen.log += `${+frames[1].attack}${+frames[1].heavy}${+frames[1].guard}${+frames[1].slip}${+frames[1].jump}${+frames[1].dash}${+frames[1].special}${frames[1].moveX.toFixed(2)};`;

    for (const e of step(s, frames[0], frames[1])) {
      if (e.type === 'roundLost' || e.type === 'roundEnd') seen.rounds++;
      if (e.type === 'slip' && e.who === 1) {
        seen.slips++;
        slipped = s.tick;
      }
    }
    // Twenty ticks after a slip it is on its feet again, whatever happens next.
    if (slipped >= 0 && s.tick === slipped + 20) expect(s.fighters[1].action).not.toBe('slip');
  }
  return seen;
}

describe('slipping out', () => {
  it('presses slip only after a blow, only with a slip to spend, and less than once in three rounds on easy', () => {
    let rounds = 0;
    let slips = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const seen = match('easy', seed);
      expect(seen.faults).toBe(0);
      rounds += seen.rounds;
      slips += seen.slips;
    }
    expect(slips / rounds).toBeLessThan(0.34);
  });

  it('slips more than once a round on hard', () => {
    let rounds = 0;
    let slips = 0;
    // From none to six in one match, so a few matches say little.
    for (let seed = 1; seed <= 40; seed++) {
      const seen = match('hard', seed);
      expect(seen.faults).toBe(0);
      rounds += seen.rounds;
      slips += seen.slips;
    }
    expect(slips / rounds).toBeGreaterThan(1);
  });

  it('never tries with none left', () => {
    const seen = match('hard', 2, { noSlips: true });
    expect([seen.slips, seen.faults]).toEqual([0, 0]);
  });
});

describe('what it goes by', () => {
  it.each(['easy', 'normal', 'hard'] as const)('plays the same match twice on %s, whatever the other side has pressed', (level) => {
    const plain = match(level, 9);
    expect(match(level, 9).log).toBe(plain.log);
    expect(match(level, 9, { meddle: true }).log).toBe(plain.log);
  });
});
