/** Fetches and decodes the effect recordings. */
import type { SfxId } from '../core/contracts';
import { SFX, SFX_IDS, sfxFile } from './sfxTable';

/** Downloads under way at once. */
const AT_ONCE = 6;

/** Blows and the menus are heard first, so their recordings are fetched first. */
const urgent = (id: SfxId): number => (/^(hit|cut|ui)/.test(id) || id === 'guard' ? 0 : 1);

export async function loadSfx(ctx: BaseAudioContext, onTake: (id: SfxId, take: number, buffer: AudioBuffer) => void): Promise<void> {
  const queue = SFX_IDS.toSorted((a, b) => urgent(a) - urgent(b))
    .flatMap((id) => Array.from({ length: SFX[id].takes }, (_, take) => ({ id, take })));
  let next = 0;
  const fetchInTurn = async (): Promise<void> => {
    while (next < queue.length) {
      const { id, take } = queue[next++]!;
      const file = sfxFile(id, take);
      try {
        const response = await fetch(file);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        onTake(id, take, await ctx.decodeAudioData(await response.arrayBuffer()));
      } catch (error) {
        console.warn(`Audio: ${file} could not be loaded:`, error);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, fetchInTurn));
}
