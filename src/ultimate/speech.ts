/** The voice model and its recognising sessions. vosk-browser is imported late to keep the first download small. */
import type { Model } from 'vosk-browser';
import type { Heard } from './rules';
import type { FighterId } from '../core/types';
import { PHRASES } from './phrases';
import { MODEL_URL, readingParts, type BytesMessage } from './voiceParts';

export interface SpeechSession {
  /** `samples` are -1..1. */
  feed(samples: Float32Array, sampleRate: number): void;
  /** Ends the utterance now, so that its final result arrives. */
  flush(): void;
  close(): void;
}

export interface Speech {
  /** Listens for this fighter's word. */
  open(fighter: FighterId, sampleRate: number, onHeard: (heard: Heard) => void, onError: () => void): SpeechSession;
  dispose(): void;
}

/** Counted anew whenever bytes arrive, so a slow connection may take as long as it needs. */
const STALL_MS = 60_000;
/** After the last byte the worker unpacks, stores and builds the model, and says nothing until it is done. */
const UNPACK_MS = 90_000;

/**
 * What else the model may hear. Without `[unk]` it must choose, and everyday words catch what is not the shout;
 * `[unk]` swallowed foreign accents. 待って and ユー are left out on purpose: drawn-out shouts turned into them.
 */
const FILLERS = ['はい', 'いいえ', 'ちょっと', '何', 'これ', 'それ', '大丈夫', 'ありがとう', 'すごい', 'うん', 'お前', '友達', '本当',
  'ください', 'です', 'ノー', 'イエス', 'オーケー', 'ワン', 'ツー', 'レディー'];

function loaded(model: Model, worker: Worker, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => reject(new Error('voice model timed out')), ms);
    };
    // A copy the browser has stored sends no bytes at all.
    wait(UNPACK_MS);
    const settle = (ok: boolean) => {
      clearTimeout(timer);
      if (ok) resolve();
      else reject(new Error('voice model failed to load'));
    };
    model.on('load', (m) => settle(m.event === 'load' && m.result));
    model.on('error', () => settle(false));
    worker.addEventListener('error', () => settle(false));
    worker.addEventListener('message', ({ data }: MessageEvent<Partial<BytesMessage> | undefined>) => {
      // The library also sends messages without data.
      if (data?.left !== undefined) wait(data.left > 0 ? STALL_MS : UNPACK_MS);
    });
    signal.addEventListener('abort', () => settle(false));
  });
}

/** `signal` ends the worker, loaded or not. */
export async function loadSpeech(signal: AbortSignal): Promise<Speech> {
  // The package is a UMD bundle, which some bundlers expose only through `default`.
  const module: typeof import('vosk-browser') & { default?: typeof import('vosk-browser') } = await import('vosk-browser');
  signal.throwIfAborted();
  const lib = module.default ?? module;
  const { made: model, release } = readingParts(() => new lib.Model(MODEL_URL));
  // The library's own terminate() only asks the worker to stop, and one without a finished model never does.
  const worker: Worker = model['worker'];
  const dispose = () => worker.terminate();
  signal.addEventListener('abort', dispose);
  try {
    await loaded(model, worker, signal);
  } catch (error) {
    dispose();
    throw error;
  } finally {
    release();
  }
  return {
    open(fighter, sampleRate, onHeard, onError) {
      const grammar = JSON.stringify([PHRASES[fighter].word, ...FILLERS]);
      const recognizer = new model.KaldiRecognizer(sampleRate, grammar);
      recognizer.setWords(true);
      recognizer.on('partialresult', (m) => {
        if (m.event === 'partialresult') onHeard({ final: false, text: m.result.partial });
      });
      recognizer.on('result', (m) => {
        if (m.event === 'result') onHeard({ final: true, text: m.result.text, words: m.result.result ?? [] });
      });
      recognizer.on('error', onError);
      return {
        // The library takes the buffer it is given, and the caller may still need its own.
        feed: (samples, rate) => recognizer.acceptWaveformFloat(samples.slice(), rate),
        flush: () => recognizer.retrieveFinalResult(),
        close: () => recognizer.remove(),
      };
    },
    dispose,
  };
}
