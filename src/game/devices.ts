/** When to ask for the camera and mic, and telling the interface how that goes. */
import type { DeviceStatus, GameUi, UltRecognizer } from '../core/contracts';

const WAIT_MS = 25_000;
const MESSAGE = 'Allow camera and mic for hand signs. They stay on this laptop.';
const SHARE: Readonly<Record<DeviceStatus, number>> = { off: 1, asking: 0.1, loading: 0.55, ready: 1, denied: 1, failed: 1 };

export function createDevices(recognizer: UltRecognizer, ui: GameUi) {
  let camera: DeviceStatus = 'off';
  let mic: DeviceStatus = 'off';
  let asked = false;
  let waiting = false;
  /** Set once the browser has answered: from then on `off` means that there is none. */
  let searched = false;

  function tell(): void {
    camera = recognizer.camera;
    mic = recognizer.mic;
    ui.setDevices(camera, mic, searched);
    if (waiting) ui.setLoading((SHARE[camera] + SHARE[mic]) / 2, MESSAGE);
  }

  async function prepare(): Promise<void> {
    await recognizer.prepare();
    searched = true;
    tell();
  }

  return {
    /** True on the first Fight with neither device yet on. */
    shouldAsk(): boolean {
      return !asked && recognizer.camera === 'off' && recognizer.mic === 'off';
    },

    /** Shows the loading screen until the devices settle, or for 25 s at most. */
    async ask(): Promise<void> {
      asked = waiting = true;
      ui.setLoading(0.05, MESSAGE);
      ui.show('loading');
      let timer = 0;
      await Promise.race([
        prepare(),
        new Promise<void>((resolve) => { timer = window.setTimeout(resolve, WAIT_MS); }),
      ]);
      window.clearTimeout(timer);
      waiting = false;
    },

    prepare(): void {
      void prepare();
    },

    /** Once per frame. */
    update(): void {
      if (recognizer.camera !== camera || recognizer.mic !== mic) tell();
    },
  };
}
