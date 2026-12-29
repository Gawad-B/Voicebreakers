import { STEAM } from '../director/steam';
import { weak } from '../director/weak';
import type { FighterStage } from './types';

export const JUNO_STAGE: FighterStage = {
  colour: 0xff9a3c,
  eye: 1.4,
  loading: 'Stoking Juno',
  ult: STEAM,
  // Punches from a step in front.
  weakUlt: weak({ eye: 1.3, ticks: 10, circles: false, opening: 'steamCharge', swung: 0.35, finish: 'steam' }),
  specialSfx: 'steamCharge',
  perfect: { fx: 'steam', sfx: 'perfectGuard' },
  dash: { fx: 'steam', sfx: 'dash' },
};
