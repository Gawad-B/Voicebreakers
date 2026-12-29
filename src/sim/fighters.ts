import type { FighterDef, FighterId } from '../core/types';
import { IBO } from './roster/ibo';
import { JUNO } from './roster/juno';
import type { Entry } from './roster/make';
import { MARLO } from './roster/marlo';
import { NELL } from './roster/nell';
import { ODALYS } from './roster/odalys';
import { QUILL } from './roster/quill';
import { SABLE } from './roster/sable';
import { TAMSIN } from './roster/tamsin';
import { TAVI } from './roster/tavi';

export const ROSTER: Record<FighterId, Entry> = {
  tamsin: TAMSIN,
  juno: JUNO,
  ibo: IBO,
  quill: QUILL,
  marlo: MARLO,
  nell: NELL,
  sable: SABLE,
  odalys: ODALYS,
  tavi: TAVI,
};

/** One table made out of every fighter's entry. */
export function byFighter<T>(pick: (entry: Entry) => T): Record<FighterId, T> {
  return Object.fromEntries(Object.entries(ROSTER).map(([id, entry]) => [id, pick(entry)])) as Record<FighterId, T>;
}

export const FIGHTERS: Record<FighterId, FighterDef> = byFighter((entry) => entry.def);
