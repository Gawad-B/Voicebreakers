const STEP = 1 / 60;
const MAX_STEPS = 4;
const MAX_FRAME_MS = 250;

export interface LoopHandle {
  timeScale: number;
  stop(): void;
}

export interface LoopCallbacks {
  step(): void;
  render(alpha: number, dt: number, frameMs: number): void;
  /** A step or a render threw. The loop has stopped and does not start again. */
  onError?(error: unknown): void;
}

export function startLoop(cb: LoopCallbacks): LoopHandle {
  let last: number | null = null;
  let pending = 0;
  let request = 0;
  let stopped = false;

  const handle: LoopHandle = {
    timeScale: 1,
    stop(): void {
      stopped = true;
      cancelAnimationFrame(request);
    },
  };

  const frame = (now: number): void => {
    if (stopped) return;
    const frameMs = last === null ? STEP * 1000 : now - last;
    last = now;
    const dt = (Math.min(frameMs, MAX_FRAME_MS) / 1000) * handle.timeScale;
    pending += dt;
    let steps = 0;
    try {
      // The tolerance keeps a 60 Hz display from alternating between zero and two steps.
      while (pending >= STEP - 1e-6 && steps < MAX_STEPS) {
        cb.step();
        pending -= STEP;
        steps++;
      }
      if (pending >= STEP) pending = 0;
      cb.render(Math.min(1, Math.max(0, pending / STEP)), dt, frameMs);
    } catch (error) {
      handle.stop();
      if (!cb.onError) throw error;
      cb.onError(error);
    }
    if (!stopped) request = requestAnimationFrame(frame);
  };

  request = requestAnimationFrame(frame);
  return handle;
}
