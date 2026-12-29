import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { MARLO_FACE } from './face';

export const MARLO: FighterDesign = {
  id: 'marlo',
  proportions: PROPORTIONS,
  head: HEAD,
  face: MARLO_FACE,
  outline: 0x15101c,
  glow: 0xffedc4,
  ghost: 0xffd35a,
  body,
  trail: [0.04, 0.3],
};
