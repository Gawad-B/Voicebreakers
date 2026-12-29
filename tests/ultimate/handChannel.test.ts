import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HandChannel } from '../../src/ultimate/handChannel';

/** Stands in for the hand worker, and answers every frame in the way `answer` says. */
class FakeWorker {
  static made: FakeWorker[] = [];
  static loads = true;
  static answer: 'hands' | 'missed' | 'nothing' = 'hands';
  onmessage: ((event: { data: unknown }) => void) | null = null;
  readonly terminate = vi.fn(() => {});
  frames = 0;

  constructor() {
    FakeWorker.made.push(this);
  }

  postMessage(message: { type: string; session?: number }): void {
    if (message.type === 'init') {
      if (FakeWorker.loads) this.say({ type: 'ready' });
      return;
    }
    this.frames += 1;
    if (FakeWorker.answer === 'hands') this.say({ type: 'hands', hands: [], aspect: 4 / 3, session: message.session });
    if (FakeWorker.answer === 'missed') this.say({ type: 'missed' });
  }

  /** Later and not inside the call, as from a real worker. */
  say(data: unknown): void {
    void Promise.resolve().then(() => this.onmessage?.({ data }));
  }
}

const page = {
  hidden: false,
  createElement: () => ({ videoWidth: 640, videoHeight: 480, readyState: 4, HAVE_CURRENT_DATA: 2, paused: false, play: async () => {} }),
};

function camera(muted = false) {
  const track = Object.assign(new EventTarget(), { muted, stop: vi.fn(() => {}) });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  return { track, device: { stream: stream as unknown as MediaStream } };
}

/** What the browser does when a camera stops sending pictures, and when it sends them again. */
function announce(track: ReturnType<typeof camera>['track'], type: 'mute' | 'unmute'): void {
  track.muted = type === 'mute';
  track.dispatchEvent(new Event(type));
}

/** A channel whose camera is on and being read. */
async function reading(device = camera().device): Promise<HandChannel> {
  const hands = new HandChannel();
  await hands.prepare(device);
  hands.start('tamsin');
  return hands;
}

const seconds = (s: number) => vi.advanceTimersByTimeAsync(s * 1000);
/** 84 ms is a little over the time between two reads. */
const frames = (count: number) => vi.advanceTimersByTimeAsync(count * 84);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  FakeWorker.made = [];
  FakeWorker.loads = true;
  FakeWorker.answer = 'hands';
  page.hidden = false;
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('document', page);
  vi.stubGlobal('createImageBitmap', async () => ({ close: () => {} }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the camera side', () => {
  it('is ready again after the camera was unplugged and Retry found it', async () => {
    const hands = new HandChannel();
    const { device, track } = camera();
    await hands.prepare(device);
    expect(hands.status).toBe('ready');
    track.dispatchEvent(new Event('ended'));
    expect(hands.status).toBe('off');
    expect(hands.needsDevice).toBe(true);
    // The recogniser says so while the browser is asked.
    hands.status = 'asking';
    await hands.prepare(camera().device);
    expect(hands.status).toBe('ready');
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('stays ready while its frames are answered', async () => {
    const hands = await reading();
    await seconds(10);
    expect(hands.status).toBe('ready');
    expect(FakeWorker.made[0]!.frames).toBeGreaterThan(100);
  });

  it('fails after 4 s without an answer to a frame', async () => {
    const hands = await reading();
    FakeWorker.answer = 'nothing';
    await seconds(4);
    expect(hands.status).toBe('ready');
    await seconds(0.2);
    expect(hands.status).toBe('failed');
    expect(FakeWorker.made[0]!.terminate).toHaveBeenCalled();
  });

  it('fails after ten failed reads in a row, and not before', async () => {
    const hands = await reading();
    FakeWorker.answer = 'missed';
    await frames(9);
    FakeWorker.answer = 'hands';
    await frames(1);
    FakeWorker.answer = 'missed';
    await frames(9);
    expect(hands.status).toBe('ready');
    await frames(1);
    expect(hands.status).toBe('failed');
  });

  it('counts a picture that could not be taken as a failed read', async () => {
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('no picture'); });
    const hands = await reading();
    await frames(9);
    expect(hands.status).toBe('ready');
    await frames(1);
    expect(hands.status).toBe('failed');
  });

  it('counts only the time in which it reads', async () => {
    const hands = await reading();
    FakeWorker.answer = 'nothing';
    await seconds(3);
    page.hidden = true;
    await seconds(20);
    page.hidden = false;
    hands.stop();
    expect(vi.getTimerCount()).toBe(0);
    await seconds(60);
    expect(hands.status).toBe('ready');
    hands.start('juno');
    await seconds(0.9);
    expect(hands.status).toBe('ready');
    await seconds(0.3);
    expect(hands.status).toBe('failed');
  });

  it('loads a new worker on Retry and reads on', async () => {
    const hands = await reading();
    FakeWorker.made[0]!.say({ type: 'error', message: 'the graphics stopped' });
    await frames(1);
    expect(hands.status).toBe('failed');
    // The camera itself is fine and is not asked for again.
    expect(hands.needsDevice).toBe(false);
    await hands.prepare();
    expect(hands.status).toBe('ready');
    await frames(3);
    expect(FakeWorker.made).toHaveLength(2);
    expect(FakeWorker.made[1]!.frames).toBeGreaterThan(0);
  });

  it('gives up on a worker that does not load in 180 s', async () => {
    FakeWorker.loads = false;
    const hands = new HandChannel();
    const prepared = hands.prepare(camera().device);
    await seconds(179);
    expect(hands.status).toBe('loading');
    await seconds(1);
    await prepared;
    expect(hands.status).toBe('failed');
    expect(FakeWorker.made[0]!.terminate).toHaveBeenCalled();
  });

  it('leaves nothing running when it is disposed while loading', async () => {
    FakeWorker.loads = false;
    const hands = new HandChannel();
    const { device, track } = camera();
    const prepared = hands.prepare(device);
    hands.dispose();
    await prepared;
    expect(hands.status).toBe('off');
    expect(FakeWorker.made[0]!.terminate).toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a camera that stays on but sends no pictures', () => {
  it('fails after 4 s, is let go and is no longer read', async () => {
    const { device, track } = camera();
    const hands = await reading(device);
    announce(track, 'mute');
    await seconds(3.9);
    expect(hands.status).toBe('ready');
    await seconds(0.2);
    expect(hands.status).toBe('failed');
    expect(track.stop).toHaveBeenCalled();
    const worker = FakeWorker.made[0]!;
    const before = worker.frames;
    await seconds(5);
    expect(worker.frames).toBe(before);
  });

  it('is opened anew on Retry, and the same worker reads on', async () => {
    const { device, track } = camera();
    const hands = await reading(device);
    announce(track, 'mute');
    await seconds(4.1);
    expect(hands.needsDevice).toBe(true);
    await hands.prepare(camera().device);
    const worker = FakeWorker.made[0]!;
    const before = worker.frames;
    await seconds(10);
    expect(hands.status).toBe('ready');
    expect(worker.frames).toBeGreaterThan(before + 100);
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('goes on as before when the pictures come back in time', async () => {
    const { device, track } = camera();
    const hands = await reading(device);
    announce(track, 'mute');
    await seconds(3.9);
    announce(track, 'unmute');
    await seconds(10);
    expect(hands.status).toBe('ready');
    expect(track.stop).not.toHaveBeenCalled();
    // The next time counts from zero.
    announce(track, 'mute');
    await seconds(3.9);
    expect(hands.status).toBe('ready');
    await seconds(0.2);
    expect(hands.status).toBe('failed');
  });

  it('counts from its arrival if it came without pictures, being read or not', async () => {
    const hands = new HandChannel();
    await hands.prepare(camera(true).device);
    await seconds(3.9);
    expect(hands.status).toBe('ready');
    await seconds(0.2);
    expect(hands.status).toBe('failed');
  });

  it('does not count the time out of view', async () => {
    const { device, track } = camera();
    const hands = await reading(device);
    announce(track, 'mute');
    await seconds(3);
    page.hidden = true;
    await seconds(20);
    expect(hands.status).toBe('ready');
    page.hidden = false;
    await seconds(0.9);
    expect(hands.status).toBe('ready');
    await seconds(0.3);
    expect(hands.status).toBe('failed');
  });

  it('is not given up before the model has loaded, when Retry could do nothing yet', async () => {
    FakeWorker.loads = false;
    const hands = new HandChannel();
    const prepared = hands.prepare(camera(true).device);
    await seconds(10);
    expect(hands.status).toBe('loading');
    FakeWorker.made[0]!.say({ type: 'ready' });
    await prepared;
    await seconds(0.5);
    expect(hands.status).toBe('failed');
    expect(hands.needsDevice).toBe(true);
  });

  // Without `start` the wait is the only timer.
  it('counts as unplugged, not as broken, when it ends during the wait', async () => {
    const { device, track } = camera(true);
    const hands = new HandChannel();
    await hands.prepare(device);
    await seconds(3);
    expect(vi.getTimerCount()).toBe(1);
    track.dispatchEvent(new Event('ended'));
    expect(vi.getTimerCount()).toBe(0);
    await seconds(5);
    expect(hands.status).toBe('off');
  });

  it('is not held against a new camera', async () => {
    const old = camera(true);
    const hands = new HandChannel();
    await hands.prepare(old.device);
    await seconds(3);
    expect(vi.getTimerCount()).toBe(1);
    await hands.prepare(camera().device);
    expect(vi.getTimerCount()).toBe(0);
    announce(old.track, 'mute');
    await seconds(5);
    expect(hands.status).toBe('ready');
  });

  it('leaves no wait behind on dispose', async () => {
    const hands = new HandChannel();
    await hands.prepare(camera(true).device);
    expect(vi.getTimerCount()).toBe(1);
    hands.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(hands.status).toBe('off');
  });
});
