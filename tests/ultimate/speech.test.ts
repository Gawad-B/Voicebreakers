import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIGHTERS } from '../../src/sim/fighters';
import { PHRASES } from '../../src/ultimate/phrases';
import { loadSpeech } from '../../src/ultimate/speech';

/** Stands in for the library's model. Its own terminate() is left out, because it cannot be relied on. */
const { FakeModel, models } = vi.hoisted(() => {
  type Message = { event: string; result?: boolean };
  class FakeModel {
    readonly worker = Object.assign(new EventTarget(), { terminate: vi.fn(() => {}) });
    private readonly listeners = new Map<string, (message: Message) => void>();

    /** The grammar of each recogniser that was made. */
    readonly grammars: string[] = [];
    readonly KaldiRecognizer: new (rate: number, grammar: string) => unknown;

    constructor() {
      models.push(this);
      const { grammars } = this;
      this.KaldiRecognizer = class {
        constructor(_rate: number, grammar: string) {
          grammars.push(grammar);
        }
        setWords(): void {}
        on(): void {}
      };
    }

    on(event: string, listener: (message: Message) => void): void {
      this.listeners.set(event, listener);
    }

    say(event: string, result?: boolean): void {
      this.listeners.get(event)?.({ event, result });
    }
  }
  const models: FakeModel[] = [];
  return { FakeModel, models };
});

// The real package is a UMD bundle, whose exports arrive as `default`.
vi.mock('vosk-browser', () => ({ default: { Model: FakeModel } }));

/** Starts a load and waits until its worker exists. */
async function start(signal = new AbortController().signal) {
  const loading = loadSpeech(signal);
  // A test may look at the failure later than it happens.
  loading.catch(() => {});
  await vi.waitFor(() => expect(models).toHaveLength(1));
  return { loading, model: models[0]! };
}

const FAILURES: Record<string, (model: InstanceType<typeof FakeModel>) => void> = {
  'says that it could not': (model) => model.say('load', false),
  'reports an error': (model) => model.say('error'),
  dies: (model) => model.worker.dispatchEvent(new Event('error')),
};

beforeEach(() => {
  vi.useFakeTimers();
  models.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('loading the voice model', () => {
  it('keeps the worker until the end', async () => {
    const life = new AbortController();
    const { loading, model } = await start(life.signal);
    model.say('load', true);
    await loading;
    expect(model.worker.terminate).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    life.abort();
    expect(model.worker.terminate).toHaveBeenCalled();
  });

  it('listens for the fighter\'s word among everyday words, without [unk]', async () => {
    const { loading, model } = await start();
    model.say('load', true);
    const speech = await loading;
    speech.open('tamsin', 16_000, () => {}, () => {});
    speech.open('juno', 16_000, () => {}, () => {});
    const [tamsin, juno] = model.grammars.map((g) => JSON.parse(g) as string[]);
    expect(tamsin![0]).toBe('真夜中');
    expect(juno![0]).toBe('マグマ');
    expect(juno!.slice(1)).toEqual(tamsin!.slice(1));
    expect(tamsin).toContain('はい');
    expect(tamsin).not.toContain('マグマ');
    expect(tamsin).not.toContain('[unk]');
    // Drawn-out shouts turned into these two.
    for (const word of ['待って', 'ユー']) expect(tamsin).not.toContain(word);
  });

  it('ends the worker on dispose', async () => {
    const { loading, model } = await start();
    model.say('load', true);
    (await loading).dispose();
    expect(model.worker.terminate).toHaveBeenCalled();
  });

  for (const [what, happen] of Object.entries(FAILURES)) {
    it(`ends a worker that ${what}`, async () => {
      const { loading, model } = await start();
      happen(model);
      await expect(loading).rejects.toThrow('failed to load');
      expect(model.worker.terminate).toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });
  }

  it('ends a worker that takes longer than 90 s', async () => {
    const { loading, model } = await start();
    await vi.advanceTimersByTimeAsync(89_000);
    expect(model.worker.terminate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(loading).rejects.toThrow('timed out');
    expect(model.worker.terminate).toHaveBeenCalled();
  });

  it('ends the worker when the game lets go of it while it loads', async () => {
    const life = new AbortController();
    const { loading, model } = await start(life.signal);
    life.abort();
    await expect(loading).rejects.toThrow();
    expect(model.worker.terminate).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts no worker once the game has let go', async () => {
    const life = new AbortController();
    const loading = loadSpeech(life.signal);
    life.abort();
    await expect(loading).rejects.toThrow();
    expect(models).toHaveLength(0);
  });
});

it('listens for the word that the screens show', () => {
  for (const { id, ultKanji, ultRomaji } of Object.values(FIGHTERS)) {
    expect(PHRASES[id]).toEqual({ word: ultKanji, kanji: ultKanji, romaji: ultRomaji });
  }
});
