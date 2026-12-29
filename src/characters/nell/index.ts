import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { NELL_FACE } from './face';
import { dog } from './puppets';

export const NELL: FighterDesign = {
  id: 'nell',
  proportions: PROPORTIONS,
  head: HEAD,
  face: NELL_FACE,
  outline: 0x170c14,
  glow: 0xffd477,
  ghost: 0xb51c34,
  body,
  weapon: dog,
  trail: [0.02, 0.2],
};
