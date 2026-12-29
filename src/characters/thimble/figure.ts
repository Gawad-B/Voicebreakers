/** Her body and clothes from the neck down, without her forearms and hands. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { puppetCase } from './figureCase';
import { coatBody } from './figureCoat';
import { cord } from './figureCord';
import { leggings } from './figureLeggings';
import { shorts } from './figureShorts';
import { skirt } from './figureSkirt';
import { sleeves } from './figureSleeves';
import { slippers } from './figureSlippers';
import { top } from './figureTop';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  top(b);
  shorts(b);
  leggings(b);
  slippers(b);
  coatBody(b);
  sleeves(b);
  puppetCase(b);
  return [...skirt(b, rig), ...cord(b, rig)];
}
