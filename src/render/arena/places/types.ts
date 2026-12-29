import type { IUniform, Texture } from 'three';
import type { PlaceId } from '../../../core/contracts';
import type { Ground } from '../floor';
import type { Reveal } from '../reveal';
import type { World } from '../world';

/** What a place is built from. The arena keeps all of it, whichever place stands. */
export interface PlaceParts { reveal: Reveal; ground: Ground; time: IUniform<number>; noise: Texture }

/** The light on the fighters while no ultimate is on: the sun's colour and strength, and the light from all above and below. */
export interface PlaceLight { color: number; strength: number; sky: number; skyColor: number; groundColor: number }

/** A court a fight is fought in. Its geometries, materials and `World.textures` are let go when another takes its place. */
export interface Place {
  id: PlaceId;
  name: string;
  build(parts: PlaceParts): World;
  light: PlaceLight;
}
