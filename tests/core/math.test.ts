import { describe, expect, it } from 'vitest';
import {
  angleDelta, clamp, clamp01, damp, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo, lerp, lerpAngle,
  nextRandom, smoothstep, wrapAngle,
} from '../../src/core/math';

describe('math', () => {
  it('clamps and interpolates', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp01(-1)).toBe(0);
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect(smoothstep(2)).toBe(1);
    expect(smoothstep(0.5)).toBe(0.5);
  });

  it('damps the same over one long step or two short ones', () => {
    const once = damp(0, 10, 5, 0.1);
    const twice = damp(damp(0, 10, 5, 0.05), 10, 5, 0.05);
    expect(twice).toBeCloseTo(once, 10);
  });

  it('keeps angles in range and turns the short way', () => {
    expect(wrapAngle(3 * Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1);
    expect(angleDelta(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(Math.abs(lerpAngle(3, -3, 0.5))).toBeCloseTo(Math.PI);
  });

  it('eases from 0 to 1', () => {
    for (const ease of [easeInCubic, easeOutCubic, easeInOutCubic, easeOutBack, easeOutExpo]) {
      expect(ease(0)).toBeCloseTo(0);
      expect(ease(1)).toBeCloseTo(1);
    }
  });

  it('repeats a seeded random sequence within 0..1', () => {
    const a = { rng: 7 };
    const b = { rng: 7 };
    for (let k = 0; k < 100; k++) {
      const v = nextRandom(a);
      expect(v).toBe(nextRandom(b));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
