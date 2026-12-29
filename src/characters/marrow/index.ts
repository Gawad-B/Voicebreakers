import type { FighterDesign } from '../model';
import { apples } from './apples';
import { arms } from './arms';
import { beard } from './beard';
import { HEAD, PROPORTIONS } from './build';
import { MARROW_FACE } from './face';
import { figure } from './figure';
import { facePatch, head } from './head';

/** Ibo Marrow, drawn anew. */
export const MARROW: FighterDesign = {
  id: 'ibo',
  proportions: PROPORTIONS,
  head: HEAD,
  face: MARROW_FACE,
  facePatch,
  outline: 0x170e0a,
  glow: 0xb7e36a,
  ghost: 0x8fbf4a,
  body: (b, rig) => {
    head(b);
    const chains = [...figure(b, rig), ...beard(b, rig), ...apples(b, rig)];
    arms(b, rig);
    return chains;
  },
  trail: [0.05, 0.34],
};
