/** The table of recordings and how they are loaded. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSfx } from '../../src/audio/sfxFiles';
import { SFX, SFX_IDS, sfxFile } from '../../src/audio/sfxTable';
import type { SfxId } from '../../src/core/contracts';
import { placeAt, timelineFor } from '../../src/game/director/sample';
import { TICKS_PER_SECOND } from '../../src/sim/constants';

const rises = import.meta.glob<string>('../../public/sounds/ultRise-*.flac', { query: '?inline', import: 'default', eager: true });

/** How long a recording plays, as the head of its FLAC file tells. */
function ticksOf(dataUrl: string): number {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const head = new DataView(bytes.buffer);
  const rate = head.getUint32(18) >>> 12;
  const samples = (head.getUint8(21) & 15) * 2 ** 32 + head.getUint32(22);
  return (samples / rate) * TICKS_PER_SECOND;
}

const cinematics = (['tamsin', 'juno'] as const).flatMap((id) => (['full', 'weak'] as const).map((tier) => [id, tier] as const));

const names = SFX_IDS.flatMap((id) => Array.from({ length: SFX[id].takes }, (_, take) => sfxFile(id, take)));

describe('the table', () => {
  it('counts takes from 1 in the file names', () => {
    expect(sfxFile('hitLight', 0)).toBe('/sounds/hitLight-1.flac');
    expect(sfxFile('ko', 0)).toBe('/sounds/ko-1.flac');
    expect(new Set(names).size).toBe(names.length);
    for (const id of SFX_IDS) expect(SFX[id].takes).toBeGreaterThanOrEqual(1);
  });

  it('has four takes of the sounds a combo repeats', () => {
    for (const id of ['swingLight', 'swingHeavy', 'hitLight', 'hitHeavy', 'cutLight', 'cutHeavy', 'clash', 'guard'] as const) {
      expect(SFX[id].takes).toBe(4);
    }
  });

  it.each(cinematics)('has every sound of the %s %s cinematic, and a boom and a launch at its last blow', (id, tier) => {
    const line = timelineFor(id, tier);
    for (const beat of line.beats) if (beat.sfx) expect(SFX_IDS).toContain(beat.sfx);
    const blow = line.beats.filter((b) => b.at === line.duration - 60).map((b) => b.sfx);
    expect(blow).toContain('ultBoom');
    expect(blow).toContain('hitLaunch');
  });
});

describe('the sounds of a cinematic', () => {
  it.each(cinematics)('%s %s: the rise, loudest at its end, ends in the 2 ticks before the last blow', (id, tier) => {
    const { beats } = timelineFor(id, tier);
    const blow = beats.findLast((b) => b.sfx === 'ultBoom')!.at;
    const starts = beats.filter((b) => b.sfx === 'ultRise');
    expect(starts).toHaveLength(1);
    expect(Object.keys(rises)).toHaveLength(SFX.ultRise.takes);
    for (const rise of Object.values(rises)) {
      const early = blow - (starts[0]!.at + ticksOf(rise));
      expect(early).toBeGreaterThanOrEqual(0);
      expect(early).toBeLessThanOrEqual(2);
    }
  });

  it.each(cinematics)('%s %s: the victim comes down as a body, not as a pair of feet', (id, tier) => {
    const line = timelineFor(id, tier);
    const victim = { f: 0, r: 0, u: 0, yaw: 0 };
    const down: number[] = [];
    for (let tick = 0, above = 0; tick < line.duration; tick++) {
      placeAt(line.victimPath, tick, victim);
      if (above > 0 && victim.u === 0) down.push(tick);
      above = victim.u;
    }
    expect(down).toHaveLength(1);
    const heard = line.beats.filter((b) => b.at === down[0]).map((b) => b.sfx);
    expect(heard.filter((s) => s === 'fall' || s === 'bounce')).toHaveLength(1);
    expect(heard).not.toContain('land');
  });
});

describe('loading', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const load = async (missing: string) => {
    const asked: string[] = [];
    const loaded: [SfxId, number][] = [];
    let open = 0;
    let most = 0;
    vi.stubGlobal('fetch', async (file: string) => {
      asked.push(file);
      most = Math.max(most, ++open);
      await Promise.resolve();
      open--;
      return { ok: file !== missing, status: 404, arrayBuffer: async () => new ArrayBuffer(1) };
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ctx = { decodeAudioData: async () => ({}) } as unknown as BaseAudioContext;
    await loadSfx(ctx, (id, take) => loaded.push([id, take]));
    return { asked, loaded, most, warn };
  };

  it('fetches every take, six at a time, the blows and the menus first', async () => {
    const t = await load('');
    expect(t.asked.toSorted()).toEqual(names.toSorted());
    expect(t.loaded).toHaveLength(names.length);
    expect(t.most).toBe(6);
    expect(t.warn).not.toHaveBeenCalled();
    const first = (file: string): boolean => /\/(hit|cut|ui|guard-)/.test(file);
    const count = names.filter(first).length;
    expect(t.asked.slice(0, count).every(first)).toBe(true);
  });

  it('goes on past a missing file and names it once', async () => {
    const missing = sfxFile('hitHeavy', 1);
    const t = await load(missing);
    expect(t.loaded).toHaveLength(names.length - 1);
    expect(t.loaded).not.toContainEqual(['hitHeavy', 1]);
    expect(t.warn).toHaveBeenCalledTimes(1);
    expect(String(t.warn.mock.calls[0]![0])).toContain(missing);
  });
});
