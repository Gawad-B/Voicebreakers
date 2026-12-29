/** Playback on a stand-in for the browser's audio: what stops and what gives way. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../../src/audio/audio';
import type { SfxId } from '../../src/core/contracts';

vi.mock('../../src/audio/sfxFiles', () => ({
  loadSfx: async (_ctx: unknown, onTake: (id: string, take: number, buffer: object) => void): Promise<void> => {
    for (const id of ['ultBoom', 'hitHeavy', 'hitLight', 'counter', 'uiConfirm', 'tick', 'jump', 'dash']) onTake(id, 0, { id });
  },
}));
class Node {
  readonly gain = { value: 1, cancelScheduledValues: () => {}, setValueAtTime: () => {}, linearRampToValueAtTime: () => {} };
  constructor(_ctx?: unknown, readonly options: { gain?: number; threshold?: number } = {}) {
    if (options.gain !== undefined) this.gain.value = options.gain;
  }
  next: unknown = null;
  connect<T>(next: T): T {
    this.next = next;
    return next;
  }
  disconnect(): void {}
}
const started: Source[] = [];
class Source extends Node {
  stopsAt = -1;
  onended: (() => void) | null = null;
  readonly buffer: { id?: SfxId };
  constructor(_ctx: unknown, options: { buffer: { id?: SfxId } }) {
    super();
    this.buffer = options.buffer;
  }
  start(): void { started.push(this); }
  stop(at: number): void { this.stopsAt = at; }
}
class Context {
  state = 'running';
  currentTime = 5;
  sampleRate = 48000;
  destination = new Node();
}

beforeEach(() => {
  started.length = 0;
  const parts = { AudioContext: Context, DynamicsCompressorNode: Node, GainNode: Node, AudioBufferSourceNode: Source };
  for (const [name, part] of Object.entries(parts)) vi.stubGlobal(name, part);
  // Far enough apart that no effect counts as a repeat.
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 100));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('stops the effects of a fight in a short fade, not the menus, and mutes nothing', async () => {
  const audio = createAudio();
  await audio.unlock();
  audio.play('ultBoom');
  audio.play('uiConfirm');
  audio.stopEffects();
  const [boom, confirm] = started;
  expect(boom!.stopsAt).toBeGreaterThan(5.02);
  expect(boom!.stopsAt).toBeLessThan(5.15);
  expect(confirm!.stopsAt).toBe(-1);
  audio.play('hitHeavy');
  expect(started).toHaveLength(3);
  expect(started[2]!.stopsAt).toBe(-1);
});

it('sends an effect through the levels the recordings were set for', async () => {
  const audio = createAudio();
  audio.setVolume(0.5);
  await audio.unlock();
  audio.play('hitHeavy', { volume: 0.8 });
  const path: Node[] = [];
  for (let at: unknown = started[0]; at instanceof Node; at = at.next) path.push(at);
  const show = path.slice(1, -1).map((n) => n.options.threshold ?? Number(n.gain.value.toFixed(3)));
  // Its own volume, the blows' compressor and its trim, half of 0.9, the limiter, the ceiling.
  expect(show).toEqual([0.8, -5, 0.772, 0.45, -4, 0.85]);
});

it('has nothing to stop before the first press', () => {
  expect(() => createAudio().stopEffects()).not.toThrow();
});

describe('when too many play at once', () => {
  const cut = (): SfxId[] => started.filter((s) => s.stopsAt >= 0).map((s) => s.buffer.id!);
  const playing = async (...ids: SfxId[]) => {
    const audio = createAudio();
    await audio.unlock();
    for (const id of ids) audio.play(id);
    return audio;
  };
  const many = (id: SfxId, count: number): SfxId[] => Array.from({ length: count }, () => id);

  it('gives up the oldest voice of the lowest rank', async () => {
    const audio = await playing('counter', 'hitHeavy', 'jump', 'dash', ...many('hitLight', 20));
    audio.play('hitHeavy');
    expect(cut()).toEqual(['jump']);
    audio.play('hitHeavy');
    expect(cut()).toEqual(['jump', 'dash']);
    audio.play('hitHeavy');
    expect(cut()).toEqual(['hitHeavy', 'jump', 'dash']);
  });

  it('cuts no menu sound and no rank 2 sound for a rank 0 one', async () => {
    const audio = await playing('uiConfirm', ...many('counter', 22), 'tick');
    audio.play('jump');
    expect(cut()).toEqual(['tick']);
    audio.play('jump');
    expect(cut()).toEqual(['tick', 'jump']);
  });

  it('leaves a rank 0 sound unheard when nothing may give way', async () => {
    const audio = await playing(...many('counter', 24));
    audio.play('jump');
    expect(started).toHaveLength(24);
    audio.play('hitHeavy');
    expect(cut()).toEqual(['counter']);
  });
});
