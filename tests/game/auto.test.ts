import { describe, expect, it } from 'vitest';
import type { GraphicsPreset, ScreenId, Settings, StageStats } from '../../src/core/contracts';
import { DEFAULT_SETTINGS, PRESETS } from '../../src/core/settings';
import type { MatchPhase } from '../../src/core/types';
import { createAuto } from '../../src/game/auto';

const SLOW = 14;
const FAST = 3;
/** Neither slow enough to step down nor fast enough to step up. */
const STAY = 11;
const FRAME = 0.1;

const stats = (gpuMs: number, renderScale: number): StageStats =>
  ({ fps: 60, frameMs: 16, onePercentLowFps: 60, gpuMs, rhythmMs: 1000 / 60, renderScale, drawCalls: 0, triangles: 0 });
const auto = (preset: GraphicsPreset): Settings => ({ ...DEFAULT_SETTINGS, graphics: { ...PRESETS[preset] } });

/** Runs auto as the game does and keeps the preset in force. */
function game(start: GraphicsPreset = 'high') {
  const chooser = createAuto();
  let settings = auto(start);
  const picks: GraphicsPreset[] = [];
  const mosts: GraphicsPreset[] = [];
  const show = (screen: ScreenId, gpuMs: number, seconds: number, phase: MatchPhase | null = null, scale?: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += FRAME) {
      const pick = chooser.frame(screen, phase, FRAME, stats(gpuMs, scale ?? settings.graphics.resolution), settings);
      if (!pick) continue;
      picks.push(pick.preset);
      mosts.push(pick.most);
      settings = { ...settings, graphics: { ...PRESETS[pick.preset] }, autoMost: pick.most };
    }
  };
  return { picks, mosts, show, chooser, choose: (next: Settings) => { settings = next; } };
}

describe('auto', () => {
  it.each(['title', 'mode', 'select', 'results'] as const)('measures on the %s screen and waits two seconds', (screen) => {
    const g = game();
    g.show(screen, SLOW, 1.8);
    expect(g.picks).toEqual([]);
    g.show(screen, SLOW, 0.3);
    expect(g.picks).toEqual(['medium']);
  });

  it('goes one step at a time, each after two seconds of its own', () => {
    const g = game();
    g.show('title', SLOW, 2);
    expect(g.picks).toEqual(['medium']);
    g.show('title', SLOW, 1.8);
    expect(g.picks).toEqual(['medium']);
    g.show('title', SLOW, 0.5);
    expect(g.picks).toEqual(['medium', 'low']);
  });

  it('counts only the time the chip has a reading, across the gaps a resized picture leaves', () => {
    const g = game();
    g.show('title', -1, 10);
    g.show('title', SLOW, 1.5);
    g.show('title', -1, 3);
    expect(g.picks).toEqual([]);
    g.show('title', SLOW, 0.6);
    expect(g.picks).toEqual(['medium']);
  });

  it.each(['pause', 'practice', 'settings', 'moves', 'loading'] as const)('does nothing on the %s screen', (screen) => {
    const g = game();
    g.show(screen, SLOW, 10);
    expect(g.picks).toEqual([]);
  });

  it('never changes in a fight, and decides by its dearest reading on the results screen', () => {
    const g = game();
    g.show('fight', 9, 3, 'fight');
    g.show('fight', SLOW, 1, 'fight');
    g.show('fight', 9, 3, 'fight');
    g.show('pause', 3, 5);
    expect(g.picks).toEqual([]);
    g.show('results', 9, 0.1);
    expect(g.picks).toEqual(['medium']);
  });

  it('counts only the fight itself, not the intro or a cinematic', () => {
    const g = game();
    g.show('fight', SLOW, 3, 'intro');
    g.show('fight', 9, 3, 'fight');
    g.show('fight', SLOW, 3, 'ultCinematic');
    g.show('results', 9, 5);
    expect(g.picks).toEqual([]);
  });

  it('does not go up by the lighter menu of the results after a fight that says stay', () => {
    const g = game('medium');
    g.show('fight', STAY, 3, 'fight');
    g.show('results', FAST, 10);
    expect(g.picks).toEqual([]);
    g.show('select', FAST, 2.1);
    expect(g.picks).toEqual(['high']);
  });

  it('brings a shrunk picture up to full size', () => {
    const g = game();
    // 8 ms at 0.7 is over 12.5 at full size.
    g.show('title', 8, 3, null, 0.7);
    expect(g.picks).toEqual(['medium']);
  });

  it('goes up to high and no further', () => {
    const g = game('low');
    g.show('title', FAST, 30);
    expect(g.picks).toEqual(['medium', 'high']);
  });

  it('never goes up again once it has gone down', () => {
    const g = game();
    g.show('title', SLOW, 2.1);
    g.show('title', FAST, 30);
    expect(g.picks).toEqual(['medium']);
    g.show('title', SLOW, 2.1);
    expect(g.picks).toEqual(['medium', 'low']);
  });

  it('forgets the reading taken with other graphics', () => {
    const g = game();
    g.show('fight', SLOW, 3, 'fight');
    g.choose(auto('medium'));
    g.show('results', STAY, 5);
    expect(g.picks).toEqual([]);
  });

  it('remembers a preset that a fight was too much for, but not one that only a menu was too much for', () => {
    const fight = game();
    fight.show('fight', SLOW, 3, 'fight');
    fight.show('results', FAST, 0.1);
    expect(fight.mosts).toEqual(['medium']);

    const menu = game();
    menu.show('title', SLOW, 4.2);
    expect([menu.picks, menu.mosts]).toEqual([['medium', 'low'], ['high', 'high']]);
  });

  it('remembers a climb that failed, though only menus said so', () => {
    const g = game('low');
    g.show('title', FAST, 2.1);
    g.show('title', SLOW, 2.1);
    expect([g.picks, g.mosts]).toEqual([['medium', 'low'], ['high', 'low']]);
  });

  it('remembers how far down a climb of two steps came', () => {
    const g = game('low');
    g.show('title', FAST, 4.2);
    g.show('title', SLOW, 4.2);
    expect([g.picks, g.mosts]).toEqual([['medium', 'high', 'medium', 'low'], ['high', 'high', 'medium', 'low']]);
  });

  it('starts afresh when the person leaves it and picks it again', () => {
    const own: Settings = { ...DEFAULT_SETTINGS, preset: 'low', graphics: { ...PRESETS.low } };
    const fallen = game();
    fallen.show('title', SLOW, 2.1);
    fallen.choose(own);
    fallen.show('settings', FAST, 0.1);
    fallen.choose(auto('low'));
    fallen.show('title', FAST, 2.1);
    expect(fallen.picks).toEqual(['medium', 'medium']);

    const climbed = game('low');
    climbed.show('title', FAST, 2.1);
    climbed.choose(own);
    climbed.show('settings', FAST, 0.1);
    climbed.choose(auto('medium'));
    climbed.show('title', SLOW, 2.1);
    expect(climbed.mosts).toEqual(['high', 'high']);
  });

  it('does not go above what it remembers, after the page was opened anew', () => {
    const g = game('medium');
    g.choose({ ...auto('medium'), autoMost: 'medium' });
    g.show('title', FAST, 30);
    expect(g.picks).toEqual([]);
  });

  it('takes the limits from the rhythm of the screen', () => {
    const g = game();
    const slow = { ...stats(SLOW, 1), rhythmMs: 1000 / 30 };
    for (let k = 0; k < 100; k++) expect(g.chooser.frame('title', null, 0.1, slow, auto('high'))).toBeNull();
  });

  it('leaves alone what the person picked', () => {
    const g = game();
    g.choose({ ...DEFAULT_SETTINGS, preset: 'ultra', graphics: { ...PRESETS.ultra } });
    g.show('title', SLOW, 30);
    expect(g.picks).toEqual([]);
  });
});
