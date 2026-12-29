/** When the `auto` preset changes: after measuring in the menus and after a match, never during play. */
import type { GraphicsPreset, ScreenId, Settings, StageStats } from '../core/contracts';
import { autoPreset, presetOf } from '../core/settings';
import type { MatchPhase } from '../core/types';

/** Seconds of readable chip time a menu must give before it counts. */
const SETTLE = 2;
const ORDER: readonly GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];

export interface AutoPick {
  preset: GraphicsPreset;
  /** What `autoMost` is from now on. */
  most: GraphicsPreset;
}

export function createAuto() {
  /** The settings `now` was read from. They are replaced when one changes, so this is worked out only then. */
  let read: Settings | null = null;
  let now: GraphicsPreset | 'custom' = 'custom';
  let measured: GraphicsPreset | null = null;
  let waited = 0;
  /** The dearest median seen while fighting with these graphics, -1 for none. */
  let peak = -1;
  /** The results screen was decided by the fight, so its own lighter readings say nothing. */
  let settled = false;
  /** Once down, never up again, so it cannot swing to and fro. */
  let fallen = false;
  /** Where it began to go up, null while it has not. Above here a preset was only tried. */
  let foot: GraphicsPreset | null = null;

  /**
   * `fought`: the reading is a fight's. A step down by it is remembered beyond this page, and so is one that ends a
   * climb: a menu that reads lighter below than above would send it up again at every opening.
   */
  function decide(now: GraphicsPreset, gpuMs: number, rhythmMs: number, most: GraphicsPreset, fought: boolean): AutoPick | null {
    const next = autoPreset(now, gpuMs, rhythmMs, most);
    if (next === null) return null;
    if (ORDER.indexOf(next) < ORDER.indexOf(now)) {
      fallen = true;
      const failed = foot !== null && ORDER.indexOf(now) > ORDER.indexOf(foot);
      return { preset: next, most: fought || failed ? next : most };
    }
    if (fallen) return null;
    foot ??= now;
    return { preset: next, most };
  }

  return {
    /** Once per frame. Returns what to change to, or null. `phase` is the running match's. */
    frame(screen: ScreenId, phase: MatchPhase | null, seconds: number, stats: StageStats, settings: Settings): AutoPick | null {
      if (settings !== read) {
        read = settings;
        now = settings.preset === 'auto' ? presetOf(settings.graphics) : 'custom';
      }
      if (settings.preset !== 'auto') {
        // Picked again later, it starts afresh.
        fallen = false;
        foot = null;
      }
      if (now === 'custom' || now !== measured) {
        measured = now === 'custom' ? null : now;
        waited = 0;
        peak = -1;
        if (measured === null) return null;
      }
      // The stage may have shrunk the picture by itself; the chip's time grows with the number of pixels.
      const full = stats.gpuMs < 0 ? -1 : stats.gpuMs * (settings.graphics.resolution / stats.renderScale) ** 2;
      if (screen !== 'results') settled = false;
      // The seats screen is a menu like the others, unless it lies over a paused fight.
      const menu = screen === 'title' || screen === 'mode' || screen === 'select' || screen === 'results' || (screen === 'seats' && phase === null);
      if (!menu) {
        waited = 0;
        if (screen === 'fight' && phase === 'fight' && full > peak) peak = full;
        return null;
      }
      if (screen === 'results' && peak >= 0) {
        const fought = peak;
        peak = -1;
        waited = 0;
        settled = true;
        return decide(measured!, fought, stats.rhythmMs, settings.autoMost, true);
      }
      if (settled) {
        waited = 0;
        return null;
      }
      // The reading goes away for a moment whenever the stage resizes the picture: a struggling machine does that often.
      if (full < 0) return null;
      waited += seconds;
      if (waited < SETTLE) return null;
      waited = 0;
      return decide(measured!, full, stats.rhythmMs, settings.autoMost, false);
    },
  };
}
