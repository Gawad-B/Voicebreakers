import { describe, expect, it } from 'vitest';
import type { GraphicsPreset, Settings } from '../../src/core/contracts';
import { autoPreset, DEFAULT_SETTINGS, presetOf, PRESETS, readSettings, writeSettings } from '../../src/core/settings';

const NAMES: readonly GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];
const read = (value: unknown): Settings => readSettings(JSON.stringify(value));

describe('settings text', () => {
  it('keeps every preset through writing and reading', () => {
    for (const preset of NAMES) {
      const settings: Settings = { ...DEFAULT_SETTINGS, preset, graphics: { ...PRESETS[preset] }, showFps: false, sfx: 0.3 };
      expect(readSettings(writeSettings(settings))).toEqual(settings);
    }
    expect(readSettings(writeSettings(DEFAULT_SETTINGS))).toEqual(DEFAULT_SETTINGS);
    const set = { ...PRESETS.high, resolution: 0.6 };
    const own: Settings = { ...DEFAULT_SETTINGS, preset: 'custom', graphics: set, custom: { ...set }, autoMost: 'low' };
    expect(readSettings(writeSettings(own))).toEqual(own);
    const beside: Settings = { ...own, preset: 'medium', graphics: { ...PRESETS.medium } };
    expect(readSettings(writeSettings(beside))).toEqual(beside);
  });

  it('gives the defaults for anything that is not an object of settings', () => {
    for (const text of [null, '', '{', 'null', '[]', '[1,2]', '7', '"high"', 'true', '{}']) {
      expect(readSettings(text), String(text)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('takes what it cannot read in a set from the preset closest to the rest', () => {
    const out = read({
      preset: 'custom',
      graphics: { ...PRESETS.low, shadows: 'enormous', glow: 3, adaptive: 'yes', resolution: 0.6 },
      showFps: 'no', sfx: 0.4,
    });
    expect(out.graphics).toEqual({ ...PRESETS.low, resolution: 0.6 });
    expect(out.custom).toEqual(out.graphics);
    expect(out).toMatchObject({ preset: 'custom', showFps: true, sfx: 0.4 });
  });

  it('loads what an older version stored, its music volume left out and nothing else lost', () => {
    const kept: Settings = { ...DEFAULT_SETTINGS, preset: 'low', graphics: { ...PRESETS.low }, showFps: false, sfx: 0.3 };
    expect(read({ ...kept, music: 0.1 })).toStrictEqual(kept);
  });

  it('refuses numbers out of range and wrong types', () => {
    for (const resolution of [0.4, 1.5, -1, '0.8', null]) expect(read({ graphics: { resolution } }).graphics.resolution).toBe(1);
    for (const sfx of [-0.1, 1.1, '1', null, {}]) expect(read({ sfx }).sfx).toBe(0.8);
    expect(readSettings('{"sfx":1e999}').sfx).toBe(0.8);
    expect(read({ preset: 'turbo', graphics: [] })).toEqual(DEFAULT_SETTINGS);
    expect(read({ preset: 'toString', graphics: { reflections: '__proto__' } })).toEqual(DEFAULT_SETTINGS);
  });

  it('is not moved by __proto__ keys', () => {
    const out = readSettings('{"__proto__":{"showFps":false,"sfx":0},"graphics":{"__proto__":{"glow":"off"}}}');
    expect(out).toEqual(DEFAULT_SETTINGS);
    expect(Object.prototype).not.toHaveProperty('showFps');
  });

  it('gives a named preset as it is now, whatever is stored beside the name', () => {
    for (const preset of NAMES) {
      const out = read({ preset, graphics: { ...PRESETS.low, resolution: 0.55, glow: 'high' } });
      expect(out).toMatchObject({ preset, graphics: PRESETS[preset], custom: null });
    }
    expect(read({ preset: 'low' }).graphics).toEqual(PRESETS.low);
  });

  it('gives auto the closest preset, never above what it may pick', () => {
    const graphics = (value: unknown) => read(value).graphics;
    expect(graphics({ preset: 'auto', graphics: PRESETS.medium })).toEqual(PRESETS.medium);
    expect(graphics({ preset: 'auto', graphics: { ...PRESETS.low, resolution: 0.6, film: false } })).toEqual(PRESETS.low);
    expect(graphics({ preset: 'auto', graphics: PRESETS.ultra })).toEqual(PRESETS.high);
    expect(graphics({ preset: 'auto', graphics: PRESETS.ultra, autoMost: 'ultra' })).toEqual(PRESETS.high);
    expect(graphics({ preset: 'auto', graphics: PRESETS.high, autoMost: 'medium' })).toEqual(PRESETS.medium);
    expect(graphics({ preset: 'auto', graphics: PRESETS.high, autoMost: 'low' })).toEqual(PRESETS.low);
    for (const nothing of [undefined, null, 'high', {}, { glow: 7 }]) {
      expect(graphics({ preset: 'auto', graphics: nothing })).toEqual(PRESETS.high);
    }
  });

  it('gives custom the stored set, from either place it may be in', () => {
    const own = { ...PRESETS.medium, film: false };
    expect(read({ preset: 'custom', graphics: PRESETS.high, custom: own })).toMatchObject({ graphics: own, custom: own });
    expect(read({ preset: 'custom', graphics: own, custom: 'gone' })).toMatchObject({ graphics: own, custom: own });
    // A set that happens to equal a preset stays the person's own.
    expect(read({ preset: 'custom', graphics: PRESETS.medium })).toMatchObject({ preset: 'custom', custom: PRESETS.medium });
    expect(read({ preset: 'custom' })).toMatchObject({ preset: 'custom', graphics: PRESETS.high, custom: PRESETS.high });
  });

  it('keeps a set stored beside another preset, filled where it cannot be read', () => {
    const out = read({ preset: 'high', custom: { ...PRESETS.low, materials: 5, film: false } });
    expect(out.custom).toEqual({ ...PRESETS.low, film: false });
    expect(out.graphics).toEqual(PRESETS.high);
    for (const custom of [null, 7, [], {}, { glow: 'blinding' }]) expect(read({ preset: 'auto', custom }).custom).toBeNull();
  });

  it('keeps the meaning of what the last version stored', () => {
    // It had neither these four values, nor `custom`, nor `autoMost`.
    const old = (preset: GraphicsPreset) => {
      const { caustics: _caustics, occlusion: _occlusion, scattering: _scattering, film: _film, ...rest } = PRESETS[preset];
      return rest;
    };
    expect(read({ preset: 'auto', graphics: old('low') })).toMatchObject({ preset: 'auto', graphics: PRESETS.low, autoMost: 'high' });
    for (const preset of NAMES) expect(read({ preset, graphics: old(preset) })).toMatchObject({ preset, graphics: PRESETS[preset] });
    const own = { ...old('medium'), resolution: 0.7, particles: 'few' };
    const out = read({ preset: 'custom', graphics: own });
    expect(out.graphics).toEqual({ ...PRESETS.medium, resolution: 0.7, particles: 'few' });
    expect(out.custom).toEqual(out.graphics);
  });

  it('hands out its own copies', () => {
    const own = read({ preset: 'custom', graphics: PRESETS.high });
    own.graphics.glow = 'low';
    expect(own.custom?.glow).toBe('high');
    for (const preset of NAMES) {
      const out = read({ preset });
      out.graphics.glow = 'low';
    }
    const out = readSettings(null);
    out.graphics.glow = 'off';
    expect(DEFAULT_SETTINGS.graphics.glow).toBe('high');
    expect(PRESETS.high.glow).toBe('high');
    expect(PRESETS.medium.glow).toBe('low');
  });
});

describe('presets', () => {
  it('recognises each preset and nothing near it', () => {
    for (const preset of NAMES) expect(presetOf({ ...PRESETS[preset] })).toBe(preset);
    expect(presetOf({ ...PRESETS.high, adaptive: false })).toBe('custom');
    expect(presetOf({ ...PRESETS.ultra, resolution: 0.9 })).toBe('custom');
  });

  const on60 = (now: GraphicsPreset, gpuMs: number) => autoPreset(now, gpuMs, 1000 / 60, 'ultra');

  it('steps down over 12.5 ms and up under 10.5 ms on a screen of 60 pictures a second', () => {
    expect(on60('high', 12.5)).toBeNull();
    expect(on60('high', 12.6)).toBe('medium');
    expect(on60('medium', 13)).toBe('low');
    expect(on60('medium', 10.5)).toBeNull();
    expect(on60('medium', 10.4)).toBe('high');
    expect(on60('low', 3)).toBe('medium');
  });

  it('lets both limits grow with the time a picture is allowed', () => {
    expect(autoPreset('high', 24, 1000 / 30, 'high')).toBeNull();
    expect(autoPreset('high', 25.1, 1000 / 30, 'high')).toBe('medium');
    expect(autoPreset('medium', 20.9, 1000 / 30, 'high')).toBe('high');
    expect(autoPreset('medium', 12.5, 20, 'high')).toBe('high');
  });

  it('never goes up above the most allowed', () => {
    expect(autoPreset('medium', 3, 1000 / 60, 'medium')).toBeNull();
    expect(autoPreset('low', 3, 1000 / 60, 'low')).toBeNull();
    expect(autoPreset('low', 3, 1000 / 60, 'medium')).toBe('medium');
    expect(autoPreset('high', 14, 1000 / 60, 'low')).toBe('medium');
  });

  it('stays at the ends and while nothing is measured', () => {
    expect(on60('low', 40)).toBeNull();
    expect(on60('high', 2)).toBeNull();
    expect(on60('ultra', 2)).toBeNull();
    for (const preset of NAMES) expect(on60(preset, -1)).toBeNull();
  });
});
