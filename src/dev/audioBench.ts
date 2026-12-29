/** Plays every sound by hand. With ?render=1 it also reports the numbers of every effect file. */
import { createAudio } from '../audio/audio';
import { measure, type Metrics } from '../audio/measure';
import { loadSfx } from '../audio/sfxFiles';
import { SFX_IDS } from '../audio/sfxTable';

declare global {
  interface Window {
    /** A further take of an effect is listed as `id#1`, `id#2`. */
    __audio?: Record<string, Metrics>;
    __audioTotals?: { loadMs: number; effectBytes: number };
    __ready?: boolean;
  }
}

const audio = createAudio();
const panel = document.querySelector<HTMLElement>('#panel')!;

function group(title: string): HTMLElement {
  const section = panel.appendChild(document.createElement('section'));
  section.appendChild(document.createElement('h2')).textContent = title;
  return section;
}

/** Every button unlocks first, since any of them may be the first click. */
function button(parent: HTMLElement, label: string, action: () => void): void {
  const el = parent.appendChild(document.createElement('button'));
  el.textContent = label;
  el.addEventListener('click', () => {
    void audio.unlock();
    action();
  });
}

const effects = group('Effects (loaded after the first click)');
for (const id of SFX_IDS) button(effects, id, () => audio.play(id));

const label = group('Volume').appendChild(document.createElement('label'));
label.textContent = 'sfx ';
const input = label.appendChild(document.createElement('input'));
input.type = 'range';
input.min = '0';
input.max = '1';
input.step = '0.05';
input.value = '1';
input.addEventListener('input', () => audio.setVolume(Number(input.value)));

async function check(): Promise<void> {
  const report = document.querySelector<HTMLElement>('#report')!;
  const results: Record<string, Metrics> = {};
  let effectBytes = 0;
  const started = performance.now();
  await loadSfx(new OfflineAudioContext(2, 1, 48000), (id, take, buffer) => {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    results[take > 0 ? `${id}#${take}` : id] = measure(channels, buffer.sampleRate);
    for (const c of channels) effectBytes += c.byteLength;
  });
  window.__audio = results;
  window.__audioTotals = { loadMs: performance.now() - started, effectBytes };
  report.textContent = JSON.stringify({ totals: window.__audioTotals, sounds: results }, null, 2);
  window.__ready = true;
}

if (new URLSearchParams(location.search).get('render') === '1') {
  check().catch((error: unknown) => console.error(error));
}
