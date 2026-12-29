import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { QUILL_FACE } from './face';

export const QUILL: FighterDesign = {
  id: 'quill',
  proportions: PROPORTIONS,
  head: HEAD,
  face: QUILL_FACE,
  outline: 0x161022,
  glow: 0xffb938,
  ghost: 0xff6552,
  body,
  trail: [0.02, 0.2],
};
