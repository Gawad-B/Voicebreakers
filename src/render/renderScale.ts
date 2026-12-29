/** Makes the picture smaller only while the graphics chip is what is slow, and takes back a step that did not help. */
import { BASE_MS, RollingMedian } from './frameStats';

const STEPS = [1, 0.9, 0.8, 0.7, 0.6] as const;
/** The targets never get smaller than this share of the canvas. */
const FLOOR = 0.5;
const WINDOW = 60;
/** A frame is late when it takes this much longer than the rhythm. */
const LATE = 1.15;
const GPU_WINDOW = 30;
const GPU_ENOUGH = 10;
/** Shares of the rhythm: a chip busier than the first explains late frames, one under the second has room for more. */
const BUSY = 0.8;
const ROOMY = 0.7;
/** Seconds a step down has to show that it helps, and how long the next waits if it did not. */
const PROOF = 2;
const PAUSE = 60;
/** Calm seconds before a step up that the chip's time speaks for, and before one that is tried whatever it says. */
const CALM = 5;
const CALM_BLIND = 20;
const LONGEST = 60;
/** A step up taken back within this many seconds failed, and the next one waits twice as long. */
const ON_TRIAL = 10;

export class RenderScale {
  /** The last update took a step back because it did not help: the long frames are not the picture's doing. */
  undone = false;
  private resolution = 1;
  private step = 0;
  private readonly late = new Uint8Array(WINDOW);
  private lateCount = 0;
  private cursor = 0;
  private sinceChange = 0;
  private frames = 0;
  private lates = 0;
  private calm = 0;
  private readonly gpu = new RollingMedian(GPU_WINDOW);
  /** The last step, while it has still to prove itself. */
  private trial: 'down' | 'up' | null = null;
  private lateBefore = 0;
  /** Seconds before another step down. */
  private pause = 0;
  private doubled = 1;

  private readonly hasTimer: boolean;

  constructor(hasTimer: boolean) {
    this.hasTimer = hasTimer;
  }

  /** The chosen resolution and what was taken off it because frames came late. */
  get scale(): number {
    return this.at(this.step);
  }

  /** A new resolution starts from the top again. */
  setResolution(resolution: number): void {
    if (resolution === this.resolution) return;
    this.resolution = resolution;
    this.restart();
  }

  /** Gives back what late frames took off. */
  restart(): void {
    this.move(-this.step);
    this.trial = null;
    this.pause = 0;
    this.doubled = 1;
  }

  pushGpu(ms: number): void {
    this.gpu.push(ms);
  }

  /** `rhythmMs` is the time one picture is allowed. Returns true when the scale changed. */
  update(frameMs: number, rhythmMs = BASE_MS): boolean {
    const dt = frameMs / 1000;
    this.sinceChange += dt;
    this.pause -= dt;
    this.undone = false;
    const late = frameMs > rhythmMs * LATE ? 1 : 0;
    this.lateCount += late - this.late[this.cursor]!;
    this.late[this.cursor] = late;
    this.cursor = (this.cursor + 1) % WINDOW;
    this.frames++;
    this.lates += late;
    const overloaded = this.lateCount > WINDOW / 5;
    this.calm = overloaded ? 0 : this.calm + dt;

    if (this.trial === 'down') {
      if (this.sinceChange < PROOF) return false;
      this.trial = null;
      if (!this.helped(rhythmMs)) {
        this.undone = true;
        this.pause = PAUSE;
        return this.move(-1);
      }
    } else if (this.trial === 'up' && this.sinceChange >= ON_TRIAL) {
      this.trial = null;
      this.doubled = 1;
    }
    if (this.sinceChange < 1) return false;
    if (overloaded) return this.down(rhythmMs);
    if (this.step === 0) return false;
    const asked = this.hasTimer && this.calm >= Math.min(LONGEST, CALM * this.doubled) && this.roomFor(rhythmMs);
    if (!asked && this.calm < Math.min(LONGEST, CALM_BLIND * this.doubled)) return false;
    this.move(-1);
    this.trial = 'up';
    return true;
  }

  private down(rhythmMs: number): boolean {
    const failed = this.trial === 'up';
    if (this.step === STEPS.length - 1 || this.scale <= FLOOR || (this.pause > 0 && !failed)) return false;
    if (this.hasTimer && !(this.gpu.count >= GPU_ENOUGH && this.gpu.median > BUSY * rhythmMs)) return false;
    if (failed) this.doubled = Math.min(2 * this.doubled, LONGEST / CALM);
    this.lateBefore = this.lateCount / Math.min(this.frames, WINDOW);
    this.move(1);
    this.trial = 'down';
    return true;
  }

  /**
   * Fewer late frames. Or a chip that by itself still takes longer than the rhythm: then one step was not enough to
   * show in the frames, and says nothing against it.
   */
  private helped(rhythmMs: number): boolean {
    if (this.lates / this.frames < 0.8 * this.lateBefore) return true;
    return this.hasTimer && this.gpu.count >= GPU_ENOUGH && this.gpu.median > rhythmMs;
  }

  private at(step: number): number {
    return Math.max(FLOOR, this.resolution * STEPS[step]!);
  }

  /** The chip's time grows with the number of pixels. */
  private roomFor(rhythmMs: number): boolean {
    if (this.gpu.count < GPU_ENOUGH) return false;
    const grown = this.at(this.step - 1) / this.scale;
    return this.gpu.median * grown * grown < ROOMY * rhythmMs;
  }

  private move(by: number): boolean {
    this.step += by;
    this.sinceChange = 0;
    this.frames = 0;
    this.lates = 0;
    this.calm = 0;
    this.late.fill(0);
    this.lateCount = 0;
    this.gpu.clear();
    return true;
  }
}
