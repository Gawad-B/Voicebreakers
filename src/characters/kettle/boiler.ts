/** The boiler on her back with its straps. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { barrel } from './boilerBarrel';
import { fittings } from './boilerFittings';
import { straps } from './boilerStraps';

export function boiler(b: MeshBuilder, _rig: Rig): void {
  barrel(b);
  fittings(b);
  straps(b);
}
