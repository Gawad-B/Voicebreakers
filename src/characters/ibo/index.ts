import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { IBO_FACE } from './face';

export const IBO: FighterDesign = {
  id: 'ibo',
  proportions: PROPORTIONS,
  head: HEAD,
  face: IBO_FACE,
  outline: 0x170e0a,
  glow: 0xb7e36a,
  ghost: 0x8fbf4a,
  body,
  trail: [0.05, 0.34],
};
