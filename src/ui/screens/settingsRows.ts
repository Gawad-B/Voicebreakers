/** What each row of the settings screen shows, and what a step on it makes of the settings. No DOM. */
import type { Graphics, Settings } from '../../core/contracts';
import { autoGraphics, DEFAULT_SETTINGS, presetOf, PRESETS } from '../../core/settings';

export interface Shown { now: number; min: number; max: number; text: string }

export interface Row {
  label: string;
  /** One sentence for what it does, one for what it costs. */
  about: string;
  /** The part of the picture it changes, for the preview to go to. Null: none in particular. */
  shows: keyof Graphics | null;
  /** Only two values, off and on. */
  toggle?: true;
  read(s: Settings): Shown;
  /** One value left or right, stopping at the ends. Gives `s` back when there is nowhere to go. */
  step(s: Settings, by: 1 | -1): Settings;
  /** The next value, and the first again after the last. */
  wrap(s: Settings): Settings;
}

/** `at` answers `words.length` for a value that shows but cannot be chosen. */
function choice(
  label: string, about: string, words: readonly string[], at: (s: Settings) => number,
  put: (s: Settings, i: number) => Settings, text: (s: Settings, i: number) => string = (_, i) => words[i]!,
): Row {
  const to = (s: Settings, i: number): Settings => (i === at(s) ? s : put(s, i));
  return {
    label,
    about,
    shows: null,
    read(s) {
      const now = at(s);
      return { now, min: 0, max: Math.max(now, words.length - 1), text: text(s, now) };
    },
    step: (s, by) => (at(s) === words.length && by > 0 ? s : to(s, Math.min(words.length - 1, Math.max(0, at(s) + by)))),
    wrap: (s) => to(s, at(s) >= words.length - 1 ? 0 : at(s) + 1),
  };
}

/** A share shown in percent, stepping in tens. A value between two tens goes to the nearer one in that direction. */
function percent(label: string, about: string, min: number, at: (s: Settings) => number, put: (s: Settings, v: number) => Settings): Row {
  const now = (s: Settings): number => Math.round(at(s) * 100);
  const to = (s: Settings, value: number): Settings => (value === now(s) ? s : put(s, value / 100));
  const step = (s: Settings, by: 1 | -1): Settings =>
    to(s, Math.min(100, Math.max(min, by > 0 ? Math.floor(now(s) / 10) * 10 + 10 : Math.ceil(now(s) / 10) * 10 - 10)));
  return {
    label,
    about,
    shows: null,
    read: (s) => ({ now: now(s), min, max: 100, text: `${now(s)}%` }),
    step,
    wrap: (s) => (now(s) >= 100 ? to(s, min) : step(s, 1)),
  };
}

function onOff(label: string, about: string, at: (s: Settings) => boolean, put: (s: Settings, on: boolean) => Settings): Row {
  return { ...choice(label, about, ['Off', 'On'], (s) => Number(at(s)), (s, i) => put(s, i === 1)), toggle: true };
}

/** A change by hand makes what is on, with the change, the person's own set. */
function graphics(s: Settings, change: Partial<Graphics>): Settings {
  const next = { ...s.graphics, ...change };
  return { ...s, preset: 'custom', graphics: next, custom: { ...next } };
}

/** A row for one graphics value that is a word. */
function quality<K extends 'reflections' | 'shadows' | 'occlusion' | 'glow' | 'smoothing' | 'materials' | 'particles'>(
  key: K, label: string, about: string, options: readonly (readonly [Graphics[K], string])[],
): Row {
  const row = choice(label, about, options.map(([, word]) => word),
    (s) => options.findIndex(([value]) => value === s.graphics[key]),
    (s, i) => graphics(s, { [key]: options[i]![0] }));
  return { ...row, shows: key };
}

/** A row for one graphics value that is off or on. */
function effect(key: 'adaptive' | 'caustics' | 'scattering' | 'film', label: string, about: string): Row {
  return { ...onOff(label, about, (s) => s.graphics[key], (s, on) => graphics(s, { [key]: on })), shows: key };
}

const PRESET_NAMES: readonly (readonly [Settings['preset'], string])[] = [
  ['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['custom', 'Custom'],
];

function presetText(s: Settings, i: number): string {
  if (s.preset !== 'auto') return PRESET_NAMES[i]![1];
  const picked = PRESET_NAMES.find(([value]) => value === presetOf(s.graphics) && value !== 'custom');
  return picked ? `Auto (${picked[1]})` : 'Auto';
}

function pick(s: Settings, value: Settings['preset']): Settings {
  // Measured afresh, whatever a fight showed before.
  if (value === 'auto') return { ...s, preset: value, graphics: autoGraphics(s.graphics), autoMost: DEFAULT_SETTINGS.autoMost };
  if (value !== 'custom') return { ...s, preset: value, graphics: { ...PRESETS[value] } };
  const own = s.custom ?? s.graphics;
  return { ...s, preset: value, graphics: { ...own }, custom: { ...own } };
}

const preset = choice(
  'Preset',
  'Sets all the picture rows at once: Auto picks for this computer, Custom is your own set, remembered. '
    + 'Low is the lightest and Ultra the heaviest.',
  PRESET_NAMES.map(([, word]) => word),
  (s) => PRESET_NAMES.findIndex(([value]) => value === s.preset),
  (s, i) => pick(s, PRESET_NAMES[i]![0]),
  presetText,
);

const resolution = percent(
  'Resolution', 'How many dots the picture is drawn with, so how sharp it is. The strongest lever of all: 70% is half the work.', 50,
  (s) => s.graphics.resolution, (s, v) => graphics(s, { resolution: v }),
);

export const SETTINGS_ROWS: readonly Row[] = [
  preset,
  { ...resolution, shows: 'resolution' },
  effect('adaptive', 'Lower it when slow',
    'Drops the resolution for a while when frames come late. It costs nothing while the picture runs well.'),
  quality('reflections', 'Reflections',
    'Mirrors the fighters, lamps and sky in the wet floor. The largest of the effects: about a sixth of the work on Medium, a quarter on High.',
    [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]),
  effect('caustics', 'Water caustics',
    'Moving threads of sunlight under the puddles of the clock tower and on what stands near. They cost next to nothing.'),
  quality('shadows', 'Shadows',
    'Long shadows from the low sun; on High they get softer with distance. They cost little.',
    [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]),
  quality('occlusion', 'Ambient occlusion',
    'Darkens folds and the places where things touch. It costs about a tenth of the work.',
    [['off', 'Off'], ['low', 'Low'], ['high', 'High']]),
  effect('scattering', 'Subsurface scattering',
    'Light goes into skin, hair and thin cloth and comes out softly at the edges. It costs next to nothing.'),
  quality('materials', 'Surfaces',
    'Noise, normal and roughness maps: grain on stone, leather and cloth, bumps and shine on stone and metal. They cost about a tenth of the work.',
    [['plain', 'Plain'], ['detailed', 'Detailed']]),
  quality('glow', 'Bloom',
    'A soft glow around bright things such as lamps and lit windows. It costs little.',
    [['off', 'Off'], ['low', 'Low'], ['high', 'High']]),
  effect('film', 'ACES film colours',
    'A film curve that bends very strong light toward white, as a camera does. It costs next to nothing.'),
  quality('smoothing', 'Smooth edges',
    'Takes the jagged steps off hair and outlines. 2x costs about a tenth of the work, 4x about a fifth.',
    [['off', 'Off'], ['filter', 'Filter'], ['x2', '2x'], ['x4', '4x']]),
  quality('particles', 'Particles',
    'How many sparks, drops and puffs of steam fly. It costs only in busy moments.',
    [['few', 'Few'], ['many', 'Many']]),
  onOff('Show frame rate', 'A small counter in the top corner during a fight. It costs nothing.',
    (s) => s.showFps, (s, on) => ({ ...s, showFps: on })),
  percent('Effects volume', 'How loud hits, steps and menu sounds are. It costs nothing.', 0,
    (s) => s.sfx, (s, v) => ({ ...s, sfx: v })),
];
