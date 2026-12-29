import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { ODALYS_FACE } from './face';

export const ODALYS: FighterDesign = {
  id: 'odalys',
  proportions: PROPORTIONS,
  head: HEAD,
  face: ODALYS_FACE,
  outline: 0x190d16,
  glow: 0xffc163,
  ghost: 0xff6f7d,
  body,
  trail: [0.02, 0.22],
};
