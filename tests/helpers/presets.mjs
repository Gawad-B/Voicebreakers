// What a browser test puts in storage before the page loads. tests/game/presets.test.ts keeps it in step with the game's own table.
export const SETTINGS_KEY = 'voicebreakers.settings.v1';

export const PRESETS = {
  low: {
    resolution: 0.75, adaptive: true, reflections: 'off', caustics: false, shadows: 'low', occlusion: 'off', scattering: false,
    glow: 'off', film: true, smoothing: 'filter', materials: 'plain', particles: 'few',
  },
  medium: {
    resolution: 0.9, adaptive: true, reflections: 'low', caustics: true, shadows: 'medium', occlusion: 'low', scattering: true,
    glow: 'low', film: true, smoothing: 'filter', materials: 'detailed', particles: 'many',
  },
  high: {
    resolution: 1, adaptive: true, reflections: 'medium', caustics: true, shadows: 'high', occlusion: 'high', scattering: true,
    glow: 'high', film: true, smoothing: 'x2', materials: 'detailed', particles: 'many',
  },
  ultra: {
    resolution: 1, adaptive: true, reflections: 'high', caustics: true, shadows: 'high', occlusion: 'high', scattering: true,
    glow: 'high', film: true, smoothing: 'x4', materials: 'detailed', particles: 'many',
  },
};

/** The stored text for this preset. With `auto`, its graphics are what auto had picked last. */
export const stored = (preset, auto = false) => JSON.stringify({ preset: auto ? 'auto' : preset, graphics: PRESETS[preset], showFps: true, sfx: 0.8 });

/** Puts it there before the page's own code runs, once, so that what the game stores later survives a reload. */
export const store = (page, text) => page.addInitScript(([key, value]) => {
  if (sessionStorage.getItem('stored')) return;
  sessionStorage.setItem('stored', '1');
  localStorage.setItem(key, value);
}, [SETTINGS_KEY, text]);
