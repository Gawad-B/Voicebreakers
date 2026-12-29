import type { FighterDesign } from '../model';
import { boiler } from './boiler';
import { C, HEAD, PROPORTIONS } from './build';
import { KETTLE_FACE } from './face';
import { figure } from './figure';
import { gauntlets } from './gauntlets';
import { hair } from './hair';
import { facePatch, head } from './head';

/** Juno Kettle, drawn anew. */
export const KETTLE: FighterDesign = {
  id: 'juno',
  proportions: PROPORTIONS,
  head: HEAD,
  face: KETTLE_FACE,
  facePatch,
  outline: 0x1a0d10,
  glow: C.glow,
  ghost: 0xff6a3a,
  body: (b, rig) => {
    head(b);
    const chains = [...figure(b, rig), ...hair(b, rig)];
    gauntlets(b, rig);
    boiler(b, rig);
    return chains;
  },
  trail: [0.02, 0.26],
};
