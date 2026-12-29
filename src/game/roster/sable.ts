import { ARASHI, SABLE_BLUE, WEAK_ARASHI } from '../director/sable';
import { sableProps } from '../props/sable';
import { sableScenery } from '../scenery/sable';
import type { FighterStage } from './types';

export const SABLE_STAGE: FighterStage = {
  colour: SABLE_BLUE,
  eye: 1.62,
  loading: 'Checking the drains',
  ult: ARASHI,
  weakUlt: WEAK_ARASHI,
  scenery: sableScenery,
  props: sableProps,
  // The wave is heard when it leaves the umbrella, not at the press.
  specialSfx: null,
  perfect: { fx: 'splash', sfx: 'perfectGuard', color: SABLE_BLUE },
  dash: { fx: 'splash', sfx: 'dash' },
  cues: {
    shot: { sfx: 'wave', fx: [{ kind: 'splash', scale: 0.8 }] },
    tip: { sfx: 'tip', fx: [{ kind: 'ring', scale: 0.35, color: SABLE_BLUE }], shake: 0.2 },
    // A cue has no volume, so the small one is the same sound lower and with hardly any splash.
    ownFull: { sfx: 'tip', rate: 0.8, fx: [{ kind: 'splash', scale: 0.15 }] },
  },
};
