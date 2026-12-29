import type { FighterDesign } from '../model';
import { dog, puppets } from './puppets';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { THIMBLE_FACE } from './face';
import { figure } from './figure';
import { hair } from './hair';
import { facePatch, head } from './head';

/** Nell Thimble, drawn anew. */
export const THIMBLE: FighterDesign = {
  id: 'nell',
  proportions: PROPORTIONS,
  head: HEAD,
  face: THIMBLE_FACE,
  facePatch,
  outline: 0x170c14,
  glow: 0xffd477,
  ghost: 0xb51c34,
  body: (b, rig) => {
    head(b);
    const chains = [...figure(b, rig), ...hair(b, rig)];
    arms(b, rig);
    return [...chains, ...puppets(b, rig)];
  },
  weapon: dog,
  trail: [0.02, 0.2],
};
