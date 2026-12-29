/** The page's side of the hand-tracking worker. One frame is in flight at most. */
import type { HandPoint } from '../core/contracts';

export interface HandFrame { hands: HandPoint[][]; aspect: number; session: number }

type Reply =
  | { type: 'ready' }
  | { type: 'error'; message: string }
  | { type: 'missed' }
  | ({ type: 'hands' } & HandFrame);

export interface HandTracker {
  /**
   * For calling `READS_PER_SECOND` times a second while the player is being read.
   * Skips the frame if the last one has not come back. `session` returns with the reading.
   */
  read(video: HTMLVideoElement, session: number): void;
}

export const READS_PER_SECOND = 12;
/** Long, because the library does not say how far its 22 MB are, and on a slow connection the voice model arrives beside them. */
const LOAD_TIMEOUT_MS = 180_000;
/** 4 s of skipping for one unanswered frame. Counted in calls and not in time, so that a pause is not a wait. */
const MAX_SKIPPED = 4 * READS_PER_SECOND;
const MAX_MISSED = 10;

/** `onCrash` is for a worker that stops after loading. `signal` ends the worker, loaded or not. */
export function loadHandTracker(
  onFrame: (frame: HandFrame) => void,
  onCrash: (why: string) => void,
  signal: AbortSignal,
): Promise<HandTracker> {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/workers/hand-worker.js', { type: 'module' });
    let busy = false;
    let ready = false;
    let ended = false;
    let skipped = 0;
    let missed = 0;

    const end = () => {
      ended = true;
      clearTimeout(timer);
      worker.terminate();
    };
    const fail = (why: string) => {
      if (ended) return;
      end();
      if (ready) onCrash(why);
      else reject(new Error(why));
    };
    const miss = () => {
      busy = false;
      missed += 1;
      if (missed >= MAX_MISSED) fail(`${missed} failed reads in a row`);
    };
    const timer = setTimeout(() => fail('hand tracker timed out'), LOAD_TIMEOUT_MS);
    signal.addEventListener('abort', () => {
      end();
      reject(signal.reason);
    });

    const tracker: HandTracker = {
      read(video, session) {
        if (ended) return;
        if (busy) {
          skipped += 1;
          if (skipped >= MAX_SKIPPED) fail('no answer to a frame');
          return;
        }
        const { videoWidth, videoHeight } = video;
        // The camera is still starting: there is no picture to read yet.
        if (!videoWidth || !videoHeight || video.readyState < video.HAVE_CURRENT_DATA) return;
        busy = true;
        skipped = 0;
        createImageBitmap(video, { resizeWidth: 320, resizeHeight: 240 }).then(
          (bitmap) => {
            if (ended) bitmap.close();
            else worker.postMessage({ type: 'frame', bitmap, aspect: videoWidth / videoHeight, session }, [bitmap]);
          },
          miss,
        );
      },
    };

    worker.onerror = (event) => fail(event.message || 'hand worker failed');
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'error') fail(data.message);
      else if (data.type === 'missed') miss();
      else if (data.type === 'hands') {
        busy = false;
        missed = 0;
        onFrame(data);
      } else {
        ready = true;
        clearTimeout(timer);
        resolve(tracker);
      }
    };
    worker.postMessage({ type: 'init' });
  });
}
