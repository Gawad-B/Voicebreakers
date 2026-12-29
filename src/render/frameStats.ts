const HISTORY = 600;
const RECENT = 60;
const BIN_MS = 0.5;
const BINS = 400;

/** 60 pictures a second, the most the game asks for. */
export const BASE_MS = 1000 / 60;
/** Intervals the rhythm is read from, and the share of them that must agree. */
const BEATS = 90;
const CLEAR = 0.6;
/** Buckets of 1 ms; a rhythm may lie across three of them. */
const SLOTS = 100;
/** A chip under this share of the short interval could keep it, so a long one is not the chip's doing. */
const FAST_CHIP = 0.8;

/**
 * The time from one picture to the next that the screen and the browser allow: 16.7 ms at 60 a second, 20 at 50, 33.3
 * under the energy saver's 30. Read from the frame times, never less than 16.7.
 */
export class Rhythm {
  ms = BASE_MS;
  private readonly beats = new Float32Array(BEATS);
  private readonly counts = new Uint8Array(SLOTS);
  private count = 0;
  private cursor = 0;
  /** The long interval that was shown not to be the chip's doing, 0 for none. */
  private allowed = 0;

  push(frameMs: number): void {
    if (this.count === BEATS) this.counts[slot(this.beats[this.cursor]!)]!--;
    else this.count++;
    this.beats[this.cursor] = frameMs;
    this.counts[slot(frameMs)]!++;
    this.cursor = (this.cursor + 1) % BEATS;
  }

  /** `chipMs` is -1 while the chip's time is unknown. Returns and keeps the rhythm. */
  judge(chipMs: number): number {
    const usual = this.usual();
    if (usual === 0) return this.ms;
    if (usual < BASE_MS * 1.1) {
      this.allowed = 0;
      this.ms = BASE_MS;
    } else if (same(usual, this.allowed) || (chipMs >= 0 && chipMs < FAST_CHIP * BASE_MS)) {
      this.allowed = this.ms = usual;
    } else if (chipMs >= 0) {
      this.ms = BASE_MS;
    }
    return this.ms;
  }

  /** A smaller picture did not change the long interval, so it is the screen's. */
  accept(): void {
    const usual = this.usual();
    if (usual >= BASE_MS * 1.1) this.allowed = this.ms = usual;
  }

  /** The most common interval, or 0 while no one stands out. */
  private usual(): number {
    if (this.count < BEATS / 3) return 0;
    let best = 0;
    let most = 0;
    for (let i = 1; i < SLOTS - 1; i++) {
      const n = this.counts[i - 1]! + this.counts[i]! + this.counts[i + 1]!;
      // Of windows that hold as many, the one with the most in its middle.
      if (n > most || (n === most && this.counts[i]! > this.counts[best]!)) {
        most = n;
        best = i;
      }
    }
    if (most < CLEAR * this.count) return 0;
    let sum = 0;
    for (let k = 0; k < this.count; k++) if (Math.abs(slot(this.beats[k]!) - best) <= 1) sum += this.beats[k]!;
    return sum / most;
  }
}

const slot = (ms: number): number => Math.min(SLOTS - 1, Math.max(0, Math.floor(ms)));
const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.1 * b;

/** Rolling frame timings without per-frame allocation: a histogram stands in for sorting. */
export class FrameStats {
  private readonly bins = new Uint16Array(HISTORY);
  private readonly histogram = new Uint16Array(BINS);
  private readonly recent = new Float32Array(RECENT);
  private recentSum = 0;
  private count = 0;
  private cursor = 0;
  private recentCount = 0;
  private recentCursor = 0;

  push(ms: number): void {
    const bin = Math.min(BINS - 1, Math.max(0, Math.floor(ms / BIN_MS)));
    if (this.count === HISTORY) this.histogram[this.bins[this.cursor]!]!--;
    else this.count++;
    this.bins[this.cursor] = bin;
    this.histogram[bin]!++;
    this.cursor = (this.cursor + 1) % HISTORY;

    if (this.recentCount === RECENT) this.recentSum -= this.recent[this.recentCursor]!;
    else this.recentCount++;
    this.recent[this.recentCursor] = ms;
    this.recentSum += this.recent[this.recentCursor]!;
    this.recentCursor = (this.recentCursor + 1) % RECENT;
  }

  get fps(): number {
    return this.recentSum > 0 ? (1000 * this.recentCount) / this.recentSum : 0;
  }

  /** Frame rate over the slowest hundredth of the history. */
  onePercentLowFps(): number {
    const wanted = Math.max(1, Math.ceil(this.count * 0.01));
    let taken = 0;
    let sum = 0;
    for (let bin = BINS - 1; bin >= 0 && taken < wanted; bin--) {
      const n = Math.min(this.histogram[bin]!, wanted - taken);
      taken += n;
      sum += n * (bin + 0.5) * BIN_MS;
    }
    return sum > 0 ? (1000 * taken) / sum : 0;
  }
}

/** Median of the last readings, kept sorted as they come so that nothing is allocated. */
export class RollingMedian {
  count = 0;
  private cursor = 0;
  private readonly ring: Float32Array;
  private readonly sorted: Float32Array;

  constructor(size: number) {
    this.ring = new Float32Array(size);
    this.sorted = new Float32Array(size);
  }

  push(value: number): void {
    const { ring, sorted } = this;
    let n = this.count;
    if (n === ring.length) {
      const old = sorted.indexOf(ring[this.cursor]!);
      sorted.copyWithin(old, old + 1, n);
      n--;
    } else {
      this.count++;
    }
    ring[this.cursor] = value;
    // Read back, so that both arrays hold the same rounded number.
    const stored = ring[this.cursor]!;
    this.cursor = (this.cursor + 1) % ring.length;
    let i = n;
    for (; i > 0 && sorted[i - 1]! > stored; i--) sorted[i] = sorted[i - 1]!;
    sorted[i] = stored;
  }

  /** 0 while empty. */
  get median(): number {
    return this.count === 0 ? 0 : (this.sorted[(this.count - 1) >> 1]! + this.sorted[this.count >> 1]!) / 2;
  }

  clear(): void {
    this.count = 0;
    this.cursor = 0;
  }
}
