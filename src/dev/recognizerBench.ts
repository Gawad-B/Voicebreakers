/** Shows live recogniser readings for ?fighter=tamsin|juno. A click starts over. */
import type { DeviceStatus } from '../core/contracts';
import type { FighterId } from '../core/types';
import { createRecognizer } from '../ultimate/recognizer';

interface BenchReading {
  camera: DeviceStatus;
  mic: DeviceStatus;
  sign: { ok: boolean; progress: number; hint: string; hands: number };
  shout: { ok: boolean; progress: number; heard: string; level: number; power: number };
}

declare global {
  interface Window { __reading?: BenchReading; __ready?: boolean }
}

const fighter: FighterId = new URLSearchParams(location.search).get('fighter') === 'juno' ? 'juno' : 'tamsin';
const out = document.getElementById('readings')!;
const recognizer = createRecognizer();
document.body.prepend(recognizer.video);

function show(): void {
  const { sign, shout } = recognizer.poll();
  const reading: BenchReading = {
    camera: recognizer.camera,
    mic: recognizer.mic,
    sign: { ok: sign.ok, progress: sign.progress, hint: sign.hint, hands: sign.hands.length },
    shout: { ...shout },
  };
  window.__reading = reading;
  out.textContent = `${fighter}\n${JSON.stringify(reading, null, 2)}`;
}

setInterval(show, 100);
void recognizer.prepare().then(() => {
  recognizer.start(fighter);
  show();
  window.__ready = true;
  addEventListener('click', () => recognizer.start(fighter));
});
addEventListener('pagehide', () => recognizer.dispose());
