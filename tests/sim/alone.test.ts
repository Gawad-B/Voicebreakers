/**
 * Fights without partners, pinned: inputs, state and events of a dozen seeded matches, tick for tick, as they were before teams.
 * A change that is meant to move them says so and writes the new numbers down.
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty, FighterId, InputFrame, UltSignal } from '../../src/core/types';
import { nextRandom } from '../../src/core/math';
import { createCpu, cpuInput } from '../../src/sim/cpu';
import { createMatch, stepMatch } from '../../src/sim/match';
import type { SimMatch } from '../../src/sim/state';
import { input } from './helpers';

type Seat = Difficulty | 'person';
const MATCHES: readonly [FighterId, FighterId, Seat, Seat][] = [
  ['tamsin', 'juno', 'normal', 'normal'],
  ['ibo', 'quill', 'hard', 'hard'],
  ['marlo', 'nell', 'hard', 'normal'],
  ['sable', 'odalys', 'hard', 'easy'],
  ['tavi', 'tamsin', 'normal', 'hard'],
  ['juno', 'ibo', 'easy', 'easy'],
  ['quill', 'sable', 'normal', 'normal'],
  ['nell', 'tavi', 'hard', 'hard'],
  ['odalys', 'marlo', 'person', 'hard'],
  ['tamsin', 'ibo', 'normal', 'person'],
  ['juno', 'nell', 'person', 'person'],
  ['sable', 'tavi', 'person', 'normal'],
];
/** What the state has gained for teams: nothing of it says anything in a fight of one against one. */
const NEW = new Set(['bench', 'heldTag', 'tagAt']);
/** Ticks and a hash of each, written down from the rules as they were. */
const PINNED = [
  '9000 9353f102',
  '6900 7534688d',
  '9000 613ab849',
  '7554 35509719',
  '8681 fbfca83c',
  '9000 9c5e337a',
  '9000 ddd454d',
  '8338 954c0350',
  '9000 eb366d92',
  '9000 7d9cf5c7',
  '8955 afd40f77',
  '7037 3b33f82b',
];
/** Ticks a match is followed for, at most. */
const MOST = 9000;

/** Holds and lets go at random, the tag button among the rest. */
function person(seed: number): (out: InputFrame) => void {
  const r = { rng: seed };
  return (out) => {
    for (const key of ['jump', 'attack', 'heavy', 'special', 'dash', 'guard', 'slip', 'ult', 'tag'] as const) {
      if (nextRandom(r) < (out[key] ? 0.2 : key === 'attack' ? 0.08 : 0.015)) out[key] = !out[key];
    }
    if (nextRandom(r) < 0.05) {
      out.moveX = nextRandom(r) * 2 - 1;
      out.moveZ = nextRandom(r) * 2 - 1;
    }
  };
}

function fingerprint([a, b, first, second]: (typeof MATCHES)[number], seed: number): string {
  const kinds = [first, second] as const;
  const s = createMatch({
    fighters: [a, b], controllers: [first === 'person' ? 'human' : 'cpu', second === 'person' ? 'human' : 'cpu'],
    roundsToWin: 2, roundSeconds: 60, seed,
  }) as SimMatch;
  const players = kinds.map((kind, i) => {
    if (kind === 'person') return person(seed * 31 + i);
    const brain = createCpu(kind, seed * 7 + i);
    return (out: InputFrame) => cpuInput(brain, s, i as 0 | 1, out);
  });
  const inputs: [InputFrame, InputFrame] = [input(), input()];
  const signal: UltSignal = { sign: false, shout: false, shoutPower: 0.5 };
  let hash = 0x811c9dc5;
  for (let k = 0; k < MOST && s.phase !== 'matchEnd'; k++) {
    players[0]!(inputs[0]);
    players[1]!(inputs[1]);
    signal.sign = signal.shout = s.phase === 'ultWindow' && s.phaseTick > 90;
    stepMatch(s, inputs, signal);
    const seen = JSON.stringify([inputs, s], (key, value: unknown) => (NEW.has(key) ? undefined : value));
    for (let c = 0; c < seen.length; c++) hash = Math.imul(hash ^ seen.charCodeAt(c), 0x01000193);
  }
  return `${s.tick} ${(hash >>> 0).toString(16)}`;
}

describe('a fight without partners', () => {
  it('goes as it did before there were teams, tick for tick', () => {
    expect(MATCHES.map((m, k) => fingerprint(m, 100 + k))).toEqual(PINNED);
  }, 120000);
});
