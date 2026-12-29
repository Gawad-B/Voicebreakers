/** What the computer does while the other is out of a round and still safe after it. */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, InputFrame, PlayerIndex } from '../../src/core/types';
import { isDowned } from '../../src/sim/actions';
import { ARENA_RADIUS, FIGHTER_RADIUS, GETUP_TICKS } from '../../src/sim/constants';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { profileOf } from '../../src/sim/cpu-profile';
import { FIGHTERS } from '../../src/sim/fighters';
import { other, type SimFighter, type SimMatch } from '../../src/sim/state';
import { EVERYONE, fight, input, step } from './helpers';

const SEATS = [0, 1] as const;

interface Seen { s: SimMatch; me: SimFighter; foe: SimFighter; out: InputFrame; dist: number }

/**
 * The computer as `id` in seat `i` beside someone who has just lost a round, for as long as `goes` says. The other does what
 * `foeDoes` says once they stand.
 */
function beside(
  id: FighterId, i: PlayerIndex, level: Difficulty, seed: number, goes: (foe: SimFighter) => boolean, watch: (now: Seen) => void,
  foeDoes: (tick: number) => InputFrame = () => input(), at = 0,
): void {
  const s = fight({ fighters: i === 0 ? [id, 'tamsin'] : ['tamsin', id], controllers: ['cpu', 'cpu'], healthBars: 2, seed }, 1.4);
  const [me, foe] = [s.fighters[i], s.fighters[other(i)]];
  for (const f of s.fighters) f.x += at;
  me.meter = 100;
  foe.hp = 0;
  step(s);
  const brain = createCpu(level, seed);
  const out = input();
  for (let k = 0; k < 400 && goes(foe); k++) {
    cpuInput(brain, s, i, out);
    const theirs = isDowned(foe) ? input() : foeDoes(k);
    step(s, ...(i === 0 ? [out, theirs] as const : [theirs, out] as const));
    watch({ s, me, foe, out, dist: Math.hypot(me.x - foe.x, me.z - foe.z) });
  }
}

describe('beside someone who has lost a round', () => {
  const does: [string, (tick: number) => InputFrame][] = [
    ['stand', () => input()],
    ['guard', () => input({ guard: true })],
    ['hop about', (tick) => input({ jump: tick % 8 < 4, moveX: 1 })],
  ];

  it.each(does)('a normal and a hard one strike and reach for nobody before the other can be touched, who may %s', (_name, foeDoes) => {
    for (const level of ['normal', 'hard'] as const) {
      for (const id of EVERYONE) {
        // What does no harm by itself may be got ready.
        const harmless = FIGHTERS[id].moves.special!.damage === 0;
        for (let seed = 1; seed <= 12; seed++) {
          beside(id, SEATS[seed % 2]!, level, seed, (foe) => foe.riseSafe > 0, ({ me, out }) => {
            const label = `${id}, ${level}, seed ${seed}`;
            expect([out.attack, out.heavy, out.ult, out.special && !harmless], label).toEqual([false, false, false, false]);
            expect(['grab', 'ultPose'], label).not.toContain(me.action);
          }, foeDoes);
        }
      }
    }
  });

  it('an easy one does not know better once they stand', () => {
    let swings = 0;
    for (let seed = 1; seed <= 30; seed++) {
      beside('tamsin', 0, 'easy', seed, (foe) => foe.riseSafe > 0, ({ me, foe, out }) => {
        if (!isDowned(foe) && out.attack) swings++;
        // Nobody asks for an ultimate that would not open.
        expect(out.ult).toBe(false);
        if (foe.action === 'getup' && foe.actionTick === GETUP_TICKS - 1) Object.assign(me, { x: foe.x, z: foe.z - 1.2 });
      });
    }
    expect(swings).toBeGreaterThan(0);
  });

  it.each([...does, ['strike', (tick: number) => input({ attack: tick % 8 === 0 })] as const])(
    'they ask for their ultimate no sooner than they can have seen that the safety is over, of someone who may %s', (_name, foeDoes) => {
      for (const level of ['easy', 'normal', 'hard'] as const) {
        let asked = 0;
        for (let seed = 1; seed <= 36; seed++) {
          const id = EVERYONE[seed % EVERYONE.length]!;
          // How often it has looked at someone who is safe no more.
          let looks = 0;
          let done = false;
          beside(id, SEATS[seed % 2]!, level, seed, () => !done, ({ foe, out }) => {
            if (out.ult) {
              expect(looks, `${id}, ${level}, seed ${seed}`).toBeGreaterThan(profileOf(level, id).react);
              asked++;
              done = true;
            }
            if (foe.riseSafe === 0) looks++;
          }, foeDoes);
        }
        expect(asked, level).toBeGreaterThan(5);
      }
    },
  );

  it('they step back, then stand a moment or go round at 3 to 4 m, and not all the same', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const still: number[] = [];
      const turns = new Set<number>();
      for (let seed = 1; seed <= 24; seed++) {
        const id = EVERYONE[seed % EVERYONE.length]!;
        let stood = 0;
        let longest = 0;
        let turned = 0;
        let last = NaN;
        beside(id, SEATS[seed % 2]!, level, seed, (foe) => foe.fallen > 0, ({ me, foe, dist }) => {
          const angle = Math.atan2(me.x - foe.x, me.z - foe.z);
          if (foe.action !== 'down') return;
          if (!Number.isNaN(last)) turned += Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
          last = angle;
          stood = me.action === 'idle' ? stood + 1 : 0;
          longest = Math.max(longest, stood);
          if (foe.fallen < 20) {
            expect(dist, `${id}, ${level}, seed ${seed}`).toBeGreaterThan(2.8);
            expect(dist, `${id}, ${level}, seed ${seed}`).toBeLessThan(4.6);
          }
        });
        still.push(longest);
        turns.add(Math.sign(turned));
        expect(Math.abs(turned), `${id}, ${level}, seed ${seed}`).toBeGreaterThan(0.1);
      }
      expect(Math.max(...still), level).toBeLessThanOrEqual(35);
      expect(still.filter((ticks) => ticks > 10).length, level).toBeGreaterThan(3);
      expect(still.filter((ticks) => ticks <= 3).length, level).toBeGreaterThan(3);
      expect([...turns].sort(), level).toEqual([-1, 1]);
    }
  });

  it('and do not walk into the wall while they do', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let pressed = 0;
      beside('juno', SEATS[seed % 2]!, 'hard', seed, (foe) => foe.fallen > 0, ({ me, foe, out }) => {
        if (foe.action !== 'down') return;
        const r = Math.hypot(me.x, me.z);
        if (r > ARENA_RADIUS - FIGHTER_RADIUS - 0.01 && (out.moveX * me.x + out.moveZ * me.z) / r > 0.2) pressed++;
      }, () => input(), 15);
      expect(pressed, `seed ${seed}`).toBeLessThan(10);
    }
  });
});
