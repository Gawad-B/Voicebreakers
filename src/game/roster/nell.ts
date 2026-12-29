import { NELL_ROSE, PHANTOM, WEAK_PHANTOM } from '../director/nell';
import { nellProps } from '../props/nell';
import { nellScenery } from '../scenery/nell';
import type { FighterStage } from './types';

/** Card as it flies in scraps, and the red of her coat. */
const BROWN = 0x9a6b42;
const RED = 0xb51c34;

export const NELL_STAGE: FighterStage = {
  colour: NELL_ROSE,
  eye: 1.36,
  loading: 'Dimming the lamps',
  ult: PHANTOM,
  weakUlt: WEAK_PHANTOM,
  scenery: nellScenery,
  props: nellProps,
  // Every press sends `double` or `swap` on the tick of its swing, and that is its sound.
  specialSfx: null,
  specialTrail: false,
  perfect: { fx: 'scraps', sfx: 'perfectGuard', color: RED },
  dash: { fx: null, sfx: 'dash' },
  cues: {
    double: { sfx: 'double', fx: [{ kind: 'scraps', scale: 0.6, color: BROWN }] },
    swap: { sfx: 'swap', rate: 1.1, fx: [{ kind: 'scraps', scale: 0.8, color: RED }] },
    doubleGone: { sfx: 'double', rate: 0.8 },
    doubleStruck: { sfx: 'doubleHit', fx: [{ kind: 'scraps', color: BROWN }], shake: 0.2 },
  },
};
