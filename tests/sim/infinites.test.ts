/** Looks for strings the victim can never leave: seeded attackers with every cancel, against a victim who holds guard. */
import { describe, expect, it } from 'vitest';
import type { FighterId, InputFrame } from '../../src/core/types';
import { nextRandom } from '../../src/core/math';
import { enter, frames, isFree, moveDef, startAttack } from '../../src/sim/actions';
import { ARENA_RADIUS, ESCAPE_HELD_TICKS, ESCAPE_HITS, FIGHTER_RADIUS, OVERHEAT_TICKS } from '../../src/sim/constants';
import { stepMatch } from '../../src/sim/match';
import type { SimMatch } from '../../src/sim/state';
import { EVERYONE, fight, input } from './helpers';

const ATTACKERS = 1400;
/** The rules themselves, so a change of any constant behind them shows here. */
const MOST_HITS = 15;
/** The longest a victim may go without a free tick. The longest any search has found is 463. */
const LONGEST = 470;
/** Long enough for a longer hold to show. */
const TICKS = 900;

interface Setup { attacker: FighterId; wall: boolean; hot: boolean }

const SETUPS: Setup[] = [];
for (const wall of [false, true]) {
  for (const attacker of EVERYONE) SETUPS.push({ attacker, wall, hot: false });
  SETUPS.push({ attacker: 'juno', wall, hot: true });
}
const nameOf = ({ attacker, wall, hot }: Setup): string => `${attacker}${hot ? ' in Overheat' : ''} ${wall ? 'at the wall' : 'in the open'}`;

function stage({ attacker, wall }: Setup): SimMatch {
  const s = fight({ fighters: [attacker, attacker === 'juno' ? 'tamsin' : 'juno'] });
  if (wall) for (const f of s.fighters) f.z += ARENA_RADIUS - FIGHTER_RADIUS - 0.75;
  return s;
}

/** Keeps a trial going: nobody runs out of health or time, and Overheat stays as it was set. */
function keep(s: SimMatch, hot: boolean): void {
  const [me, foe] = s.fighters;
  foe.hp = foe.maxHp;
  s.timer = 5000;
  if (hot) me.overheat = OVERHEAT_TICKS;
  else me.heat = 0;
}

/** The longest combo, and the longest time the victim had no free tick. `play` fills the attacker's buttons. */
function measure(s: SimMatch, hot: boolean, ticks: number, guardFirst: boolean, play: (out: InputFrame) => void): { hits: number; held: number } {
  const inputs: [InputFrame, InputFrame] = [input(), input({ guard: guardFirst })];
  const [me, foe] = s.fighters;
  let hits = 0;
  let held = 0;
  let run = 0;
  for (let k = 0; k < ticks; k++) {
    keep(s, hot);
    // No slips: the rules have to hold for a victim who has none left.
    foe.slips = 0;
    play(inputs[0]);
    stepMatch(s, inputs, null);
    hits = Math.max(hits, me.comboHits);
    run = isFree(foe) ? 0 : run + 1;
    held = Math.max(held, run);
    if (run > 0) inputs[1].guard = true;
  }
  return { hits, held };
}

type Choice = 'blow' | 'heavy' | 'jump' | 'dash' | 'special' | 'none';
const CHOICES: readonly Choice[] = ['blow', 'blow', 'blow', 'blow', 'heavy', 'heavy', 'heavy', 'jump', 'dash', 'dash', 'special', 'none'];

/**
 * Chooses once for every move, dash, flight and pause what comes next: a light or a heavy blow, going up, a dash-cancel, a
 * special-cancel, or nothing, which lets it run out. A pause ends in a restart or in one of the others. Two in three keep their
 * choices, so what works comes round again as in an infinite; the rest choose afresh each time.
 */
function attackerOf(s: SimMatch, seed: number): (out: InputFrame) => void {
  const [me, foe] = s.fighters;
  const holder = { rng: seed };
  const fixed = seed % 3 !== 0;
  // Most are as quick as they can be, or they would hardly ever find a loop. The rest take their time: a slow string holds longer.
  const slow = nextRandom(holder) < 0.25;
  // The guard begins anywhere between whole and spent, so it can break on any blow. Half the attackers then hold back until so
  // many ticks before the break is over: a blow lands just before the end, on the very tick, or just after.
  foe.guardStamina = 1 + nextRandom(holder) * 99;
  const lead = nextRandom(holder) < 0.5 ? Infinity : Math.floor(nextRandom(holder) * 24);
  const plan = new Map<string, { choice: Choice; wait: number }>();
  let now = { choice: 'none' as Choice, wait: 0 };
  let waited = 0;
  let at = '';
  let last = -1;
  let down = false;
  return (out) => {
    const where = me.action === 'attack' ? me.move! : me.action === 'dash' ? 'dashing'
      : me.action === 'jump' || me.action === 'fall' ? 'jumping' : 'free';
    if (where !== at || me.actionTick < last) {
      now = (fixed && plan.get(where)) || {
        choice: CHOICES[Math.floor(nextRandom(holder) * CHOICES.length)]!,
        wait: slow && nextRandom(holder) < 0.5 ? Math.floor(nextRandom(holder) * (where === 'free' ? 20 : 8)) : 0,
      };
      plan.set(where, now);
      at = where;
      waited = 0;
    }
    last = where === 'free' ? -1 : me.actionTick;
    const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
    out.moveX = (foe.x - me.x) / d;
    out.moveZ = (foe.z - me.z) / d;
    // Pressed on every second tick, so the press is fresh on the first tick it can count.
    const open = me.action !== 'attack' || me.actionTick + 1 >= frames(me, moveDef(me, me.move!).cancelFrom);
    if (open && s.hitStop === 0) waited++;
    const early = foe.action === 'stagger' && foe.stun - foe.actionTick > lead;
    down = !down && s.hitStop === 0 && !early && (now.wait === 0 || waited > now.wait);
    const choice = (where === 'free' || where === 'jumping') && now.choice === 'none' ? 'blow' : now.choice;
    out.attack = down && choice === 'blow';
    out.heavy = down && choice === 'heavy';
    out.jump = down && choice === 'jump';
    out.dash = down && choice === 'dash';
    out.special = down && choice === 'special';
  };
}

describe('no infinites', () => {
  for (const setup of SETUPS) {
    it(`finds none for ${nameOf(setup)} among ${ATTACKERS} attackers`, () => {
      const worst = { hits: 0, held: 0 };
      for (let seed = 1; seed <= ATTACKERS; seed++) {
        const s = stage(setup);
        const { hits, held } = measure(s, setup.hot, TICKS, seed % 2 === 0, attackerOf(s, seed));
        worst.hits = Math.max(worst.hits, hits);
        worst.held = Math.max(worst.held, held);
      }
      expect(worst.hits).toBeLessThanOrEqual(MOST_HITS);
      expect(worst.held).toBeLessThanOrEqual(LONGEST);
      // A whole ground and air string at least, or the attackers no longer know how to fight.
      expect(worst.hits).toBeGreaterThanOrEqual(8);
    });
  }

  /**
   * An order that once held for 492: a victim held for long already takes a hammer in the air near the wall, and a second launcher
   * throws them into the wall before the bounce. It begins at the hammer, from every height, distance and time held that can matter.
   */
  it('cannot hold longer with a second launcher between the hammer and its bounce', () => {
    let longest = 0;
    let launchers = 0;
    let leftOver = 0;
    for (let before = ESCAPE_HELD_TICKS - 60; before < ESCAPE_HELD_TICKS - 10; before += 2) {
      for (const height of [0.8, 1.2, 1.6, 2]) {
        for (const [room, low] of [[0.8, 0.6], [0.8, 1.2], [1.6, 0.6], [1.6, 1.2], [2.4, 0.6], [2.4, 1.2]] as const) {
          const s = stage({ attacker: 'juno', wall: false, hot: false });
          const [me, foe] = s.fighters;
          foe.z = ARENA_RADIUS - room;
          me.z = foe.z - 1.2;
          enter(foe, 'launched');
          foe.y = height;
          foe.vy = 2;
          foe.hitsTaken = 7;
          foe.heldTicks = before;
          startAttack(me, 'hammer');
          let second = false;
          const { held } = measure(s, false, 300, true, (out) => {
            out.moveZ = 1;
            out.special = !out.special && me.move === 'hammer' && me.hitLanded;
            if (me.move === 'special' && me.hitLanded) second = true;
            if (second && foe.bouncing) leftOver++;
            // One more blow as late as it can reach them on their way down.
            out.attack = !out.attack && second && foe.action === 'launched' && foe.vy < 0 && foe.y < low;
          });
          longest = Math.max(longest, before + held);
          if (second) launchers++;
        }
      }
    }
    expect(longest).toBeLessThanOrEqual(LONGEST);
    // The bounce of the first flight, left over in the second, is what made it that long.
    expect(leftOver).toBe(0);
    // Enough of them get that far, or this shows nothing.
    expect(launchers).toBeGreaterThan(100);
  });

  it('finds longer holds once the escape rule is off', () => {
    let worst = 0;
    let longest = 0;
    for (const setup of SETUPS) {
      for (let seed = 1; seed <= ATTACKERS / 10; seed++) {
        const s = stage(setup);
        const [, foe] = s.fighters;
        const play = attackerOf(s, seed);
        const { hits, held } = measure(s, setup.hot, TICKS, seed % 2 === 0, (out) => {
          foe.hitsTaken = foe.heldTicks = 0;
          play(out);
        });
        worst = Math.max(worst, hits);
        longest = Math.max(longest, held);
      }
    }
    expect(worst).toBeGreaterThan(ESCAPE_HITS);
    expect(longest).toBeGreaterThan(LONGEST);
  });

  it('cannot go past the escape hit by dash-cancelling light4 over and over', () => {
    for (const wall of [false, true]) {
      const s = stage({ attacker: 'juno', wall, hot: false });
      const [me] = s.fighters;
      let down = false;
      const { hits, held } = measure(s, false, 1200, false, (out) => {
        down = !down;
        out.moveZ = 1;
        out.dash = down && me.move === 'light4';
        out.attack = down && me.move !== 'light4' && me.action !== 'dash';
      });
      expect(hits).toBeLessThanOrEqual(MOST_HITS);
      expect(held).toBeLessThanOrEqual(LONGEST);
    }
  });
});
