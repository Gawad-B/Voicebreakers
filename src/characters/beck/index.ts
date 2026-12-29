import type { FighterDesign } from '../model';
import { arms } from './arms';
import { HEAD, PROPORTIONS } from './build';
import { cap } from './cap';
import { BECK_FACE } from './face';
import { figure } from './figure';
import { gear } from './gear';
import { facePatch, head } from './head';

/** Marlo Beck, drawn anew. */
export const BECK: FighterDesign = {
  id: 'marlo',
  proportions: PROPORTIONS,
  head: HEAD,
  face: BECK_FACE,
  facePatch,
  outline: 0x15101c,
  glow: 0xffedc4,
  ghost: 0xffd35a,
  body: (b, rig) => {
    head(b);
    cap(b);
    // The lamp's two bones come first: his props look for them there.
    const worn = gear(b, rig);
    const chains = figure(b, rig);
    arms(b, rig);
    return [...worn, ...chains];
  },
  trail: [0.04, 0.3],
};
