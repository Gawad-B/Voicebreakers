/** Hold, latch and acceptance rules. Pure: readings and times (in seconds) come in from outside. */
import { clamp01 } from '../core/math';
import type { FighterId } from '../core/types';
import { PHRASES } from './phrases';

const HOLD = 0.35;
const GRACE = 0.2;
/** Longer than any normal gap between hand reads: past it the streak cannot be trusted. */
const STALE = 0.5;
const EPSILON = 1e-6;

export class SignHold {
  ok = false;
  progress = 0;
  private since: number | null = null;
  private missedAt: number | null = null;
  private seenAt = 0;

  update(match: boolean, now: number): void {
    if (this.ok) return;
    if (this.since !== null) {
      const missedFor = this.missedAt === null ? 0 : now - this.missedAt;
      if (missedFor > GRACE + EPSILON || now - this.seenAt > STALE) this.reset();
    }
    if (!match) {
      if (this.since !== null) this.missedAt ??= now;
      return;
    }
    this.since ??= now;
    this.missedAt = null;
    this.seenAt = now;
    this.progress = clamp01((now - this.since) / HOLD);
    if (now - this.since >= HOLD - EPSILON) {
      this.ok = true;
      this.progress = 1;
    }
  }

  reset(): void {
    this.ok = false;
    this.progress = 0;
    this.since = null;
    this.missedAt = null;
  }
}

export interface HeardWord { word: string; conf: number }
export type Heard =
  | { final: false; text: string }
  | { final: true; text: string; words: readonly HeardWord[] };

const FINAL_CONFIDENCE = 0.4;
/** Noise can keep an utterance open, so a partial with the word is flushed once it has stood unchanged this long. */
const SETTLED = 0.25;

/** Only a final result is believed. A partial that holds the word shows progress and asks for the final one. */
export class ShoutLatch {
  ok = false;
  progress = 0;
  heard = '';
  private word = PHRASES.tamsin.word;
  private partial = '';
  private flushAt: number | null = null;

  reset(target: FighterId): void {
    this.word = PHRASES[target].word;
    this.ok = false;
    this.progress = 0;
    this.heard = '';
    this.partial = '';
    this.flushAt = null;
  }

  /** True only on the result that gets the shout accepted. */
  hear(result: Heard, now: number): boolean {
    if (this.ok) return false;
    if (result.text) this.heard = result.text;
    if (result.final) {
      this.partial = '';
      this.flushAt = null;
      this.ok = result.words.some((w) => w.word === this.word && w.conf >= FINAL_CONFIDENCE);
      this.progress = this.ok ? 1 : 0;
    } else if (result.text !== this.partial) {
      this.partial = result.text;
      const there = result.text.split(' ').includes(this.word);
      this.flushAt = there ? now + SETTLED : null;
      if (there) this.progress = 0.5;
    }
    return this.ok;
  }

  /** True once when a partial holding the word has settled: time to ask for the final result. */
  flushDue(now: number): boolean {
    if (this.ok || this.flushAt === null || now < this.flushAt - EPSILON) return false;
    this.flushAt = null;
    return true;
  }
}

/* RMS in dB below full scale, with echo cancel, noise suppression and auto gain off:
   a speaking voice sits near -28 and a shout near -12. */
const QUIET_DB = -39;
const SHOUT_DB = -12;

export function loudness(rms: number): number {
  return rms > 0 ? clamp01((20 * Math.log10(rms) - QUIET_DB) / (SHOUT_DB - QUIET_DB)) : 0;
}

export function rmsOf(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/** Long enough to still hold the shout when a late final result accepts it. */
const RECENT = 2.5;
const PRE_ROLL = 0.5;

export class LevelMeter {
  level = 0;
  private recent: { at: number; value: number }[] = [];

  add(rms: number, now: number): void {
    const value = loudness(rms);
    this.level = value > this.level ? value : this.level + (value - this.level) * 0.3;
    this.recent.push({ at: now, value });
    this.recent = this.recent.filter((r) => now - r.at <= RECENT);
  }

  /** Forgets what came before a new listening session, apart from the audio its pre-roll replays. */
  restart(now: number): void {
    this.recent = this.recent.filter((r) => now - r.at < PRE_ROLL);
  }

  /** Loudest moment in the 2.5 s before `now`. */
  peak(now: number): number {
    return this.recent.reduce((max, r) => (now - r.at <= RECENT ? Math.max(max, r.value) : max), 0);
  }
}
