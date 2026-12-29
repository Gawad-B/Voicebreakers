import type { Group, Texture } from 'three';
import type { Water } from './water';

export interface World {
  group: Group;
  /** Moves anything that is not animated in a shader. */
  update?(time: number): void;
  /** The place's own puddles. Without it the court's water, with the light it throws, is the one in force. */
  water?: Pick<Water, 'wetness' | 'ripple' | 'update'>;
  /** Pictures that are this world's alone, to be let go with it. */
  textures?: readonly Texture[];
}
