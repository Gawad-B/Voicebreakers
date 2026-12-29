import type { FighterDesign } from '../model';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { BRINE_FACE } from './face';
import { figure } from './figure';
import { hair } from './hair';
import { facePatch, head } from './head';
import { organ } from './organ';

/** Odalys Brine, drawn anew. */
export const BRINE: FighterDesign = {
  id: 'odalys',
  proportions: PROPORTIONS,
  head: HEAD,
  face: BRINE_FACE,
  facePatch,
  outline: 0x190d16,
  glow: 0xffc163,
  ghost: 0xff6f7d,
  body: (b, rig) => {
    // First, so that the pipes and bellows have the same bone numbers whatever else changes.
    organ(b, rig);
    head(b);
    const chains = [...figure(b, rig), ...hair(b, rig)];
    arms(b, rig);
    return chains;
  },
  trail: [0.02, 0.22],
};
