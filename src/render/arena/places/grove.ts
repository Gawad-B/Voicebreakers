/**
 * The dead orchard: an old bare tree hung with hundreds of names leans over a hedge of roots, dead rows run away to
 * stepped hills under a sky before snow, and one small tree still bears red fruit.
 */
import { Group, Mesh } from 'three';
import { occluder } from '../../occluders';
import { createFloor } from '../floor';
import { merge, plate, weld } from '../geometry';
import { revealCut, wallClear } from '../reveal';
import { createWater } from '../water';
import { GROVE_LOW } from './groveFloor';
import { fence, flakes, hills, rim, tufts } from './groveLand';
import { greatTree, leftBehind, lines, redTree, rows } from './groveTrees';
import { landMaterial, skyPiece, type Air } from './land';
import { PLACE_NAMES } from './names';
import type { Place } from './types';

/** How much of its water the ground has: none but ice today. The rain of a later day turns this up. */
const WETNESS = 0;

const AIR: Air = {
  low: GROVE_LOW,
  high: [0.36, 0.39, 0.4],
  zenith: [0.17, 0.2, 0.23],
  cloud: [0.23, 0.245, 0.26],
  cover: 0.33,
  sun: [0.72, 0.69, 0.6],
  shade: [0.33, 0.34, 0.36],
  haze: [22, 150, 0.9],
  lamps: [],
  lamp: [0, 0, 0],
};

export const GROVE: Place = {
  id: 'grove',
  name: PLACE_NAMES.grove,
  light: { color: 0xf4efe4, strength: 2.4, sky: 2.3, skyColor: 0xcfd2d0, groundColor: 0x75664a },
  build({ reveal, ground, time, noise }) {
    const water = createWater(73, 0.035);
    const floor = createFloor(5, reveal, { ...ground, water }, { uNoise: { value: noise } }, plate(140, 96));
    const material = landMaterial(reveal, time, noise, AIR);
    const near = new Mesh(weld(merge([...rim(), ...tufts()])), material);
    occluder(near, revealCut(reveal, wallClear('vWorld')));
    const far = new Mesh(weld(merge([...greatTree(), ...lines(), ...redTree(), ...leftBehind(), ...rows(), ...hills(), ...fence(), ...flakes(), skyPiece()])), material);
    far.renderOrder = 0.8;
    const group = new Group().add(floor, near, far);
    return {
      group,
      water: { ...water, wetness: (x, z) => water.wetness(x, z) * WETNESS },
      textures: [water.uniforms.uPuddle.value],
    };
  },
};
