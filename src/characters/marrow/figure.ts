/** His body and clothes from the neck down, without the root arms below the elbow and the apples. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { apron } from './figureApron';
import { feet } from './figureFeet';
import { bow, gear } from './figureGear';
import { shirtBody } from './figureShirt';
import { sleeves } from './figureSleeves';
import { trousers } from './figureTrousers';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  shirtBody(b);
  sleeves(b);
  trousers(b);
  feet(b);
  const { chains, skirt } = apron(b, rig);
  gear(b, skirt);
  return [...chains, ...bow(b, rig)];
}
