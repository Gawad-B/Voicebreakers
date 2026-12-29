/**
 * The last station: a platform of wet tiles ringed by an iron rail and benches, a long dark train that never leaves
 * with its windows lit, pillars and a clock stopped at midnight across from it, a broken glass roof over all, and rain
 * in the light of three lamps.
 */
import { Group, Mesh, Vector3, type IUniform, type PerspectiveCamera } from 'three';
import { occluder } from '../../occluders';
import { createFloor } from '../floor';
import { merge, plate, weld } from '../geometry';
import { revealCut, wallClear } from '../reveal';
import { createWater } from '../water';
import { landMaterial, skyPiece, type Air } from './land';
import { shafts } from './shaft';
import { LAMP_BEARINGS, LAMP_HEIGHT, LAMP_AT, STATION_LAMPS, STATION_LOW } from './stationAir';
import { benches, footbridge, lamps, platform, rail, roof, signal, signalBox, waitingRoom } from './stationHall';
import { GHOST_PLACE, train } from './stationTrain';
import { PLACE_NAMES } from './names';
import type { Place } from './types';

const AIR: Air = {
  low: STATION_LOW,
  high: [0.026, 0.036, 0.062],
  zenith: [0.005, 0.009, 0.018],
  cloud: [0.03, 0.045, 0.052],
  cover: 0.3,
  sun: [0.55, 0.5, 0.36],
  shade: [0.24, 0.28, 0.34],
  haze: [26, 115, 0.88],
  lamps: STATION_LAMPS.map(([x, y, z]) => [x, y, z, 11] as const),
  lamp: [1, 0.66, 0.24],
};

/** Somebody stands in one window, and is gone when the camera has looked away and comes round again. */
function haunt(mesh: Mesh, ghost: IUniform<number>): void {
  const seen = new Vector3();
  let inView = false;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    // Only the eye counts: not the mirror, which looks from under the floor, nor the square faces of the photograph.
    const eye = camera as PerspectiveCamera;
    if (camera.matrixWorld.elements[13]! < 0 || !eye.isPerspectiveCamera || eye.aspect === 1) return;
    seen.copy(GHOST_PLACE).project(camera);
    const now = seen.z < 1 && Math.abs(seen.x) < 1.05 && Math.abs(seen.y) < 1.05;
    if (inView && !now) ghost.value = 1 - ghost.value;
    inView = now;
  };
}

export const STATION: Place = {
  id: 'station',
  name: PLACE_NAMES.station,
  // Near white with blue from above: yellow light under a green sky turns a blue coat green.
  light: { color: 0xfff0e2, strength: 3.8, sky: 3.5, skyColor: 0x929cc4, groundColor: 0x594a44 },
  build({ reveal, ground, time, noise }) {
    const water = createWater(31, 0.24);
    const floor = createFloor(6, reveal, { ...ground, water }, { uNoise: { value: noise } }, plate(140, 96));
    const ghost = { value: 1 };
    const material = landMaterial(reveal, time, noise, AIR, ghost);
    const near = new Mesh(weld(merge([...rail(), ...benches()])), material);
    occluder(near, revealCut(reveal, wallClear('vWorld')));
    const far = new Mesh(weld(merge([...lamps(), ...train(), ...platform(), ...waitingRoom(), ...footbridge(), ...roof(), ...signal(), ...signalBox(), skyPiece()])), material);
    far.renderOrder = 0.8;
    haunt(far, ghost);
    const rain = shafts(reveal, time, LAMP_BEARINGS.map((a) => ({
      from: new Vector3(Math.sin(a) * LAMP_AT, LAMP_HEIGHT, Math.cos(a) * LAMP_AT),
      to: new Vector3(Math.sin(a) * (LAMP_AT - 0.6), 0, Math.cos(a) * (LAMP_AT - 0.6)),
      top: 0.2, bottom: 2.3,
    })), new Vector3(0.5, 0.37, 0.16), false);
    const group = new Group().add(floor, near, far, rain);
    return { group, water, textures: [water.uniforms.uPuddle.value] };
  },
};
