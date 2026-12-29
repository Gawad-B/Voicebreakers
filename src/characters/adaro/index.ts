import type { FighterDesign } from '../model';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { ADARO_FACE } from './face';
import { figure } from './figure';
import { hair } from './hair';
import { facePatch, head } from './head';

/** Quill Adaro, drawn anew. */
export const ADARO: FighterDesign = {
  id: 'quill',
  proportions: PROPORTIONS,
  head: HEAD,
  face: ADARO_FACE,
  facePatch,
  outline: 0x161022,
  glow: 0xffb938,
  ghost: 0xff6552,
  body: (b, rig) => {
    head(b);
    const chains = [...figure(b, rig), ...hair(b, rig)];
    arms(b, rig);
    return chains;
  },
  trail: [0.02, 0.2],
};
