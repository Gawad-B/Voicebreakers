/** The new Tamsin on her feet, posed by the whole animator. */
import { describe, expect, it, vi } from 'vitest';
import type { FighterAction, MoveSlot } from '../../src/core/types';
import { FEET, wholeBody } from './wholeBody';

vi.mock('../../src/characters/model', async (original) => ({
  ...(await original<typeof import('../../src/characters/model')>()), rigOf: (model: { parts: unknown }) => model.parts,
}));

const ACTS: readonly (readonly [FighterAction, MoveSlot | null, number])[] = [['idle', null, 420], ['run', null, 90],
  ['attack', 'light1', 40], ['attack', 'heavy1', 60], ['attack', 'special', 60], ['down', null, 60], ['win', null, 150]];

describe('the new Tamsin on her feet', () => {
  it.each(ACTS)('%s %s: no sole in the floor, and one of them on it', (action, move, ticks) => {
    const body = wholeBody('tamsin');
    const wrong: string[] = [];
    body.play(action, ticks, (tick) => {
      if (tick < (action === 'idle' ? 30 : 0) || tick % 3 !== 0) return;
      const lower = Math.min(...FEET.map((foot) => body.sole(foot)));
      if (Math.abs(lower) > 0.01) wrong.push(`tick ${tick}: ${lower.toFixed(3)}`);
    }, move);
    expect(wrong).toEqual([]);
  });
});
