import { describe, expect, it } from 'vitest';
import { filmCurve } from '../../src/render/pipeline/finish';

/** Linear light to what the screen is given. */
const srgb = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
/** The picture without the film curve: a soft shoulder over 0.7, then a little contrast. */
const plain = (c: number): number => {
  const bent = Math.min(c, 0.7) + 0.3 * (1 - Math.exp(-Math.max(c - 0.7, 0) / 0.3));
  return (srgb(bent) - 0.5) * 1.04 + 0.5;
};
const film = (grey: number): number => srgb(filmCurve([grey, grey, grey])[1]);

describe('the film curve on greys', () => {
  it('keeps the middle tone and opens the toe', () => {
    expect(Math.abs(film(0.18) / plain(0.18) - 1)).toBeLessThan(0.03);
    expect(film(0.05) / plain(0.05)).toBeGreaterThanOrEqual(0.85);
    expect(film(0.02) / plain(0.02)).toBeGreaterThanOrEqual(0.75);
    expect(film(0)).toBe(0);
  });

  it('brings 1.0 to between 0.84 and 0.92 and still rises at 8', () => {
    expect(film(1)).toBeGreaterThanOrEqual(0.84);
    expect(film(1)).toBeLessThanOrEqual(0.92);
    expect(film(8.5)).toBeGreaterThan(film(8));
    for (let c = 0.001; c < 8; c *= 1.2) expect(film(c * 1.2)).toBeGreaterThan(film(c));
  });

  it('leaves grey grey', () => {
    const [r, g, b] = filmCurve([0.18, 0.18, 0.18]);
    expect(r).toBeCloseTo(g, 3);
    expect(b).toBeCloseTo(g, 3);
  });
});

describe('the film curve on strong colours', () => {
  it('bends them toward white', () => {
    const [r, g, b] = filmCurve([8, 1.6, 0.4]);
    expect(r).toBeGreaterThan(0.95);
    expect(g).toBeGreaterThan(0.6);
    expect(b).toBeGreaterThan(0.2);
  });
});
