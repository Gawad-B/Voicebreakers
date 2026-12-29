import { HANABI, KITE_DIVE, PAPERS } from '../director/quill';
import { quillProps } from '../props/quill';
import { quillScenery } from '../scenery/quill';
import type { FighterStage } from './types';

export const QUILL_STAGE: FighterStage = {
  // Golden saffron, more yellow than Juno's orange.
  colour: 0xffc414,
  eye: 1.42,
  loading: 'Catching Quill',
  ult: HANABI,
  weakUlt: KITE_DIVE,
  scenery: quillScenery,
  props: quillProps,
  specialSfx: 'kite',
  // The kite goes out, not the hand.
  specialTrail: false,
  perfect: { fx: 'scraps', sfx: 'perfectGuard', color: PAPERS[2] },
  dash: { fx: null, sfx: 'dash' },
  cues: {
    airJump: { sfx: 'airJump' },
    // Which of the two flew is not told, so a little of both papers.
    shot: { sfx: 'kite', fx: [{ kind: 'scraps', scale: 0.3, color: PAPERS[0] }, { kind: 'scraps', scale: 0.3, color: PAPERS[1] }] },
    ownFull: { sfx: 'kiteBack' },
    behind: { sfx: 'kite', rate: 1.2, fx: [{ kind: 'slash', color: PAPERS[2] }] },
    slip: { fx: [{ kind: 'scraps', color: PAPERS[2] }] },
  },
};
