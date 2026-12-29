/**
 * The empty theatre: the fight stands on a round stage in one spotlight, and from it one sees the house, three balconies
 * in the dusk and in every seat the same painted cardboard face, turned toward the fighters.
 */
import { Group, Mesh, Vector3 } from 'three';
import { occluder } from '../../occluders';
import { createFloor } from '../floor';
import { merge, plate, weld } from '../geometry';
import { revealCut, wallClear } from '../reveal';
import type { World } from '../world';
import { landMaterial, skyPiece, type Air } from './land';
import { backWall, balconies, stalls } from './playhouseHouse';
import { chandelier, curtains, footlights, rigging, town } from './playhouseStage';
import { shafts } from './shaft';
import { PLACE_NAMES } from './names';
import type { Place } from './types';

/** Where the sky would be there is only the dark under the roof. */
const AIR: Air = {
  low: [0.022, 0.008, 0.007],
  high: [0.012, 0.004, 0.004],
  zenith: [0.002, 0.001, 0.001],
  cloud: [0, 0, 0],
  cover: 0,
  sun: [0.55, 0.38, 0.24],
  shade: [0.27, 0.17, 0.17],
  haze: [24, 70, 0.3],
  lamps: [[0, 2, 24, 8], [21, 2.5, -8, 8], [-21, 2.5, 2, 8]],
  lamp: [0.95, 0.55, 0.2],
};

/** A stage has no water on it. */
const DRY: World['water'] = { wetness: () => 0, ripple: () => {}, update: () => {} };

export const PLAYHOUSE: Place = {
  id: 'playhouse',
  name: PLACE_NAMES.playhouse,
  // Cooler from above than the house is, or every coat on the stage turns brown.
  light: { color: 0xfff0dc, strength: 3.4, sky: 2.6, skyColor: 0x8c84ac, groundColor: 0x4c3426 },
  build({ reveal, ground, time, noise }) {
    const floor = createFloor(7, reveal, ground, { uNoise: { value: noise } }, plate(37, 96));
    const material = landMaterial(reveal, time, noise, AIR);
    const near = new Mesh(weld(merge(footlights())), material);
    occluder(near, revealCut(reveal, wallClear('vWorld')));
    const far = new Mesh(weld(merge([
      ...stalls(), ...balconies(), ...curtains(), ...town(), ...rigging(), ...chandelier(), ...backWall(), skyPiece(),
    ])), material);
    far.renderOrder = 0.8;
    // The spotlight from high up, and the dust that hangs in it.
    const spot = shafts(reveal, time, [{ from: new Vector3(3, 15, 5), to: new Vector3(0, 0, 0), top: 0.6, bottom: 6.8 }],
      new Vector3(0.075, 0.066, 0.05), true);
    return { group: new Group().add(floor, near, far, spot), water: DRY };
  },
};
