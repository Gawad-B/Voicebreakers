import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startLoop } from '../../src/core/loop';

let queued: ((now: number) => void) | null = null;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
    queued = cb;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    queued = null;
  });
});
afterEach(() => vi.unstubAllGlobals());

function frame(now: number): void {
  const cb = queued!;
  queued = null;
  cb(now);
}

describe('startLoop', () => {
  it('steps at 60 Hz, scales time, caps catch-up and stops', () => {
    let steps = 0;
    let lastDt = 0;
    let lastFrameMs = 0;
    const loop = startLoop({
      step: () => steps++,
      render: (alpha, dt, frameMs) => {
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThanOrEqual(1);
        lastDt = dt;
        lastFrameMs = frameMs;
      },
    });
    frame(1000);
    expect(steps).toBe(1);
    frame(1000 + 1000 / 60);
    expect(steps).toBe(2);
    frame(2000);
    expect(steps).toBe(6);
    loop.timeScale = 0.5;
    frame(2000 + 1000 / 30);
    expect(steps).toBe(7);
    expect(lastDt).toBeCloseTo(1 / 60);
    expect(lastFrameMs).toBeCloseTo(1000 / 30);
    loop.stop();
    expect(queued).toBeNull();
  });

  it('stops for good and reports it when a frame throws', () => {
    const broken = new Error('broken');
    const onError = vi.fn();
    let steps = 0;
    startLoop({ step: () => steps++, render: () => { throw broken; }, onError });
    frame(1000);
    expect(steps).toBe(1);
    expect(onError.mock.calls).toEqual([[broken]]);
    expect(queued).toBeNull();
  });

  it('stops and lets the error out when nobody listens for it', () => {
    startLoop({ step: () => { throw new Error('broken'); }, render: () => {} });
    expect(() => frame(1000)).toThrow('broken');
    expect(queued).toBeNull();
  });
});
