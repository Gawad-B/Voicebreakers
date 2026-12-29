/** All they wear below the neck but the gloves. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { belt } from './figureBelt';
import { boots } from './figureBoots';
import { capeAndCollar } from './figureCape';
import { coatBody } from './figureCoat';
import { trousers } from './figureLegs';
import { skirt } from './figureSkirt';
import { sleeves } from './figureSleeves';
import { underclothes } from './figureTop';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  underclothes(b);
  coatBody(b);
  sleeves(b);
  trousers(b);
  boots(b);
  belt(b);
  capeAndCollar(b);
  return skirt(b, rig);
}
