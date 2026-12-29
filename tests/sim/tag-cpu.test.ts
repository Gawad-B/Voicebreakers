/** The computer with a partner. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterAction, FighterId, PlayerIndex } from '../../src/core/types';
import { startAttack } from '../../src/sim/actions';
import { METER_MAX, TAG_TICKS } from '../../src/sim/constants';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { profileOf } from '../../src/sim/cpu-profile';
import { FIGHTERS } from '../../src/sim/fighters';
import { stepMatch } from '../../src/sim/match';
import { canTag, teamShare } from '../../src/sim/tag';
import { EVERYONE, fight, input, of, step } from './helpers';

/** Ticks between two changes of one computer at least, and after the fight has begun or resumed. */
const APART = 360;
const SETTLED = 60;

interface Change {
  who: PlayerIndex; tick: number; phaseTick: number; before: FighterAction; foe: FighterAction; meter: number; dist: number;
  behind: boolean; carried: boolean;
}

/** A match of two computers with teams, and every change of fighters in it. */
function watch(level: Difficulty, seed: number, most = 40000): { changes: Change[]; finished: boolean } {
  const four = [0, 1, 2, 3].map((k) => EVERYONE[(seed + k * 2) % EVERYONE.length]!) as [FighterId, FighterId, FighterId, FighterId];
  const s = fight({ fighters: [four[0], four[1]], partners: [four[2], four[3]], controllers: ['cpu', 'cpu'], healthBars: 2, seed }, 7);
  const brains = [createCpu(level, seed), createCpu(level, seed + 99)] as const;
  const inputs = [input(), input()] as [ReturnType<typeof input>, ReturnType<typeof input>];
  const changes: Change[] = [];
  const open: (Change | null)[] = [null, null];
  for (let k = 0; k < most && s.phase !== 'matchEnd'; k++) {
    cpuInput(brains[0], s, 0, inputs[0]);
    cpuInput(brains[1], s, 1, inputs[1]);
    const before = s.fighters.map((f) => f.action);
    const meter = s.fighters.map((f) => f.meter);
    const dist = Math.hypot(s.fighters[0].x - s.fighters[1].x, s.fighters[0].z - s.fighters[1].z);
    const behind = [teamShare(s, 0) < teamShare(s, 1), teamShare(s, 1) < teamShare(s, 0)];
    const phaseTick = s.phaseTick;
    for (const e of stepMatch(s, inputs, null)) {
      if (e.type === 'tag') {
        const who = e.who;
        const change: Change = {
          who, tick: s.tick, phaseTick, before: before[who]!, foe: before[who === 0 ? 1 : 0]!, meter: meter[who]!, dist, behind: behind[who]!,
          carried: false,
        };
        changes.push(change);
        open[who] = change.before === 'attack' ? change : null;
      }
      // A blow of the one who came, before the foe was free again: the string went on.
      if (e.type === 'hit' && open[e.by] && s.tick - open[e.by]!.tick < 90 && s.fighters[e.by].comboHits > 1) open[e.by]!.carried = true;
    }
  }
  return { changes, finished: s.phase === 'matchEnd' };
}

const LEVELS = ['easy', 'normal', 'hard'] as const;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const games = Object.fromEntries(LEVELS.map((d) => [d, SEEDS.map((seed) => watch(d, seed))])) as Record<Difficulty, ReturnType<typeof watch>[]>;
const all = (d: Difficulty): Change[] => games[d].flatMap((g) => g.changes);

describe('the computer changes places', () => {
  for (const level of LEVELS) {
    it(`on ${level}: now and then, never silly`, () => {
      expect(all(level).length).toBeGreaterThan(2);
      for (const g of games[level]) {
        expect(g.finished).toBe(true);
        for (const who of [0, 1] as const) {
          const ticks = g.changes.filter((c) => c.who === who).map((c) => c.tick);
          ticks.slice(1).forEach((t, k) => expect(t - ticks[k]!).toBeGreaterThanOrEqual(APART));
        }
      }
      for (const c of all(level)) {
        expect(c.phaseTick).toBeGreaterThanOrEqual(SETTLED);
        expect(c.meter).toBeLessThan(METER_MAX);
        // Standing free, never into a blow that is coming.
        if (c.before !== 'attack') expect(['attack', 'grab', 'dash', 'jump', 'fall']).not.toContain(c.foe);
      }
    });
  }

  it('on easy only standing free', () => {
    expect(all('easy').filter((c) => c.before === 'attack')).toEqual([]);
  });

  it('on normal and hard standing free only when behind and far off, and out of a blow now and then', () => {
    for (const level of ['normal', 'hard'] as const) {
      const free = all(level).filter((c) => c.before !== 'attack');
      for (const c of free) {
        expect(c.behind).toBe(true);
        expect(c.dist).toBeGreaterThan(4.9);
      }
      expect(free.length).toBeGreaterThan(0);
      expect(all(level).length - free.length).toBeGreaterThan(0);
    }
  });

  it('on hard carries the string on with the one who comes', () => {
    expect(all('hard').filter((c) => c.carried).length).toBeGreaterThan(0);
  });
});

describe('what the computer keeps over a change', () => {
  it('plays only the combos of whoever it is now, and forgets the old plan', () => {
    for (const [a, b] of [['tamsin', 'ibo'], ['marlo', 'quill'], ['tavi', 'nell'], ['odalys', 'sable']] as const) {
      const s = fight({ fighters: [a, 'juno'], partners: [b, 'tamsin'], controllers: ['cpu', 'human'] }, 3);
      const brain = createCpu('hard', 5);
      const out = input();
      const put = (): void => {
        cpuInput(brain, s, 0, out);
        out.tag = false;
        stepMatch(s, [out, input()], null);
      };
      for (let k = 0; k < 100; k++) put();
      brain.striking = true;
      brain.run.recipe = FIGHTERS[a].combos[1]!;
      brain.run.step = 2;
      brain.planA = brain.planB = 50;
      s.fighters[0].tagWait = 0;
      s.fighters[0].action = 'idle';
      s.fighters[0].move = null;
      s.fighters[0].y = s.fighters[0].rooted = s.hitStop = 0;
      step(s, input({ tag: true }));
      expect(s.fighters[0].id).toBe(b);
      put();
      if (brain.striking) expect(brain.run.recipe).not.toBe(FIGHTERS[a].combos[1]);
      expect(brain.selfId).toBe(b);
      expect(brain.last).not.toBe(FIGHTERS[a].combos[1]);
      for (let k = 0; k < 600; k++) put();
    }
  });

  for (const level of LEVELS) {
    it(`notices that the foe has changed as late as anything else, ${level}`, () => {
      const s = fight({ partners: ['ibo', 'nell'], controllers: ['cpu', 'human'] }, 9);
      const brain = createCpu(level, 3);
      const out = input();
      cpuInput(brain, s, 0, out);
      expect(brain.foeId).toBe('juno');
      brain.hopping = 0.8;
      brain.pressure = 0.5;
      step(s, input(), input({ tag: true }));
      const { react } = profileOf(level, 'tamsin');
      for (let k = 0; k < react; k++) {
        cpuInput(brain, s, 0, out);
        expect(brain.foeId).toBe('juno');
      }
      cpuInput(brain, s, 0, out);
      expect([brain.foeId, brain.hopping]).toEqual(['nell', 0]);
    });
  }

  for (const level of ['normal', 'hard'] as const) {
    it(`makes up its mind only once about whoever drops in close by, ${level}`, () => {
      let made = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const s = fight({ partners: ['ibo', 'nell'], controllers: ['cpu', 'human'] }, 2);
        const brain = createCpu(level, seed);
        const out = input();
        cpuInput(brain, s, 0, out);
        step(s, input(), input({ tag: true }));
        const { react } = profileOf(level, 'tamsin');
        let seen = 0;
        let mind: boolean | null = null;
        while (s.fighters[1].y > 0) {
          cpuInput(brain, s, 0, out);
          expect(brain.airTicks).toBeGreaterThanOrEqual(seen);
          seen = brain.airTicks;
          if (mind !== null) expect(brain.meets).toBe(mind);
          else if (seen === react) mind = brain.meets;
          step(s);
        }
        if (mind) made++;
      }
      expect(made).toBeGreaterThan(5);
    });

    it(`strikes a partner as they land about as often as anyone who jumped, and no more, ${level}`, () => {
      // The same moments twice. Of those who came down unhurt: the share hit within 14 ticks.
      const [drop, jump] = (['tag', 'jump'] as const).map((button) => {
        let landed = 0;
        let struck = 0;
        for (let seed = 1; seed <= 80; seed++) {
          const s = fight({ partners: ['ibo', 'nell'], controllers: ['cpu', 'human'], seed }, 1.5 + (seed % 5) * 0.2);
          const brain = createCpu(level, seed);
          const out = input();
          let since = -1;
          for (let k = 0; k < 90 && since < 14; k++) {
            cpuInput(brain, s, 0, out);
            const up = s.fighters[1].y > 0;
            const hit = of(step(s, out, input({ [button]: k < 8 })), 'hit').some((e) => e.on === 1);
            if (since >= 0) since++;
            else if (up && s.fighters[1].y === 0) since = 0;
            if (hit) {
              if (since >= 0) struck++;
              else landed--;
              break;
            }
          }
          landed++;
        }
        return struck / landed;
      });
      expect(drop!).toBeGreaterThan(0.2);
      expect(drop!).toBeLessThanOrEqual(jump!);
    });

    it(`strikes at nobody who lands with the safety after a lost round, ${level}`, () => {
      const { react } = profileOf(level, 'tamsin');
      for (let seed = 1; seed <= 40; seed++) {
        const s = fight({ partners: ['ibo', 'nell'], controllers: ['cpu', 'human'], seed }, 1.5 + (seed % 5) * 0.2);
        const brain = createCpu(level, seed);
        const out = input();
        s.fighters[1].riseSafe = 60;
        for (let k = 0; k < 45; k++) {
          cpuInput(brain, s, 0, out);
          const swings = of(step(s, out, input({ tag: k === 0 })), 'swing').filter((e) => e.who === 0);
          // Now and then it overlooks a safety, this one like any other.
          if (k > react * 2 && !brain.blind) expect([seed, k, swings]).toEqual([seed, k, []]);
        }
      }
    });

    it(`does not know who has come before it has seen them, ${level}`, () => {
      const { react } = profileOf(level, 'tamsin');
      let later = 0;
      for (let seed = 1; seed <= 40; seed++) {
        // The same moment twice, with a quick partner of the foe's and a slow one: not one button may differ too early.
        const [quick, slow] = (['tavi', 'ibo'] as const).map((partner) => {
          const s = fight({ fighters: ['tamsin', 'juno'], partners: ['nell', partner], controllers: ['cpu', 'human'], seed }, 1.8);
          const brain = createCpu(level, seed);
          const pressed: string[] = [];
          for (let k = 0; k < 90; k++) {
            const out = input();
            cpuInput(brain, s, 0, out);
            pressed.push(JSON.stringify(out));
            step(s, out, input({ tag: k === 20 }));
          }
          expect(s.fighters[1].id).toBe(partner);
          return pressed;
        });
        const first = quick!.findIndex((frame, k) => frame !== slow![k]);
        if (first < 0) continue;
        expect(first - 20).toBeGreaterThan(react);
        later++;
      }
      expect(later).toBeGreaterThan(0);
    });
  }
});

/**
 * Stands off and goes for the computer, dashing and mashing, when the moment comes: as it changes places, or, without a partner,
 * every so often. The share of those rushes that hit within a second.
 */
function rushed(team: boolean): { rushes: number; punished: number } {
  let rushes = 0;
  let punished = 0;
  for (const level of ['normal', 'hard'] as const) {
    for (let seed = 1; seed <= 12; seed++) {
      const s = fight({ partners: team ? ['ibo', 'nell'] : undefined, controllers: ['cpu', 'human'], seed }, 7);
      const brain = createCpu(level, seed);
      const out = input();
      const you = input();
      s.fighters[0].hp = s.fighters[0].maxHp * 0.7;
      let rush = 0;
      let since = 1000;
      for (let k = 0; k < 3000; k++) {
        const [cpu, me] = s.fighters;
        cpuInput(brain, s, 0, out);
        const dx = cpu.x - me.x;
        const dz = cpu.z - me.z;
        const d = Math.hypot(dx, dz) || 1;
        const toward = rush > 0 ? 1 : d < 6 ? -1 : d > 8 ? 1 : 0;
        you.moveX = (dx / d) * toward;
        you.moveZ = (dz / d) * toward;
        you.dash = rush > 0 && d > 2.5 && k % 2 === 0;
        you.attack = rush > 0 && d < 2.8 && k % 8 === 0;
        if (rush > 0) rush--;
        const events = step(s, out, you);
        cpu.hp = Math.max(cpu.hp, cpu.maxHp * 0.6);
        me.hp = me.maxHp;
        since++;
        const comes = team ? of(events, 'tag').some((e) => e.who === 0) : k % 400 === 200;
        if (comes) {
          rushes++;
          rush = 60;
          since = 0;
        }
        if (since <= 60 && of(events, 'hit').some((e) => e.on === 0)) {
          punished++;
          since = 1000;
        }
      }
    }
  }
  return { rushes, punished };
}

describe('nobody can bait it', () => {
  it('into a change that blows punish more than any other moment', () => {
    const changing = rushed(true);
    const otherwise = rushed(false);
    expect(changing.rushes).toBeGreaterThan(20);
    expect(changing.punished / changing.rushes).toBeLessThanOrEqual(otherwise.punished / otherwise.rushes);
  });

  it('asks only when the button would do something, and never without a partner', () => {
    const s = fight({ controllers: ['cpu', 'cpu'] }, 6);
    const brain = createCpu('hard', 1);
    const out = input();
    startAttack(s.fighters[0], 'light1');
    expect(canTag(s, 0)).toBe(false);
    for (let k = 0; k < 2000; k++) {
      cpuInput(brain, s, 0, out);
      expect(out.tag).toBe(false);
      step(s, out);
    }
    expect(TAG_TICKS).toBeLessThan(APART);
  });
});
