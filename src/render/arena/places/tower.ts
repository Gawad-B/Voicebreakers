import { Group } from 'three';
import { SUN_LIGHT } from '../../sun';
import { DUSK_AIR } from '../../shared';
import { createCity } from '../duskCity';
import { createPlaza } from '../duskPlaza';
import { createLanterns } from '../lanterns';
import { createSky } from '../sky';
import { PLACE_NAMES } from './names';
import type { Place } from './types';

/** The sundial court on the clock tower at dusk. */
export const TOWER: Place = {
  id: 'tower',
  name: PLACE_NAMES.tower,
  light: { ...SUN_LIGHT.dusk, ...DUSK_AIR },
  build({ reveal, ground, time, noise }) {
    const group = new Group();
    group.add(
      createSky('dusk', reveal, time, noise),
      ...createPlaza(reveal, ground),
      ...createCity(reveal, time, noise),
      ...createLanterns(reveal, time, 0xff8a00, 0xff7a2a),
    );
    return { group };
  },
};
