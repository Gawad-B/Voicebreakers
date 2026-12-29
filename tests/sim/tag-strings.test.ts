/** The search of infinites.test.ts over a change of fighters: seeded attackers with a partner against a victim who holds guard. */
import { describe, expect, it } from 'vitest';
import type { FighterId, InputFrame } from '../../src/core/types';
import { nextRandom } from '../../src/core/math';
import { frames, isFree, moveDef } from '../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS } from '../../src/sim/constants';
import { stepMatch } from '../../src/sim/match';
import { EVERYONE, fight, input } from './helpers';

/** The same limits as without partners. */
const MOST_HITS = 15;
const LONGEST = 470;
/** A pair may do this much more than the better of its two does alone: each brings their own best blows to it. */
const MORE = 1.1;
/** For each pair in each place. */
const ATTACKERS = 40;
const TICKS = 900;

type Choice = 'blow' | 'heavy' | 'jump' | 'dash' | 'special' | 'tag' | 'none';
const CHOICES: readonly Choice[] = ['blow', 'blow', 'blow', 'blow', 'heavy', 'heavy', 'heavy', 'jump', 'dash', 'dash', 'special', 'none', 'tag', 'tag', 'tag'];

interface Worst {
  hits: number;
  held: number;
  damage: number;
  /** Ticks on which a string stood longer than it did at its last change. */
  carried: number;
}

/**
 * One attacker of the kind infinites.test.ts makes, who may also choose to change. Without a partner the choice to change is a
 * light blow.
 */
function trial(a: FighterId, b: FighterId | null, wall: boolean, seed: number, worst: Worst): void {
  const foeId = a === 'juno' || b === 'juno' ? EVERYONE.find((x) => x !== a && x !== b)! : 'juno';
  const s = fight({ fighters: [a, foeId], partners: b === null ? undefined : [b, EVERYONE.findLast((x) => x !== a && x !== b && x !== foeId)!] });
  if (wall) for (const f of s.fighters) f.z += ARENA_RADIUS - FIGHTER_RADIUS - 0.75;
  const [me, foe] = s.fighters;
  const holder = { rng: seed };
  const fixed = seed % 3 !== 0;
  const slow = nextRandom(holder) < 0.25;
  foe.guardStamina = 1 + nextRandom(holder) * 99;
  const lead = nextRandom(holder) < 0.5 ? Infinity : Math.floor(nextRandom(holder) * 24);
  const plan = new Map<string, { choice: Choice; wait: number }>();
  const inputs: [InputFrame, InputFrame] = [input(), input({ guard: seed % 2 === 0 })];
  const out = inputs[0];
  let now = { choice: 'none' as Choice, wait: 0 };
  let waited = 0;
  let at = '';
  let last = -1;
  let down = false;
  let run = 0;
  let damage = 0;
  let changedAt = 0;
  for (let k = 0; k < TICKS; k++) {
    foe.hp = foe.maxHp;
    me.heat = 0;
    s.timer = 5000;
    foe.slips = 0;
    const where = me.id + (me.action === 'attack' ? me.move! : me.action === 'dash' ? 'dashing'
      : me.action === 'jump' || me.action === 'fall' ? 'jumping' : 'free');
    const free = where.endsWith('free');
    if (where !== at || me.actionTick < last) {
      now = (fixed && plan.get(where)) || {
        choice: CHOICES[Math.floor(nextRandom(holder) * CHOICES.length)]!,
        wait: slow && nextRandom(holder) < 0.5 ? Math.floor(nextRandom(holder) * (free ? 20 : 8)) : 0,
      };
      plan.set(where, now);
      at = where;
      waited = 0;
    }
    last = free ? -1 : me.actionTick;
    const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
    out.moveX = (foe.x - me.x) / d;
    out.moveZ = (foe.z - me.z) / d;
    const choice = (free || where.endsWith('jumping')) && (now.choice === 'none' || now.choice === 'tag') ? 'blow'
      : b === null && now.choice === 'tag' ? 'blow' : now.choice;
    const open = choice === 'tag' || me.action !== 'attack' || me.actionTick + 1 >= frames(me, moveDef(me, me.move!).cancelFrom);
    if (open && s.hitStop === 0) waited++;
    const early = foe.action === 'stagger' && foe.stun - foe.actionTick > lead;
    down = !down && s.hitStop === 0 && !early && (now.wait === 0 || waited > now.wait);
    out.attack = down && choice === 'blow';
    out.heavy = down && choice === 'heavy';
    out.jump = down && choice === 'jump';
    out.dash = down && choice === 'dash';
    out.special = down && choice === 'special';
    out.tag = down && choice === 'tag';
    const before = me.comboHits;
    const events = stepMatch(s, inputs, null);
    if (events.some((e) => e.type === 'tag')) changedAt = before;
    if (me.comboHits === 0) damage = changedAt = 0;
    damage += foe.maxHp - foe.hp;
    if (changedAt > 0 && me.comboHits > changedAt) worst.carried++;
    worst.hits = Math.max(worst.hits, me.comboHits);
    worst.damage = Math.max(worst.damage, damage);
    run = isFree(foe) ? 0 : run + 1;
    worst.held = Math.max(worst.held, run);
    if (run > 0) inputs[1].guard = true;
  }
}

/** The worst that comes of a string `a` begins, with this partner or without one. */
function search(a: FighterId, b: FighterId, team: boolean, worst: Worst): Worst {
  for (const wall of [false, true]) {
    for (let seed = 1; seed <= ATTACKERS; seed++) trial(a, team ? b : null, wall, seed + EVERYONE.indexOf(b) * ATTACKERS, worst);
  }
  expect(worst.hits).toBeLessThanOrEqual(MOST_HITS);
  expect(worst.held).toBeLessThanOrEqual(LONGEST);
  return worst;
}

const nothing = (): Worst => ({ hits: 0, held: 0, damage: 0, carried: 0 });

describe('a string over a change of fighters', () => {
  const alone = new Map<FighterId, Worst>();
  const teams: { a: FighterId; b: FighterId; worst: Worst }[] = [];
  for (const a of EVERYONE) {
    it(`is no longer than one fighter may make it, started by ${a} with every partner`, () => {
      const one = nothing();
      for (const b of EVERYONE) {
        if (a === b) continue;
        teams.push({ a, b, worst: search(a, b, true, nothing()) });
        search(a, b, false, one);
      }
      alone.set(a, one);
    }, 120000);
  }

  it('does about as much harm as the better of the two alone, for every pair', () => {
    expect(teams.length).toBe(EVERYONE.length * (EVERYONE.length - 1));
    for (const { a, b, worst } of teams) {
      const most = Math.max(alone.get(a)!.damage, alone.get(b)!.damage);
      expect([a, b, worst.damage <= most * MORE]).toEqual([a, b, true]);
    }
    expect(teams.filter(({ worst }) => worst.carried > 0).length).toBeGreaterThan(teams.length / 2);
  });
});
