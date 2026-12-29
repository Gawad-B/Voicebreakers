import { DAZZLE, LAMP_YELLOW, LAMPLIGHT } from '../director/marlo';
import { marloProps } from '../props/marlo';
import { marloScenery } from '../scenery/marlo';
import type { FighterStage } from './types';

export const MARLO_STAGE: FighterStage = {
  colour: LAMP_YELLOW,
  eye: 1.68,
  loading: 'Lighting Marlo',
  ult: LAMPLIGHT,
  weakUlt: DAZZLE,
  scenery: marloScenery,
  props: marloProps,
  // The lamp coming round on its arm.
  specialSfx: 'lens',
  // What goes out is light: no swing is drawn after it.
  specialTrail: false,
  perfect: { fx: 'perfect', sfx: 'lens', color: LAMP_YELLOW },
  dash: { fx: null, sfx: 'dash' },
  cues: {
    // Once, as it begins: the light itself is silent while he rides it.
    hover: { sfx: 'hover' },
    airJump: { sfx: 'rush', fx: [{ kind: 'steam', scale: 0.5 }] },
    shot: { sfx: 'beam', shake: 0.25 },
    shotClash: { sfx: 'beamClash', fx: [{ kind: 'perfect', scale: 0.9, color: LAMP_YELLOW }, { kind: 'spark', scale: 1.4 }], shake: 0.4 },
    ownSpent: { sfx: 'lens', rate: 0.8 },
    ownFull: { sfx: 'lens', rate: 1.15 },
  },
};
