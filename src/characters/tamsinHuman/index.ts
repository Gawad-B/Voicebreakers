import { buildHumanFacePatch } from '../human/skull';
import type { FighterDesign } from '../model';
import { TAMSIN } from '../tamsin';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { HUMAN_FACE } from './face';

/** Tamsin as a grown person. Colours, weapon and what she is are those of `TAMSIN`. */
export const TAMSIN_HUMAN: FighterDesign = {
  ...TAMSIN,
  proportions: PROPORTIONS,
  head: HEAD,
  face: HUMAN_FACE,
  facePatch: () => buildHumanFacePatch(HEAD),
  body,
};
