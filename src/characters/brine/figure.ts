/** All they wear below the neck: the clothes that cover the body and the harness that carries the organ. */
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { coatBody } from './figureCoat';
import { harness } from './figureHarness';
import { breeches } from './figureLegs';
import { stockingsAndShoes } from './figureShoes';
import { sleeves } from './figureSleeves';
import { tails } from './figureTails';
import { underclothes } from './figureTop';

export function figure(b: MeshBuilder, rig: Rig): ChainSpec[] {
  underclothes(b);
  coatBody(b);
  sleeves(b);
  breeches(b);
  stockingsAndShoes(b);
  harness(b);
  return tails(b, rig);
}
