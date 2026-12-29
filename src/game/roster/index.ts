import type { FighterId } from '../../core/types';
import { FIGHTER_IDS } from '../../ui/fighterInfo';
import { IBO_STAGE } from './ibo';
import { JUNO_STAGE } from './juno';
import { MARLO_STAGE } from './marlo';
import { NELL_STAGE } from './nell';
import { QUILL_STAGE } from './quill';
import { SABLE_STAGE } from './sable';
import { TAMSIN_STAGE } from './tamsin';
import type { FighterStage } from './types';

export const ROSTER: Record<FighterId, FighterStage> = {
  tamsin: TAMSIN_STAGE,
  juno: JUNO_STAGE,
  // Their own ultimates and props are still to come.
  ibo: IBO_STAGE,
  quill: QUILL_STAGE,
  marlo: MARLO_STAGE,
  nell: NELL_STAGE,
  sable: SABLE_STAGE,
  odalys: { ...JUNO_STAGE, loading: 'Tuning Odalys', eye: 1.51 },
  tavi: { ...JUNO_STAGE, loading: 'Fetching Tavi', eye: 1.49 },
};

/** The two who stand on the title screen: all that is built before it. */
export const PAIR: readonly [FighterId, FighterId] = [FIGHTER_IDS[0]!, FIGHTER_IDS[1]!];
