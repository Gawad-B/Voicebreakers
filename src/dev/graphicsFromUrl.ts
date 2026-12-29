import type { Graphics } from '../core/contracts';
import { PRESETS } from '../core/settings';

/**
 * For the preview pages: `gfx=` names a preset, and any single setting can be given on top, as in `occlusion=off&film=0`.
 * `names` gives a setting another name in the address where a page uses its own name for something else.
 */
export function graphicsFrom(params: URLSearchParams, names: Partial<Record<keyof Graphics, string>> = {}): Graphics {
  const preset = (['low', 'medium', 'high', 'ultra'] as const).find((p) => p === params.get('gfx')) ?? 'high';
  const g: Graphics = { ...PRESETS[preset] };
  const given = (key: keyof Graphics): string | null => params.get(names[key] ?? key);
  const word = <K extends 'reflections' | 'shadows' | 'occlusion' | 'glow' | 'smoothing' | 'materials' | 'particles'>(
    key: K, words: readonly Graphics[K][],
  ): void => {
    g[key] = words.find((w) => w === given(key)) ?? g[key];
  };
  const flag = (key: 'adaptive' | 'caustics' | 'scattering' | 'film'): void => {
    const text = given(key);
    if (text !== null) g[key] = text === '1';
  };
  const resolution = Number(given('resolution') ?? g.resolution);
  if (Number.isFinite(resolution)) g.resolution = resolution;
  flag('adaptive');
  word('reflections', ['off', 'low', 'medium', 'high']);
  flag('caustics');
  word('shadows', ['low', 'medium', 'high']);
  word('occlusion', ['off', 'low', 'high']);
  flag('scattering');
  word('glow', ['off', 'low', 'high']);
  flag('film');
  word('smoothing', ['off', 'filter', 'x2', 'x4']);
  word('materials', ['plain', 'detailed']);
  word('particles', ['few', 'many']);
  return g;
}
