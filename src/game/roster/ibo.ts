import { HARVEST, IBO_LEAF, WINDFALL } from '../director/ibo';
import { iboProps } from '../props/ibo';
import { iboScenery } from '../scenery/ibo';
import type { FighterStage } from './types';

export const IBO_STAGE: FighterStage = {
  // A warm leaf green: not Tamsin's cyan, not Juno's orange.
  colour: 0x9ccf3c,
  eye: 1.88,
  loading: 'Waking Ibo',
  ult: HARVEST,
  weakUlt: WINDFALL,
  scenery: iboScenery,
  props: iboProps,
  // The heave before the fist meets the ground.
  specialSfx: 'swingHeavy',
  // What goes out is the root: the fist itself only strikes the ground.
  specialTrail: false,
  perfect: { fx: 'scraps', sfx: 'perfectGuard' },
  dash: { fx: null, sfx: 'dash' },
  cues: {
    shot: { sfx: 'root' },
    seedPlanted: { sfx: 'seed', fx: [{ kind: 'scraps', scale: 0.55 }] },
    seedSprout: { sfx: 'sprout', fx: [{ kind: 'dust', scale: 0.55, color: 0xd8b98c }, { kind: 'scraps', color: IBO_LEAF }], shake: 0.2 },
    slip: { fx: [{ kind: 'scraps' }] },
  },
};
