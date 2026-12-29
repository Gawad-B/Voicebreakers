import { MIDNIGHT } from '../director/midnight';
import { weak } from '../director/weak';
import { tamsinProps } from '../props/tamsin';
import type { FighterStage } from './types';

export const TAMSIN_STAGE: FighterStage = {
  colour: 0x5fe0d8,
  eye: 1.58,
  loading: 'Waking Tamsin',
  ult: MIDNIGHT,
  // Cuts from all round, then the blade falls from the far side.
  weakUlt: weak({ eye: 1.5, ticks: 15, circles: true, opening: 'bell', swung: 0.6, finish: 'gears' }),
  specialSfx: 'pendulum',
  perfect: { fx: 'gears', sfx: 'perfectGuard' },
  dash: { fx: null, sfx: 'dash' },
  props: tamsinProps,
};
