/** His body and clothes from the neck down, without the forearms, the gloves and what he carries. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { boots } from './figureBoots';
import { braces } from './figureBraces';
import { jumperBody } from './figureJumper';
import { sleeves } from './figureSleeves';
import { trousers } from './figureTrousers';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  jumperBody(b);
  sleeves(b);
  trousers(b);
  boots(b);
  return braces(b, rig);
}
