import { describe, expect, it } from 'vitest';
import { BASE_MS, Rhythm, RollingMedian } from '../../src/render/frameStats';
import { RenderScale } from '../../src/render/renderScale';

function run(scaler: RenderScale, frameMs: number, seconds: number, rhythmMs = BASE_MS): void {
  for (let t = 0; t < seconds * 1000; t += frameMs) scaler.update(frameMs, rhythmMs);
}

function chipTakes(scaler: RenderScale, ms: number): void {
  for (let i = 0; i < 30; i++) scaler.pushGpu(ms);
}

/** Frames that come late on a chip that reads `ms`, a reading with every frame. */
function late(scaler: RenderScale, ms: number, seconds: number): void {
  for (let t = 0; t < seconds * 1000; t += 30) {
    scaler.pushGpu(ms);
    scaler.update(30);
  }
}

describe('the render scale', () => {
  it('goes down a step at a time while a busy chip makes frames late, not below half', () => {
    const scaler = new RenderScale(true);
    for (let t = 0; t < 1.1 * 1000; t += 30) {
      scaler.pushGpu(25);
      scaler.update(30);
    }
    expect(scaler.scale).toBe(0.9);
    // Each step makes the chip faster, though not yet fast enough for the frames.
    for (const ms of [21, 18, 17]) late(scaler, ms, 2.1);
    expect(scaler.scale).toBe(0.6);

    scaler.setResolution(0.75);
    expect(scaler.scale).toBe(0.75);
    for (const ms of [25, 21, 18, 17]) late(scaler, ms, 2.1);
    expect(scaler.scale).toBe(0.5);
  });

  it('leaves the picture alone while the chip is idle, whatever the frames do', () => {
    const scaler = new RenderScale(true);
    late(scaler, 8, 30);
    expect(scaler.scale).toBe(1);
  });

  it('takes back a step that did not help and waits a minute before the next', () => {
    const scaler = new RenderScale(true);
    late(scaler, 15, 1.1);
    expect(scaler.scale).toBe(0.9);
    late(scaler, 15, 2);
    expect(scaler.scale).toBe(1);
    late(scaler, 15, 55);
    expect(scaler.scale).toBe(1);
    late(scaler, 15, 5.5);
    expect(scaler.scale).toBe(0.9);
  });

  it('goes up after five calm seconds when the chip would stay under 70% of the rhythm with the extra pixels', () => {
    const scaler = new RenderScale(true);
    late(scaler, 25, 1.1);
    run(scaler, 16, 2.1);
    // 0.9 to 1 is 1.23 times the pixels, and 70% of 16.7 is 11.7.
    chipTakes(scaler, 9.6);
    run(scaler, 16, 2);
    expect(scaler.scale).toBe(0.9);
    chipTakes(scaler, 9.4);
    run(scaler, 16, 1.1);
    expect(scaler.scale).toBe(1);
  });

  it('tries a step up after twenty calm seconds whatever the chip says, and waits longer after each failure', () => {
    const scaler = new RenderScale(true);
    late(scaler, 25, 1.1);
    const calmUntilUp = (): number => {
      let seconds = 0;
      for (; scaler.scale < 1 && seconds < 200; seconds += 0.016) {
        scaler.pushGpu(14);
        scaler.update(16);
      }
      return Math.round(seconds);
    };
    run(scaler, 16, 2.1);
    expect(calmUntilUp()).toBeGreaterThanOrEqual(17);
    const waits = [40, 60, 60];
    for (const wait of waits) {
      // It was too much after all.
      late(scaler, 25, 1.1);
      expect(scaler.scale).toBe(0.9);
      run(scaler, 16, 2.1);
      expect(calmUntilUp()).toBeGreaterThanOrEqual(wait - 3);
      expect(scaler.scale).toBe(1);
    }
  });

  it('goes up after twenty quiet seconds where the chip cannot be timed', () => {
    const scaler = new RenderScale(false);
    run(scaler, 30, 1.1);
    expect(scaler.scale).toBe(0.9);
    // It helped: the frames are on time again.
    run(scaler, 16, 19);
    expect(scaler.scale).toBe(0.9);
    run(scaler, 16, 2);
    expect(scaler.scale).toBe(1);
  });
});

/** A screen that shows a picture every `screen` ms at most, and a chip whose work grows with the pixels. */
function machine(timer = true) {
  const scaler = new RenderScale(timer);
  const rhythm = new Rhythm();
  const chip = new RollingMedian(60);
  let now = 0;
  let changes = 0;
  let last = 0;
  return {
    scaler, rhythm,
    get changes() { return changes; },
    get frame() { return last; },
    /** `full`: ms the chip needs at full size with its clock up. `stall`: seconds into each 12 s that memory swaps. */
    play(seconds: number, full: number, screen = BASE_MS, stall = 0): void {
      for (const end = now + seconds; now < end;) {
        const work = full * scaler.scale ** 2;
        // With little to do the chip lowers its clock, and the same work takes longer.
        const reading = work / Math.min(1, Math.max(0.45, work / (0.7 * screen)));
        last = now % 12 < stall ? 70 : screen * Math.max(1, Math.ceil(work / screen - 0.02));
        now += last / 1000;
        if (timer) chip.push(reading);
        rhythm.push(last);
        const ms = rhythm.judge(chip.count >= 10 ? chip.median : -1);
        if (timer) scaler.pushGpu(reading);
        if (!scaler.update(last, ms)) continue;
        if (scaler.undone) rhythm.accept();
        chip.clear();
        changes++;
      }
    },
  };
}

describe('the size of the picture on a simulated chip', () => {
  it('is left alone by memory being swapped for 1.5 s every 12 s', () => {
    const m = machine();
    m.play(120, 12, BASE_MS, 1.5);
    expect([m.changes, m.scaler.scale]).toEqual([0, 1]);
  });

  it('changes at most twice in a minute of a fight that needs 15 ms at full size', () => {
    const m = machine();
    m.play(60, 15);
    expect(m.changes).toBeLessThanOrEqual(2);
  });

  it.each([30, 50])('is left alone at %i pictures a second with an idle chip', (rate) => {
    const m = machine();
    m.play(60, 6, 1000 / rate);
    expect([m.changes, m.scaler.scale]).toEqual([0, 1]);
    expect(m.rhythm.ms).toBeCloseTo(1000 / rate, 0);
  });

  it('settles where a slow chip keeps the rhythm of the screen', () => {
    const m = machine();
    m.play(15, 22);
    expect(m.scaler.scale).toBeLessThanOrEqual(0.8);
    expect(m.frame).toBeCloseTo(BASE_MS);
  });

  it('comes back after a burst of heavy work', () => {
    const m = machine();
    m.play(10, 14);
    m.play(8, 30);
    expect(m.scaler.scale).toBeLessThan(1);
    m.play(90, 14);
    expect(m.scaler.scale).toBe(1);
  });

  it.each([true, false])('comes back under the energy saver when smaller pictures did not help (timer %s)', (timer) => {
    const m = machine(timer);
    m.play(120, 18, 1000 / 30);
    expect(m.rhythm.ms).toBeCloseTo(1000 / 30, 0);
    expect(m.scaler.scale).toBe(1);
  });
});

describe('the rhythm', () => {
  const beats = (rhythm: Rhythm, ms: number, count: number, chip: number): number => {
    let out = 0;
    for (let i = 0; i < count; i++) {
      rhythm.push(ms + ((i % 3) - 1) * 0.3);
      out = rhythm.judge(chip);
    }
    return out;
  };

  it('is 16.7 ms at the start and never less, however fast the screen', () => {
    const rhythm = new Rhythm();
    expect(rhythm.ms).toBeCloseTo(BASE_MS);
    expect(beats(rhythm, 1000 / 144, 200, 3)).toBeCloseTo(BASE_MS);
  });

  it('takes a long interval only when the chip could keep the short one, or once told to', () => {
    const rhythm = new Rhythm();
    expect(beats(rhythm, 1000 / 30, 100, 20)).toBeCloseTo(BASE_MS);
    rhythm.accept();
    expect(rhythm.ms).toBeCloseTo(1000 / 30, 0);
    expect(beats(rhythm, 1000 / 30, 100, 20)).toBeCloseTo(1000 / 30, 0);
    expect(beats(rhythm, BASE_MS, 100, 20)).toBeCloseTo(BASE_MS);
    expect(beats(rhythm, 20, 100, 8)).toBeCloseTo(20, 0);
  });

  it('keeps what it had while no interval stands out', () => {
    const rhythm = new Rhythm();
    beats(rhythm, 20, 100, 8);
    for (let i = 0; i < 90; i++) rhythm.push(17 + (i % 30));
    expect(rhythm.judge(8)).toBeCloseTo(20, 0);
  });
});

describe('the rolling median', () => {
  it('is that of the last readings, whatever order they came in', () => {
    const median = new RollingMedian(5);
    expect(median.median).toBe(0);
    for (const value of [5, 1, 4]) median.push(value);
    expect(median.median).toBe(4);
    for (const value of [2, 3, 9, 9, 9]) median.push(value);
    expect(median.median).toBe(9);
    for (const value of [1, 1]) median.push(value);
    expect(median.median).toBe(9);
    median.push(1);
    expect(median.median).toBe(1);
    median.clear();
    expect(median.count).toBe(0);
  });
});
