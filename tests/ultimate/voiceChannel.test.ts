import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { captureMic } from '../../src/ultimate/mic';
import { loadSpeech } from '../../src/ultimate/speech';
import { VoiceChannel } from '../../src/ultimate/voiceChannel';

vi.mock('../../src/ultimate/mic');
vi.mock('../../src/ultimate/speech');

interface FakeMic { /** One chunk of sound arrives. */ send(): void; dispose: Mock<() => void> }

const page = { hidden: false };
let mics: FakeMic[] = [];
let speeches: { dispose: Mock<() => void> }[] = [];
/** Whom each session listens for. */
let openedFor: string[] = [];
/** Whether the recogniser answers the sound it is given. The answer to a silent room is an empty one. */
let answering = true;

function microphone() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn(() => {}) });
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  return { track, device: { stream: stream as unknown as MediaStream } };
}

/** A channel whose mic is on and being listened to. */
async function listening(device = microphone().device): Promise<VoiceChannel> {
  const voice = new VoiceChannel();
  await voice.prepare(device);
  voice.start('tamsin');
  return voice;
}

/** Lets time pass, with ten chunks a second from the newest mic or with none. */
async function pass(seconds: number, sound: boolean): Promise<void> {
  for (let i = 0; i < seconds * 10; i++) {
    if (sound) mics.at(-1)!.send();
    await vi.advanceTimersByTimeAsync(100);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('document', page);
  page.hidden = false;
  answering = true;
  mics = [];
  speeches = [];
  openedFor = [];
  vi.mocked(captureMic).mockImplementation(async (_stream, onChunk) => {
    const mic: FakeMic = { send: () => onChunk(new Float32Array(1600)), dispose: vi.fn(() => {}) };
    mics.push(mic);
    return { sampleRate: 16_000, preRoll: () => [], resume: () => {}, dispose: mic.dispose };
  });
  vi.mocked(loadSpeech).mockImplementation(async () => {
    const dispose = vi.fn(() => {});
    speeches.push({ dispose });
    return {
      dispose,
      open: (fighter, _rate, onHeard) => {
        openedFor.push(fighter);
        return {
          feed: () => { if (answering) onHeard({ final: false, text: '' }); },
          flush: () => {},
          close: () => {},
        };
      },
    };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the mic side', () => {
  it('listens for the word of whoever it was started for', async () => {
    const voice = await listening();
    voice.start('juno');
    expect(openedFor).toEqual(['tamsin', 'juno']);
  });

  it('stays ready in a silent room', async () => {
    const voice = await listening();
    await pass(10, true);
    expect(voice.status).toBe('ready');
  });

  it('fails after 4 s without any sound arriving, and lets the mic go', async () => {
    const { device, track } = microphone();
    const voice = await listening(device);
    await pass(4, false);
    expect(voice.status).toBe('ready');
    await pass(0.5, false);
    expect(voice.status).toBe('failed');
    expect(mics[0]!.dispose).toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('builds a new capture on Retry, and listens on', async () => {
    const voice = await listening();
    await pass(5, false);
    expect(voice.needsDevice).toBe(true);
    await voice.prepare(microphone().device);
    expect(voice.status).toBe('ready');
    expect(mics).toHaveLength(2);
    // The model was fine and is kept.
    expect(speeches).toHaveLength(1);
    expect(speeches[0]!.dispose).not.toHaveBeenCalled();
    await pass(3, true);
    expect(voice.status).toBe('ready');
    await pass(5, false);
    expect(voice.status).toBe('failed');
  });

  it('fails after 4 s of sound without an answer, and ends the recogniser', async () => {
    const voice = await listening();
    answering = false;
    await pass(4, true);
    expect(voice.status).toBe('ready');
    await pass(0.5, true);
    expect(voice.status).toBe('failed');
    expect(speeches[0]!.dispose).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('loads a new recogniser on Retry, and keeps the mic', async () => {
    const voice = await listening();
    answering = false;
    await pass(5, true);
    answering = true;
    expect(voice.needsDevice).toBe(false);
    await voice.prepare();
    expect(voice.status).toBe('ready');
    expect(speeches).toHaveLength(2);
    expect(mics).toHaveLength(1);
    await pass(5, true);
    expect(voice.status).toBe('ready');
  });

  it('does not take a page that stood still for a dead recogniser', async () => {
    const voice = await listening();
    answering = false;
    // Ten seconds of sound that all arrive at once, before any answer can.
    for (let i = 0; i < 100; i++) mics[0]!.send();
    await pass(2, true);
    answering = true;
    await pass(4, true);
    expect(voice.status).toBe('ready');
  });

  it('counts only the time in which it listens in view', async () => {
    const voice = await listening();
    await pass(3, false);
    page.hidden = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(voice.status).toBe('ready');
    page.hidden = false;
    voice.stop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(voice.status).toBe('ready');
    voice.start('juno');
    voice.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(voice.status).toBe('off');
  });

  it('is ready again after the mic was unplugged and Retry found it', async () => {
    const { device, track } = microphone();
    const voice = await listening(device);
    track.dispatchEvent(new Event('ended'));
    expect(voice.status).toBe('off');
    expect(voice.needsDevice).toBe(true);
    await voice.prepare(microphone().device);
    expect(voice.status).toBe('ready');
    expect(mics).toHaveLength(2);
  });

  it('leaves nothing running when it is disposed while loading', async () => {
    const { device, track } = microphone();
    const voice = new VoiceChannel();
    const prepared = voice.prepare(device);
    voice.dispose();
    await prepared;
    expect(voice.status).toBe('off');
    expect(vi.mocked(loadSpeech).mock.lastCall![0].aborted).toBe(true);
    expect(mics[0]!.dispose).toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
