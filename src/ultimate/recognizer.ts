/** The webcam and mic reader behind the ultimates. Pictures and sound stay in the page: never sent, never saved. */
import type { UltRecognizer } from '../core/contracts';
import { openDevices, type DeviceKind } from './devices';
import { HandChannel } from './handChannel';
import { VoiceChannel } from './voiceChannel';

export function createRecognizer(): UltRecognizer {
  const hands = new HandChannel();
  const voice = new VoiceChannel();
  let preparing: Promise<void> | null = null;
  let disposed = false;

  async function load(): Promise<void> {
    const wanted: DeviceKind[] = [];
    if (hands.needsDevice) wanted.push('camera');
    if (voice.needsDevice) wanted.push('mic');
    if (hands.needsDevice) hands.status = 'asking';
    if (voice.needsDevice) voice.status = 'asking';
    const devices = await openDevices(wanted);
    await Promise.all([hands.prepare(devices.camera), voice.prepare(devices.mic)]);
  }

  return {
    get camera() { return hands.status; },
    get mic() { return voice.status; },
    video: hands.video,
    prepare() {
      if (disposed) return Promise.resolve();
      preparing ??= load()
        .catch((error: unknown) => {
          console.warn('recogniser did not prepare', error);
          if (hands.status !== 'ready') hands.status = 'failed';
          if (voice.status !== 'ready') voice.status = 'failed';
        })
        .finally(() => { preparing = null; });
      return preparing;
    },
    start(fighter) {
      if (disposed) return;
      hands.start(fighter);
      voice.start(fighter);
    },
    stop() {
      hands.stop();
      voice.stop();
    },
    poll: () => ({ sign: hands.reading, shout: voice.reading }),
    dispose() {
      disposed = true;
      hands.dispose();
      voice.dispose();
    },
  };
}
