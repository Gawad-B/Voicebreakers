import type { FighterDesign } from '../model';
import { body } from './body';
import { HEAD, PROPORTIONS } from './build';
import { SABLE_FACE } from './face';
import { openUmbrella, umbrella } from './umbrella';

export { SABLE_STYLE } from './style';

export const SABLE: FighterDesign = {
  id: 'sable',
  proportions: PROPORTIONS,
  head: HEAD,
  face: SABLE_FACE,
  outline: 0x0e0f18,
  glow: 0x9fecf4,
  ghost: 0x5f9fc4,
  body,
  weapon: umbrella,
  weaponOpen: openUmbrella,
  trail: [0.2, 0.99],
};
