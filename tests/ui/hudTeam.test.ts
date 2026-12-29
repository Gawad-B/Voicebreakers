import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TAG_TICKS } from '../../src/sim/constants';
import { createHud } from '../../src/ui/hud/hud';
import { newMatch } from '../sim/helpers';
import { faked, FakeElement, fakePage } from './fakeDom';

vi.mock('../../src/ui/hud/gauge', async (original) => ({
  ...await original<typeof import('../../src/ui/hud/gauge')>(),
  gauge: () => ({ el: new FakeElement(), set: () => {}, setKind: () => {}, setOwn: () => {}, setPrompt: () => {}, setBeat: () => {} }),
}));

beforeEach(fakePage);
afterEach(() => vi.unstubAllGlobals());

const STATS = { fps: 60, frameMs: 16, onePercentLowFps: 60, gpuMs: -1, rhythmMs: 16, renderScale: 1, drawCalls: 0, triangles: 0 };

function setUp(team = true) {
  const s = newMatch({ fighters: ['tamsin', 'marlo'], partners: team ? ['quill', 'juno'] : undefined, healthBars: 2 });
  s.phase = 'fight';
  const hud = createHud();
  const update = (): void => hud.update(s, 0, STATS);
  update();
  const root = faked(hud.el);
  const bar = root.find('vb-left');
  const badge = bar.find('vb-partner');
  /** As the rules would change places for the left side, keeping the share of health. */
  const tag = (): void => {
    const f = s.fighters[0];
    const share = f.hp / f.maxHp;
    const from = f.id;
    const max = f.maxHp;
    f.id = f.partner!;
    f.partner = from;
    f.maxHp = max * 0.88;
    f.hp = Math.round(share * f.maxHp);
    f.tagWait = TAG_TICKS;
    hud.onEvents([{ type: 'tag', who: 0, from, to: f.id, x: 0, z: 0 }], s);
    update();
  };
  return {
    s, hud, update, tag, bar, badge,
    fills: () => bar.find('vb-health').children.map((r) => [r.find('vb-hp').style['transform'], r.find('vb-trail').className]),
    says: () => root.find('vb-sr').textContent,
  };
}

describe('the partner beside the slips', () => {
  it('is not there in a fight of one against one', () => {
    const t = setUp(false);
    expect(t.badge.hidden).toBe(true);
    expect(t.says()).toBe('');
  });

  it('shows who waits, fills a ring while the wait runs, and pops when ready', () => {
    const t = setUp();
    expect(t.badge.hidden).toBe(false);
    expect(t.badge.getAttribute('aria-label')).toBe('Partner: Quill Adaro');
    expect(t.badge.getAttribute('aria-valuetext')).toBe('Ready');
    const pop = vi.spyOn(t.badge, 'animate');
    t.tag();
    expect(t.badge.getAttribute('aria-valuetext')).toBe('Waiting');
    expect(t.badge.style['--share']).toBe('0');
    t.s.fighters[0].tagWait = TAG_TICKS / 2;
    t.update();
    expect(t.badge.style['--share']).toBe('0.5');
    expect(pop).not.toHaveBeenCalled();
    t.s.fighters[0].tagWait = 0;
    t.update();
    expect(t.badge.getAttribute('aria-valuetext')).toBe('Ready');
    expect(pop).toHaveBeenCalledTimes(1);
  });

  it('has a track under the ring, so that what is missing of it is seen over any sky', () => {
    expect(setUp().badge.querySelectorAll('circle').map((c) => c.className)).toEqual(['vb-partner-track', 'vb-partner-share']);
  });

  it('does not pop for a match that has just begun, though the last one ended in the middle of the wait', () => {
    const t = setUp();
    t.tag();
    t.s.fighters[0].tagWait = TAG_TICKS / 2;
    t.s.tick = 500;
    t.update();
    const pop = vi.spyOn(t.badge, 'animate');
    t.s.fighters[0].tagWait = 0;
    t.s.tick = 0;
    t.update();
    expect(t.badge.getAttribute('aria-valuetext')).toBe('Ready');
    expect(t.badge.style['--share']).toBe('1');
    expect(pop).not.toHaveBeenCalled();
  });

  it('stands still when less movement is asked for, and says all the same that it is ready', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    const t = setUp();
    t.tag();
    const pop = vi.spyOn(t.badge, 'animate');
    const gear = vi.spyOn(t.bar.find('vb-wins').children[0]!, 'animate');
    t.s.fighters[0].tagWait = 0;
    t.s.wins[0] = 1;
    t.update();
    expect(t.badge.getAttribute('aria-valuetext')).toBe('Ready');
    expect(t.bar.find('vb-wins').children[0]!.className.split(' ')).toContain('vb-on');
    expect([pop.mock.calls, gear.mock.calls]).toEqual([[], []]);
  });

  it('names both in one sentence when both sides change places at once', () => {
    const t = setUp();
    const tag = (who: 0 | 1, from: 'tamsin' | 'marlo', to: 'quill' | 'juno') => ({ type: 'tag', who, from, to, x: 0, z: 0 }) as const;
    t.hud.onEvents([tag(0, 'tamsin', 'quill'), tag(1, 'marlo', 'juno')], t.s);
    expect(t.says()).toBe('Quill and Juno come on');
    // Whatever else happens after it leaves that standing.
    t.hud.onEvents([{ type: 'land', who: 0, hard: false }], t.s);
    expect(t.says()).toBe('Quill and Juno come on');
    t.hud.onEvents([tag(1, 'marlo', 'juno')], t.s);
    expect(t.says()).toBe('Juno comes on');
  });

  it('changes name, colour, slips and badge with the fighter on the tick of the switch', () => {
    const t = setUp();
    t.tag();
    expect(t.bar.find('vb-name').textContent).toBe('Quill Adaro');
    expect(t.badge.getAttribute('aria-label')).toBe('Partner: Tamsin Voss');
    expect(t.says()).toBe('Quill comes on');
  });

  it('leaves the health bars as they stand, though the numbers round differently', () => {
    const t = setUp();
    t.s.fighters[0].maxHp = 2000;
    t.s.fighters[0].hp = 1001;
    t.update();
    const before = t.fills();
    t.tag();
    expect(t.fills()).toEqual(before);
    // What is lost after that moves them again.
    t.s.fighters[0].hp -= 100;
    t.update();
    expect(t.fills()).not.toEqual(before);
  });
});
