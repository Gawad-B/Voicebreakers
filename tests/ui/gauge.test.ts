import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHud } from '../../src/ui/hud/hud';
import { fight, input, step } from '../sim/helpers';
import { faked, fakePage } from './fakeDom';

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

const STATS = { fps: 60, frameMs: 16, onePercentLowFps: 60, gpuMs: -1, rhythmMs: 16, renderScale: 1, drawCalls: 0, triangles: 0 };

describe('the ring of the special, from the rules to the page', () => {
  /** Nell sends her double out, and changes places at these ticks: how much of the ring is lit while her wait runs. */
  function played(...switches: number[]) {
    const s = fight({ fighters: ['nell', 'tamsin'], partners: ['marlo', 'ibo'], roundSeconds: 0, healthBars: 2 }, 8);
    const hud = createHud();
    const ring = faked(hud.el).find('vb-gauge').querySelectorAll('.vb-seg');
    const [f] = s.fighters;
    const seen: { cooldown: number; share: number }[] = [];
    for (let tick = 0; tick < 1200; tick++) {
      hud.onEvents(step(s, input({ special: tick === 5, tag: switches.includes(tick) })), s);
      hud.update(s, 0, STATS);
      if (f.id !== 'nell' || f.specialCooldown === 0) continue;
      seen.push({ cooldown: f.specialCooldown, share: ring.filter((seg) => seg.className.includes('vb-on')).length / ring.length });
    }
    expect(ring).toHaveLength(24);
    expect(f.id).toBe('nell');
    return seen;
  }

  it('fills evenly over the wait of one who stays', () => {
    const seen = played();
    const whole = seen[0]!.cooldown;
    for (const { cooldown, share } of seen) expect(share).toBeCloseTo(Math.floor((1 - cooldown / whole) * 24) / 24, 10);
  });

  it('fills just so for one who left with it running out only then, and is back', () => {
    // The double goes with her, and that is when her wait begins.
    const seen = played(60, 320);
    const whole = seen[0]!.cooldown;
    expect(whole).toBeGreaterThan(100);
    for (const { cooldown, share } of seen) expect(share).toBeCloseTo(Math.floor((1 - cooldown / whole) * 24) / 24, 10);
    expect(seen.at(-1)!.share).toBeGreaterThan(0.9);
  });
});
