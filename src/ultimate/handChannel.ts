/** Camera to sign reading: the video element, the tracker and the hold rule. */
import type { DeviceStatus, SignReading } from '../core/contracts';
import type { FighterId } from '../core/types';
import { stopTracks, type DeviceResult } from './devices';
import { loadHandTracker, READS_PER_SECOND, type HandFrame, type HandTracker } from './handTracker';
import { SignHold } from './rules';
import { checkSign, NO_HAND, SIGN_OF } from './signs';

/** While the camera sends no pictures, a look every half second finds out whether that has lasted too long. */
const LOOK_MS = 500;
/** 4 s. Counted in looks and not in time, so that sleep or a stalled page is not a wait. */
const MAX_LOOKS = 8;

export class HandChannel {
  status: DeviceStatus = 'off';
  readonly video = document.createElement('video');
  reading: SignReading = { ok: false, progress: 0, hint: NO_HAND, hands: [] };
  private stream: MediaStream | null = null;
  private tracker: HandTracker | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private wait: ReturnType<typeof setInterval> | undefined;
  private target: FighterId = 'tamsin';
  private session = 0;
  private readonly life = new AbortController();
  private readonly hold = new SignHold();

  constructor() {
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;
  }

  get needsDevice(): boolean {
    return !this.stream;
  }

  /** Takes the device if one was just asked for, then loads the model if it is not loaded. */
  async prepare(device?: DeviceResult): Promise<void> {
    if (device && 'status' in device) this.status = device.status;
    else if (device) this.attach(device.stream);
    if (!this.stream) return;
    // Only the camera was missing: the tracker outlives an unplugged one.
    if (this.tracker) {
      this.status = 'ready';
      return;
    }
    this.status = 'loading';
    const { signal } = this.life;
    try {
      const tracker = await loadHandTracker((frame) => this.receive(frame), (why) => this.crashed(why), signal);
      if (signal.aborted) return;
      this.tracker = tracker;
      // The camera may have been unplugged while the model loaded.
      if (this.stream) this.status = 'ready';
    } catch (error) {
      if (signal.aborted) return;
      console.warn('hand tracker did not load', error);
      this.status = 'failed';
    }
  }

  private attach(stream: MediaStream): void {
    if (this.life.signal.aborted) return stopTracks(stream);
    this.stopWaiting();
    this.stream = stream;
    this.video.srcObject = stream;
    void this.video.play().catch(() => {});
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    // Only the camera in use has a say.
    const on = (type: 'ended' | 'mute' | 'unmute', then: () => void) =>
      track.addEventListener(type, () => { if (this.stream === stream) then(); });
    on('ended', () => this.loseCamera('off'));
    on('mute', () => this.waitForPictures());
    on('unmute', () => this.stopWaiting());
    if (track.muted) this.waitForPictures();
  }

  /** Lets go of the camera, so that Retry asks for it again. */
  private loseCamera(status: DeviceStatus): void {
    this.stopWaiting();
    stopTracks(this.stream);
    this.stream = null;
    this.status = status;
  }

  /** The browser calls a camera muted that is on but sends no pictures. Often that passes by itself. */
  private waitForPictures(): void {
    let looks = 0;
    this.wait ??= setInterval(() => {
      if (document.hidden) return;
      looks += 1;
      // While the model loads, Retry could do nothing yet.
      if (looks < MAX_LOOKS || this.status === 'loading') return;
      console.warn('the camera stopped sending pictures');
      this.loseCamera('failed');
    }, LOOK_MS);
  }

  private stopWaiting(): void {
    clearInterval(this.wait);
    this.wait = undefined;
  }

  /** The worker is gone. The camera stays on, and Retry loads a new worker. */
  private crashed(why: string): void {
    console.warn('hand tracker stopped:', why);
    this.tracker = null;
    this.status = 'failed';
  }

  start(fighter: FighterId): void {
    this.stop();
    this.target = fighter;
    this.session += 1;
    this.hold.reset();
    this.reading = { ok: false, progress: 0, hint: NO_HAND, hands: [] };
    this.timer = setInterval(() => this.capture(), 1000 / READS_PER_SECOND);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private capture(): void {
    // A wait in a hidden tab says nothing about the tracker.
    if (!this.tracker || !this.stream || document.hidden) return;
    // Taking the element out of the page pauses it.
    if (this.video.paused) void this.video.play().catch(() => {});
    this.tracker.read(this.video, this.session);
  }

  private receive({ hands, aspect, session }: HandFrame): void {
    if (session !== this.session || this.timer === undefined) return;
    const check = checkSign(hands, aspect, SIGN_OF[this.target]);
    this.hold.update(check.match, performance.now() / 1000);
    const { ok, progress } = this.hold;
    this.reading = { ok, progress, hint: ok ? 'Got it' : check.hint, hands };
  }

  dispose(): void {
    this.life.abort();
    this.stop();
    this.tracker = null;
    this.loseCamera('off');
    this.video.srcObject = null;
  }
}
