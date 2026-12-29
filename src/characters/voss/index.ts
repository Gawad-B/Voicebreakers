import type { FighterDesign } from '../model';
import { HEAD, PROPORTIONS } from './build';
import { VOSS_FACE } from './face';
import { figure } from './figure';
import { hair } from './hair';
import { facePatch, head } from './head';
import { REACH, weapon } from './weapon';

/** Tamsin Voss, drawn anew. */
export const VOSS: FighterDesign = {
  id: 'tamsin',
  proportions: PROPORTIONS,
  head: HEAD,
  face: VOSS_FACE,
  facePatch,
  outline: 0x140d18,
  glow: 0xffe08a,
  ghost: 0x2fc7bd,
  body: (b, rig) => {
    head(b);
    return [...figure(b, rig), ...hair(b, rig)];
  },
  weapon,
  trail: [0.55, REACH],
};
