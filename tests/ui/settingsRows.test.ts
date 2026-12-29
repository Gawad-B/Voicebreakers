import { describe, expect, it } from 'vitest';
import type { Settings } from '../../src/core/contracts';
import { DEFAULT_SETTINGS, PRESETS } from '../../src/core/settings';
import { SETTINGS_ROWS, type Row } from '../../src/ui/screens/settingsRows';

const row = (label: string): Row => SETTINGS_ROWS.find((r) => r.label === label)!;
const preset = row('Preset');
const text = (s: Settings): string => preset.read(s).text;

/** Steps the preset row until it shows `name`. */
function pick(from: Settings, name: string): Settings {
  let s = from;
  for (let k = 0; k < 6 && !text(s).startsWith(name); k++) s = preset.wrap(s);
  expect(text(s).startsWith(name)).toBe(true);
  return s;
}

describe('settings rows', () => {
  it('are the person\'s list, in its order', () => {
    expect(SETTINGS_ROWS.map((r) => r.label)).toEqual([
      'Preset', 'Resolution', 'Lower it when slow', 'Reflections', 'Water caustics', 'Shadows', 'Ambient occlusion',
      'Subsurface scattering', 'Surfaces', 'Bloom', 'ACES film colours', 'Smooth edges', 'Particles', 'Show frame rate',
      'Effects volume',
    ]);
  });

  it('name the part of the picture they change', () => {
    expect(SETTINGS_ROWS.map((r) => r.shows)).toEqual([
      null, 'resolution', 'adaptive', 'reflections', 'caustics', 'shadows', 'occlusion', 'scattering', 'materials', 'glow', 'film',
      'smoothing', 'particles', null, null,
    ]);
  });

  it('offer six presets and say which one auto took', () => {
    const seen: string[] = [];
    let s = DEFAULT_SETTINGS;
    for (let k = 0; k < 6; k++) {
      seen.push(text(s));
      s = preset.step(s, 1);
    }
    expect(seen).toEqual(['Auto (High)', 'Low', 'Medium', 'High', 'Ultra', 'Custom']);
    expect(preset.step(s, 1)).toBe(s);
  });

  it('copies what is on the first time Custom is picked', () => {
    const ultra = pick(DEFAULT_SETTINGS, 'Ultra');
    const own = preset.step(ultra, 1);
    expect(own).toMatchObject({ preset: 'custom', graphics: PRESETS.ultra, custom: PRESETS.ultra });
    expect(own.custom).not.toBe(own.graphics);
    expect(own.graphics).not.toBe(PRESETS.ultra);
  });

  it('makes a change by hand the person\'s own set, starting from what is on', () => {
    const low = pick(DEFAULT_SETTINGS, 'Low');
    for (const r of SETTINGS_ROWS.filter((r) => r.shows !== null)) {
      const changed = r.wrap(low);
      expect(changed.preset, r.label).toBe('custom');
      expect(changed.custom, r.label).toEqual(changed.graphics);
      expect(Object.entries(changed.graphics).filter(([k, v]) => PRESETS.low[k as keyof typeof PRESETS.low] !== v).map(([k]) => k), r.label)
        .toEqual([r.shows]);
    }
  });

  it('stays Custom when the set happens to equal a preset', () => {
    const off = row('Bloom').step(pick(DEFAULT_SETTINGS, 'High'), -1);
    const back = row('Bloom').step(off, 1);
    expect(back.graphics).toEqual(PRESETS.high);
    expect(text(back)).toBe('Custom');
  });

  it('keeps the set while another preset is on and brings it back exactly', () => {
    const own = row('Resolution').step(pick(DEFAULT_SETTINGS, 'Medium'), -1);
    for (const name of ['Low', 'Medium', 'High', 'Ultra', 'Auto']) {
      const other = pick(own, name);
      expect(other.custom, name).toEqual(own.custom);
      expect(pick(other, 'Custom').graphics, name).toEqual(own.graphics);
    }
  });

  it('lets auto measure afresh when it is picked', () => {
    const fallen: Settings = { ...pick(DEFAULT_SETTINGS, 'Medium'), autoMost: 'low' };
    expect(pick(fallen, 'High').autoMost).toBe('low');
    // Two steps left: Low, then Auto, which begins with what is on.
    const again = preset.step(preset.step(fallen, -1), -1);
    expect(again).toMatchObject({ preset: 'auto', autoMost: DEFAULT_SETTINGS.autoMost, graphics: PRESETS.low });
  });

  it('leave the picture alone for the frame rate and the volume', () => {
    for (const label of ['Show frame rate', 'Effects volume']) {
      const changed = row(label).step(DEFAULT_SETTINGS, -1);
      expect(changed).toMatchObject({ preset: 'auto', custom: null, graphics: DEFAULT_SETTINGS.graphics });
    }
  });

  it('give back the very same settings when there is nowhere to go, so that nothing is sent twice', () => {
    expect(row('Resolution').step(DEFAULT_SETTINGS, 1)).toBe(DEFAULT_SETTINGS);
    expect(row('Bloom').step(DEFAULT_SETTINGS, 1)).toBe(DEFAULT_SETTINGS);
    expect(preset.step(DEFAULT_SETTINGS, -1)).toBe(DEFAULT_SETTINGS);
  });
});
