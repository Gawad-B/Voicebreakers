/** The settings as plain data: the presets, what `auto` does, and how they are kept as text. */
import type { Graphics, GraphicsPreset, Settings } from './contracts';

export const SETTINGS_KEY = 'voicebreakers.settings.v1';

export const PRESETS: Record<GraphicsPreset, Graphics> = {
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

export const DEFAULT_SETTINGS: Settings = {
  preset: 'auto', graphics: { ...PRESETS.high }, custom: null, autoMost: 'high', showFps: true, sfx: 0.8,
};

/** `auto` never goes above high, so it keeps what it could have picked itself and nothing else. */
export function autoGraphics(present: Graphics): Graphics {
  const preset = presetOf(present);
  return { ...(preset === 'custom' || preset === 'ultra' ? PRESETS.high : present) };
}

type Stored = Record<string, unknown>;

const isStored = (value: unknown): value is Stored => typeof value === 'object' && value !== null && !Array.isArray(value);

const word = <T extends string>(value: unknown, words: readonly T[], fallback: T): T => words.find((w) => w === value) ?? fallback;

const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

const share = (value: unknown, min: number, fallback: number): number =>
  typeof value === 'number' && value >= min && value <= 1 ? value : fallback;

function parse(text: string | null): unknown {
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const RANK: readonly GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];
/** Who wins when two presets are as close: High first, the one `auto` begins with. */
const BY_LIKELIHOOD: readonly GraphicsPreset[] = ['high', 'ultra', 'medium', 'low'];
const KEYS = Object.keys(PRESETS.high) as (keyof Graphics)[];

/** The preset, none above `most`, that agrees with the most of these values. */
function closest(values: Stored, most: GraphicsPreset): GraphicsPreset {
  let best: GraphicsPreset = 'low';
  let agreed = -1;
  for (const name of BY_LIKELIHOOD) {
    if (RANK.indexOf(name) > RANK.indexOf(most)) continue;
    const count = KEYS.filter((k) => PRESETS[name][k] === values[k]).length;
    if (count <= agreed) continue;
    best = name;
    agreed = count;
  }
  return best;
}

/** A stored set, what cannot be read in it taken from the preset closest to the rest. Null if nothing can be read. */
function readGraphics(value: unknown): Graphics | null {
  if (!isStored(value)) return null;
  const near = PRESETS[closest(value, 'ultra')];
  const out: Graphics = {
    resolution: share(value.resolution, 0.5, near.resolution),
    adaptive: flag(value.adaptive, near.adaptive),
    reflections: word(value.reflections, ['off', 'low', 'medium', 'high'], near.reflections),
    caustics: flag(value.caustics, near.caustics),
    shadows: word(value.shadows, ['low', 'medium', 'high'], near.shadows),
    occlusion: word(value.occlusion, ['off', 'low', 'high'], near.occlusion),
    scattering: flag(value.scattering, near.scattering),
    glow: word(value.glow, ['off', 'low', 'high'], near.glow),
    film: flag(value.film, near.film),
    smoothing: word(value.smoothing, ['off', 'filter', 'x2', 'x4'], near.smoothing),
    materials: word(value.materials, ['plain', 'detailed'], near.materials),
    particles: word(value.particles, ['few', 'many'], near.particles),
  };
  // A value that was read is the one that went in.
  return KEYS.some((k) => out[k] === value[k]) ? out : null;
}

/** Whatever is stored, valid settings come out: each value that cannot be read gets one by itself. */
export function readSettings(text: string | null): Settings {
  const parsed = parse(text);
  const top: Stored = isStored(parsed) ? parsed : {};
  const preset = word(top.preset, ['auto', 'low', 'medium', 'high', 'ultra', 'custom'], DEFAULT_SETTINGS.preset);
  const autoMost = word(top.autoMost, RANK, DEFAULT_SETTINGS.autoMost);
  let custom = readGraphics(top.custom);
  let graphics: Graphics;
  if (preset === 'custom') {
    custom ??= readGraphics(top.graphics) ?? { ...PRESETS.high };
    graphics = { ...custom };
  } else if (preset === 'auto') {
    // Never above high, whatever `autoMost` says.
    const most = autoMost === 'ultra' ? 'high' : autoMost;
    graphics = { ...PRESETS[closest(isStored(top.graphics) ? top.graphics : {}, most)] };
  } else {
    // By name, so that it follows when a preset changes.
    graphics = { ...PRESETS[preset] };
  }
  return {
    preset,
    graphics,
    custom,
    autoMost,
    showFps: flag(top.showFps, DEFAULT_SETTINGS.showFps),
    sfx: share(top.sfx, 0, DEFAULT_SETTINGS.sfx),
  };
}

export function writeSettings(settings: Settings): string {
  return JSON.stringify(settings);
}

/** The preset these graphics are, or 'custom'. */
export function presetOf(graphics: Graphics): GraphicsPreset | 'custom' {
  return RANK.find((p) => KEYS.every((k) => PRESETS[p][k] === graphics[k])) ?? 'custom';
}

/**
 * The chip lowers its clock when it has little to do, so a light picture reads far longer than its share of the work:
 * on the laptop this is made for, the title screen reads about 4.8 ms on Low and 8 on Medium.
 */
const UP_UNDER_MS = 10.5;

const RHYTHM_60 = 1000 / 60;

/**
 * What `auto` should change to after measuring `gpuMs`, or null to stay. On a screen showing 60 pictures a second, over
 * 12.5 ms is one step down and under 10.5 one up; both grow with `rhythmMs`, the time one picture is allowed. Never up
 * above high or `most`, never on -1.
 */
export function autoPreset(now: GraphicsPreset, gpuMs: number, rhythmMs: number, most: GraphicsPreset): GraphicsPreset | null {
  if (gpuMs < 0) return null;
  const allowed = rhythmMs / RHYTHM_60;
  if (gpuMs > 12.5 * allowed) return now === 'ultra' ? 'high' : now === 'high' ? 'medium' : now === 'medium' ? 'low' : null;
  if (gpuMs >= UP_UNDER_MS * allowed) return null;
  const next = now === 'low' ? 'medium' : now === 'medium' ? 'high' : null;
  return next && RANK.indexOf(next) <= RANK.indexOf(most) ? next : null;
}
