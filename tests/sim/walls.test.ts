/** Two bodies and the wall: they part along the line between them, by no more than their overlap. */
import { describe, expect, it } from 'vitest';
import type { FighterId, InputFrame } from '../../src/core/types';
import { angleDelta, nextRandom } from '../../src/core/math';
import { ARENA_RADIUS, FIGHTER_RADIUS, TOUCH_DISTANCE } from '../../src/sim/constants';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { FIGHTERS } from '../../src/sim/fighters';
import { stepMatch } from '../../src/sim/match';
import { separate } from '../../src/sim/physics';
import type { SimFighter } from '../../src/sim/state';
import { fight, input, newMatch } from './helpers';

const LIMIT = ARENA_RADIUS - FIGHTER_RADIUS;
type Spot = Pick<SimFighter, 'x' | 'z'>;

const apart = (a: Spot, b: Spot): number => Math.hypot(b.x - a.x, b.z - a.z);
const out = (f: Spot): number => Math.hypot(f.x, f.z);

/** Separates two bodies and returns how far each was moved, after checking that they are apart and inside. */
function part(ax: number, az: number, bx: number, bz: number): [number, number] {
  const s = fight();
  const [a, b] = s.fighters;
  Object.assign(a, { x: ax, z: az });
  Object.assign(b, { x: bx, z: bz });
  separate(a, b);
  expect(apart(a, b)).toBeGreaterThanOrEqual(TOUCH_DISTANCE);
  expect(Math.max(out(a), out(b))).toBeLessThanOrEqual(LIMIT + 1e-9);
  return [Math.hypot(a.x - ax, a.z - az), Math.hypot(b.x - bx, b.z - bz)];
}

describe('bodies at the wall', () => {
  it('moves neither further than twice the overlap, from 3000 random spots', () => {
    const holder = { rng: 7 };
    const random = (from: number, to: number): number => from + nextRandom(holder) * (to - from);
    for (let k = 0; k < 3000; k++) {
      const angle = random(0, Math.PI * 2);
      const r = k % 3 === 0 ? LIMIT : random(LIMIT - 1, LIMIT);
      const ax = Math.sin(angle) * r;
      const az = Math.cos(angle) * r;
      const overlap = k % 2 === 0 ? random(0.0001, 0.1) : random(0.1, 0.89);
      let bx = 0;
      let bz = 0;
      do {
        const around = random(0, Math.PI * 2);
        bx = ax + Math.sin(around) * (TOUCH_DISTANCE - overlap);
        bz = az + Math.cos(around) * (TOUCH_DISTANCE - overlap);
      } while (Math.hypot(bx, bz) > LIMIT);
      expect(Math.max(...part(ax, az, bx, bz))).toBeLessThanOrEqual(2 * overlap + 1e-5);
    }
  });

  it('parts two side by side against the wall along the wall', () => {
    const half = 0.44 / LIMIT;
    const x = Math.sin(half) * LIMIT;
    const z = Math.cos(half) * LIMIT;
    const [left, right] = part(-x, z, x, z);
    expect(left).toBeCloseTo(0.01, 3);
    expect(right).toBeCloseTo(0.01, 3);
  });

  it('gives way toward the centre when one is pinned against the wall', () => {
    const [front, pinned] = part(0, LIMIT - 0.8, 0, LIMIT);
    expect(front).toBeCloseTo(0.1, 5);
    expect(pinned).toBeCloseTo(0, 5);
  });

  it('parts two on one spot toward the centre, and at the centre too', () => {
    expect(Math.max(...part(3, LIMIT - 3, 3, LIMIT - 3))).toBeLessThanOrEqual(0.451);
    expect(Math.max(...part(0, LIMIT, 0, LIMIT))).toBeLessThanOrEqual(0.901);
    expect(Math.max(...part(0, 0, 0, 0))).toBeLessThanOrEqual(0.451);
  });
});

/** How far a fighter may go in the coming tick. Juno's charge and the opener are leaps: they add their lunge for that tick. */
function stride(f: SimFighter): number {
  const def = f.move === null ? undefined : FIGHTERS[f.id].moves[f.move];
  if (def === undefined || def.lunge < 5) return 0.5;
  return 0.5 + def.lunge / (f.move === 'ultOpener' ? def.active : def.startup / f.haste);
}

describe('strides', () => {
  it('are short when both press outward and run into each other along the wall', () => {
    const holder = { rng: 3 };
    const s = fight({}, 2);
    const [a, b] = s.fighters;
    for (const f of [a, b]) f.x += LIMIT - 1;
    const frames: [InputFrame, InputFrame] = [input(), input()];
    for (let k = 0; k < 3000; k++) {
      // Every half second they turn to a new slant along the wall, by turns into each other and away.
      if (k % 30 === 0) {
        for (const [i, f] of [a, b].entries()) {
          const foe = i === 0 ? b : a;
          const outward = Math.atan2(f.x, f.z);
          const along = Math.sign(angleDelta(outward, Math.atan2(foe.x, foe.z))) * (k % 60 === 0 ? 1 : -1);
          const slant = outward + along * nextRandom(holder) * 1.5;
          frames[i as 0 | 1].moveX = Math.sin(slant);
          frames[i as 0 | 1].moveZ = Math.cos(slant);
        }
      }
      const was = [a.x, a.z, b.x, b.z] as const;
      stepMatch(s, frames, null);
      expect(apart(a, b)).toBeGreaterThanOrEqual(TOUCH_DISTANCE);
      expect(Math.max(out(a), out(b))).toBeLessThanOrEqual(LIMIT + 1e-9);
      expect(Math.hypot(a.x - was[0], a.z - was[1])).toBeLessThan(0.5);
      expect(Math.hypot(b.x - was[2], b.z - was[3])).toBeLessThan(0.5);
    }
    expect(Math.max(out(a), out(b))).toBeGreaterThan(LIMIT - 0.01);
  });

  it('are at most half a metre a tick in 100 computer matches', () => {
    const casts: [FighterId, FighterId][] = [['tamsin', 'juno'], ['juno', 'tamsin'], ['juno', 'juno'], ['tamsin', 'tamsin']];
    const jumps: string[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const s = newMatch({ fighters: casts[seed % 4], controllers: ['cpu', 'cpu'], seed, roundSeconds: 20 });
      const brains = [createCpu('normal', seed), createCpu('hard', seed + 500)] as const;
      const frames: [InputFrame, InputFrame] = [input(), input()];
      const was = s.fighters.map((f) => ({ x: f.x, z: f.z, most: 0 }));
      while (s.phase !== 'matchEnd') {
        cpuInput(brains[0], s, 0, frames[0]);
        cpuInput(brains[1], s, 1, frames[1]);
        s.fighters.forEach((f, i) => Object.assign(was[i]!, { x: f.x, z: f.z, most: stride(f) }));
        stepMatch(s, frames, null);
        // The corners of an intro and the staging of a cinematic put both somewhere else on purpose.
        const staged = s.phaseTick === 0 && (s.phase === 'intro' || s.phase === 'ultCinematic');
        s.fighters.forEach((f, i) => {
          const moved = apart(f, was[i]!);
          // A slip steps behind the attacker on purpose, also on the tick a round is lost; combos.test.ts checks where it lands.
          const slipped = f.action === 'slip' || s.events.some((e) => e.type === 'slip' && e.who === i);
          if (!staged && !slipped && moved > was[i]!.most) jumps.push(`${moved.toFixed(2)} m in ${f.action} ${f.move ?? ''}, seed ${seed}, tick ${s.tick}`);
        });
      }
    }
    expect(jumps).toEqual([]);
  });
});
