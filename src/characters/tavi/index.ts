import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { TAVI_FACE } from './face';

export const TAVI: FighterDesign = {
  id: 'tavi',
  proportions: PROPORTIONS,
  head: HEAD,
  face: TAVI_FACE,
  outline: 0x130f1e,
  glow: 0x6fb4ff,
  ghost: 0x4f8cff,
  body,
  trail: [0.02, 0.22],
};
