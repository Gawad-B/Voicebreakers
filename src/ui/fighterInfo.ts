import type { DeviceStatus, SignId } from '../core/contracts';
import type { FighterId } from '../core/types';
import { FIGHTERS } from '../sim/fighters';

import { IBO_INFO } from './roster/ibo';
import { JUNO_INFO } from './roster/juno';
import { MARLO_INFO } from './roster/marlo';
import { NELL_INFO } from './roster/nell';
import { QUILL_INFO } from './roster/quill';
import { SABLE_INFO } from './roster/sable';
import { TAMSIN_INFO } from './roster/tamsin';
import type { FighterInfo } from './roster/types';

export const FIGHTER_INFO: Record<FighterId, FighterInfo> = {
  tamsin: TAMSIN_INFO,
  juno: JUNO_INFO,
  ibo: IBO_INFO,
  quill: QUILL_INFO,
  marlo: MARLO_INFO,
  nell: NELL_INFO,
  sable: SABLE_INFO,
  odalys: { ...JUNO_INFO, syllables: ['Me', 'ro', 'di'] },
  tavi: { ...JUNO_INFO, syllables: ['Su', 'pi', 'do'] },
};

/** Those above who are not finished: nobody can pick them. */
const UNFINISHED: readonly FighterId[] = ['sable', 'odalys', 'tavi'];
/** Who can be picked, in the order of the list above. */
export const FIGHTER_IDS = (Object.keys(FIGHTER_INFO) as readonly FighterId[]).filter((id) => !UNFINISHED.includes(id));

/** What a tab needs to say and to open. */
export interface FighterTab { id: FighterId; name: string }
export const FIGHTER_TABS: readonly FighterTab[] = FIGHTER_IDS.map((id) => ({ id, name: FIGHTERS[id].name }));
/** More tabs than this and they carry first names only. */
export const MANY_TABS = 4;

export const SIGN_NAMES: Record<SignId, string> = {
  oneUp: 'One finger up', fist: 'Fist', openHand: 'Open hand', twoUp: 'Two fingers up', thumbUp: 'Thumb up',
  ears: 'Index and little finger up', threeUp: 'Three fingers up', bothOpen: 'Both hands open', pointSide: 'One finger to the side',
};

export interface Stat { label: string; value: string; share: number }

/** Bars start at zero and the longest is the roster's best, so their lengths compare honestly. */
export function stats(id: FighterId): Stat[] {
  const of = (label: string, unit: string, read: (f: FighterId) => number): Stat => {
    const best = Math.max(...FIGHTER_IDS.map(read));
    return { label, value: `${read(id)}${unit}`, share: read(id) / best };
  };
  return [
    of('Health', '', (f) => FIGHTERS[f].maxHp),
    of('Speed', ' m/s', (f) => FIGHTERS[f].runSpeed),
    of('Reach', ' m', (f) => FIGHTERS[f].moves.light1?.reach ?? 0),
  ];
}

export const DEVICE_WORDS: Record<DeviceStatus, string> = {
  off: 'Off',
  asking: 'Waiting for your permission',
  loading: 'Loading',
  ready: 'Ready',
  denied: 'Blocked. Allow it in the browser, then retry.',
  failed: 'Not working. Try again.',
};
/** In place of "Off" once the browser has looked for one. */
export const NOT_FOUND = 'Not found. Plug one in, then retry.';
