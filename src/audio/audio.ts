/** Playback of the effect recordings: the bus, the compressors and the voices. */
import type { GameAudio, SfxId } from '../core/contracts';
import { clamp01 } from '../core/math';
import { loadSfx } from './sfxFiles';
import { SFX, type SfxEntry } from './sfxTable';

const MAX_VOICES = 24;
const REPEAT_GAP_MS = 30;
/** Short enough to feel like a stop, long enough not to click. */
const STOP_FADE = 0.06;
/** The level at full slider. */
const BASE = 0.9;
/** Holds piled-up blows together. One blow alone hardly touches it, or a heavy one would come out no louder than a light one. */
const BLOWS = { threshold: -5, knee: 0, ratio: 4, attack: 0.008, release: 0.09 };
/** A compressor turns itself up by 0.6 of what it takes off a full-scale signal. The recordings' loudness is set, so that comes off again. */
const BLOWS_TRIM = Math.pow(10, (0.6 * BLOWS.threshold * (1 - 1 / BLOWS.ratio)) / 20);

interface Playing { source: AudioBufferSourceNode; gain: GainNode }
interface Voice extends Playing { menu: boolean; rank: SfxEntry['rank'] }
interface Graph {
  ctx: AudioContext;
  /** Where every effect goes in. */
  blows: DynamicsCompressorNode;
  sfx: GainNode;
}

function ramp(ctx: AudioContext, param: AudioParam, value: number, seconds: number): void {
  const now = ctx.currentTime;
  const from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

/** One of `count` takes, any but the one played last. `random` is 0..1. */
export function pickTake(count: number, last: number, random: number): number {
  if (count < 2) return 0;
  if (last < 0 || last >= count) return Math.floor(random * count);
  const other = Math.floor(random * (count - 1));
  return other >= last ? other + 1 : other;
}

/**
 * The voice to give up for a new one of this rank: the oldest of the lowest rank. A rank 0 sound may cut neither a
 * menu sound nor a rank 2 one. -1: none, so the new one stays unheard.
 */
function giveUp(voices: readonly Voice[], rank: SfxEntry['rank']): number {
  let found = -1;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i]!;
    if (rank === 0 && (v.menu || v.rank === 2)) continue;
    if (found < 0 || v.rank < voices[found]!.rank) found = i;
  }
  return found;
}

/** Browsers suspend a context on their own; a refusal here just means the next call tries again. */
function wake(ctx: AudioContext): void {
  if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
}

function buildGraph(level: number): Graph {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -4, knee: 3, ratio: 20, attack: 0.002, release: 0.12 });
  // The compressor adds its own make-up gain, so leave headroom after it.
  const ceiling = new GainNode(ctx, { gain: 0.85 });
  limiter.connect(ceiling).connect(ctx.destination);
  const sfx = new GainNode(ctx, { gain: BASE * level });
  const blows = new DynamicsCompressorNode(ctx, BLOWS);
  const trim = new GainNode(ctx, { gain: BLOWS_TRIM });
  blows.connect(trim).connect(sfx).connect(limiter);
  return { ctx, blows, sfx };
}

export function createAudio(): GameAudio {
  let graph: Graph | null = null;
  /** Every take of each effect, in the order they arrive. */
  const effects = new Map<SfxId, AudioBuffer[]>();
  const lastTake = new Map<SfxId, number>();
  const voices: Voice[] = [];
  const lastPlayed = new Map<SfxId, number>();
  /** Kept so that a volume set before unlock still takes effect. */
  let level = 1;

  const fadeAway = (g: Graph, playing: Playing, seconds: number): void => {
    ramp(g.ctx, playing.gain.gain, 0, seconds);
    playing.source.stop(g.ctx.currentTime + seconds);
  };

  const storeTake = (id: SfxId, buffer: AudioBuffer): void => {
    const takes = effects.get(id);
    if (takes) takes.push(buffer);
    else effects.set(id, [buffer]);
  };

  return {
    async unlock() {
      try {
        if (!graph) {
          if (typeof AudioContext === 'undefined') return;
          const g = buildGraph(level);
          graph = g;
          const complain = (error: unknown): void => console.warn('Audio:', error);
          void loadSfx(g.ctx, (id, _take, buffer) => storeTake(id, buffer)).catch(complain);
        }
        if (graph.ctx.state === 'suspended') await graph.ctx.resume();
      } catch (error) {
        console.warn('Audio is unavailable:', error);
      }
    },

    play(id, opts) {
      const g = graph;
      if (!g) return;
      wake(g.ctx);
      const takes = effects.get(id);
      if (!takes) return;
      const now = performance.now();
      if (now - (lastPlayed.get(id) ?? -Infinity) < REPEAT_GAP_MS) return;
      const entry = SFX[id];
      if (voices.length >= MAX_VOICES) {
        const out = giveUp(voices, entry.rank);
        if (out < 0) return;
        // A voice being cut still sounds for a few milliseconds, but no longer counts.
        fadeAway(g, voices.splice(out, 1)[0]!, 0.01);
      }
      lastPlayed.set(id, now);
      const take = pickTake(takes.length, lastTake.get(id) ?? -1, Math.random());
      lastTake.set(id, take);
      const buffer = takes[take]!;
      const jitter = 1 + (Math.random() * 2 - 1) * entry.jitter;
      const rate = Math.max(0.05, (opts?.rate ?? 1) * jitter);
      const source = new AudioBufferSourceNode(g.ctx, { buffer, playbackRate: rate });
      const gain = new GainNode(g.ctx, { gain: Math.max(0, opts?.volume ?? 1) });
      source.connect(gain).connect(g.blows);
      const voice: Voice = { source, gain, menu: id.startsWith('ui'), rank: entry.rank };
      source.onended = () => {
        gain.disconnect();
        const i = voices.indexOf(voice);
        if (i >= 0) voices.splice(i, 1);
      };
      voices.push(voice);
      source.start();
    },

    stopEffects() {
      if (!graph) return;
      for (let i = voices.length - 1; i >= 0; i--) {
        if (!voices[i]!.menu) fadeAway(graph, voices.splice(i, 1)[0]!, STOP_FADE);
      }
    },

    setVolume(value) {
      if (!Number.isFinite(value)) return;
      level = clamp01(value);
      if (graph) ramp(graph.ctx, graph.sfx.gain, BASE * level, 0.03);
    },
  };
}
