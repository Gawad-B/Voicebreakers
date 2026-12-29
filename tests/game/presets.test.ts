import { expect, it } from 'vitest';
import { PRESETS, readSettings, SETTINGS_KEY } from '../../src/core/settings';
// @ts-expect-error A plain script for the browser tests, without types.
import * as script from '../helpers/presets.mjs';

it('the browser tests store what the game reads', () => {
  expect(script.PRESETS).toEqual(PRESETS);
  expect(script.SETTINGS_KEY).toBe(SETTINGS_KEY);
  expect(readSettings(script.stored('low')).preset).toBe('low');
  expect(readSettings(script.stored('low', true))).toMatchObject({ preset: 'auto', graphics: PRESETS.low });
});
