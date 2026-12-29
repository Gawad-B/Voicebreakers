import { describe, expect, it } from 'vitest';
import type { Difficulty, InputFrame, MatchState } from '../../src/core/types';
import { createCpu, cpuInput, cpuPower, type CpuBrain } from '../../src/sim/cpu';
import { copyMatch, stepMatch } from '../../src/sim/match';
import { input, newMatch, type Options } from './helpers';

const LIMIT = 100_000;

function assertFinite(s: MatchState): void {
  for (const f of s.fighters) {
    const values = [f.x, f.y, f.z, f.vx, f.vy, f.vz, f.facing, f.hp, f.meter, f.heat, f.guardStamina];
    if (!values.every(Number.isFinite)) throw new Error(`bad number at tick ${s.tick}: ${values.join()}`);
  }
}

/** `leads` collects how far ahead player 0 ends each round, as a share of a full health bar. */
function play(
  seed: number, levels: readonly [Difficulty, Difficulty], ticks = LIMIT, options: Options = {}, leads: number[] = [],
): MatchState {
  const s = newMatch({ controllers: ['cpu', 'cpu'], seed, ...options });
  const brains: [CpuBrain, CpuBrain] = [createCpu(levels[0], seed), createCpu(levels[1], seed + 100)];
  const frames: [InputFrame, InputFrame] = [input(), input()];
  while (s.phase !== 'matchEnd' && s.tick < ticks) {
    cpuInput(brains[0], s, 0, frames[0]);
    cpuInput(brains[1], s, 1, frames[1]);
    const ended = stepMatch(s, frames, null).some((e) => e.type === 'roundEnd');
    if (ended) leads.push(s.fighters[0].hp / s.fighters[0].maxHp - s.fighters[1].hp / s.fighters[1].maxHp);
    assertFinite(s);
  }
  return s;
}

/** A player who only walks at the opponent and mashes attack. Returns true if they win. */
function mashBeatsEasy(seed: number): boolean {
  const s = newMatch({ controllers: ['human', 'cpu'], seed });
  const brain = createCpu('easy', seed);
  const frames: [InputFrame, InputFrame] = [input(), input()];
  while (s.phase !== 'matchEnd' && s.tick < LIMIT) {
    const [me, foe] = s.fighters;
    const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
    frames[0].moveX = (foe.x - me.x) / d;
    frames[0].moveZ = (foe.z - me.z) / d;
    frames[0].attack = s.tick % 8 < 4;
    cpuInput(brain, s, 1, frames[1]);
    stepMatch(s, frames, null);
  }
  return s.winner === 0;
}

describe('cpu', () => {
  it('finishes a match against itself for 12 seeds', () => {
    for (let seed = 1; seed <= 12; seed++) expect(play(seed, ['normal', 'hard']).phase).toBe('matchEnd');
  });

  it('loses to a walking masher on easy, usually', () => {
    let wins = 0;
    for (let seed = 1; seed <= 8; seed++) if (mashBeatsEasy(seed)) wins++;
    expect(wins).toBeGreaterThanOrEqual(6);
  });

  // As measured: normal wins all 40 and ends a round 0.69 of a health bar ahead, hard wins 181 of 200 and ends 0.30 ahead.
  it.each([
    ['normal', 'easy', 40, 36, 0.3], ['hard', 'normal', 200, 120, 0.14],
  ] as const)('wins more often on %s than on %s, and by more', (better, worse, matches, least, ahead) => {
    let wins = 0;
    const margins: number[] = [];
    for (let k = 0; k < matches; k++) {
      const levels = k % 2 === 0 ? ([better, worse] as const) : ([worse, better] as const);
      // Both levels play both fighters, from both sides.
      const leads: number[] = [];
      const s = play(k + 1, levels, LIMIT, {
        fighters: k % 4 < 2 ? ['tamsin', 'juno'] : ['juno', 'tamsin'], power: [cpuPower(levels[0]), cpuPower(levels[1])],
      }, leads);
      if (s.winner === k % 2) wins++;
      margins.push(...leads.map((lead) => (k % 2 === 0 ? lead : -lead)));
    }
    expect(wins).toBeGreaterThanOrEqual(least);
    expect(margins.reduce((sum, m) => sum + m, 0) / margins.length).toBeGreaterThanOrEqual(ahead);
  });

  it('gives the same match for the same seed', () => {
    expect(play(5, ['hard', 'hard'], 4000)).toEqual(play(5, ['hard', 'hard'], 4000));
  });

  it('copies a match into another without sharing anything that changes', () => {
    const from = play(3, ['hard', 'hard'], 1500);
    const to = newMatch();
    copyMatch(from, to);
    expect({ ...to, events: null, pool: null }).toEqual({ ...from, events: null, pool: null });
    const fighter = to.fighters[0];
    copyMatch(from, to);
    expect(to.fighters[0]).toBe(fighter);
    expect(fighter).not.toBe(from.fighters[0]);
  });
});
