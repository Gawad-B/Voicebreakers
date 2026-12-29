/** Mic to shout reading: capture, the voice model, the acceptance rule and loudness. */
import type { DeviceStatus, ShoutReading } from '../core/contracts';
import type { FighterId } from '../core/types';
import { stopTracks, type DeviceResult } from './devices';
import { captureMic, type MicCapture } from './mic';
import { LevelMeter, rmsOf, ShoutLatch, type Heard } from './rules';
import { loadSpeech, type Speech, type SpeechSession } from './speech';

/** While the player is listened to, a look every half second finds out whether anything died. */
const LOOK_MS = 500;
/** 4 s. Counted in looks and not in time, so that sleep or a stalled page is not a wait. */
const MAX_LOOKS = 8;

export class VoiceChannel {
  status: DeviceStatus = 'off';
  private stream: MediaStream | null = null;
  private capture: MicCapture | null = null;
  private speech: Speech | null = null;
  private session: SpeechSession | null = null;
  private listening = false;
  private fighter: FighterId = 'tamsin';
  private power = 0;
  private watch: ReturnType<typeof setInterval> | undefined;
  /** Looks since the mic last sent anything. */
  private soundless = 0;
  /** Looks that found new sound, since the recogniser last answered. */
  private unanswered = 0;
  private readonly life = new AbortController();
  private readonly latch = new ShoutLatch();
  private readonly meter = new LevelMeter();

  get needsDevice(): boolean {
    return !this.stream;
  }

  get reading(): ShoutReading {
    const { ok, progress, heard } = this.latch;
    return { ok, progress, heard, level: this.listening && this.capture ? this.meter.level : 0, power: this.power };
  }

  /** Takes the device if one was just asked for, then loads whatever is not loaded. */
  async prepare(device?: DeviceResult): Promise<void> {
    if (device && 'status' in device) this.status = device.status;
    else if (device) this.attach(device.stream);
    const stream = this.stream;
    if (!stream || (this.capture && this.speech)) return;
    this.status = 'loading';
    const results = await Promise.allSettled([this.loadCapture(stream), this.loadModel()]);
    if (this.life.signal.aborted) return;
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) console.warn('voice did not load', failed.reason);
    if (!this.stream) return;
    this.status = failed ? 'failed' : 'ready';
    // A retry can finish while the player is already being listened to.
    if (this.listening) this.openSession();
  }

  private attach(stream: MediaStream): void {
    if (this.life.signal.aborted) return stopTracks(stream);
    this.stream = stream;
    stream.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (this.stream === stream) this.loseMic('off');
    });
  }

  /** Lets go of the mic, so that Retry asks for it again and builds a new capture. */
  private loseMic(status: DeviceStatus): void {
    this.closeSession();
    this.capture?.dispose();
    this.capture = null;
    stopTracks(this.stream);
    this.stream = null;
    this.status = status;
  }

  private async loadCapture(stream: MediaStream): Promise<void> {
    if (this.capture) return;
    const capture = await captureMic(stream, (chunk) => this.receive(chunk));
    if (this.stream !== stream) return capture.dispose();
    this.capture = capture;
  }

  private async loadModel(): Promise<void> {
    this.speech ??= await loadSpeech(this.life.signal);
  }

  start(fighter: FighterId): void {
    this.closeSession();
    this.fighter = fighter;
    this.latch.reset(fighter);
    this.meter.restart(performance.now() / 1000);
    this.power = 0;
    this.listening = true;
    this.capture?.resume();
    this.openSession();
  }

  stop(): void {
    this.listening = false;
    this.closeSession();
  }

  private openSession(): void {
    const { speech, capture } = this;
    if (!speech || !capture || this.session || this.latch.ok) return;
    try {
      const session: SpeechSession = speech.open(
        this.fighter,
        capture.sampleRate,
        // Results still on their way from a closed session are dropped.
        (heard) => { if (this.session === session) this.hear(heard); },
        () => { if (this.session === session) this.broke('it reported an error'); },
      );
      this.session = session;
      this.soundless = 0;
      this.unanswered = 0;
      this.watch = setInterval(() => this.look(), LOOK_MS);
      for (const chunk of capture.preRoll()) session.feed(chunk, capture.sampleRate);
    } catch (error) {
      this.broke(error);
    }
  }

  /** A silent room still sends chunks, and every chunk gets an answer. */
  private look(): void {
    if (document.hidden) return;
    if (this.soundless === 0) this.unanswered += 1;
    this.soundless += 1;
    if (this.soundless > MAX_LOOKS) {
      console.warn('the mic stopped sending sound');
      this.loseMic('failed');
    } else if (this.unanswered > MAX_LOOKS) this.broke('no answer to the sound it was given');
  }

  private closeSession(): void {
    clearInterval(this.watch);
    this.session?.close();
    this.session = null;
  }

  private broke(why: unknown): void {
    console.warn('voice recogniser stopped:', why);
    this.closeSession();
    this.speech?.dispose();
    this.speech = null;
    this.status = 'failed';
  }

  private receive(chunk: Float32Array): void {
    const now = performance.now() / 1000;
    this.meter.add(rmsOf(chunk), now);
    this.soundless = 0;
    if (!this.capture || !this.session) return;
    this.session.feed(chunk, this.capture.sampleRate);
    if (this.latch.flushDue(now)) this.session.flush();
  }

  private hear(heard: Heard): void {
    this.unanswered = 0;
    const now = performance.now() / 1000;
    if (!this.latch.hear(heard, now)) return;
    this.power = this.meter.peak(now);
    this.closeSession();
  }

  dispose(): void {
    this.life.abort();
    this.listening = false;
    this.loseMic('off');
    this.speech = null;
  }
}
