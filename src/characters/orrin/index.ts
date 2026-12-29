import type { FighterDesign } from '../model';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { ORRIN_FACE } from './face';
import { figure } from './figure';
import { hair } from './hair';
import { facePatch, head } from './head';
import { openUmbrella, umbrella } from './umbrella';

/** Sable Orrin, drawn anew. */
export const ORRIN: FighterDesign = {
  id: 'sable',
  proportions: PROPORTIONS,
  head: HEAD,
  face: ORRIN_FACE,
  facePatch,
  outline: 0x0e0f18,
  glow: 0x9fecf4,
  ghost: 0x5f9fc4,
  body: (b, rig) => {
    head(b);
    const chains = [...figure(b, rig), ...hair(b, rig)];
    arms(b, rig);
    return chains;
  },
  weapon: umbrella,
  weaponOpen: openUmbrella,
  trail: [0.2, 0.99],
};
