/** Asking for the camera and mic, and naming what went wrong. */
import type { DeviceStatus } from '../core/contracts';

export type DeviceKind = 'camera' | 'mic';
export type DeviceResult = { stream: MediaStream } | { status: DeviceStatus };

const VIDEO: MediaTrackConstraints = { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' };
// Processing off so that loudness means something.
const AUDIO: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };

function statusOf(error: unknown): DeviceStatus {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  return name === 'NotFoundError' || name === 'OverconstrainedError' ? 'off' : 'failed';
}

async function one(kind: DeviceKind): Promise<DeviceResult> {
  try {
    const constraints = kind === 'camera' ? { video: VIDEO } : { audio: AUDIO };
    return { stream: await navigator.mediaDevices.getUserMedia(constraints) };
  } catch (error) {
    return { status: statusOf(error) };
  }
}

/** After a refusal: the browser would still ask for both, so the player closed the prompt. */
async function promptClosed(): Promise<boolean> {
  try {
    const answers = await Promise.all([
      navigator.permissions.query({ name: 'camera' }),
      navigator.permissions.query({ name: 'microphone' }),
    ]);
    return answers.every(({ state }) => state === 'prompt');
  } catch {
    // Some browsers cannot tell.
    return false;
  }
}

/** Both together gives one permission prompt. If that fails, each alone so one never blocks the other. */
export async function openDevices(kinds: readonly DeviceKind[]): Promise<Partial<Record<DeviceKind, DeviceResult>>> {
  if (kinds.length === 2) {
    try {
      const both = await navigator.mediaDevices.getUserMedia({ video: VIDEO, audio: AUDIO });
      return {
        camera: { stream: new MediaStream(both.getVideoTracks()) },
        mic: { stream: new MediaStream(both.getAudioTracks()) },
      };
    } catch (error) {
      const status = statusOf(error);
      if (status === 'denied' && (await promptClosed())) return { camera: { status }, mic: { status } };
      // Fall through to asking one at a time.
    }
  }
  const out: Partial<Record<DeviceKind, DeviceResult>> = {};
  for (const kind of kinds) out[kind] = await one(kind);
  return out;
}

export function stopTracks(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}
