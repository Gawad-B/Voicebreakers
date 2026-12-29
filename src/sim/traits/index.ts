import type { FighterId } from '../../core/types';
import * as ibo from './ibo';
import * as juno from './juno';
import * as marlo from './marlo';
import * as nell from './nell';
import * as odalys from './odalys';
import * as quill from './quill';
import * as sable from './sable';
import * as tamsin from './tamsin';
import * as tavi from './tavi';
import type { Trait } from './trait';

/** Whole modules, so that the circle between the rules and these can be entered anywhere. */
export const TRAITS: Record<FighterId, Trait> = {
  tamsin,
  juno,
  ibo,
  quill,
  marlo,
  nell,
  sable,
  odalys,
  tavi,
};
