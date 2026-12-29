import { Mesh, ShaderMaterial, type IUniform } from 'three';
import { LAYER_NOT_MIRRORED, MIRROR } from '../shared';
import { occluder } from '../occluders';
import { courtUniforms } from './courtLight';
import { FLOOR_VERTEX, floorFragment, type FloorStyle } from './floorShader';
import { plate } from './geometry';
import { FLOOR_RADIUS } from './layout';
import { cuttable, revealCut, type Reveal } from './reveal';
import type { Surfaces } from './surfaces';
import type { Water } from './water';

/** What every floor and the wall are made from. */
export interface Ground { surfaces: Surfaces; water: Water; time: IUniform<number> }

export function surfaceUniforms({ surfaces, time }: Ground): Record<string, IUniform> {
  const { means } = surfaces;
  return {
    uStone: { value: surfaces.stone }, uBumps: { value: surfaces.bumps }, uMarble: { value: surfaces.marble },
    uBrass: { value: surfaces.brass },
    uStoneMean: { value: means.stone }, uMarbleMean: { value: means.marble }, uBrassMean: { value: means.brass },
    uRoughMean: { value: means.rough }, uTime: time,
  };
}

/**
 * Style 0 is the wet court, 1 black glass, 2 iron plates, 3 painted, by the uniforms given in `painted`, and 4 the
 * harbour's planks with the sea round them, on a plate of its own.
 */
export function createFloor(
  style: FloorStyle, reveal: Reveal, ground: Ground, painted: Record<string, IUniform> = {}, shape = plate(FLOOR_RADIUS, 96),
): Mesh {
  const material = new ShaderMaterial({
    lights: true,
    defines: cuttable(false),
    uniforms: {
      ...courtUniforms(), ...MIRROR, ...surfaceUniforms(ground), ...ground.water.uniforms, ...reveal, ...painted,
    },
    vertexShader: FLOOR_VERTEX,
    fragmentShader: floorFragment(style),
  });
  const floor = new Mesh(shape, material);
  floor.receiveShadow = true;
  // After what stands on it and before the city far below, so that neither is shaded where the other hides it.
  floor.renderOrder = 0.5;
  // It reads the mirrored picture, so it cannot be in it.
  floor.layers.set(LAYER_NOT_MIRRORED);
  occluder(floor, revealCut(reveal));
  return floor;
}
